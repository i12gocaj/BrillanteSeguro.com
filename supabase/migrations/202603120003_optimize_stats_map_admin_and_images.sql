CREATE INDEX IF NOT EXISTS idx_timos_fecha_suceso
ON public.timos(fecha_suceso DESC);

CREATE INDEX IF NOT EXISTS idx_timos_coords
ON public.timos(latitud_mostrada, longitud_mostrada);

CREATE INDEX IF NOT EXISTS idx_incidencias_publicas_fecha_detectada
ON public.incidencias_publicas(fecha_detectada DESC);

CREATE INDEX IF NOT EXISTS idx_incidencias_publicas_coords
ON public.incidencias_publicas(latitud_mostrada, longitud_mostrada);

CREATE INDEX IF NOT EXISTS idx_animales_perdidos_coords
ON public.animales_perdidos(latitud_mostrada, longitud_mostrada);

CREATE OR REPLACE FUNCTION public.get_statistics_snapshot(
  fecha_inicio date DEFAULT NULL,
  fecha_fin date DEFAULT NULL
) RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  WITH incidentes_filtrados AS (
    SELECT tipo_incidente::text AS key, franja_horaria::text AS franja
    FROM public.incidentes
    WHERE estado_validacion = 'validado'
      AND (fecha_inicio IS NULL OR fecha_incidente_aproximada >= fecha_inicio)
      AND (fecha_fin IS NULL OR fecha_incidente_aproximada <= fecha_fin)
  ),
  publicas_filtradas AS (
    SELECT tipo_incidencia::text AS key, estado::text AS estado
    FROM public.incidencias_publicas
    WHERE estado_validacion = 'validado'
      AND (fecha_inicio IS NULL OR fecha_creacion::date >= fecha_inicio)
      AND (fecha_fin IS NULL OR fecha_creacion::date <= fecha_fin)
  ),
  timos_filtrados AS (
    SELECT tipo_timo::text AS key
    FROM public.timos
    WHERE estado_validacion = 'validado'
      AND (fecha_inicio IS NULL OR fecha_suceso >= fecha_inicio)
      AND (fecha_fin IS NULL OR fecha_suceso <= fecha_fin)
  ),
  mercado_filtrado AS (
    SELECT categoria::text AS categoria_key, tipo_operacion::text AS operacion_key
    FROM public.anuncios_mercado
    WHERE activo = TRUE
      AND (fecha_inicio IS NULL OR fecha_creacion::date >= fecha_inicio)
      AND (fecha_fin IS NULL OR fecha_creacion::date <= fecha_fin)
  ),
  mascotas_filtradas AS (
    SELECT COUNT(*)::bigint AS total
    FROM public.animales_perdidos
    WHERE encontrado = FALSE
      AND (fecha_inicio IS NULL OR fecha_desaparicion >= fecha_inicio)
      AND (fecha_fin IS NULL OR fecha_desaparicion <= fecha_fin)
  ),
  incidentes_por_tipo AS (
    SELECT key, COUNT(*)::bigint AS value
    FROM incidentes_filtrados
    GROUP BY key
  ),
  incidentes_por_franja AS (
    SELECT franja AS key, COUNT(*)::bigint AS value
    FROM incidentes_filtrados
    GROUP BY franja
  ),
  publicas_por_tipo AS (
    SELECT key, COUNT(*)::bigint AS value
    FROM publicas_filtradas
    GROUP BY key
  ),
  publicas_por_estado AS (
    SELECT estado AS key, COUNT(*)::bigint AS value
    FROM publicas_filtradas
    GROUP BY estado
  ),
  timos_por_tipo AS (
    SELECT key, COUNT(*)::bigint AS value
    FROM timos_filtrados
    GROUP BY key
  ),
  mercado_por_categoria AS (
    SELECT categoria_key AS key, COUNT(*)::bigint AS value
    FROM mercado_filtrado
    GROUP BY categoria_key
  ),
  mercado_por_operacion AS (
    SELECT operacion_key AS key, COUNT(*)::bigint AS value
    FROM mercado_filtrado
    GROUP BY operacion_key
  ),
  metricas AS (
    SELECT
      (SELECT COUNT(*)::bigint FROM incidentes_filtrados) AS total_seguridad,
      (SELECT COUNT(*)::bigint FROM publicas_filtradas) AS total_publicas,
      (SELECT COUNT(*)::bigint FROM timos_filtrados) AS total_timos,
      COALESCE((SELECT total FROM mascotas_filtradas), 0) AS total_mascotas,
      (SELECT COUNT(*)::bigint FROM mercado_filtrado) AS total_mercado,
      COALESCE((SELECT value FROM publicas_por_estado WHERE key = 'solucionada'), 0) AS solucionadas
  )
  SELECT jsonb_build_object(
    'metrics', (
      SELECT jsonb_build_object(
        'total', total_seguridad + total_publicas + total_timos + total_mascotas + total_mercado,
        'totalSeguridad', total_seguridad,
        'totalPublicas', total_publicas,
        'totalTimos', total_timos,
        'totalMascotas', total_mascotas,
        'totalMercado', total_mercado,
        'solucionadas', solucionadas,
        'sinResolver', GREATEST(total_publicas - solucionadas, 0),
        'tasaSolucion', CASE
          WHEN total_publicas > 0 THEN ROUND((solucionadas::numeric / total_publicas::numeric) * 100)
          ELSE 0
        END,
        'mascotasActivas', total_mascotas,
        'mercadoActivos', total_mercado
      )
      FROM metricas
    ),
    'incidentesPorTipo', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('key', key, 'value', value) ORDER BY key)
      FROM incidentes_por_tipo
    ), '[]'::jsonb),
    'incidentesPorFranja', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('key', key, 'value', value) ORDER BY key)
      FROM incidentes_por_franja
    ), '[]'::jsonb),
    'publicasPorTipo', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('key', key, 'value', value) ORDER BY key)
      FROM publicas_por_tipo
    ), '[]'::jsonb),
    'publicasPorEstado', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('key', key, 'value', value) ORDER BY key)
      FROM publicas_por_estado
    ), '[]'::jsonb),
    'timosPorTipo', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('key', key, 'value', value) ORDER BY key)
      FROM timos_por_tipo
    ), '[]'::jsonb),
    'mercadoPorCategoria', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('key', key, 'value', value) ORDER BY key)
      FROM mercado_por_categoria
    ), '[]'::jsonb),
    'mercadoPorOperacion', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('key', key, 'value', value) ORDER BY key)
      FROM mercado_por_operacion
    ), '[]'::jsonb),
    'mascotasActivas', COALESCE((SELECT total FROM mascotas_filtradas), 0)
  );
$$;

CREATE OR REPLACE FUNCTION public.get_admin_overview_counts()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.es_staff() THEN
    RAISE EXCEPTION 'No autorizado'
      USING ERRCODE = '42501';
  END IF;

  RETURN jsonb_build_object(
    'incidentes', (SELECT COUNT(*)::bigint FROM public.incidentes),
    'incidencias', (SELECT COUNT(*)::bigint FROM public.incidencias_publicas),
    'timos', (SELECT COUNT(*)::bigint FROM public.timos),
    'mascotas', (SELECT COUNT(*)::bigint FROM public.animales_perdidos),
    'mercado', (SELECT COUNT(*)::bigint FROM public.anuncios_mercado),
    'sugerencias', (SELECT COUNT(*)::bigint FROM public.buzon_sugerencias)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_dashboard_stats()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  start_of_month timestamptz := date_trunc('month', now());
  incidentes_mes bigint;
  publicas_mes bigint;
  timos_mes bigint;
  mascotas_mes bigint;
BEGIN
  IF NOT public.es_staff() THEN
    RAISE EXCEPTION 'No autorizado'
      USING ERRCODE = '42501';
  END IF;

  SELECT COUNT(*)::bigint
  INTO incidentes_mes
  FROM public.incidentes
  WHERE estado_validacion = 'validado'
    AND fecha_creacion >= start_of_month;

  SELECT COUNT(*)::bigint
  INTO publicas_mes
  FROM public.incidencias_publicas
  WHERE estado_validacion = 'validado'
    AND fecha_creacion >= start_of_month;

  SELECT COUNT(*)::bigint
  INTO timos_mes
  FROM public.timos
  WHERE estado_validacion = 'validado'
    AND fecha_creacion >= start_of_month;

  SELECT COUNT(*)::bigint
  INTO mascotas_mes
  FROM public.animales_perdidos
  WHERE encontrado = FALSE
    AND created_at >= start_of_month;

  RETURN jsonb_build_object(
    'actividadMes', incidentes_mes + publicas_mes + timos_mes + mascotas_mes,
    'avisosVisiblesMes', incidentes_mes + publicas_mes + timos_mes + mascotas_mes,
    'seguridadActivos', (SELECT COUNT(*)::bigint FROM public.incidentes WHERE estado_validacion = 'validado'),
    'timosActivos', (SELECT COUNT(*)::bigint FROM public.timos WHERE estado_validacion = 'validado'),
    'incidenciasAbiertas', (
      SELECT COUNT(*)::bigint
      FROM public.incidencias_publicas
      WHERE estado_validacion = 'validado'
        AND estado <> 'solucionada'
    ),
    'mascotasActivas', (SELECT COUNT(*)::bigint FROM public.animales_perdidos WHERE encontrado = FALSE),
    'mercadoActivos', (SELECT COUNT(*)::bigint FROM public.anuncios_mercado WHERE activo = TRUE)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_map_points(
  current_user_id uuid,
  category_filter text DEFAULT NULL,
  type_filter text DEFAULT NULL,
  franja_filter text DEFAULT NULL,
  fecha_inicio date DEFAULT NULL,
  fecha_fin date DEFAULT NULL,
  north_bound double precision DEFAULT NULL,
  south_bound double precision DEFAULT NULL,
  east_bound double precision DEFAULT NULL,
  west_bound double precision DEFAULT NULL
) RETURNS TABLE (
  id uuid,
  item_kind text,
  subtype text,
  latitud_mostrada double precision,
  longitud_mostrada double precision,
  fecha_evento date,
  fecha_creacion timestamptz,
  franja_horaria text,
  zona_texto text,
  estado_validacion text,
  usuario_id uuid,
  titulo text,
  descripcion text,
  url_foto text,
  hay_denuncia boolean,
  hay_camaras_cerca boolean,
  estado text,
  encontrado boolean
)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT *
  FROM (
    SELECT
      i.id,
      'incidente'::text AS item_kind,
      i.tipo_incidente::text AS subtype,
      i.latitud_mostrada::double precision AS latitud_mostrada,
      i.longitud_mostrada::double precision AS longitud_mostrada,
      i.fecha_incidente_aproximada AS fecha_evento,
      i.fecha_creacion,
      i.franja_horaria::text AS franja_horaria,
      i.zona_texto,
      i.estado_validacion::text AS estado_validacion,
      i.usuario_id,
      NULL::text AS titulo,
      i.descripcion_corta AS descripcion,
      i.url_foto,
      i.hay_denuncia,
      i.hay_camaras_cerca,
      NULL::text AS estado,
      NULL::boolean AS encontrado
    FROM public.incidentes i
    WHERE (NULLIF(BTRIM(category_filter), '') IS NULL OR category_filter = 'seguridad')
      AND (NULLIF(BTRIM(type_filter), '') IS NULL OR i.tipo_incidente::text = type_filter)
      AND (NULLIF(BTRIM(franja_filter), '') IS NULL OR i.franja_horaria::text = franja_filter)
      AND (fecha_inicio IS NULL OR i.fecha_incidente_aproximada >= fecha_inicio)
      AND (fecha_fin IS NULL OR i.fecha_incidente_aproximada <= fecha_fin)
      AND i.latitud_mostrada IS NOT NULL
      AND i.longitud_mostrada IS NOT NULL
      AND (south_bound IS NULL OR i.latitud_mostrada::double precision >= south_bound)
      AND (north_bound IS NULL OR i.latitud_mostrada::double precision <= north_bound)
      AND (west_bound IS NULL OR i.longitud_mostrada::double precision >= west_bound)
      AND (east_bound IS NULL OR i.longitud_mostrada::double precision <= east_bound)
      AND (
        i.estado_validacion = 'validado'
        OR (
          current_user_id IS NOT NULL
          AND i.usuario_id = current_user_id
          AND i.estado_validacion <> 'rechazado'
        )
      )

    UNION ALL

    SELECT
      t.id,
      'timo'::text AS item_kind,
      t.tipo_timo::text AS subtype,
      t.latitud_mostrada::double precision AS latitud_mostrada,
      t.longitud_mostrada::double precision AS longitud_mostrada,
      t.fecha_suceso AS fecha_evento,
      t.fecha_creacion,
      NULL::text AS franja_horaria,
      t.zona_texto,
      t.estado_validacion::text AS estado_validacion,
      t.usuario_id,
      t.titulo,
      t.descripcion,
      t.url_foto,
      NULL::boolean AS hay_denuncia,
      NULL::boolean AS hay_camaras_cerca,
      NULL::text AS estado,
      NULL::boolean AS encontrado
    FROM public.timos t
    WHERE (NULLIF(BTRIM(category_filter), '') IS NULL OR category_filter = 'timos')
      AND (NULLIF(BTRIM(type_filter), '') IS NULL OR t.tipo_timo::text = type_filter)
      AND (fecha_inicio IS NULL OR t.fecha_suceso >= fecha_inicio)
      AND (fecha_fin IS NULL OR t.fecha_suceso <= fecha_fin)
      AND t.latitud_mostrada IS NOT NULL
      AND t.longitud_mostrada IS NOT NULL
      AND (south_bound IS NULL OR t.latitud_mostrada::double precision >= south_bound)
      AND (north_bound IS NULL OR t.latitud_mostrada::double precision <= north_bound)
      AND (west_bound IS NULL OR t.longitud_mostrada::double precision >= west_bound)
      AND (east_bound IS NULL OR t.longitud_mostrada::double precision <= east_bound)
      AND t.estado_validacion = 'validado'

    UNION ALL

    SELECT
      p.id,
      'publica'::text AS item_kind,
      p.tipo_incidencia::text AS subtype,
      p.latitud_mostrada::double precision AS latitud_mostrada,
      p.longitud_mostrada::double precision AS longitud_mostrada,
      p.fecha_detectada AS fecha_evento,
      p.fecha_creacion,
      NULL::text AS franja_horaria,
      p.zona_texto,
      p.estado_validacion::text AS estado_validacion,
      p.usuario_id,
      NULL::text AS titulo,
      p.descripcion,
      p.url_foto,
      NULL::boolean AS hay_denuncia,
      NULL::boolean AS hay_camaras_cerca,
      p.estado::text AS estado,
      NULL::boolean AS encontrado
    FROM public.incidencias_publicas p
    WHERE (NULLIF(BTRIM(category_filter), '') IS NULL OR category_filter = 'via_publica')
      AND (NULLIF(BTRIM(type_filter), '') IS NULL OR p.tipo_incidencia::text = type_filter)
      AND (fecha_inicio IS NULL OR p.fecha_detectada >= fecha_inicio)
      AND (fecha_fin IS NULL OR p.fecha_detectada <= fecha_fin)
      AND p.latitud_mostrada IS NOT NULL
      AND p.longitud_mostrada IS NOT NULL
      AND (south_bound IS NULL OR p.latitud_mostrada::double precision >= south_bound)
      AND (north_bound IS NULL OR p.latitud_mostrada::double precision <= north_bound)
      AND (west_bound IS NULL OR p.longitud_mostrada::double precision >= west_bound)
      AND (east_bound IS NULL OR p.longitud_mostrada::double precision <= east_bound)
      AND p.estado_validacion = 'validado'
      AND p.estado <> 'solucionada'

    UNION ALL

    SELECT
      a.id,
      'mascota'::text AS item_kind,
      'mascota'::text AS subtype,
      a.latitud_mostrada::double precision AS latitud_mostrada,
      a.longitud_mostrada::double precision AS longitud_mostrada,
      a.fecha_desaparicion AS fecha_evento,
      a.created_at AS fecha_creacion,
      NULL::text AS franja_horaria,
      a.zona_texto,
      NULL::text AS estado_validacion,
      a.usuario_id,
      a.nombre_animal AS titulo,
      a.descripcion,
      a.url_foto,
      NULL::boolean AS hay_denuncia,
      NULL::boolean AS hay_camaras_cerca,
      NULL::text AS estado,
      a.encontrado
    FROM public.animales_perdidos a
    WHERE (NULLIF(BTRIM(category_filter), '') IS NULL OR category_filter = 'mascotas')
      AND (fecha_inicio IS NULL OR a.fecha_desaparicion >= fecha_inicio)
      AND (fecha_fin IS NULL OR a.fecha_desaparicion <= fecha_fin)
      AND a.latitud_mostrada IS NOT NULL
      AND a.longitud_mostrada IS NOT NULL
      AND (south_bound IS NULL OR a.latitud_mostrada::double precision >= south_bound)
      AND (north_bound IS NULL OR a.latitud_mostrada::double precision <= north_bound)
      AND (west_bound IS NULL OR a.longitud_mostrada::double precision >= west_bound)
      AND (east_bound IS NULL OR a.longitud_mostrada::double precision <= east_bound)
      AND a.encontrado = FALSE
  ) AS points
  ORDER BY fecha_evento DESC NULLS LAST, fecha_creacion DESC NULLS LAST;
$$;

GRANT EXECUTE ON FUNCTION public.get_statistics_snapshot(date, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_map_points(uuid, text, text, text, date, date, double precision, double precision, double precision, double precision) TO authenticated;

REVOKE ALL ON FUNCTION public.get_admin_overview_counts() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_admin_overview_counts() TO authenticated;

REVOKE ALL ON FUNCTION public.get_dashboard_stats() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_dashboard_stats() TO authenticated;
