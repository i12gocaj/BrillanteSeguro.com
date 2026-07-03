-- Expose primary auth email only to administrators and enforce
-- the 3-active-marketplace-items rule at the database level.

CREATE OR REPLACE FUNCTION public.get_admin_user_directory()
RETURNS TABLE (
  id uuid,
  nombre text,
  correo_principal text,
  correo_alternativo text,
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
    p.nombre,
    au.email AS correo_principal,
    p.correo_alternativo,
    p.rol,
    p.zona_barrio,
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

CREATE OR REPLACE FUNCTION public.enforce_marketplace_active_limit()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  target_user_id uuid;
  active_count integer;
BEGIN
  target_user_id := COALESCE(NEW.usuario_id, OLD.usuario_id);

  IF target_user_id IS NULL THEN
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(target_user_id::text, 0));

  IF TG_OP = 'INSERT' THEN
    IF COALESCE(NEW.activo, TRUE) THEN
      SELECT COUNT(*)
      INTO active_count
      FROM public.anuncios_mercado
      WHERE usuario_id = target_user_id
        AND activo = TRUE;

      IF active_count >= 3 THEN
        RAISE EXCEPTION 'Has alcanzado el límite de 3 anuncios activos. Oculta o elimina alguno antes de publicar otro.'
          USING ERRCODE = 'P0001';
      END IF;
    END IF;

    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE'
    AND COALESCE(NEW.activo, FALSE) = TRUE
    AND (
      COALESCE(OLD.activo, FALSE) = FALSE
      OR OLD.usuario_id IS DISTINCT FROM NEW.usuario_id
    ) THEN
    SELECT COUNT(*)
    INTO active_count
    FROM public.anuncios_mercado
    WHERE usuario_id = target_user_id
      AND activo = TRUE
      AND id <> NEW.id;

    IF active_count >= 3 THEN
      RAISE EXCEPTION 'No puedes tener más de 3 anuncios activos al mismo tiempo.'
        USING ERRCODE = 'P0001';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_marketplace_active_limit ON public.anuncios_mercado;
CREATE TRIGGER trg_marketplace_active_limit
BEFORE INSERT OR UPDATE ON public.anuncios_mercado
FOR EACH ROW
EXECUTE FUNCTION public.enforce_marketplace_active_limit();
