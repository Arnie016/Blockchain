-- People, their photographs, and who may do what. Only the server decides whether a photograph is kept.
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  handle text not null unique check (handle ~ '^[a-z0-9_]{3,20}$'),
  created_at timestamptz not null default now()
);
create table public.photos (
  id uuid primary key,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  place text not null check (char_length(btrim(place)) between 2 and 80),
  country text not null check (char_length(btrim(country)) between 2 and 60),
  theme text not null check (theme in ('alone','silence','animals','found','ways','far')),
  line text not null check (char_length(btrim(line)) between 8 and 160),
  w int not null check (w between 600 and 4000),
  h int not null check (h between 600 and 4000),
  status text not null default 'checking' check (status in ('checking','kept','declined','hidden')),
  reason text,
  score int,
  attempts int not null default 0,
  views int not null default 0,
  created_at timestamptz not null default now()
);
create index photos_kept on public.photos (created_at desc) where status = 'kept';
create index photos_user on public.photos (user_id);
create table public.recovery (user_id uuid primary key references public.profiles on delete cascade, hash text not null);
create table public.attempts (id bigint generated always as identity primary key, kind text not null, who text not null, at timestamptz not null default now());
create index attempts_kind on public.attempts (kind, who, at);
create table public.reports (photo_id uuid references public.photos on delete cascade, user_id uuid references public.profiles on delete cascade, why text not null check (char_length(why) <= 300), at timestamptz not null default now(), primary key (photo_id, user_id));
create index reports_user on public.reports (user_id);

alter table public.profiles enable row level security;
alter table public.photos enable row level security;
alter table public.recovery enable row level security;
alter table public.attempts enable row level security;
alter table public.reports enable row level security;

revoke all on public.profiles, public.photos, public.recovery, public.attempts, public.reports from anon, authenticated;
grant select on public.profiles, public.photos to anon, authenticated;
grant insert (id, place, country, theme, line, w, h) on public.photos to authenticated;
grant delete on public.photos to authenticated;
grant all on public.profiles, public.photos, public.recovery, public.attempts, public.reports to service_role;

create policy "names are public" on public.profiles for select to anon, authenticated using (true);
create policy "kept photos are public" on public.photos for select to anon using (status = 'kept');
create policy "kept photos and your own" on public.photos for select to authenticated using (status = 'kept' or user_id = (select auth.uid()));
create policy "add your own" on public.photos for insert to authenticated with check (user_id = (select auth.uid()));
create policy "delete your own" on public.photos for delete to authenticated using (user_id = (select auth.uid()));

-- Ten photographs a person a day and two hundred for everyone, counted even if they are deleted afterwards.
create function public.limit_uploads() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(4711);
  if (select count(*) from public.attempts where kind = 'photo' and who = new.user_id::text and at > now() - interval '1 day') >= 10 then
    raise exception 'daily limit' using errcode = 'P0001', hint = 'person'; end if;
  if (select count(*) from public.attempts where kind = 'photo' and at > now() - interval '1 day') >= 200 then
    raise exception 'daily limit' using errcode = 'P0001', hint = 'everyone'; end if;
  insert into public.attempts (kind, who) values ('photo', new.user_id::text);
  return new;
end $$;
create trigger limit_uploads before insert on public.photos for each row execute function public.limit_uploads();

-- A photograph can be sent to the checker three times at most, by the person who added it.
create function public.claim_check(p uuid) returns setof public.photos language sql security definer set search_path = '' as $$
  update public.photos set attempts = attempts + 1 where id = p and user_id = (select auth.uid()) and status = 'checking' and attempts < 3 returning *;
$$;
create function public.photo_opened(p uuid) returns void language sql security definer set search_path = '' as $$
  update public.photos set views = views + 1 where id = p and status = 'kept';
$$;
-- Three different people reporting a photograph hides it until the owner of the site looks at it.
create function public.report_photo(p uuid, why text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.photos where id = p and status = 'kept' and user_id <> (select auth.uid())) then return; end if;
  insert into public.reports (photo_id, user_id, why) values (p, (select auth.uid()), left(why, 300)) on conflict do nothing;
  if (select count(*) from public.reports where photo_id = p) >= 3 then update public.photos set status = 'hidden' where id = p; end if;
end $$;
revoke execute on function public.limit_uploads(), public.claim_check(uuid), public.photo_opened(uuid), public.report_photo(uuid, text) from public, anon, authenticated;
grant execute on function public.claim_check(uuid), public.report_photo(uuid, text) to authenticated;
grant execute on function public.photo_opened(uuid) to anon, authenticated;

-- Unchecked photographs are private. Only the server copies one into the public bucket.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('unchecked', 'unchecked', false, 3145728, '{image/jpeg}'), ('kept', 'kept', true, 3145728, '{image/jpeg}');
create policy "upload the file for a photo you just added" on storage.objects for insert to authenticated with check (
  bucket_id = 'unchecked' and exists (select 1 from public.photos f where f.user_id = (select auth.uid()) and f.status = 'checking' and objects.name = f.user_id::text || '/' || f.id::text || '.jpg'));
create policy "see your own files" on storage.objects for select to authenticated using (bucket_id in ('unchecked','kept') and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "delete your own files" on storage.objects for delete to authenticated using (bucket_id in ('unchecked','kept') and (storage.foldername(name))[1] = (select auth.uid())::text);
