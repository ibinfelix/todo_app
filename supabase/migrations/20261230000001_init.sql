-- Todo Matrix schema (SRS v1.1 §6). Every table has Row Level Security.
-- Items/categories keep RLS-relevant columns (owner, category) as real columns;
-- the full domain object lives in `doc` (validated client-side with zod).

-- ---------- profiles (usernames; AUTH-1, AUTH-2) ----------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_.-]{3,24}$'),
  locale text not null default 'en' check (locale in ('en', 'es')),
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

-- Any signed-in user can look up usernames (needed to invite by username, SHR-1).
create policy profiles_select on public.profiles for select to authenticated using (true);
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Profile row is created from the username passed in sign-up metadata.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, username)
  values (new.id, lower(new.raw_user_meta_data ->> 'username'));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- categories (CAT) ----------
create table public.categories (
  id uuid primary key,
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  doc jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.categories enable row level security;

-- ---------- items ----------
create table public.items (
  id uuid primary key,
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  category_id uuid references public.categories (id) on delete set null,
  doc jsonb not null,
  updated_at timestamptz not null default now()
);
create index items_owner_idx on public.items (owner_id);
create index items_category_idx on public.items (category_id);
alter table public.items enable row level security;

-- ---------- shares (SHR-1, SHR-2) ----------
create table public.shares (
  id uuid primary key default gen_random_uuid(),
  target_type text not null check (target_type in ('item', 'category')),
  target_id uuid not null,
  inviter_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  invitee_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (target_type, target_id, invitee_id),
  check (inviter_id <> invitee_id)
);
create index shares_invitee_idx on public.shares (invitee_id);
create index shares_target_idx on public.shares (target_type, target_id);
alter table public.shares enable row level security;

-- ---------- access helpers (security definer avoids RLS recursion) ----------
create function public.owns_target(t text, tid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case t
    when 'item' then exists (select 1 from public.items where id = tid and owner_id = auth.uid())
    when 'category' then exists (select 1 from public.categories where id = tid and owner_id = auth.uid())
    else false end;
$$;

create function public.can_access_category(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.categories c where c.id = cid and c.owner_id = auth.uid())
      or exists (select 1 from public.shares s
                 where s.target_type = 'category' and s.target_id = cid and s.invitee_id = auth.uid());
$$;


-- Shared with the current user directly (does not read the target row, so it also works
-- for a row being inserted, e.g. the SELECT check of INSERT ... ON CONFLICT).
create function public.is_shared_with_me(t text, tid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.shares s
                 where s.target_type = t and s.target_id = tid and s.invitee_id = auth.uid());
$$;

-- ---------- category policies: members read, only owner writes (SHR-3) ----------
create policy categories_select on public.categories for select to authenticated
  using (owner_id = auth.uid() or public.is_shared_with_me('category', id));
create policy categories_insert on public.categories for insert to authenticated
  with check (owner_id = auth.uid());
create policy categories_update on public.categories for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy categories_delete on public.categories for delete to authenticated
  using (owner_id = auth.uid());

-- ---------- item policies: members read + edit, only owner deletes (SHR-3, SHR-7) ----------
create policy items_select on public.items for select to authenticated
  using (
    owner_id = auth.uid()
    or public.is_shared_with_me('item', id)
    or (category_id is not null and public.can_access_category(category_id))
  );
create policy items_insert on public.items for insert to authenticated
  with check (
    owner_id = auth.uid()
    and (category_id is null or public.can_access_category(category_id))
  );
create policy items_update on public.items for update to authenticated
  using (
    owner_id = auth.uid()
    or public.is_shared_with_me('item', id)
    or (category_id is not null and public.can_access_category(category_id))
  )
  with check (category_id is null or public.can_access_category(category_id));
create policy items_delete on public.items for delete to authenticated
  using (owner_id = auth.uid());

-- Owner is immutable; only the owner may change the category of a shared item (SHR-3).
create function public.items_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.owner_id <> old.owner_id then
    raise exception 'owner_id is immutable' using errcode = '42501';
  end if;
  if new.category_id is distinct from old.category_id and auth.uid() <> old.owner_id then
    raise exception 'only the owner can change the category' using errcode = '42501';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger items_guard before update on public.items
  for each row execute function public.items_guard();

-- ---------- share policies: only the owner of the target invites/revokes ----------
create policy shares_select on public.shares for select to authenticated
  using (inviter_id = auth.uid() or invitee_id = auth.uid() or public.owns_target(target_type, target_id));
create policy shares_insert on public.shares for insert to authenticated
  with check (inviter_id = auth.uid() and public.owns_target(target_type, target_id));
create policy shares_delete on public.shares for delete to authenticated
  using (public.owns_target(target_type, target_id));

-- ---------- keep-alive ping target (free-tier pause mitigation, SRS §6) ----------
create function public.ping() returns text language sql stable as $$ select 'pong' $$;
grant execute on function public.ping() to anon, authenticated;

-- ---------- realtime for shared updates (SHR-4, SHR-6) ----------
alter publication supabase_realtime add table public.items, public.categories, public.shares;
