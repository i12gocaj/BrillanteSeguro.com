CREATE OR REPLACE FUNCTION public.get_admin_user_directory_paginated(
  search_term text DEFAULT NULL,
  page_number integer DEFAULT 1,
  page_size integer DEFAULT 25
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  normalized_search text := NULLIF(BTRIM(search_term), '');
  safe_page integer := GREATEST(COALESCE(page_number, 1), 1);
  safe_page_size integer := LEAST(GREATEST(COALESCE(page_size, 25), 1), 100);
  safe_offset integer := (safe_page - 1) * safe_page_size;
  total_count integer := 0;
  admin_count integer := 0;
  records_payload jsonb := '[]'::jsonb;
BEGIN
  IF NOT public.es_administrador() THEN
    RAISE EXCEPTION 'No autorizado'
      USING ERRCODE = '42501';
  END IF;

  SELECT COUNT(*)
  INTO total_count
  FROM public.perfiles_usuarios p
  LEFT JOIN auth.users au
    ON au.id = p.id
  WHERE (
      normalized_search IS NULL
      OR unaccent(COALESCE(p.nombre, '')) ILIKE '%' || unaccent(normalized_search) || '%'
      OR unaccent(COALESCE(au.email, '')) ILIKE '%' || unaccent(normalized_search) || '%'
      OR COALESCE(p.telefono, '') ILIKE '%' || normalized_search || '%'
      OR unaccent(COALESCE(p.direccion_aproximada, '')) ILIKE '%' || unaccent(normalized_search) || '%'
      OR p.id::text ILIKE '%' || normalized_search || '%'
    );

  SELECT COUNT(*)
  INTO admin_count
  FROM public.perfiles_usuarios p
  WHERE p.rol = 'administrador_barrio';

  SELECT COALESCE(jsonb_agg(row_to_json(filtered_row)), '[]'::jsonb)
  INTO records_payload
  FROM (
    SELECT
      p.id,
      p.nombre::text,
      au.email::text AS correo_principal,
      p.telefono::text,
      p.rol,
      p.direccion_aproximada::text,
      p.fecha_alta,
      p.fecha_ultimo_login
    FROM public.perfiles_usuarios p
    LEFT JOIN auth.users au
      ON au.id = p.id
    WHERE (
        normalized_search IS NULL
        OR unaccent(COALESCE(p.nombre, '')) ILIKE '%' || unaccent(normalized_search) || '%'
        OR unaccent(COALESCE(au.email, '')) ILIKE '%' || unaccent(normalized_search) || '%'
        OR COALESCE(p.telefono, '') ILIKE '%' || normalized_search || '%'
        OR unaccent(COALESCE(p.direccion_aproximada, '')) ILIKE '%' || unaccent(normalized_search) || '%'
        OR p.id::text ILIKE '%' || normalized_search || '%'
      )
    ORDER BY COALESCE(p.fecha_alta, p.fecha_ultimo_login) DESC NULLS LAST, p.nombre ASC
    OFFSET safe_offset
    LIMIT safe_page_size
  ) AS filtered_row;

  RETURN jsonb_build_object(
    'records', records_payload,
    'totalCount', total_count,
    'adminCount', admin_count,
    'page', safe_page,
    'pageSize', safe_page_size
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_admin_user_directory_paginated(text, integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_admin_user_directory_paginated(text, integer, integer) TO authenticated;
