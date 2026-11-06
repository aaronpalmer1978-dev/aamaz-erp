-- Milestone 1.8: account-wide contact profiles; memberships remain tenant-scoped.
create table if not exists public.aamaz_user_profiles (
    user_id uuid primary key references auth.users(id) on delete cascade,
    email text not null default '',
    first_name text not null default '' check (char_length(first_name) <= 100),
    last_name text not null default '' check (char_length(last_name) <= 100),
    display_name text not null default '' check (char_length(display_name) <= 150),
    phone text not null default '' check (char_length(phone) <= 40),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create or replace function public.aamaz_sync_auth_profile()
returns trigger language plpgsql security definer
set search_path = '' as $$
begin
    insert into public.aamaz_user_profiles(user_id,email)
    values (new.id, coalesce(new.email,''))
    on conflict (user_id) do update set email = excluded.email;
    return new;
end;
$$;

-- Trigger runs when users are created or their login email changes.
drop trigger if exists aamaz_auth_profile_sync on auth.users;
create trigger aamaz_auth_profile_sync
    after insert or update of email on auth.users
    for each row execute function public.aamaz_sync_auth_profile();

insert into public.aamaz_user_profiles(user_id,email)
select id, coalesce(email,'') from auth.users
on conflict (user_id) do update set email = excluded.email;

create or replace function public.aamaz_profile_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
    if current_user <> 'postgres' and (new.user_id is distinct from old.user_id or new.email is distinct from old.email) then
        raise exception 'Profile identity and email are managed by authentication';
    end if;
    new.updated_at = now();
    return new;
end;
$$;

drop trigger if exists aamaz_profile_guard on public.aamaz_user_profiles;
create trigger aamaz_profile_guard before update on public.aamaz_user_profiles
for each row execute function public.aamaz_profile_guard();

alter table public.aamaz_user_profiles enable row level security;
revoke all on public.aamaz_user_profiles from anon;
grant select, update(first_name,last_name,display_name,phone) on public.aamaz_user_profiles to authenticated;

drop policy if exists aamaz_profile_self_read on public.aamaz_user_profiles;
create policy aamaz_profile_self_read on public.aamaz_user_profiles
for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists aamaz_profile_self_update on public.aamaz_user_profiles;
create policy aamaz_profile_self_update on public.aamaz_user_profiles
for update to authenticated using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));
