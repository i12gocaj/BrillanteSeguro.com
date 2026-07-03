-- Remove the profile neighborhood field and require an approximate street address.

UPDATE public.perfiles_usuarios
SET direccion_aproximada = NULLIF(BTRIM(zona_barrio), '')
WHERE NULLIF(BTRIM(COALESCE(direccion_aproximada, '')), '') IS NULL
  AND NULLIF(BTRIM(COALESCE(zona_barrio, '')), '') IS NOT NULL;

ALTER TABLE public.perfiles_usuarios
  DROP CONSTRAINT IF EXISTS perfiles_usuarios_direccion_aproximada_no_vacia_chk;

ALTER TABLE public.perfiles_usuarios
  ADD CONSTRAINT perfiles_usuarios_direccion_aproximada_no_vacia_chk
  CHECK (NULLIF(BTRIM(direccion_aproximada), '') IS NOT NULL);

ALTER TABLE public.perfiles_usuarios
  ALTER COLUMN direccion_aproximada SET NOT NULL;

UPDATE auth.users
SET raw_user_meta_data = COALESCE(raw_user_meta_data, '{}'::jsonb) - 'zona_barrio'
WHERE COALESCE(raw_user_meta_data, '{}'::jsonb) ? 'zona_barrio';

CREATE OR REPLACE FUNCTION public.handle_new_user_profile()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.perfiles_usuarios (
    id,
    nombre,
    direccion_aproximada,
    telefono,
    rol,
    fecha_alta
  )
  VALUES (
    NEW.id,
    COALESCE(
      NULLIF(TRIM(NEW.raw_user_meta_data ->> 'nombre'), ''),
      NULLIF(split_part(NEW.email, '@', 1), ''),
      'Usuario'
    ),
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'direccion_aproximada'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'telefono'), ''),
    'usuario_normal',
    NOW()
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP FUNCTION IF EXISTS public.get_admin_user_directory();

CREATE FUNCTION public.get_admin_user_directory()
RETURNS TABLE (
  id uuid,
  nombre text,
  correo_principal text,
  telefono text,
  rol rol_usuario,
  direccion_aproximada text,
  fecha_alta timestamptz,
  fecha_ultimo_login timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NOT public.es_administrador() THEN
    RAISE EXCEPTION 'No autorizado'
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    p.id,
    p.nombre::text,
    au.email::text AS correo_principal,
    p.telefono::text,
    p.rol,
    p.direccion_aproximada::text,
    p.fecha_alta,
    p.fecha_ultimo_login
  FROM public.perfiles_usuarios AS p
  LEFT JOIN auth.users AS au
    ON au.id = p.id
  ORDER BY COALESCE(p.fecha_alta, p.fecha_ultimo_login) DESC NULLS LAST, p.nombre ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.get_admin_user_directory() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_admin_user_directory() TO authenticated;

ALTER TABLE public.perfiles_usuarios
  DROP COLUMN IF EXISTS zona_barrio;
