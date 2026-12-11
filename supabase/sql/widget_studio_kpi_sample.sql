begin;

create table public.widget_studio_kpi_sample (
  id bigint generated always as identity primary key,
  period_start date not null unique,
  visitors integer not null check (visitors >= 0),
  signups integer not null check (signups >= 0)
);

alter table public.widget_studio_kpi_sample enable row level security;
revoke all on table public.widget_studio_kpi_sample from public, anon, authenticated;
grant select on table public.widget_studio_kpi_sample to authenticated;

create policy "Signed-in users can read KPI sample"
  on public.widget_studio_kpi_sample
  for select to authenticated
  using (true);

commit;
