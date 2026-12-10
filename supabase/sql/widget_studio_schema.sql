begin;

create table public.widget_studio_pages (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null default 'Untitled page',
  content jsonb not null default '{"widgets":[]}'::jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz not null default now()
);

create table public.widget_studio_published (
  id uuid primary key references public.widget_studio_pages(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  content jsonb not null,
  published_at timestamptz not null default now()
);

create index widget_studio_pages_owner_idx on public.widget_studio_pages(owner_id);
create index widget_studio_published_owner_idx on public.widget_studio_published(owner_id);

alter table public.widget_studio_pages enable row level security;
alter table public.widget_studio_published enable row level security;

grant select, insert, update, delete on public.widget_studio_pages to authenticated;
grant select on public.widget_studio_published to anon, authenticated;
grant insert, update, delete on public.widget_studio_published to authenticated;

create policy "Owners read drafts" on public.widget_studio_pages for select to authenticated using ((select auth.uid()) = owner_id);
create policy "Owners create drafts" on public.widget_studio_pages for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "Owners update drafts" on public.widget_studio_pages for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy "Owners delete drafts" on public.widget_studio_pages for delete to authenticated using ((select auth.uid()) = owner_id);

create policy "Published pages are public" on public.widget_studio_published for select to anon, authenticated using (true);
create policy "Owners publish pages" on public.widget_studio_published for insert to authenticated with check (
  (select auth.uid()) = owner_id and exists (select 1 from public.widget_studio_pages where id = widget_studio_published.id and owner_id = (select auth.uid()))
);
create policy "Owners update published pages" on public.widget_studio_published for update to authenticated using ((select auth.uid()) = owner_id) with check (
  (select auth.uid()) = owner_id and exists (select 1 from public.widget_studio_pages where id = widget_studio_published.id and owner_id = (select auth.uid()))
);
create policy "Owners unpublish pages" on public.widget_studio_published for delete to authenticated using ((select auth.uid()) = owner_id);

create function public.widget_studio_source_columns()
returns table (table_name text, column_name text, data_type text)
language sql stable security invoker set search_path = ''
as $$
  select c.table_name::text, c.column_name::text, c.data_type::text
  from information_schema.columns c
  join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name
  where c.table_schema = 'public' and t.table_type = 'BASE TABLE'
    and c.table_name not in ('widget_studio_pages', 'widget_studio_published')
    and has_column_privilege(format('%I.%I', c.table_schema, c.table_name), c.column_name, 'select')
  order by c.table_name, c.ordinal_position;
$$;

revoke all on function public.widget_studio_source_columns() from public, anon;
grant execute on function public.widget_studio_source_columns() to authenticated;

commit;
