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

-- ============ Likes, comments and shares, and the points they earn ============
alter table public.photos add column likes int not null default 0, add column talk int not null default 0;
create table public.likes (photo_id uuid not null references public.photos on delete cascade, user_id uuid not null default auth.uid() references public.profiles on delete cascade, at timestamptz not null default now(), primary key (photo_id, user_id));
create index likes_user on public.likes (user_id);
create table public.shares (photo_id uuid not null references public.photos on delete cascade, user_id uuid not null default auth.uid() references public.profiles on delete cascade, at timestamptz not null default now(), primary key (photo_id, user_id));
create index shares_user on public.shares (user_id);
create table public.comments (
  id uuid primary key default gen_random_uuid(),
  photo_id uuid not null references public.photos on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  body text not null check (char_length(btrim(body)) between 2 and 280 and body !~* '(https?:|www\.)'),
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index comments_photo on public.comments (photo_id, created_at);
create index comments_user on public.comments (user_id);
create table public.comment_reports (comment_id uuid references public.comments on delete cascade, user_id uuid references public.profiles on delete cascade, at timestamptz not null default now(), primary key (comment_id, user_id));
create index comment_reports_user on public.comment_reports (user_id);

alter table public.likes enable row level security;
alter table public.shares enable row level security;
alter table public.comments enable row level security;
alter table public.comment_reports enable row level security;
revoke all on public.likes, public.shares, public.comments, public.comment_reports from anon, authenticated;
grant select, delete on public.likes to authenticated;
grant insert (photo_id) on public.likes, public.shares to authenticated;
grant select on public.shares to authenticated;
grant select on public.comments to anon, authenticated;
grant insert (photo_id, body) on public.comments to authenticated;
grant delete on public.comments to authenticated;
grant all on public.likes, public.shares, public.comments, public.comment_reports to service_role;

create policy "see your likes" on public.likes for select to authenticated using (user_id = (select auth.uid()));
create policy "like other people's photos" on public.likes for insert to authenticated with check (user_id = (select auth.uid()) and exists (select 1 from public.photos f where f.id = photo_id and f.status = 'kept' and f.user_id <> (select auth.uid())));
create policy "take back a like" on public.likes for delete to authenticated using (user_id = (select auth.uid()));
create policy "see your shares" on public.shares for select to authenticated using (user_id = (select auth.uid()));
create policy "share a kept photo" on public.shares for insert to authenticated with check (user_id = (select auth.uid()) and exists (select 1 from public.photos f where f.id = photo_id and f.status = 'kept'));
create policy "comments are public" on public.comments for select to anon, authenticated using (not hidden and exists (select 1 from public.photos f where f.id = photo_id and f.status = 'kept'));
create policy "comment on a kept photo" on public.comments for insert to authenticated with check (user_id = (select auth.uid()) and exists (select 1 from public.photos f where f.id = photo_id and f.status = 'kept'));
create policy "delete your comment or one on your photo" on public.comments for delete to authenticated using (user_id = (select auth.uid()) or exists (select 1 from public.photos f where f.id = photo_id and f.user_id = (select auth.uid())));

-- Keeps the like and comment counts on each photo, and stops anyone flooding. A hidden comment does not count.
create function public.count_talk() returns trigger language plpgsql security definer set search_path = '' as $$
declare p uuid := coalesce(new.photo_id, old.photo_id); step int := -1; cap int := 300; n int;
begin
  if tg_op = 'INSERT' then
    step := 1; if tg_table_name = 'comments' then cap := 40; end if;
    select count(*) into n from public.attempts where kind = tg_table_name and who = new.user_id::text and at > now() - interval '1 day';
    if n >= cap then raise exception 'daily limit' using errcode = 'P0001', hint = 'person'; end if;
    insert into public.attempts (kind, who) values (tg_table_name, new.user_id::text);
  end if;
  if tg_table_name = 'likes' then update public.photos set likes = greatest(0, likes + step) where id = p;
  elsif tg_op = 'INSERT' or not old.hidden then update public.photos set talk = greatest(0, talk + step) where id = p; end if;
  return null;
end $$;
create trigger count_likes after insert or delete on public.likes for each row execute function public.count_talk();
create trigger count_comments after insert or delete on public.comments for each row execute function public.count_talk();

-- Three different people reporting a comment hides it.
create function public.report_comment(c uuid) returns void language plpgsql security definer set search_path = '' as $$
declare p uuid;
begin
  if not exists (select 1 from public.comments where id = c and user_id <> (select auth.uid())) then return; end if;
  insert into public.comment_reports (comment_id, user_id) values (c, (select auth.uid())) on conflict do nothing;
  if (select count(*) from public.comment_reports where comment_id = c) >= 3 then
    update public.comments set hidden = true where id = c and not hidden returning photo_id into p;
    if p is not null then update public.photos set talk = greatest(0, talk - 1) where id = p; end if;
  end if;
end $$;

-- A photo on the wall is worth 50, a like you receive 5, a comment 3, a share 2, a like you give 1.
-- Only comments on other people's photos count, once per photo, and giving has a daily ceiling so nobody can farm it.
create function public.person_points(u uuid) returns table (photos int, liked int, comments int, shares int, likes int, points int) language sql stable security definer set search_path = '' as $$
  with a as (select
    (select count(*) from public.photos f where f.user_id = u and f.status = 'kept')::int p,
    (select count(*) from public.likes l join public.photos f on f.id = l.photo_id where f.user_id = u and f.status = 'kept')::int g,
    (select coalesce(sum(least(x.n, 5)), 0) from (select count(*) n from (select c.photo_id, min(c.created_at)::date d from public.comments c join public.photos f on f.id = c.photo_id where c.user_id = u and not c.hidden and f.user_id <> u group by c.photo_id) y group by y.d) x)::int c,
    (select coalesce(sum(least(x.n, 5)), 0) from (select count(*) n from public.shares s where s.user_id = u group by s.at::date) x)::int s,
    (select coalesce(sum(least(x.n, 10)), 0) from (select count(*) n from public.likes l where l.user_id = u group by l.at::date) x)::int l)
  select a.p, a.g, a.c, a.s, a.l, a.p * 50 + a.g * 5 + a.c * 3 + a.s * 2 + a.l from a;
$$;
revoke execute on function public.count_talk(), public.report_comment(uuid), public.person_points(uuid) from public, anon, authenticated;
grant execute on function public.report_comment(uuid) to authenticated;
grant execute on function public.person_points(uuid) to anon, authenticated;

-- ============ Fingerprints, so the same picture cannot go up twice ============
alter table public.photos
  add column sha256 text check (sha256 ~ '^[0-9a-f]{64}$'),
  add column dhash bit(64),
  add constraint photos_score check (score between 0 and 10),
  add constraint photos_reason check (char_length(reason) <= 240);
create unique index photos_sha on public.photos (sha256) where status in ('kept','hidden');
create index photos_kept_theme on public.photos (theme, created_at desc) where status = 'kept';
create index photos_kept_country on public.photos (country, created_at desc) where status = 'kept';

-- The same file, or one that still looks the same after resizing or saving again (at most 5 of 64 bits differ).
create function public.seen_before(p_self uuid, p_sha text, p_dhash text) returns uuid language sql stable security definer set search_path = '' as $$
  select f.id from public.photos f where f.id <> p_self and f.status in ('kept','hidden')
    and (f.sha256 = p_sha or case when p_dhash ~ '^[01]{64}$' and f.dhash is not null then bit_count(f.dhash # p_dhash::bit(64)) <= 5 else false end) limit 1;
$$;

-- ============ Housekeeping ============
-- Every night: forget old rate-limit rows, and recount likes and comments from the rows themselves in case a count ever drifted.
create function public.tidy() returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.attempts where at < now() - interval '2 days';
  update public.photos f set likes = n.likes, talk = n.talk
    from (select p.id, (select count(*) from public.likes l where l.photo_id = p.id)::int likes,
                 (select count(*) from public.comments c where c.photo_id = p.id and not c.hidden)::int talk from public.photos p) n
    where n.id = f.id and (f.likes, f.talk) is distinct from (n.likes, n.talk);
end $$;
-- What the wall holds, for the line at the top of the photos page.
create function public.wall_stats() returns table (photos int, countries int, people int) language sql stable security definer set search_path = '' as $$
  select count(*)::int, count(distinct f.country)::int, count(distinct f.user_id)::int from public.photos f where f.status = 'kept';
$$;
revoke execute on function public.seen_before(uuid, text, text), public.tidy(), public.wall_stats() from public, anon, authenticated;
grant execute on function public.wall_stats() to anon, authenticated;
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('tidy', '17 3 * * *', 'select public.tidy()');

-- ---------------------------------------------------------------------------------------------
-- The guide: what it was asked, what it answered, and the tour operators it can point people to.
-- ---------------------------------------------------------------------------------------------

-- Tour operators who asked to be listed. Only the ones the site owner has checked are shown.
-- To accept one: update public.operators set status = 'verified' where slug = '...';
create table public.operators (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{2,39}$'),
  name text not null check (char_length(btrim(name)) between 2 and 80),
  about text not null check (char_length(btrim(about)) between 20 and 3000),
  town text check (char_length(town) <= 80),
  country text not null check (char_length(btrim(country)) between 2 and 60),
  langs text check (char_length(langs) <= 120),
  site text check (site ~* '^https://[^[:space:]]{3,200}$'),
  email text not null check (email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' and char_length(email) <= 120),
  wa text check (wa ~ '^[0-9]{7,15}$'),            -- WhatsApp number, digits only, with country code
  tg text check (tg ~ '^[A-Za-z0-9_]{5,32}$'),     -- Telegram name
  status text not null default 'pending' check (status in ('pending','verified','hidden')),
  created_at timestamptz not null default now()
);
create index operators_country on public.operators (country) where status = 'verified';

-- Every question put to the guide and what it answered. Only the site's own server can write here,
-- which is what makes the public numbers worth believing.
create table public.guide_turns (
  id uuid primary key default gen_random_uuid(),
  sid uuid not null,                                -- one conversation
  who uuid,                                         -- a random number kept in the visitor's browser
  at timestamptz not null default now(),
  mode text not null check (mode in ('plan','here','ask')),
  lang text check (lang ~ '^[a-zA-Z-]{2,12}$'),
  land text check (land ~ '^[A-Z]{2}$'),            -- country the connection came from; no address is kept
  op uuid references public.operators on delete set null,
  voice boolean not null default false,
  q text check (char_length(q) <= 600),
  a text check (char_length(a) <= 3000),
  via text check (via in ('anthropic','gateway','rules')),
  tools text[] not null default '{}',
  places int not null default 0,
  ms_first int,
  ms int,
  ok boolean,
  err text check (char_length(err) <= 300)
);
create index guide_turns_at on public.guide_turns (at desc);
create index guide_turns_sid on public.guide_turns (sid);
create index guide_turns_op on public.guide_turns (op) where op is not null;

-- When the guide showed an operator to a traveller, and when the traveller started an enquiry to them.
create table public.op_events (
  id bigint generated always as identity primary key,
  op uuid not null references public.operators on delete cascade,
  kind text not null check (kind in ('shown','enquiry')),
  sid uuid,
  at timestamptz not null default now()
);
create index op_events_op on public.op_events (op, kind);

alter table public.operators enable row level security;
alter table public.guide_turns enable row level security;
alter table public.op_events enable row level security;
revoke all on public.operators, public.guide_turns, public.op_events from anon, authenticated;
grant select (id, slug, name, about, town, country, langs, site, email, wa, tg) on public.operators to anon, authenticated;
create policy "checked operators are public" on public.operators for select to anon, authenticated using (status = 'verified');
grant all on public.operators, public.guide_turns, public.op_events to service_role;

-- The live numbers anyone can read. Counts only, never what people said.
create function public.guide_stats() returns table (talks int, turns int, turns_week int, talks_week int, devices int, came_back int, langs int, lands int, by_ai int, by_voice int, first_ms int, operators int, enquiries int)
language sql stable security definer set search_path = '' as $$
  select count(distinct t.sid)::int, count(*)::int,
    count(*) filter (where t.at > now() - interval '7 days')::int,
    count(distinct t.sid) filter (where t.at > now() - interval '7 days')::int,
    count(distinct t.who)::int,
    (select count(*) from (select 1 from public.guide_turns d where d.who is not null group by d.who having count(distinct d.at::date) > 1) r)::int,
    count(distinct t.lang)::int, count(distinct t.land)::int,
    count(*) filter (where t.via in ('anthropic','gateway'))::int,
    count(*) filter (where t.voice)::int,
    (percentile_cont(0.5) within group (order by t.ms_first) filter (where t.ok and t.ms_first is not null))::int,
    (select count(*) from public.operators o where o.status = 'verified')::int,
    (select count(*) from public.op_events e where e.kind = 'enquiry')::int
  from public.guide_turns t;
$$;
revoke execute on function public.guide_stats() from public, anon, authenticated;
grant execute on function public.guide_stats() to anon, authenticated;

-- Nightly: also forget the words of conversations after 30 days. The counts stay.
create or replace function public.tidy() returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.attempts where at < now() - interval '2 days';
  update public.guide_turns set q = null, a = null where at < now() - interval '30 days' and (q is not null or a is not null);
  update public.photos f set likes = n.likes, talk = n.talk
    from (select p.id, (select count(*) from public.likes l where l.photo_id = p.id)::int likes,
                 (select count(*) from public.comments c where c.photo_id = p.id and not c.hidden)::int talk from public.photos p) n
    where n.id = f.id and (f.likes, f.talk) is distinct from (n.likes, n.talk);
end $$;
revoke execute on function public.tidy() from public, anon, authenticated;

-- Every run of the researchers (desk) and of the browser agent (look): the question, the steps, the outcome, the cost and,
-- when the traveller says so, whether it was right. Only the server reads it. Nothing in it says who was travelling.
create table if not exists public.runs (
  id uuid primary key default gen_random_uuid(),
  at timestamptz not null default now(),
  kind text not null check (kind in ('desk', 'look')),
  sid uuid, model text, about jsonb, result jsonb, usage jsonb, usd numeric(8,4), ms integer,
  verdict text check (verdict in ('right', 'wrong'))
);
alter table public.runs enable row level security;
revoke all on public.runs from anon, authenticated;
create index if not exists runs_kind_at on public.runs (kind, at desc);

-- Requests from the answer pages: a traveller asks to be put in touch with local hosts. Only the server writes them and only the
-- site owner reads them. Everything is deleted after 90 days, or sooner when the traveller takes it back.
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  at timestamptz not null default now(),
  page text not null check (page ~ '^[a-z0-9-]{3,60}$'),
  name text not null check (char_length(name) between 2 and 80),
  email text not null check (char_length(email) <= 120 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  whenabout text check (char_length(whenabout) <= 80),
  people smallint check (people between 1 and 60),
  note text check (char_length(note) <= 600),
  agreed boolean not null check (agreed),
  status text not null default 'new' check (status in ('new', 'passed', 'answered', 'closed')),
  passed_to text[] not null default '{}', passed_at timestamptz
);
alter table public.leads enable row level security;
revoke all on public.leads from anon, authenticated;
grant all on public.leads, public.runs to service_role;
create index if not exists leads_at on public.leads (at desc);

create or replace function public.tidy() returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.attempts where at < now() - interval '2 days';
  delete from public.leads where at < now() - interval '90 days';
  update public.guide_turns set q = null, a = null where at < now() - interval '30 days' and (q is not null or a is not null);
  update public.photos f set likes = n.likes, talk = n.talk
    from (select p.id, (select count(*) from public.likes l where l.photo_id = p.id)::int likes,
                 (select count(*) from public.comments c where c.photo_id = p.id and not c.hidden)::int talk from public.photos p) n
    where n.id = f.id and (f.likes, f.talk) is distinct from (n.likes, n.talk);
end $$;
revoke execute on function public.tidy() from public, anon, authenticated;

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
