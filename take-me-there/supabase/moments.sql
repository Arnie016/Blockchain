-- ============ Videos of up to 30 seconds, and a link to the same moment somewhere else ============
-- A video is a row in public.photos like any other, so likes, comments, reports, points and sharing work for it unchanged.
-- Its cover sits where a photograph would (kept/<person>/<id>.jpg) and the video beside it (.mp4).
alter table public.photos
  add column kind text not null default 'photo' check (kind in ('photo','video')),
  add column secs smallint check (secs between 1 and 30),            -- measured by the server
  add column start_at numeric(5,1) not null default 0 check (start_at between 0 and 600), -- where the 30 seconds begin
  add column link text check (char_length(link) <= 300 and link ~* '^https://((www\.|m\.)?youtube\.com|youtu\.be|(www\.|m\.|vm\.|vt\.)?tiktok\.com|(www\.)?instagram\.com|(www\.)?vimeo\.com|(www\.)?reddit\.com|maps\.app\.goo\.gl|(www\.)?google\.com/maps|(www\.)?tripadvisor\.com)/[^[:space:]<>"]+$'),
  add constraint photos_film check (kind = 'video' or (secs is null and start_at = 0)),
  add constraint photos_film_kept check (kind = 'photo' or status not in ('kept','hidden') or secs is not null);
create index photos_kept_film on public.photos (created_at desc) where status = 'kept' and kind = 'video';
grant insert (kind, start_at, link) on public.photos to authenticated;

-- Ten photographs and three videos a person a day, two hundred and thirty for everyone, counted even if they are deleted afterwards.
create or replace function public.limit_uploads() returns trigger language plpgsql security definer set search_path = '' as $$
declare mine int := case new.kind when 'video' then 3 else 10 end; everyone int := case new.kind when 'video' then 30 else 200 end;
begin
  perform pg_advisory_xact_lock(4711);
  if (select count(*) from public.attempts where kind = new.kind and who = new.user_id::text and at > now() - interval '1 day') >= mine then
    raise exception 'daily limit' using errcode = 'P0001', hint = 'person'; end if;
  if (select count(*) from public.attempts where kind = new.kind and at > now() - interval '1 day') >= everyone then
    raise exception 'daily limit' using errcode = 'P0001', hint = 'everyone'; end if;
  insert into public.attempts (kind, who) values (new.kind, new.user_id::text);
  return new;
end $$;

-- The original video is private, stays only until it is checked, and may be 50 MB. Only the server writes to the public bucket.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('clips', 'clips', false, 52428800, '{video/mp4,video/quicktime,video/webm}');
update storage.buckets set file_size_limit = 12582912, allowed_mime_types = '{image/jpeg,video/mp4}' where id = 'kept';
create policy "upload the file for a video you just added" on storage.objects for insert to authenticated with check (
  bucket_id = 'clips' and exists (select 1 from public.photos f where f.user_id = (select auth.uid()) and f.kind = 'video' and f.status = 'checking' and objects.name = f.user_id::text || '/' || f.id::text));
alter policy "see your own files" on storage.objects using (bucket_id in ('unchecked','kept','clips') and (storage.foldername(name))[1] = (select auth.uid())::text);
alter policy "delete your own files" on storage.objects using (bucket_id in ('unchecked','kept','clips') and (storage.foldername(name))[1] = (select auth.uid())::text);
