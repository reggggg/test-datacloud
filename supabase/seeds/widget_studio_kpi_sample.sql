insert into public.widget_studio_kpi_sample (period_start, visitors, signups)
values
  ('2026-06-01', 1200, 72),
  ('2026-07-01', 1450, 91),
  ('2026-08-01', 1390, 84),
  ('2026-09-01', 1720, 113),
  ('2026-10-01', 1840, 125),
  ('2026-11-01', 2150, 151)
on conflict (period_start) do nothing;
