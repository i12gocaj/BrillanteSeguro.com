ALTER TABLE public.audit_events
  DROP CONSTRAINT IF EXISTS audit_events_actor_user_id_fkey;

CREATE OR REPLACE FUNCTION public.write_audit_event(
  event_action text,
  event_target_table text,
  event_target_id uuid,
  event_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_id uuid := auth.uid();
  actor_role_value text := 'desconocido';
  actor_name_value text;
  actor_email_value text := NULLIF(BTRIM(COALESCE(auth.jwt() ->> 'email', '')), '');
  safe_metadata jsonb := COALESCE(event_metadata, '{}'::jsonb);
BEGIN
  IF NULLIF(BTRIM(COALESCE(event_action, '')), '') IS NULL THEN
    RETURN;
  END IF;

  IF actor_id IS NOT NULL THEN
    SELECT p.nombre, p.rol::text
    INTO actor_name_value, actor_role_value
    FROM public.perfiles_usuarios p
    WHERE p.id = actor_id;
  END IF;

  safe_metadata := safe_metadata
    || jsonb_strip_nulls(
      jsonb_build_object(
        'actor_subject_id', actor_id,
        'actor_label', COALESCE(
          NULLIF(BTRIM(actor_name_value), ''),
          NULLIF(BTRIM(safe_metadata ->> 'actor_label'), ''),
          actor_email_value,
          CASE
            WHEN actor_id IS NOT NULL THEN actor_id::text
            ELSE 'Sistema'
          END
        )
      )
    );

  INSERT INTO public.audit_events (
    actor_user_id,
    actor_role,
    action,
    target_table,
    target_id,
    metadata,
    created_at
  )
  VALUES (
    actor_id,
    COALESCE(NULLIF(BTRIM(actor_role_value), ''), 'desconocido'),
    event_action,
    COALESCE(event_target_table, 'unknown'),
    event_target_id,
    safe_metadata,
    NOW()
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_admin_audit_timeline_paginated(
  filter_user_id uuid DEFAULT NULL,
  filter_resource text DEFAULT NULL,
  filter_action text DEFAULT NULL,
  fecha_inicio timestamptz DEFAULT NULL,
  fecha_fin timestamptz DEFAULT NULL,
  page_number integer DEFAULT 1,
  page_size integer DEFAULT 12
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  safe_page integer := GREATEST(COALESCE(page_number, 1), 1);
  safe_page_size integer := LEAST(GREATEST(COALESCE(page_size, 12), 1), 100);
  safe_offset integer := (safe_page - 1) * safe_page_size;
  total_count integer := 0;
  records_payload jsonb := '[]'::jsonb;
BEGIN
  IF NOT public.es_staff() THEN
    RAISE EXCEPTION 'No autorizado.'
      USING ERRCODE = '42501';
  END IF;

  SELECT COUNT(*)
  INTO total_count
  FROM public.audit_events ae
  WHERE (
      filter_user_id IS NULL
      OR ae.actor_user_id = filter_user_id
      OR NULLIF(ae.metadata ->> 'owner_user_id', '')::uuid = filter_user_id
      OR NULLIF(ae.metadata ->> 'actor_subject_id', '')::uuid = filter_user_id
    )
    AND (NULLIF(BTRIM(filter_resource), '') IS NULL OR ae.target_table = filter_resource)
    AND (NULLIF(BTRIM(filter_action), '') IS NULL OR ae.action = filter_action)
    AND (fecha_inicio IS NULL OR ae.created_at >= fecha_inicio)
    AND (fecha_fin IS NULL OR ae.created_at <= fecha_fin);

  SELECT COALESCE(jsonb_agg(row_to_json(filtered_row)), '[]'::jsonb)
  INTO records_payload
  FROM (
    SELECT
      ae.id,
      ae.created_at,
      ae.actor_user_id,
      COALESCE(
        NULLIF(BTRIM(actor_profile.nombre::text), ''),
        NULLIF(BTRIM(ae.metadata ->> 'actor_label'), ''),
        ae.actor_user_id::text
      ) AS actor_name,
      ae.actor_role,
      ae.action,
      ae.target_table,
      ae.target_id,
      ae.metadata
    FROM public.audit_events ae
    LEFT JOIN public.perfiles_usuarios actor_profile
      ON actor_profile.id = ae.actor_user_id
    WHERE (
        filter_user_id IS NULL
        OR ae.actor_user_id = filter_user_id
        OR NULLIF(ae.metadata ->> 'owner_user_id', '')::uuid = filter_user_id
        OR NULLIF(ae.metadata ->> 'actor_subject_id', '')::uuid = filter_user_id
      )
      AND (NULLIF(BTRIM(filter_resource), '') IS NULL OR ae.target_table = filter_resource)
      AND (NULLIF(BTRIM(filter_action), '') IS NULL OR ae.action = filter_action)
      AND (fecha_inicio IS NULL OR ae.created_at >= fecha_inicio)
      AND (fecha_fin IS NULL OR ae.created_at <= fecha_fin)
    ORDER BY ae.created_at DESC
    OFFSET safe_offset
    LIMIT safe_page_size
  ) AS filtered_row;

  RETURN jsonb_build_object(
    'records', records_payload,
    'totalCount', total_count,
    'page', safe_page,
    'pageSize', safe_page_size
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_admin_audit_timeline_paginated(uuid, text, text, timestamptz, timestamptz, integer, integer) TO authenticated;
