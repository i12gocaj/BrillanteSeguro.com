-- Tighten storage reads so knowing an object path is not enough to access private media.

UPDATE storage.buckets
SET public = false
WHERE id IN (
  'seguridad-fotos',
  'incidentes-fotos',
  'via-fotos',
  'timos-fotos',
  'mercado-fotos',
  'mascotas-fotos'
);

CREATE OR REPLACE FUNCTION public.can_read_seguridad_storage_object(object_bucket text, object_name text)
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT
    object_bucket IN ('seguridad-fotos', 'incidentes-fotos')
    AND (
      public.es_staff()
      OR (storage.foldername(object_name))[1] = auth.uid()::text
      OR EXISTS (
        SELECT 1
        FROM public.incidentes incidente
        WHERE public.normalize_storage_reference(incidente.url_foto, 'seguridad-fotos')
            = public.normalize_storage_reference(object_name, 'seguridad-fotos')
          AND (
            incidente.estado_validacion = 'validado'
            OR incidente.usuario_id = auth.uid()
            OR public.es_staff()
          )
      )
    );
$$;

CREATE OR REPLACE FUNCTION public.can_read_via_storage_object(object_name text)
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT
    (storage.foldername(object_name))[1] = auth.uid()::text
    OR public.es_staff()
    OR EXISTS (
      SELECT 1
      FROM public.incidencias_publicas incidencia
      WHERE public.normalize_storage_reference(incidencia.url_foto, 'via-fotos')
          = public.normalize_storage_reference(object_name, 'via-fotos')
        AND (
          incidencia.estado_validacion = 'validado'
          OR incidencia.usuario_id = auth.uid()
          OR public.es_staff()
        )
    );
$$;

CREATE OR REPLACE FUNCTION public.can_read_timos_storage_object(object_name text)
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT
    (storage.foldername(object_name))[1] = auth.uid()::text
    OR public.es_staff()
    OR EXISTS (
      SELECT 1
      FROM public.timos timo
      WHERE public.normalize_storage_reference(timo.url_foto, 'timos-fotos')
          = public.normalize_storage_reference(object_name, 'timos-fotos')
        AND (
          timo.estado_validacion = 'validado'
          OR timo.usuario_id = auth.uid()
          OR public.es_staff()
        )
    );
$$;

CREATE OR REPLACE FUNCTION public.can_read_mercado_storage_object(object_name text)
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT
    (storage.foldername(object_name))[1] = auth.uid()::text
    OR public.es_staff()
    OR EXISTS (
      SELECT 1
      FROM public.fotos_anuncios foto
      JOIN public.anuncios_mercado anuncio
        ON anuncio.id = foto.anuncio_id
      WHERE public.normalize_storage_reference(foto.url_foto, 'mercado-fotos')
          = public.normalize_storage_reference(object_name, 'mercado-fotos')
        AND (
          anuncio.activo = TRUE
          OR anuncio.usuario_id = auth.uid()
          OR public.es_staff()
        )
    );
$$;

CREATE OR REPLACE FUNCTION public.can_read_mascotas_storage_object(object_name text)
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT
    (storage.foldername(object_name))[1] = auth.uid()::text
    OR public.es_staff()
    OR EXISTS (
      SELECT 1
      FROM public.animales_perdidos animal
      WHERE public.normalize_storage_reference(animal.url_foto, 'mascotas-fotos')
          = public.normalize_storage_reference(object_name, 'mascotas-fotos')
        AND (
          animal.encontrado = FALSE
          OR animal.usuario_id = auth.uid()
          OR public.es_staff()
        )
    );
$$;

DROP POLICY IF EXISTS "seguridad_fotos_select_authenticated" ON storage.objects;
DROP POLICY IF EXISTS "seguridad_fotos_update_owner_or_staff" ON storage.objects;
DROP POLICY IF EXISTS "seguridad_fotos_delete_owner_or_staff" ON storage.objects;
DROP POLICY IF EXISTS "via_fotos_select_authenticated" ON storage.objects;
DROP POLICY IF EXISTS "timos_fotos_select_authenticated" ON storage.objects;
DROP POLICY IF EXISTS "mercado_fotos_select_authenticated" ON storage.objects;
DROP POLICY IF EXISTS "mascotas_fotos_select_authenticated" ON storage.objects;

CREATE POLICY "seguridad_fotos_select_owner_staff_or_visible" ON storage.objects
  FOR SELECT TO authenticated
  USING (public.can_read_seguridad_storage_object(bucket_id, name));

CREATE POLICY "seguridad_fotos_update_owner_or_staff" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id IN ('seguridad-fotos', 'incidentes-fotos')
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.es_staff()
    )
  )
  WITH CHECK (
    bucket_id IN ('seguridad-fotos', 'incidentes-fotos')
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.es_staff()
    )
  );

CREATE POLICY "seguridad_fotos_delete_owner_or_staff" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id IN ('seguridad-fotos', 'incidentes-fotos')
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.es_staff()
    )
  );

CREATE POLICY "via_fotos_select_owner_staff_or_visible" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'via-fotos'
    AND public.can_read_via_storage_object(name)
  );

CREATE POLICY "timos_fotos_select_owner_staff_or_visible" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'timos-fotos'
    AND public.can_read_timos_storage_object(name)
  );

CREATE POLICY "mercado_fotos_select_owner_staff_or_visible" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'mercado-fotos'
    AND public.can_read_mercado_storage_object(name)
  );

CREATE POLICY "mascotas_fotos_select_owner_staff_or_visible" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'mascotas-fotos'
    AND public.can_read_mascotas_storage_object(name)
  );
