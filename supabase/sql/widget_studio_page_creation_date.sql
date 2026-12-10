begin;

alter table public.widget_studio_pages add column if not exists created_at timestamptz;

alter table public.widget_studio_pages alter column created_at set default now();

commit;
