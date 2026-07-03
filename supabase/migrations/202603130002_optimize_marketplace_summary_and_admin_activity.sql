-- Reduce client round-trips for marketplace summary and admin user activity.

CREATE OR REPLACE FUNCTION public.get_marketplace_user_summary(target_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_user_id uuid := auth.uid();
  total_count bigint := 0;
  active_count bigint := 0;
  max_active_items integer := 3;
BEGIN
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Debes iniciar sesión para consultar el mercado.'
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

  SELECT COUNT(*)::bigint
  INTO total_count
  FROM public.anuncios_mercado
  WHERE usuario_id = target_user_id;

  SELECT COUNT(*)::bigint
  INTO active_count
  FROM public.anuncios_mercado
  WHERE usuario_id = target_user_id
    AND activo = TRUE;

  RETURN jsonb_build_object(
    'totalCount', total_count,
    'activeCount', active_count,
    'maxActiveItems', max_active_items,
    'canCreate', active_count < max_active_items,
    'slotsLeft', GREATEST(max_active_items - active_count, 0)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_marketplace_user_summary(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_admin_user_activity(
  target_user_id uuid,
  limit_count integer DEFAULT 20
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  safe_limit integer := LEAST(GREATEST(COALESCE(limit_count, 20), 1), 100);
BEGIN
  IF NOT public.es_staff() THEN
    RAISE EXCEPTION 'No autorizado'
      USING ERRCODE = '42501';
  END IF;

  IF target_user_id IS NULL THEN
    RAISE EXCEPTION 'Debes indicar un usuario válido.'
      USING ERRCODE = '22004';
  END IF;

  RETURN jsonb_build_object(
    'incidentes', COALESCE((
      SELECT jsonb_agg(to_jsonb(incidente))
      FROM (
        SELECT id, descripcion_corta, fecha_creacion
        FROM public.incidentes
        WHERE usuario_id = target_user_id
        ORDER BY fecha_creacion DESC
        LIMIT safe_limit
      ) incidente
    ), '[]'::jsonb),
    'incidenciasPublicas', COALESCE((
      SELECT jsonb_agg(to_jsonb(incidencia))
      FROM (
        SELECT id, descripcion, fecha_creacion
        FROM public.incidencias_publicas
        WHERE usuario_id = target_user_id
        ORDER BY fecha_creacion DESC
        LIMIT safe_limit
      ) incidencia
    ), '[]'::jsonb),
    'timos', COALESCE((
      SELECT jsonb_agg(to_jsonb(timo))
      FROM (
        SELECT id, titulo, descripcion, fecha_creacion
        FROM public.timos
        WHERE usuario_id = target_user_id
        ORDER BY fecha_creacion DESC
        LIMIT safe_limit
      ) timo
    ), '[]'::jsonb),
    'mascotas', COALESCE((
      SELECT jsonb_agg(to_jsonb(mascota))
      FROM (
        SELECT id, nombre_animal, descripcion, created_at
        FROM public.animales_perdidos
        WHERE usuario_id = target_user_id
        ORDER BY created_at DESC
        LIMIT safe_limit
      ) mascota
    ), '[]'::jsonb),
    'mercado', COALESCE((
      SELECT jsonb_agg(to_jsonb(anuncio))
      FROM (
        SELECT id, titulo, descripcion, fecha_creacion
        FROM public.anuncios_mercado
        WHERE usuario_id = target_user_id
        ORDER BY fecha_creacion DESC
        LIMIT safe_limit
      ) anuncio
    ), '[]'::jsonb),
    'sugerencias', COALESCE((
      SELECT jsonb_agg(to_jsonb(sugerencia))
      FROM (
        SELECT id, titulo, mensaje, fecha_creacion
        FROM public.buzon_sugerencias
        WHERE usuario_id = target_user_id
        ORDER BY fecha_creacion DESC
        LIMIT safe_limit
      ) sugerencia
    ), '[]'::jsonb)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_admin_user_activity(uuid, integer) TO authenticated;
