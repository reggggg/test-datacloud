begin;

create table public.psychographic_segments (
  name text primary key
);

create table public.psychographic_categories (
  name text primary key
);

alter table public.psychographic_segments enable row level security;
alter table public.psychographic_categories enable row level security;

insert into public.psychographic_segments (name)
select distinct segment_name from public.psychographic_breakdown;

insert into public.psychographic_categories (name)
select distinct coalesce(category, 'Uncategorized') from public.psychographic_breakdown;

update public.psychographic_breakdown
set category = 'Uncategorized'
where category is null;

alter table public.psychographic_breakdown
  alter column category set not null,
  add constraint psychographic_breakdown_segment_fkey
    foreign key (segment_name) references public.psychographic_segments (name) on update cascade,
  add constraint psychographic_breakdown_category_fkey
    foreign key (category) references public.psychographic_categories (name) on update cascade;

create index psychographic_breakdown_category_idx on public.psychographic_breakdown (category);

commit;
