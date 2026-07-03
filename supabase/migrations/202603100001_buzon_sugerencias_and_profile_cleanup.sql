-- Add staff suggestion inbox tooling, require phone on profiles,
-- and remove the unused alternate email field.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_type
    WHERE typnamespace = 'public'::regnamespace
      AND typname = 'tipo_buzon_sugerencia'
  ) THEN
    CREATE TYPE public.tipo_buzon_sugerencia AS ENUM ('mejora', 'problema', 'idea');
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_type
    WHERE typnamespace = 'public'::regnamespace
      AND typname = 'estado_buzon_sugerencia'
  ) THEN
    CREATE TYPE public.estado_buzon_sugerencia AS ENUM ('pendiente', 'en_revision', 'solucionada');
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS public.buzon_sugerencias (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id uuid NOT NULL REFERENCES public.perfiles_usuarios(id) ON DELETE CASCADE,
  tipo public.tipo_buzon_sugerencia NOT NULL DEFAULT 'mejora',
  titulo text NOT NULL CHECK (char_length(titulo) <= 120),
  mensaje text NOT NULL CHECK (char_length(mensaje) <= 1500),
  estado public.estado_buzon_sugerencia NOT NULL DEFAULT 'pendiente',
  respuesta_admin text,
  fecha_creacion timestamptz NOT NULL DEFAULT now(),
  fecha_actualizacion timestamptz NOT NULL DEFAULT now(),
  fecha_solucion timestamptz
);

CREATE INDEX IF NOT EXISTS idx_buzon_sugerencias_usuario ON public.buzon_sugerencias(usuario_id);
CREATE INDEX IF NOT EXISTS idx_buzon_sugerencias_estado ON public.buzon_sugerencias(estado);
CREATE INDEX IF NOT EXISTS idx_buzon_sugerencias_fecha ON public.buzon_sugerencias(fecha_creacion DESC);

ALTER TABLE public.buzon_sugerencias ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "sugerencias_select_own" ON public.buzon_sugerencias;
CREATE POLICY "sugerencias_select_own" ON public.buzon_sugerencias
  FOR SELECT TO authenticated
  USING (auth.uid() = usuario_id);

DROP POLICY IF EXISTS "sugerencias_insert_own" ON public.buzon_sugerencias;
CREATE POLICY "sugerencias_insert_own" ON public.buzon_sugerencias
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = usuario_id);

DROP POLICY IF EXISTS "sugerencias_staff_all" ON public.buzon_sugerencias;
CREATE POLICY "sugerencias_staff_all" ON public.buzon_sugerencias
  FOR ALL TO authenticated
  USING (public.es_staff())
  WITH CHECK (public.es_staff());

DROP TRIGGER IF EXISTS update_buzon_sugerencias_updated_at ON public.buzon_sugerencias;
CREATE TRIGGER update_buzon_sugerencias_updated_at
  BEFORE UPDATE ON public.buzon_sugerencias
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

UPDATE public.perfiles_usuarios AS p
SET telefono = NULLIF(
  btrim(
    COALESCE(
      NULLIF(btrim(p.telefono), ''),
      NULLIF(btrim(au.raw_user_meta_data ->> 'telefono'), '')
    )
  ),
  ''
)
FROM auth.users AS au
WHERE au.id = p.id
  AND NULLIF(btrim(p.telefono), '') IS NULL
  AND NULLIF(btrim(au.raw_user_meta_data ->> 'telefono'), '') IS NOT NULL;

ALTER TABLE public.perfiles_usuarios
  DROP CONSTRAINT IF EXISTS perfiles_usuarios_telefono_no_vacio_chk;

ALTER TABLE public.perfiles_usuarios
  ADD CONSTRAINT perfiles_usuarios_telefono_no_vacio_chk
  CHECK (NULLIF(btrim(telefono), '') IS NOT NULL);

ALTER TABLE public.perfiles_usuarios
  ALTER COLUMN telefono SET NOT NULL;

UPDATE auth.users
SET raw_user_meta_data = COALESCE(raw_user_meta_data, '{}'::jsonb) - 'correo_alternativo'
WHERE COALESCE(raw_user_meta_data, '{}'::jsonb) ? 'correo_alternativo';

CREATE OR REPLACE FUNCTION public.handle_new_user_profile()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.perfiles_usuarios (
    id,
    nombre,
    zona_barrio,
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
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'zona_barrio'), ''),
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
  zona_barrio text,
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
    p.zona_barrio::text,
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
  DROP COLUMN IF EXISTS correo_alternativo;
