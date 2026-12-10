begin;

create table public.widget_studio_sample_metrics (
  id bigint generated always as identity primary key,
  month text not null unique,
  visitors integer not null check (visitors >= 0),
  audience jsonb not null
);

alter table public.widget_studio_sample_metrics enable row level security;
revoke all on public.widget_studio_sample_metrics from public, anon, authenticated;
grant select on public.widget_studio_sample_metrics to authenticated;
create policy "Signed-in users can read sample metrics"
  on public.widget_studio_sample_metrics for select to authenticated using (true);

insert into public.widget_studio_sample_metrics (month, visitors, audience) values
  ('Jan', 1200, '{"channel":"Search","visitors":1200}'),
  ('Feb', 1650, '{"channel":"Social","visitors":1650}'),
  ('Mar', 1480, '{"channel":"Email","visitors":1480}'),
  ('Apr', 2100, '{"channel":"Direct","visitors":2100}');

insert into public.widget_studio_pages (id, owner_id, title, content)
select '8f816c85-3d34-4c9a-85f6-24c05fae9b47'::uuid, u.id, 'Sample audience dashboard',
  jsonb_build_object('widgets', jsonb_build_array(
    jsonb_build_object(
      'id', 'sample-visitors', 'title', 'Monthly visitors', 'text', 'An example of a chart using table columns.',
      'ctaLabel', '', 'ctaUrl', '', 'type', 'bar',
      'source', jsonb_build_object('table', 'widget_studio_sample_metrics', 'jsonColumn', '', 'label', 'month', 'value', 'visitors'),
      'points', '[{"label":"Jan","value":1200},{"label":"Feb","value":1650},{"label":"Mar","value":1480},{"label":"Apr","value":2100}]'::jsonb,
      'x', 0, 'y', 0, 'w', 2, 'h', 2
    ),
    jsonb_build_object(
      'id', 'sample-audience', 'title', 'Audience channels', 'text', 'An example using fields from a JSON column.',
      'ctaLabel', '', 'ctaUrl', '', 'type', 'pie',
      'source', jsonb_build_object('table', 'widget_studio_sample_metrics', 'jsonColumn', 'audience', 'label', 'channel', 'value', 'visitors'),
      'points', '[{"label":"Search","value":1200},{"label":"Social","value":1650},{"label":"Email","value":1480},{"label":"Direct","value":2100}]'::jsonb,
      'x', 2, 'y', 0, 'w', 2, 'h', 2
    ),
    jsonb_build_object(
      'id', 'sample-welcome', 'title', 'Welcome to your canvas', 'text', 'Select a widget to edit its content. Drag cards to rearrange them and resize them from the corner.',
      'ctaLabel', '', 'ctaUrl', '', 'type', 'text',
      'source', jsonb_build_object('table', '', 'jsonColumn', '', 'label', '', 'value', ''),
      'points', '[]'::jsonb, 'x', 0, 'y', 2, 'w', 4, 'h', 2
    )
  ))
from auth.users as u
where (select count(*) from auth.users) = 1
on conflict (id) do nothing;

commit;
