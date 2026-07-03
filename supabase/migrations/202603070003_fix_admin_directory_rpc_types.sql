-- Cast varchar fields to text so PostgREST can expose the RPC reliably.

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
    p.nombre::text,
    au.email::text AS correo_principal,
    p.correo_alternativo::text,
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
