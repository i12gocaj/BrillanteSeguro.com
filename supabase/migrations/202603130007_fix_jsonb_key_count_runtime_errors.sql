-- Fix runtime errors caused by jsonb_object_length usage in checklist audit and home snapshot.

CREATE OR REPLACE FUNCTION public.jsonb_top_level_key_count(payload jsonb)
RETURNS integer
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT COALESCE((
    SELECT COUNT(*)::integer
    FROM jsonb_object_keys(COALESCE(payload, '{}'::jsonb))
  ), 0);
$$;

CREATE OR REPLACE FUNCTION public.audit_checklist_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.write_audit_event(
    'submitted',
    'checklist_respuestas',
    NEW.id,
    jsonb_build_object(
      'owner_user_id', NEW.usuario_id,
      'nivel_exposicion_calculado', NEW.nivel_exposicion_calculado,
      'answers_count', public.jsonb_top_level_key_count(NEW.datos_json)
    )
  );
  RETURN NEW;
END;
$$;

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
    answers_count := public.jsonb_top_level_key_count(latest_checklist.datos_json);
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

REVOKE ALL ON FUNCTION public.jsonb_top_level_key_count(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.jsonb_top_level_key_count(jsonb) TO authenticated;
