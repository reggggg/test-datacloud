begin;

-- The SDK's object endpoint can use the authenticated info operation.
alter policy "Widget Studio owners download draft images" on storage.objects
using (
  bucket_id = 'widget-studio-images'
  and storage.allow_any_operation(array['object.get_authenticated', 'object.get_authenticated_info'])
  and owner_id = (select auth.uid()::text)
);

alter policy "Widget Studio visitors download published images" on storage.objects
using (
  bucket_id = 'widget-studio-images'
  and storage.allow_any_operation(array['object.get_authenticated', 'object.get_authenticated_info'])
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
