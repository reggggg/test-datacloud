begin;

alter table public.psychographic_segments add column id bigint generated always as identity;
alter table public.psychographic_categories add column id bigint generated always as identity;

alter table public.psychographic_breakdown
  add column segment_id bigint,
  add column category_id bigint;

update public.psychographic_breakdown as breakdown
set segment_id = segments.id
from public.psychographic_segments as segments
where breakdown.segment_name = segments.name;

update public.psychographic_breakdown as breakdown
set category_id = categories.id
from public.psychographic_categories as categories
where breakdown.category = categories.name;

alter table public.psychographic_breakdown
  drop constraint psychographic_breakdown_segment_fkey,
  drop constraint psychographic_breakdown_category_fkey,
  drop constraint psychographic_breakdown_segment_date_trait_key;

alter table public.psychographic_segments
  drop constraint psychographic_segments_pkey,
  add primary key (id),
  add unique (name);

alter table public.psychographic_categories
  drop constraint psychographic_categories_pkey,
  add primary key (id),
  add unique (name);

alter table public.psychographic_breakdown
  alter column segment_id set not null,
  alter column category_id set not null,
  add primary key (segment_id, snapshot_date, trait_name),
  add constraint psychographic_breakdown_segment_fkey
    foreign key (segment_id) references public.psychographic_segments (id),
  add constraint psychographic_breakdown_category_fkey
    foreign key (category_id) references public.psychographic_categories (id),
  drop column segment_name,
  drop column category;

create index psychographic_breakdown_category_id_idx on public.psychographic_breakdown (category_id);

grant select on public.psychographic_segments, public.psychographic_categories to authenticated;

create policy "Read segments used by visible measurements"
  on public.psychographic_segments for select to authenticated
  using (exists (
    select 1 from public.psychographic_breakdown
    where psychographic_breakdown.segment_id = psychographic_segments.id
  ));

create policy "Read categories used by visible measurements"
  on public.psychographic_categories for select to authenticated
  using (exists (
    select 1 from public.psychographic_breakdown
    where psychographic_breakdown.category_id = psychographic_categories.id
  ));

commit;
