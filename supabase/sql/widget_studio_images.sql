begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('widget-studio-images', 'widget-studio-images', false, 5242880, array['image/jpeg', 'image/png']);

create policy "Widget Studio owners upload images"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'widget-studio-images'
  and storage.allow_only_operation('storage.object.upload')
  and (storage.foldername(name))[1] = (select auth.uid()::text)
  and cardinality(storage.foldername(name)) = 2
  and pg_input_is_valid((storage.foldername(name))[2], 'uuid')
  and storage.extension(name) in ('jpg', 'png')
);

create policy "Widget Studio owners download draft images"
on storage.objects for select to authenticated
using (
  bucket_id = 'widget-studio-images'
  and storage.allow_only_operation('storage.object.get_authenticated')
  and owner_id = (select auth.uid()::text)
);

create policy "Widget Studio visitors download published images"
on storage.objects for select to anon, authenticated
using (
  bucket_id = 'widget-studio-images'
  and storage.allow_only_operation('storage.object.get_authenticated')
  and exists (
    select 1
    from public.widget_studio_published as page
    where page.id = case
      when pg_input_is_valid((storage.foldername(storage.objects.name))[2], 'uuid')
      then ((storage.foldername(storage.objects.name))[2])::uuid
    end
    and page.owner_id::text = (storage.foldername(storage.objects.name))[1]
    and page.content @> jsonb_build_object(
      'widgets', jsonb_build_array(jsonb_build_object(
        'type', 'text', 'images', jsonb_build_array(jsonb_build_object('path', storage.objects.name))
      ))
    )
  )
);

commit;
