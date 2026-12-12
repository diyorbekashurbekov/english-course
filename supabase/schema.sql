-- Ағылшын курсының дерекқоры. Жоба: english-kursy (dxcheuxwcfxzsbllajmp).
-- RLS: «кім нені көре алады» деген ереже. Ол дерекқордың өзінде тұрады, сайтты айналып өтсе де жұмыс істейді.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- ---------- Мұғалім ----------
-- Бұл кестеге сайттан ешкім жете алмайды (ешқандай рұқсат ережесі жоқ). Ең көбі екі адам.
create table public.admins (email text primary key check (email = lower(trim(email))));
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;

create function private.two_admins() returns trigger language plpgsql set search_path = '' as $$
begin
  lock table public.admins in share row exclusive mode;
  if (select count(*) from public.admins) >= 2 then raise exception 'Мұғалім екеуден көп бола алмайды'; end if;
  return new;
end $$;
create trigger two_admins before insert on public.admins for each row execute function private.two_admins();

-- Кірген адамның расталған поштасы: Google, Apple немесе поштаға келген код арқылы
create function private.my_email() returns text language sql stable security definer set search_path = '' as $$
  select lower(u.email) from auth.users u
  where u.id = auth.uid() and u.email_confirmed_at is not null
    and coalesce(u.raw_app_meta_data -> 'providers', '[]'::jsonb) ?| array['google', 'apple', 'email']
$$;
create function private.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins a where a.email = private.my_email())
$$;
create function public.am_admin() returns boolean language sql stable security definer set search_path = '' as $$ select private.is_admin() $$;

-- ---------- Курс кімге ашық ----------
-- Оқушы сайтқа әлі кірмесе де, поштасын алдын ала қосуға болады
create table public.course_access (
  email text primary key check (email = lower(trim(email)) and email like '%_@_%' and length(email) < 255),
  opened_at timestamptz not null default now()
);
alter table public.course_access enable row level security;
create policy "teacher manages access" on public.course_access for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

create function public.has_access() returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_admin() or exists (select 1 from public.course_access c where c.email = private.my_email())
$$;

-- ---------- Сайтқа кірген оқушылар (өзі жазылады) ----------
create table public.students (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null, name text, first_seen timestamptz not null default now()
);
alter table public.students enable row level security;
create policy "teacher sees students" on public.students for select to authenticated using ((select private.is_admin()));

-- Пошта расталғанда ғана тізімге түседі: біреудің поштасын жай жазып кеткен адам көрінбейді
create function private.add_student() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email_confirmed_at is not null and new.email is not null then
    insert into public.students (id, email, name)
    values (new.id, lower(new.email), left(new.raw_user_meta_data ->> 'full_name', 120))
    on conflict (id) do update set email = excluded.email, name = coalesce(excluded.name, public.students.name);
  end if;
  return new;
end $$;
create trigger add_student after insert or update of email, email_confirmed_at, raw_user_meta_data on auth.users
  for each row execute function private.add_student();

-- ---------- Курстың мазмұны ----------
create table public.site (
  id int primary key default 1 check (id = 1),
  name text not null default 'Ағылшын тілі курсы', word text not null default 'HELLO',
  lead text not null default 'Видеосабақтар модульге бөлінген. Біреуін таңда да, көре бер.',
  teacher text not null default '', phone text not null default ''
);
create table public.modules (
  id uuid primary key default gen_random_uuid(), position int not null, title text not null default '', text text not null default ''
);
create table public.lessons (
  id uuid primary key default gen_random_uuid(), module_id uuid not null references public.modules (id) on delete cascade,
  position int not null, title text not null default '', seconds int not null default 0 check (seconds >= 0),
  video boolean not null default false, free boolean not null default false, poster text
);
create index lessons_module on public.lessons (module_id, position);
-- Видеоның Bunny-дегі нөмірі: оқушыға көрінбейді
create table public.videos (
  lesson_id uuid primary key references public.lessons (id) on delete cascade, guid uuid not null, uploaded_at timestamptz not null default now()
);

alter table public.site enable row level security;
alter table public.modules enable row level security;
alter table public.lessons enable row level security;
alter table public.videos enable row level security;

create policy "everyone reads site" on public.site for select to anon, authenticated using (true);
create policy "everyone reads modules" on public.modules for select to anon, authenticated using (true);
create policy "everyone reads lessons" on public.lessons for select to anon, authenticated using (true);
create policy "teacher edits site" on public.site for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "teacher adds modules" on public.modules for insert to authenticated with check ((select private.is_admin()));
create policy "teacher edits modules" on public.modules for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "teacher deletes modules" on public.modules for delete to authenticated using ((select private.is_admin()));
create policy "teacher adds lessons" on public.lessons for insert to authenticated with check ((select private.is_admin()));
create policy "teacher edits lessons" on public.lessons for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "teacher deletes lessons" on public.lessons for delete to authenticated using ((select private.is_admin()));
create policy "teacher manages videos" on public.videos for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

-- Сабақтың видеосын көруге бола ма: мұғалім, курсы ашық оқушы, ал тегін сабақты кірген кез келген оқушы
create function public.can_watch(lesson uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select public.has_access() or (private.my_email() is not null and exists (select 1 from public.lessons l where l.id = lesson and l.free))
$$;

-- ---------- Рұқсаттар ----------
revoke all on public.course_access, public.students, public.videos, public.site, public.modules, public.lessons from anon, authenticated;
grant select on public.site, public.modules, public.lessons to anon, authenticated;
grant update on public.site to authenticated;
grant insert, update, delete on public.modules, public.lessons to authenticated;
grant select, insert, update, delete on public.course_access, public.videos to authenticated;
grant select on public.students to authenticated;
grant all on public.admins, public.course_access, public.students, public.site, public.modules, public.lessons, public.videos to service_role;
revoke execute on all functions in schema private from public, anon;
grant execute on function private.is_admin(), private.my_email() to authenticated;
revoke execute on function public.am_admin(), public.has_access(), public.can_watch(uuid) from public, anon;
grant execute on function public.am_admin(), public.has_access(), public.can_watch(uuid) to authenticated;

-- ---------- Видеоның алдыңғы суреттері (ашық қойма, тек мұғалім жазады) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('posters', 'posters', true, 2097152, array['image/jpeg']);
create policy "teacher reads posters" on storage.objects for select to authenticated using (bucket_id = 'posters' and (select private.is_admin()));
create policy "teacher adds posters" on storage.objects for insert to authenticated with check (bucket_id = 'posters' and (select private.is_admin()));
create policy "teacher deletes posters" on storage.objects for delete to authenticated using (bucket_id = 'posters' and (select private.is_admin()));

-- ---------- Бастапқы мазмұн ----------
insert into public.site default values;
insert into public.modules (position, title) select i, i || '-модуль' from generate_series(1, 6) i;
