-- Normalize stored image references, close public storage buckets, and enforce marketplace price rules.

CREATE OR REPLACE FUNCTION public.normalize_storage_reference(reference text, bucket text)
RETURNS text AS $$
DECLARE
  normalized text;
  pattern text;
BEGIN
  IF reference IS NULL OR btrim(reference) = '' THEN
    RETURN NULL;
  END IF;

  normalized := split_part(btrim(reference), '?', 1);

  FOREACH pattern IN ARRAY ARRAY[
    '/storage/v1/object/public/' || bucket || '/',
    '/storage/v1/object/sign/' || bucket || '/',
    '/storage/v1/object/authenticated/' || bucket || '/',
    '/storage/v1/object/' || bucket || '/'
  ]
  LOOP
    IF position(pattern IN normalized) > 0 THEN
      RETURN substring(normalized FROM position(pattern IN normalized) + char_length(pattern));
    END IF;
  END LOOP;

  RETURN ltrim(normalized, '/');
END;
$$ LANGUAGE plpgsql IMMUTABLE;

UPDATE public.incidentes
SET url_foto = public.normalize_storage_reference(url_foto, 'seguridad-fotos')
WHERE url_foto IS NOT NULL;

UPDATE public.incidencias_publicas
SET url_foto = public.normalize_storage_reference(url_foto, 'via-fotos')
WHERE url_foto IS NOT NULL;

UPDATE public.timos
SET url_foto = public.normalize_storage_reference(url_foto, 'timos-fotos')
WHERE url_foto IS NOT NULL;

UPDATE public.animales_perdidos
SET url_foto = public.normalize_storage_reference(url_foto, 'mascotas-fotos')
WHERE url_foto IS NOT NULL;

UPDATE public.fotos_anuncios
SET url_foto = public.normalize_storage_reference(url_foto, 'mercado-fotos')
WHERE url_foto IS NOT NULL;

ALTER TABLE public.anuncios_mercado
DROP CONSTRAINT IF EXISTS anuncios_mercado_precio_requerido_chk;

ALTER TABLE public.anuncios_mercado
ADD CONSTRAINT anuncios_mercado_precio_requerido_chk CHECK (
  (tipo_operacion = 'prestamo' AND (precio IS NULL OR precio >= 0))
  OR (tipo_operacion IN ('venta', 'alquiler') AND precio IS NOT NULL AND precio > 0)
);

UPDATE storage.buckets
SET public = false
WHERE id IN (
  'seguridad-fotos',
  'via-fotos',
  'timos-fotos',
  'mercado-fotos',
  'mascotas-fotos'
);

DROP POLICY IF EXISTS "seguridad_upload" ON storage.objects;
DROP POLICY IF EXISTS "seguridad_select" ON storage.objects;
DROP POLICY IF EXISTS "seguridad_delete" ON storage.objects;
DROP POLICY IF EXISTS "seguridad_update" ON storage.objects;
DROP POLICY IF EXISTS "via_upload" ON storage.objects;
DROP POLICY IF EXISTS "via_select" ON storage.objects;
DROP POLICY IF EXISTS "via_delete" ON storage.objects;
DROP POLICY IF EXISTS "via_update" ON storage.objects;
DROP POLICY IF EXISTS "mascotas_upload" ON storage.objects;
DROP POLICY IF EXISTS "mascotas_select" ON storage.objects;
DROP POLICY IF EXISTS "mascotas_delete" ON storage.objects;
DROP POLICY IF EXISTS "mascotas_update" ON storage.objects;
DROP POLICY IF EXISTS "timos_fotos_insert" ON storage.objects;
DROP POLICY IF EXISTS "timos_fotos_select" ON storage.objects;
DROP POLICY IF EXISTS "timos_fotos_delete_own" ON storage.objects;
DROP POLICY IF EXISTS "timos_fotos_delete_admin" ON storage.objects;
DROP POLICY IF EXISTS "mercado_fotos_insert" ON storage.objects;
DROP POLICY IF EXISTS "mercado_fotos_select_public" ON storage.objects;
DROP POLICY IF EXISTS "mercado_fotos_delete_own" ON storage.objects;
DROP POLICY IF EXISTS "mercado_fotos_delete_admin" ON storage.objects;
DROP POLICY IF EXISTS "seguridad_fotos_insert_authenticated" ON storage.objects;
DROP POLICY IF EXISTS "seguridad_fotos_select_authenticated" ON storage.objects;
DROP POLICY IF EXISTS "seguridad_fotos_update_owner_or_staff" ON storage.objects;
DROP POLICY IF EXISTS "seguridad_fotos_delete_owner_or_staff" ON storage.objects;
DROP POLICY IF EXISTS "via_fotos_insert_authenticated" ON storage.objects;
DROP POLICY IF EXISTS "via_fotos_select_authenticated" ON storage.objects;
DROP POLICY IF EXISTS "via_fotos_update_owner_or_staff" ON storage.objects;
DROP POLICY IF EXISTS "via_fotos_delete_owner_or_staff" ON storage.objects;
DROP POLICY IF EXISTS "timos_fotos_insert_authenticated" ON storage.objects;
DROP POLICY IF EXISTS "timos_fotos_select_authenticated" ON storage.objects;
DROP POLICY IF EXISTS "timos_fotos_update_owner_or_staff" ON storage.objects;
DROP POLICY IF EXISTS "timos_fotos_delete_owner_or_staff" ON storage.objects;
DROP POLICY IF EXISTS "mercado_fotos_insert_authenticated" ON storage.objects;
DROP POLICY IF EXISTS "mercado_fotos_select_authenticated" ON storage.objects;
DROP POLICY IF EXISTS "mercado_fotos_update_owner_or_staff" ON storage.objects;
DROP POLICY IF EXISTS "mercado_fotos_delete_owner_or_staff" ON storage.objects;
DROP POLICY IF EXISTS "mascotas_fotos_insert_authenticated" ON storage.objects;
DROP POLICY IF EXISTS "mascotas_fotos_select_authenticated" ON storage.objects;
DROP POLICY IF EXISTS "mascotas_fotos_update_owner_or_staff" ON storage.objects;
DROP POLICY IF EXISTS "mascotas_fotos_delete_owner_or_staff" ON storage.objects;

CREATE POLICY "seguridad_fotos_insert_authenticated" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'seguridad-fotos'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.es_staff()
    )
  );

CREATE POLICY "seguridad_fotos_select_authenticated" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'seguridad-fotos');

CREATE POLICY "seguridad_fotos_update_owner_or_staff" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'seguridad-fotos'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.es_staff()
    )
  )
  WITH CHECK (
    bucket_id = 'seguridad-fotos'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.es_staff()
    )
  );

CREATE POLICY "seguridad_fotos_delete_owner_or_staff" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'seguridad-fotos'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.es_staff()
    )
  );

CREATE POLICY "via_fotos_insert_authenticated" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'via-fotos'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.es_staff()
    )
  );

CREATE POLICY "via_fotos_select_authenticated" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'via-fotos');

CREATE POLICY "via_fotos_update_owner_or_staff" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'via-fotos'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.es_staff()
    )
  )
  WITH CHECK (
    bucket_id = 'via-fotos'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.es_staff()
    )
  );

CREATE POLICY "via_fotos_delete_owner_or_staff" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'via-fotos'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.es_staff()
    )
  );

CREATE POLICY "timos_fotos_insert_authenticated" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'timos-fotos'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.es_staff()
    )
  );

CREATE POLICY "timos_fotos_select_authenticated" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'timos-fotos');

CREATE POLICY "timos_fotos_update_owner_or_staff" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'timos-fotos'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.es_staff()
    )
  )
  WITH CHECK (
    bucket_id = 'timos-fotos'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.es_staff()
    )
  );

CREATE POLICY "timos_fotos_delete_owner_or_staff" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'timos-fotos'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.es_staff()
    )
  );

CREATE POLICY "mercado_fotos_insert_authenticated" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'mercado-fotos'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.es_staff()
    )
  );

CREATE POLICY "mercado_fotos_select_authenticated" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'mercado-fotos');

CREATE POLICY "mercado_fotos_update_owner_or_staff" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'mercado-fotos'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.es_staff()
    )
  )
  WITH CHECK (
    bucket_id = 'mercado-fotos'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.es_staff()
    )
  );

CREATE POLICY "mercado_fotos_delete_owner_or_staff" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'mercado-fotos'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.es_staff()
    )
  );

CREATE POLICY "mascotas_fotos_insert_authenticated" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'mascotas-fotos'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.es_staff()
    )
  );

CREATE POLICY "mascotas_fotos_select_authenticated" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'mascotas-fotos');

CREATE POLICY "mascotas_fotos_update_owner_or_staff" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'mascotas-fotos'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.es_staff()
    )
  )
  WITH CHECK (
    bucket_id = 'mascotas-fotos'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.es_staff()
    )
  );

CREATE POLICY "mascotas_fotos_delete_owner_or_staff" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'mascotas-fotos'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.es_staff()
    )
  );
