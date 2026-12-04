-- Miniaturas de portada: almacén privado, cada archivo dentro de la carpeta de su dueño.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portadas', 'portadas', false, 300000, array['image/jpeg'])
on conflict (id) do nothing;

create policy "portadas_ver" on storage.objects for select to authenticated
  using (bucket_id = 'portadas' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "portadas_subir" on storage.objects for insert to authenticated
  with check (bucket_id = 'portadas' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "portadas_borrar" on storage.objects for delete to authenticated
  using (bucket_id = 'portadas' and (storage.foldername(name))[1] = (select auth.uid())::text);
