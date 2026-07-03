-- Fix marketplace contact privacy controls, add account deletion flows, and clean dangling media references.

ALTER TABLE public.anuncios_mercado
ADD COLUMN IF NOT EXISTS mostrar_contacto_telefono boolean NOT NULL DEFAULT false;

ALTER TABLE public.anuncios_mercado
ADD COLUMN IF NOT EXISTS mostrar_contacto_email boolean NOT NULL DEFAULT false;

UPDATE public.anuncios_mercado
SET
  mostrar_contacto_telefono = NULLIF(btrim(contacto_telefono), '') IS NOT NULL,
  mostrar_contacto_email = (
    NULLIF(btrim(contacto_telefono), '') IS NULL
    AND NULLIF(btrim(contacto_email), '') IS NOT NULL
  )
WHERE
  mostrar_contacto_telefono = false
  AND mostrar_contacto_email = false
  AND (
    NULLIF(btrim(contacto_telefono), '') IS NOT NULL
    OR NULLIF(btrim(contacto_email), '') IS NOT NULL
  );

ALTER TABLE public.anuncios_mercado
DROP CONSTRAINT IF EXISTS anuncios_mercado_contacto_visible_chk;

ALTER TABLE public.anuncios_mercado
ADD CONSTRAINT anuncios_mercado_contacto_visible_chk CHECK (
  (NOT mostrar_contacto_telefono OR NULLIF(btrim(contacto_telefono), '') IS NOT NULL)
  AND (NOT mostrar_contacto_email OR NULLIF(btrim(contacto_email), '') IS NOT NULL)
);

UPDATE public.incidentes
SET url_foto = NULL
WHERE url_foto IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM storage.objects so
    WHERE so.name = public.normalize_storage_reference(public.incidentes.url_foto, 'seguridad-fotos')
      AND so.bucket_id IN ('seguridad-fotos', 'incidentes-fotos')
  );

UPDATE public.incidencias_publicas
SET url_foto = NULL
WHERE url_foto IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM storage.objects so
    WHERE so.name = public.normalize_storage_reference(public.incidencias_publicas.url_foto, 'via-fotos')
      AND so.bucket_id = 'via-fotos'
  );

UPDATE public.timos
SET url_foto = NULL
WHERE url_foto IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM storage.objects so
    WHERE so.name = public.normalize_storage_reference(public.timos.url_foto, 'timos-fotos')
      AND so.bucket_id = 'timos-fotos'
  );

UPDATE public.animales_perdidos
SET url_foto = NULL
WHERE url_foto IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM storage.objects so
    WHERE so.name = public.normalize_storage_reference(public.animales_perdidos.url_foto, 'mascotas-fotos')
      AND so.bucket_id = 'mascotas-fotos'
  );

DELETE FROM public.fotos_anuncios fa
WHERE NOT EXISTS (
  SELECT 1
  FROM storage.objects so
  WHERE so.name = public.normalize_storage_reference(fa.url_foto, 'mercado-fotos')
    AND so.bucket_id = 'mercado-fotos'
);

CREATE OR REPLACE FUNCTION public.remove_account_storage_objects(target_user_id uuid)
RETURNS void AS $$
BEGIN
  DELETE FROM storage.objects
  WHERE bucket_id IN (
    'seguridad-fotos',
    'incidentes-fotos',
    'via-fotos',
    'timos-fotos',
    'mercado-fotos',
    'mascotas-fotos'
  )
    AND (
      owner::text = target_user_id::text
      OR (storage.foldername(name))[1] = target_user_id::text
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.remove_account_storage_objects(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.remove_account_storage_objects(uuid) FROM authenticated;

CREATE OR REPLACE FUNCTION public.delete_my_account()
RETURNS void AS $$
DECLARE
  current_user_id uuid := auth.uid();
  current_role public.rol_usuario;
  remaining_admins integer;
BEGIN
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Debes iniciar sesión para eliminar tu cuenta.'
      USING ERRCODE = '42501';
  END IF;

  SELECT rol
  INTO current_role
  FROM public.perfiles_usuarios
  WHERE id = current_user_id;

  IF current_role = 'administrador_barrio' THEN
    SELECT COUNT(*)
    INTO remaining_admins
    FROM public.perfiles_usuarios
    WHERE rol = 'administrador_barrio'
      AND id <> current_user_id;

    IF remaining_admins = 0 THEN
      RAISE EXCEPTION 'Debe quedar al menos un administrador activo antes de eliminar esta cuenta.'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  PERFORM public.remove_account_storage_objects(current_user_id);

  DELETE FROM auth.users
  WHERE id = current_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

GRANT EXECUTE ON FUNCTION public.delete_my_account() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_delete_user_account(target_user_id uuid)
RETURNS void AS $$
DECLARE
  target_role public.rol_usuario;
  remaining_admins integer;
BEGIN
  IF auth.uid() IS NULL OR NOT public.es_administrador() THEN
    RAISE EXCEPTION 'Solo un administrador puede eliminar cuentas desde este panel.'
      USING ERRCODE = '42501';
  END IF;

  IF target_user_id IS NULL THEN
    RAISE EXCEPTION 'Debes indicar un usuario válido.'
      USING ERRCODE = '22004';
  END IF;

  IF target_user_id = auth.uid() THEN
    RAISE EXCEPTION 'Usa tu perfil para eliminar tu propia cuenta.'
      USING ERRCODE = '42501';
  END IF;

  SELECT rol
  INTO target_role
  FROM public.perfiles_usuarios
  WHERE id = target_user_id;

  IF target_role IS NULL THEN
    RAISE EXCEPTION 'El usuario ya no existe o no está disponible.'
      USING ERRCODE = 'P0002';
  END IF;

  IF target_role = 'administrador_barrio' THEN
    SELECT COUNT(*)
    INTO remaining_admins
    FROM public.perfiles_usuarios
    WHERE rol = 'administrador_barrio'
      AND id <> target_user_id;

    IF remaining_admins = 0 THEN
      RAISE EXCEPTION 'Debe permanecer al menos un administrador activo en la comunidad.'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  PERFORM public.remove_account_storage_objects(target_user_id);

  DELETE FROM auth.users
  WHERE id = target_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

GRANT EXECUTE ON FUNCTION public.admin_delete_user_account(uuid) TO authenticated;
