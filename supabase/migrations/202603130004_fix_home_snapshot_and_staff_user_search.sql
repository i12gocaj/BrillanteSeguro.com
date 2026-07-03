-- Fix home snapshot for users without checklist data and add scalable admin user search.

CREATE OR REPLACE FUNCTION public.get_home_snapshot(target_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_user_id uuid := auth.uid();
  latest_checklist public.checklist_respuestas%ROWTYPE;
  answers_count integer := 0;
  tutorial_version integer := 0;
  tutorial_seen timestamptz := NULL;
BEGIN
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Debes iniciar sesión para cargar el panel principal.'
      USING ERRCODE = '42501';
  END IF;

  IF target_user_id IS NULL THEN
    RAISE EXCEPTION 'Debes indicar un usuario válido.'
      USING ERRCODE = '22004';
  END IF;

  IF current_user_id <> target_user_id AND NOT public.es_staff() THEN
    RAISE EXCEPTION 'No autorizado.'
      USING ERRCODE = '42501';
  END IF;

  SELECT
    p.tutorial_version_seen,
    p.tutorial_seen_at
  INTO tutorial_version, tutorial_seen
  FROM public.perfiles_usuarios p
  WHERE p.id = target_user_id;

  SELECT *
  INTO latest_checklist
  FROM public.checklist_respuestas cr
  WHERE cr.usuario_id = target_user_id
  ORDER BY cr.fecha_respuesta DESC
  LIMIT 1;

  IF latest_checklist.id IS NOT NULL THEN
    answers_count := COALESCE(
      jsonb_object_length(COALESCE(latest_checklist.datos_json, '{}'::jsonb)),
      0
    );
  END IF;

  RETURN jsonb_build_object(
    'suggestions', COALESCE((
      SELECT jsonb_agg(to_jsonb(s) ORDER BY s.fecha_creacion DESC)
      FROM (
        SELECT
          bs.id,
          bs.tipo,
          bs.titulo,
          bs.mensaje,
          bs.estado,
          bs.respuesta_admin,
          bs.fecha_creacion,
          bs.fecha_solucion
        FROM public.buzon_sugerencias bs
        WHERE bs.usuario_id = target_user_id
        ORDER BY bs.fecha_creacion DESC
        LIMIT 10
      ) s
    ), '[]'::jsonb),
    'checklist', CASE
      WHEN latest_checklist.id IS NULL THEN jsonb_build_object(
        'answersCount', 0
      )
      ELSE jsonb_build_object(
        'id', latest_checklist.id,
        'level', latest_checklist.nivel_exposicion_calculado,
        'answersCount', answers_count,
        'savedAt', latest_checklist.fecha_respuesta
      )
    END,
    'tutorialVersionSeen', COALESCE(tutorial_version, 0),
    'tutorialSeenAt', tutorial_seen
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.search_admin_users(
  search_term text DEFAULT NULL,
  limit_count integer DEFAULT 8
)
RETURNS TABLE (
  id uuid,
  nombre text,
  correo_principal text,
  telefono text,
  rol rol_usuario,
  direccion_aproximada text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  normalized_search text := NULLIF(BTRIM(search_term), '');
  safe_limit integer := LEAST(GREATEST(COALESCE(limit_count, 8), 1), 25);
BEGIN
  IF NOT public.es_staff() THEN
    RAISE EXCEPTION 'No autorizado.'
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    p.id,
    p.nombre::text,
    au.email::text AS correo_principal,
    p.telefono::text,
    p.rol,
    p.direccion_aproximada::text
  FROM public.perfiles_usuarios p
  LEFT JOIN auth.users au
    ON au.id = p.id
  WHERE (
      normalized_search IS NULL
      OR unaccent(COALESCE(p.nombre, '')) ILIKE '%' || unaccent(normalized_search) || '%'
      OR unaccent(COALESCE(au.email, '')) ILIKE '%' || unaccent(normalized_search) || '%'
      OR COALESCE(p.telefono, '') ILIKE '%' || normalized_search || '%'
      OR p.id::text ILIKE '%' || normalized_search || '%'
    )
  ORDER BY
    CASE
      WHEN normalized_search IS NOT NULL AND unaccent(COALESCE(p.nombre, '')) ILIKE unaccent(normalized_search) || '%' THEN 0
      WHEN normalized_search IS NOT NULL AND unaccent(COALESCE(au.email, '')) ILIKE unaccent(normalized_search) || '%' THEN 1
      ELSE 2
    END,
    COALESCE(p.nombre, au.email, p.id::text) ASC
  LIMIT safe_limit;
END;
$$;

REVOKE ALL ON FUNCTION public.search_admin_users(text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.search_admin_users(text, integer) TO authenticated;
