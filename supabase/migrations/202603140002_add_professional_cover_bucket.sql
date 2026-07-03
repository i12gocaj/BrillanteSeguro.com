ALTER TABLE public.contactos_profesionales
  ADD COLUMN IF NOT EXISTS url_foto_portada text;

INSERT INTO storage.buckets (id, name, public)
VALUES ('profesionales-fotos', 'profesionales-fotos', false)
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public;

UPDATE storage.buckets
SET public = false
WHERE id = 'profesionales-fotos';

CREATE OR REPLACE FUNCTION public.can_read_profesionales_storage_object(object_name text)
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT
    (storage.foldername(object_name))[1] = auth.uid()::text
    OR public.es_staff()
    OR EXISTS (
      SELECT 1
      FROM public.contactos_profesionales contacto
      WHERE public.normalize_storage_reference(contacto.url_foto_portada, 'profesionales-fotos')
          = public.normalize_storage_reference(object_name, 'profesionales-fotos')
        AND (
          contacto.activo = TRUE
          OR contacto.usuario_id = auth.uid()
          OR public.es_staff()
        )
    );
$$;

DROP POLICY IF EXISTS "profesionales_fotos_select_authenticated" ON storage.objects;
DROP POLICY IF EXISTS "profesionales_fotos_select_owner_staff_or_visible" ON storage.objects;
DROP POLICY IF EXISTS "profesionales_fotos_insert_authenticated" ON storage.objects;
DROP POLICY IF EXISTS "profesionales_fotos_update_owner_or_staff" ON storage.objects;
DROP POLICY IF EXISTS "profesionales_fotos_delete_owner_or_staff" ON storage.objects;

CREATE POLICY "profesionales_fotos_select_owner_staff_or_visible" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'profesionales-fotos'
    AND public.can_read_profesionales_storage_object(name)
  );

CREATE POLICY "profesionales_fotos_insert_authenticated" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'profesionales-fotos'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.es_staff()
    )
  );

CREATE POLICY "profesionales_fotos_update_owner_or_staff" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'profesionales-fotos'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.es_staff()
    )
  )
  WITH CHECK (
    bucket_id = 'profesionales-fotos'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.es_staff()
    )
  );

CREATE POLICY "profesionales_fotos_delete_owner_or_staff" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'profesionales-fotos'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.es_staff()
    )
  );
