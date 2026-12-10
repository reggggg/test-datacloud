begin;

create policy "Widget Studio owners list images"
on storage.objects for select to authenticated
using (
  bucket_id = 'widget-studio-images'
  and owner_id = (select auth.uid()::text)
  and storage.allow_any_operation(array['object.list', 'object.delete_many'])
);

create policy "Widget Studio owners delete unused images"
on storage.objects for delete to authenticated
using (
  bucket_id = 'widget-studio-images'
  and owner_id = (select auth.uid()::text)
  and storage.allow_only_operation('object.delete_many')
  and not exists (
    select 1 from public.widget_studio_pages as page
    where page.owner_id = (select auth.uid())
      and jsonb_path_exists(page.content, '$.**.path ? (@ == $path)', jsonb_build_object('path', storage.objects.name))
  )
  and not exists (
    select 1 from public.widget_studio_published as page
    where page.owner_id = (select auth.uid())
      and jsonb_path_exists(page.content, '$.**.path ? (@ == $path)', jsonb_build_object('path', storage.objects.name))
  )
);

commit;
