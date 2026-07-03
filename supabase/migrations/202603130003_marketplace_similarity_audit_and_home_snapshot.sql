-- Marketplace availability states, duplicate-incident lookup, audit trail, and home snapshot.

ALTER TABLE public.anuncios_mercado
  ADD COLUMN IF NOT EXISTS estado_publicacion text NOT NULL DEFAULT 'disponible';

UPDATE public.anuncios_mercado
SET estado_publicacion = COALESCE(NULLIF(BTRIM(estado_publicacion), ''), 'disponible')
WHERE estado_publicacion IS NULL
   OR NULLIF(BTRIM(estado_publicacion), '') IS NULL;

ALTER TABLE public.anuncios_mercado
  DROP CONSTRAINT IF EXISTS anuncios_mercado_estado_publicacion_chk;

ALTER TABLE public.anuncios_mercado
  ADD CONSTRAINT anuncios_mercado_estado_publicacion_chk
  CHECK (estado_publicacion IN ('disponible', 'reservado', 'vendido', 'devuelto'));

ALTER TABLE public.anuncios_mercado
  DROP CONSTRAINT IF EXISTS anuncios_mercado_estado_publicacion_tipo_chk;

ALTER TABLE public.anuncios_mercado
  ADD CONSTRAINT anuncios_mercado_estado_publicacion_tipo_chk
  CHECK (
    estado_publicacion <> 'devuelto'
    OR tipo_operacion = 'prestamo'
  );

CREATE INDEX IF NOT EXISTS idx_anuncios_mercado_estado_publicacion
  ON public.anuncios_mercado (estado_publicacion);

CREATE INDEX IF NOT EXISTS idx_incidentes_similarity_lookup
  ON public.incidentes (tipo_incidente, fecha_incidente_aproximada);

ALTER TABLE public.perfiles_usuarios
  ADD COLUMN IF NOT EXISTS tutorial_version_seen integer NOT NULL DEFAULT 0;

ALTER TABLE public.perfiles_usuarios
  ADD COLUMN IF NOT EXISTS tutorial_seen_at timestamptz;

CREATE OR REPLACE FUNCTION public.sync_marketplace_publication_state()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.estado_publicacion := COALESCE(NULLIF(BTRIM(NEW.estado_publicacion), ''), 'disponible');

  IF NEW.estado_publicacion = 'devuelto' AND NEW.tipo_operacion <> 'prestamo' THEN
    RAISE EXCEPTION 'El estado devuelto solo puede usarse en anuncios de préstamo.'
      USING ERRCODE = '23514';
  END IF;

  IF NEW.estado_publicacion IN ('vendido', 'devuelto') THEN
    NEW.activo := FALSE;
  ELSIF COALESCE(NEW.activo, FALSE) = TRUE AND NEW.estado_publicacion IN ('vendido', 'devuelto') THEN
    RAISE EXCEPTION 'Los anuncios vendidos o devueltos no pueden estar visibles en el mercado.'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_marketplace_publication_state ON public.anuncios_mercado;
CREATE TRIGGER trg_marketplace_publication_state
BEFORE INSERT OR UPDATE OF activo, estado_publicacion, tipo_operacion
ON public.anuncios_mercado
FOR EACH ROW
EXECUTE FUNCTION public.sync_marketplace_publication_state();

DROP POLICY IF EXISTS "anuncios_select_active" ON public.anuncios_mercado;
DROP POLICY IF EXISTS "anuncios_select" ON public.anuncios_mercado;

CREATE OR REPLACE FUNCTION public.get_marketplace_public_page(
  termino_busqueda text DEFAULT NULL,
  filtro_categoria public.categoria_mercado DEFAULT NULL,
  filtro_operacion public.tipo_operacion DEFAULT NULL,
  precio_min numeric DEFAULT NULL,
  precio_max numeric DEFAULT NULL,
  page_number integer DEFAULT 1,
  page_size integer DEFAULT 12
)
RETURNS TABLE (
  id uuid,
  usuario_id uuid,
  tipo_operacion text,
  titulo text,
  descripcion text,
  categoria text,
  precio numeric,
  zona_texto text,
  fecha_creacion timestamptz,
  activo boolean,
  estado_publicacion text,
  mostrar_contacto_telefono boolean,
  mostrar_contacto_email boolean,
  telefono_mascara text,
  email_mascara text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    am.id,
    am.usuario_id,
    am.tipo_operacion::text,
    am.titulo,
    am.descripcion,
    am.categoria::text,
    am.precio,
    am.zona_texto,
    am.fecha_creacion,
    am.activo,
    am.estado_publicacion,
    am.mostrar_contacto_telefono,
    am.mostrar_contacto_email,
    CASE
      WHEN am.mostrar_contacto_telefono AND NULLIF(BTRIM(am.contacto_telefono), '') IS NOT NULL THEN
        LEFT(regexp_replace(am.contacto_telefono, '\D', '', 'g'), 3)
        || ' ••• •• '
        || RIGHT(regexp_replace(am.contacto_telefono, '\D', '', 'g'), 2)
      ELSE NULL
    END AS telefono_mascara,
    CASE
      WHEN am.mostrar_contacto_email AND NULLIF(BTRIM(am.contacto_email), '') IS NOT NULL THEN
        LEFT(split_part(am.contacto_email, '@', 1), 2)
        || '•••@'
        || split_part(am.contacto_email, '@', 2)
      ELSE NULL
    END AS email_mascara
  FROM public.anuncios_mercado am
  WHERE am.activo = TRUE
    AND am.estado_validacion = 'validado'
    AND am.estado_publicacion IN ('disponible', 'reservado')
    AND (
      NULLIF(BTRIM(termino_busqueda), '') IS NULL
      OR unaccent(COALESCE(am.titulo, '')) ILIKE '%' || unaccent(BTRIM(termino_busqueda)) || '%'
      OR unaccent(COALESCE(am.descripcion, '')) ILIKE '%' || unaccent(BTRIM(termino_busqueda)) || '%'
    )
    AND (filtro_categoria IS NULL OR am.categoria = filtro_categoria)
    AND (filtro_operacion IS NULL OR am.tipo_operacion = filtro_operacion)
    AND (precio_min IS NULL OR am.precio >= precio_min)
    AND (precio_max IS NULL OR am.precio <= precio_max)
  ORDER BY
    CASE am.estado_publicacion
      WHEN 'reservado' THEN 1
      ELSE 0
    END ASC,
    am.fecha_creacion DESC
  OFFSET (GREATEST(COALESCE(page_number, 1), 1) - 1) * GREATEST(COALESCE(page_size, 12), 1)
  LIMIT GREATEST(COALESCE(page_size, 12), 1);
$$;

CREATE OR REPLACE FUNCTION public.count_marketplace_public_page(
  termino_busqueda text DEFAULT NULL,
  filtro_categoria public.categoria_mercado DEFAULT NULL,
  filtro_operacion public.tipo_operacion DEFAULT NULL,
  precio_min numeric DEFAULT NULL,
  precio_max numeric DEFAULT NULL
)
RETURNS bigint
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COUNT(*)::bigint
  FROM public.anuncios_mercado am
  WHERE am.activo = TRUE
    AND am.estado_validacion = 'validado'
    AND am.estado_publicacion IN ('disponible', 'reservado')
    AND (
      NULLIF(BTRIM(termino_busqueda), '') IS NULL
      OR unaccent(COALESCE(am.titulo, '')) ILIKE '%' || unaccent(BTRIM(termino_busqueda)) || '%'
      OR unaccent(COALESCE(am.descripcion, '')) ILIKE '%' || unaccent(BTRIM(termino_busqueda)) || '%'
    )
    AND (filtro_categoria IS NULL OR am.categoria = filtro_categoria)
    AND (filtro_operacion IS NULL OR am.tipo_operacion = filtro_operacion)
    AND (precio_min IS NULL OR am.precio >= precio_min)
    AND (precio_max IS NULL OR am.precio <= precio_max);
$$;

CREATE OR REPLACE FUNCTION public.get_marketplace_contact(target_anuncio_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_user_id uuid := auth.uid();
  anuncio record;
BEGIN
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Debes iniciar sesión para ver el contacto.'
      USING ERRCODE = '42501';
  END IF;

  SELECT
    am.id,
    am.usuario_id,
    am.titulo,
    am.activo,
    am.estado_validacion,
    am.estado_publicacion,
    am.mostrar_contacto_telefono,
    am.mostrar_contacto_email,
    am.contacto_telefono,
    am.contacto_email
  INTO anuncio
  FROM public.anuncios_mercado am
  WHERE am.id = target_anuncio_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Anuncio no encontrado.'
      USING ERRCODE = 'P0002';
  END IF;

  IF current_user_id <> anuncio.usuario_id
     AND NOT public.es_staff()
     AND NOT (
       anuncio.activo = TRUE
       AND anuncio.estado_validacion = 'validado'
       AND anuncio.estado_publicacion IN ('disponible', 'reservado')
     ) THEN
    RAISE EXCEPTION 'No autorizado.'
      USING ERRCODE = '42501';
  END IF;

  RETURN jsonb_build_object(
    'anuncioId', anuncio.id,
    'title', anuncio.titulo,
    'telefono', CASE
      WHEN anuncio.mostrar_contacto_telefono THEN NULLIF(BTRIM(anuncio.contacto_telefono), '')
      ELSE NULL
    END,
    'email', CASE
      WHEN anuncio.mostrar_contacto_email THEN NULLIF(BTRIM(anuncio.contacto_email), '')
      ELSE NULL
    END
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.marketplace_status_label(raw_status text, raw_operation text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN raw_status = 'reservado' THEN 'Reservado'
    WHEN raw_status = 'vendido' THEN 'Vendido'
    WHEN raw_status = 'devuelto' AND raw_operation = 'prestamo' THEN 'Prestado devuelto'
    WHEN raw_status = 'devuelto' THEN 'Devuelto'
    ELSE 'Disponible'
  END;
$$;

CREATE OR REPLACE FUNCTION public.incident_slot_timestamp(target_date date, target_slot text)
RETURNS timestamptz
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT (
    target_date::timestamp
    + CASE COALESCE(target_slot, '')
      WHEN 'madrugada' THEN INTERVAL '3 hours'
      WHEN 'mañana' THEN INTERVAL '9 hours'
      WHEN 'tarde' THEN INTERVAL '16 hours'
      WHEN 'noche' THEN INTERVAL '22 hours'
      ELSE INTERVAL '12 hours'
    END
  ) AT TIME ZONE 'Europe/Madrid';
$$;

CREATE OR REPLACE FUNCTION public.haversine_meters(
  lat1 double precision,
  lng1 double precision,
  lat2 double precision,
  lng2 double precision
)
RETURNS double precision
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT 6371000 * 2 * asin(
    sqrt(
      power(sin(radians(COALESCE(lat2, 0) - COALESCE(lat1, 0)) / 2), 2)
      + cos(radians(COALESCE(lat1, 0)))
      * cos(radians(COALESCE(lat2, 0)))
      * power(sin(radians(COALESCE(lng2, 0) - COALESCE(lng1, 0)) / 2), 2)
    )
  );
$$;

CREATE OR REPLACE FUNCTION public.find_similar_incidentes(
  target_lat double precision,
  target_lng double precision,
  target_tipo text DEFAULT NULL,
  target_fecha date DEFAULT NULL,
  target_franja text DEFAULT NULL,
  radius_meters integer DEFAULT 200,
  hours_window integer DEFAULT 48
)
RETURNS TABLE (
  id uuid,
  usuario_id uuid,
  tipo_incidente text,
  descripcion_corta text,
  zona_texto text,
  fecha_incidente_aproximada date,
  franja_horaria text,
  estado_validacion text,
  fecha_creacion timestamptz,
  distancia_metros integer,
  horas_diferencia integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_user_id uuid := auth.uid();
  safe_radius integer := LEAST(GREATEST(COALESCE(radius_meters, 200), 50), 1000);
  safe_hours integer := LEAST(GREATEST(COALESCE(hours_window, 48), 1), 168);
  target_timestamp timestamptz := public.incident_slot_timestamp(COALESCE(target_fecha, CURRENT_DATE), target_franja);
BEGIN
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Debes iniciar sesión para validar incidencias similares.'
      USING ERRCODE = '42501';
  END IF;

  IF target_lat IS NULL OR target_lng IS NULL THEN
    RAISE EXCEPTION 'Debes indicar una ubicación válida.'
      USING ERRCODE = '22004';
  END IF;

  RETURN QUERY
  WITH candidatos AS (
    SELECT
      i.id,
      i.usuario_id,
      i.tipo_incidente::text AS tipo_incidente,
      i.descripcion_corta,
      i.zona_texto,
      i.fecha_incidente_aproximada,
      i.franja_horaria::text AS franja_horaria,
      i.estado_validacion::text AS estado_validacion,
      i.fecha_creacion,
      ROUND(public.haversine_meters(target_lat, target_lng, i.latitud_precisa, i.longitud_precisa))::integer AS distancia_metros,
      ABS(
        ROUND(
          EXTRACT(
            EPOCH FROM (
              public.incident_slot_timestamp(i.fecha_incidente_aproximada, i.franja_horaria::text) - target_timestamp
            )
          ) / 3600
        )
      )::integer AS horas_diferencia
    FROM public.incidentes i
    WHERE i.latitud_precisa IS NOT NULL
      AND i.longitud_precisa IS NOT NULL
      AND (NULLIF(BTRIM(target_tipo), '') IS NULL OR i.tipo_incidente::text = target_tipo)
      AND (
        i.estado_validacion = 'validado'
        OR (
          i.usuario_id = current_user_id
          AND i.estado_validacion <> 'rechazado'
        )
      )
      AND i.fecha_incidente_aproximada >= (COALESCE(target_fecha, CURRENT_DATE) - make_interval(days => GREATEST(1, CEIL(safe_hours / 24.0)::integer)))
      AND i.fecha_incidente_aproximada <= (COALESCE(target_fecha, CURRENT_DATE) + make_interval(days => GREATEST(1, CEIL(safe_hours / 24.0)::integer)))
  )
  SELECT
    c.id,
    c.usuario_id,
    c.tipo_incidente,
    c.descripcion_corta,
    c.zona_texto,
    c.fecha_incidente_aproximada,
    c.franja_horaria,
    c.estado_validacion,
    c.fecha_creacion,
    c.distancia_metros,
    c.horas_diferencia
  FROM candidatos c
  WHERE c.distancia_metros <= safe_radius
    AND c.horas_diferencia <= safe_hours
  ORDER BY c.distancia_metros ASC, c.horas_diferencia ASC, c.fecha_creacion DESC
  LIMIT 5;
END;
$$;

CREATE TABLE IF NOT EXISTS public.audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid REFERENCES public.perfiles_usuarios(id) ON DELETE SET NULL,
  actor_role text,
  action text NOT NULL,
  target_table text NOT NULL,
  target_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_events_created_at
  ON public.audit_events (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_events_actor_created_at
  ON public.audit_events (actor_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_events_target_table_created_at
  ON public.audit_events (target_table, created_at DESC);

ALTER TABLE public.audit_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "audit_events_staff_select" ON public.audit_events;
CREATE POLICY "audit_events_staff_select" ON public.audit_events
  FOR SELECT TO authenticated
  USING (public.es_staff());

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
  actor_role_value text;
BEGIN
  IF NULLIF(BTRIM(COALESCE(event_action, '')), '') IS NULL THEN
    RETURN;
  END IF;

  IF actor_id IS NOT NULL THEN
    SELECT p.rol::text
    INTO actor_role_value
    FROM public.perfiles_usuarios p
    WHERE p.id = actor_id;
  END IF;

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
    COALESCE(actor_role_value, 'desconocido'),
    event_action,
    COALESCE(event_target_table, 'unknown'),
    event_target_id,
    COALESCE(event_metadata, '{}'::jsonb),
    NOW()
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.audit_incidentes_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.write_audit_event(
      'created',
      'incidentes',
      NEW.id,
      jsonb_build_object(
        'owner_user_id', NEW.usuario_id,
        'tipo_incidente', NEW.tipo_incidente,
        'descripcion_corta', COALESCE(NEW.descripcion_corta, ''),
        'zona_texto', COALESCE(NEW.zona_texto, ''),
        'fecha_incidente_aproximada', NEW.fecha_incidente_aproximada,
        'franja_horaria', NEW.franja_horaria,
        'estado_validacion', NEW.estado_validacion
      )
    );
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.estado_validacion IS DISTINCT FROM OLD.estado_validacion THEN
      PERFORM public.write_audit_event(
        'moderated',
        'incidentes',
        NEW.id,
        jsonb_build_object(
          'owner_user_id', NEW.usuario_id,
          'tipo_incidente', NEW.tipo_incidente,
          'descripcion_corta', COALESCE(NEW.descripcion_corta, ''),
          'previous_validation', OLD.estado_validacion,
          'next_validation', NEW.estado_validacion
        )
      );
    ELSE
      PERFORM public.write_audit_event(
        'updated',
        'incidentes',
        NEW.id,
        jsonb_build_object(
          'owner_user_id', NEW.usuario_id,
          'tipo_incidente', NEW.tipo_incidente,
          'descripcion_corta', COALESCE(NEW.descripcion_corta, ''),
          'zona_texto', COALESCE(NEW.zona_texto, '')
        )
      );
    END IF;
    RETURN NEW;
  END IF;

  PERFORM public.write_audit_event(
    'deleted',
    'incidentes',
    OLD.id,
    jsonb_build_object(
      'owner_user_id', OLD.usuario_id,
      'tipo_incidente', OLD.tipo_incidente,
      'descripcion_corta', COALESCE(OLD.descripcion_corta, '')
    )
  );
  RETURN OLD;
END;
$$;

CREATE OR REPLACE FUNCTION public.audit_public_reports_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.write_audit_event(
      'created',
      'incidencias_publicas',
      NEW.id,
      jsonb_build_object(
        'owner_user_id', NEW.usuario_id,
        'tipo_incidencia', NEW.tipo_incidencia,
        'descripcion', COALESCE(NEW.descripcion, ''),
        'estado', NEW.estado,
        'estado_validacion', NEW.estado_validacion
      )
    );
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.estado_validacion IS DISTINCT FROM OLD.estado_validacion THEN
      PERFORM public.write_audit_event(
        'moderated',
        'incidencias_publicas',
        NEW.id,
        jsonb_build_object(
          'owner_user_id', NEW.usuario_id,
          'tipo_incidencia', NEW.tipo_incidencia,
          'descripcion', COALESCE(NEW.descripcion, ''),
          'previous_validation', OLD.estado_validacion,
          'next_validation', NEW.estado_validacion
        )
      );
    ELSIF NEW.estado IS DISTINCT FROM OLD.estado THEN
      PERFORM public.write_audit_event(
        'status_changed',
        'incidencias_publicas',
        NEW.id,
        jsonb_build_object(
          'owner_user_id', NEW.usuario_id,
          'tipo_incidencia', NEW.tipo_incidencia,
          'descripcion', COALESCE(NEW.descripcion, ''),
          'previous_status', OLD.estado,
          'next_status', NEW.estado
        )
      );
    ELSE
      PERFORM public.write_audit_event(
        'updated',
        'incidencias_publicas',
        NEW.id,
        jsonb_build_object(
          'owner_user_id', NEW.usuario_id,
          'tipo_incidencia', NEW.tipo_incidencia,
          'descripcion', COALESCE(NEW.descripcion, ''),
          'estado', NEW.estado
        )
      );
    END IF;
    RETURN NEW;
  END IF;

  PERFORM public.write_audit_event(
    'deleted',
    'incidencias_publicas',
    OLD.id,
    jsonb_build_object(
      'owner_user_id', OLD.usuario_id,
      'tipo_incidencia', OLD.tipo_incidencia,
      'descripcion', COALESCE(OLD.descripcion, '')
    )
  );
  RETURN OLD;
END;
$$;

CREATE OR REPLACE FUNCTION public.audit_timos_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.write_audit_event(
      'created',
      'timos',
      NEW.id,
      jsonb_build_object(
        'owner_user_id', NEW.usuario_id,
        'tipo_timo', NEW.tipo_timo,
        'titulo', COALESCE(NEW.titulo, ''),
        'estado_validacion', NEW.estado_validacion
      )
    );
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.estado_validacion IS DISTINCT FROM OLD.estado_validacion THEN
      PERFORM public.write_audit_event(
        'moderated',
        'timos',
        NEW.id,
        jsonb_build_object(
          'owner_user_id', NEW.usuario_id,
          'tipo_timo', NEW.tipo_timo,
          'titulo', COALESCE(NEW.titulo, ''),
          'previous_validation', OLD.estado_validacion,
          'next_validation', NEW.estado_validacion
        )
      );
    ELSE
      PERFORM public.write_audit_event(
        'updated',
        'timos',
        NEW.id,
        jsonb_build_object(
          'owner_user_id', NEW.usuario_id,
          'tipo_timo', NEW.tipo_timo,
          'titulo', COALESCE(NEW.titulo, '')
        )
      );
    END IF;
    RETURN NEW;
  END IF;

  PERFORM public.write_audit_event(
    'deleted',
    'timos',
    OLD.id,
    jsonb_build_object(
      'owner_user_id', OLD.usuario_id,
      'tipo_timo', OLD.tipo_timo,
      'titulo', COALESCE(OLD.titulo, '')
    )
  );
  RETURN OLD;
END;
$$;

CREATE OR REPLACE FUNCTION public.audit_marketplace_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.write_audit_event(
      'created',
      'anuncios_mercado',
      NEW.id,
      jsonb_build_object(
        'owner_user_id', NEW.usuario_id,
        'titulo', COALESCE(NEW.titulo, ''),
        'tipo_operacion', NEW.tipo_operacion,
        'categoria', NEW.categoria,
        'activo', NEW.activo,
        'estado_publicacion', NEW.estado_publicacion
      )
    );
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.activo IS DISTINCT FROM OLD.activo THEN
      PERFORM public.write_audit_event(
        'visibility_changed',
        'anuncios_mercado',
        NEW.id,
        jsonb_build_object(
          'owner_user_id', NEW.usuario_id,
          'titulo', COALESCE(NEW.titulo, ''),
          'previous_visibility', OLD.activo,
          'next_visibility', NEW.activo,
          'estado_publicacion', NEW.estado_publicacion
        )
      );
    ELSIF NEW.estado_publicacion IS DISTINCT FROM OLD.estado_publicacion THEN
      PERFORM public.write_audit_event(
        'status_changed',
        'anuncios_mercado',
        NEW.id,
        jsonb_build_object(
          'owner_user_id', NEW.usuario_id,
          'titulo', COALESCE(NEW.titulo, ''),
          'tipo_operacion', NEW.tipo_operacion,
          'previous_status', OLD.estado_publicacion,
          'next_status', NEW.estado_publicacion
        )
      );
    ELSE
      PERFORM public.write_audit_event(
        'updated',
        'anuncios_mercado',
        NEW.id,
        jsonb_build_object(
          'owner_user_id', NEW.usuario_id,
          'titulo', COALESCE(NEW.titulo, ''),
          'tipo_operacion', NEW.tipo_operacion,
          'categoria', NEW.categoria,
          'estado_publicacion', NEW.estado_publicacion
        )
      );
    END IF;
    RETURN NEW;
  END IF;

  PERFORM public.write_audit_event(
    'deleted',
    'anuncios_mercado',
    OLD.id,
    jsonb_build_object(
      'owner_user_id', OLD.usuario_id,
      'titulo', COALESCE(OLD.titulo, ''),
      'tipo_operacion', OLD.tipo_operacion,
      'estado_publicacion', OLD.estado_publicacion
    )
  );
  RETURN OLD;
END;
$$;

CREATE OR REPLACE FUNCTION public.audit_suggestions_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.write_audit_event(
      'created',
      'buzon_sugerencias',
      NEW.id,
      jsonb_build_object(
        'owner_user_id', NEW.usuario_id,
        'titulo', COALESCE(NEW.titulo, ''),
        'tipo', NEW.tipo,
        'estado', NEW.estado
      )
    );
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.estado IS DISTINCT FROM OLD.estado OR COALESCE(NEW.respuesta_admin, '') IS DISTINCT FROM COALESCE(OLD.respuesta_admin, '') THEN
      PERFORM public.write_audit_event(
        'moderated',
        'buzon_sugerencias',
        NEW.id,
        jsonb_build_object(
          'owner_user_id', NEW.usuario_id,
          'titulo', COALESCE(NEW.titulo, ''),
          'tipo', NEW.tipo,
          'previous_status', OLD.estado,
          'next_status', NEW.estado,
          'has_response', NULLIF(BTRIM(COALESCE(NEW.respuesta_admin, '')), '') IS NOT NULL
        )
      );
    ELSE
      PERFORM public.write_audit_event(
        'updated',
        'buzon_sugerencias',
        NEW.id,
        jsonb_build_object(
          'owner_user_id', NEW.usuario_id,
          'titulo', COALESCE(NEW.titulo, ''),
          'tipo', NEW.tipo,
          'estado', NEW.estado
        )
      );
    END IF;
    RETURN NEW;
  END IF;

  PERFORM public.write_audit_event(
    'deleted',
    'buzon_sugerencias',
    OLD.id,
    jsonb_build_object(
      'owner_user_id', OLD.usuario_id,
      'titulo', COALESCE(OLD.titulo, ''),
      'tipo', OLD.tipo
    )
  );
  RETURN OLD;
END;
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
      'answers_count', COALESCE(jsonb_object_length(COALESCE(NEW.datos_json, '{}'::jsonb)), 0)
    )
  );
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.audit_profile_role_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.rol IS DISTINCT FROM OLD.rol THEN
    PERFORM public.write_audit_event(
      'role_changed',
      'perfiles_usuarios',
      NEW.id,
      jsonb_build_object(
        'owner_user_id', NEW.id,
        'nombre', COALESCE(NEW.nombre, ''),
        'previous_role', OLD.rol,
        'next_role', NEW.rol
      )
    );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_incidentes_changes ON public.incidentes;
CREATE TRIGGER trg_audit_incidentes_changes
AFTER INSERT OR UPDATE OR DELETE ON public.incidentes
FOR EACH ROW
EXECUTE FUNCTION public.audit_incidentes_changes();

DROP TRIGGER IF EXISTS trg_audit_public_reports_changes ON public.incidencias_publicas;
CREATE TRIGGER trg_audit_public_reports_changes
AFTER INSERT OR UPDATE OR DELETE ON public.incidencias_publicas
FOR EACH ROW
EXECUTE FUNCTION public.audit_public_reports_changes();

DROP TRIGGER IF EXISTS trg_audit_timos_changes ON public.timos;
CREATE TRIGGER trg_audit_timos_changes
AFTER INSERT OR UPDATE OR DELETE ON public.timos
FOR EACH ROW
EXECUTE FUNCTION public.audit_timos_changes();

DROP TRIGGER IF EXISTS trg_audit_marketplace_changes ON public.anuncios_mercado;
CREATE TRIGGER trg_audit_marketplace_changes
AFTER INSERT OR UPDATE OR DELETE ON public.anuncios_mercado
FOR EACH ROW
EXECUTE FUNCTION public.audit_marketplace_changes();

DROP TRIGGER IF EXISTS trg_audit_suggestions_changes ON public.buzon_sugerencias;
CREATE TRIGGER trg_audit_suggestions_changes
AFTER INSERT OR UPDATE OR DELETE ON public.buzon_sugerencias
FOR EACH ROW
EXECUTE FUNCTION public.audit_suggestions_changes();

DROP TRIGGER IF EXISTS trg_audit_checklist_changes ON public.checklist_respuestas;
CREATE TRIGGER trg_audit_checklist_changes
AFTER INSERT ON public.checklist_respuestas
FOR EACH ROW
EXECUTE FUNCTION public.audit_checklist_changes();

DROP TRIGGER IF EXISTS trg_audit_profile_role_changes ON public.perfiles_usuarios;
CREATE TRIGGER trg_audit_profile_role_changes
AFTER UPDATE OF rol ON public.perfiles_usuarios
FOR EACH ROW
EXECUTE FUNCTION public.audit_profile_role_changes();

CREATE OR REPLACE FUNCTION public.get_admin_audit_timeline(
  filter_user_id uuid DEFAULT NULL,
  filter_resource text DEFAULT NULL,
  filter_action text DEFAULT NULL,
  fecha_inicio timestamptz DEFAULT NULL,
  fecha_fin timestamptz DEFAULT NULL,
  limit_count integer DEFAULT 150
)
RETURNS TABLE (
  id uuid,
  created_at timestamptz,
  actor_user_id uuid,
  actor_name text,
  actor_role text,
  action text,
  target_table text,
  target_id uuid,
  metadata jsonb
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  safe_limit integer := LEAST(GREATEST(COALESCE(limit_count, 150), 1), 300);
BEGIN
  IF NOT public.es_staff() THEN
    RAISE EXCEPTION 'No autorizado.'
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    ae.id,
    ae.created_at,
    ae.actor_user_id,
    actor_profile.nombre::text AS actor_name,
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
    )
    AND (NULLIF(BTRIM(filter_resource), '') IS NULL OR ae.target_table = filter_resource)
    AND (NULLIF(BTRIM(filter_action), '') IS NULL OR ae.action = filter_action)
    AND (fecha_inicio IS NULL OR ae.created_at >= fecha_inicio)
    AND (fecha_fin IS NULL OR ae.created_at <= fecha_fin)
  ORDER BY ae.created_at DESC
  LIMIT safe_limit;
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
  latest_checklist record;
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

  SELECT
    cr.id,
    cr.nivel_exposicion_calculado,
    cr.datos_json,
    cr.fecha_respuesta
  INTO latest_checklist
  FROM public.checklist_respuestas cr
  WHERE cr.usuario_id = target_user_id
  ORDER BY cr.fecha_respuesta DESC
  LIMIT 1;

  IF latest_checklist.id IS NOT NULL THEN
    answers_count := COALESCE(jsonb_object_length(COALESCE(latest_checklist.datos_json, '{}'::jsonb)), 0);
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

GRANT EXECUTE ON FUNCTION public.get_marketplace_public_page(text, public.categoria_mercado, public.tipo_operacion, numeric, numeric, integer, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.count_marketplace_public_page(text, public.categoria_mercado, public.tipo_operacion, numeric, numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_marketplace_contact(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.marketplace_status_label(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.find_similar_incidentes(double precision, double precision, text, date, text, integer, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_admin_audit_timeline(uuid, text, text, timestamptz, timestamptz, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_home_snapshot(uuid) TO authenticated;
