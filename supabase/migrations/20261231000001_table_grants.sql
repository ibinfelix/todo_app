-- Table privileges for the client roles. RLS policies only filter rows a role may already touch;
-- newer hosted Supabase projects no longer grant table access to anon/authenticated by default,
-- while the local stack does. Revoke everything first so both behave the same, then grant
-- exactly what the policies in 20261230000001_init.sql allow. anon gets no table access.
revoke all on public.profiles, public.categories, public.items, public.shares from anon, authenticated;

grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.categories to authenticated;
grant select, insert, update, delete on public.items to authenticated;
grant select, insert, delete on public.shares to authenticated;
