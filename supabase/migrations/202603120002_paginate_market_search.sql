CREATE OR REPLACE FUNCTION public.buscar_mercado_paginado(
  termino_busqueda text,
  filtro_categoria public.categoria_mercado DEFAULT NULL,
  filtro_operacion public.tipo_operacion DEFAULT NULL,
  precio_min numeric DEFAULT NULL,
  precio_max numeric DEFAULT NULL,
  page_number integer DEFAULT 1,
  page_size integer DEFAULT 12
) RETURNS SETOF public.anuncios_mercado
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT am.*
  FROM public.anuncios_mercado am
  WHERE am.activo = TRUE
    AND am.estado_validacion = 'validado'
    AND (
      NULLIF(BTRIM(termino_busqueda), '') IS NULL
      OR unaccent(COALESCE(am.titulo, '')) ILIKE '%' || unaccent(BTRIM(termino_busqueda)) || '%'
      OR unaccent(COALESCE(am.descripcion, '')) ILIKE '%' || unaccent(BTRIM(termino_busqueda)) || '%'
    )
    AND (filtro_categoria IS NULL OR am.categoria = filtro_categoria)
    AND (filtro_operacion IS NULL OR am.tipo_operacion = filtro_operacion)
    AND (precio_min IS NULL OR am.precio >= precio_min)
    AND (precio_max IS NULL OR am.precio <= precio_max)
  ORDER BY am.fecha_creacion DESC
  OFFSET (GREATEST(COALESCE(page_number, 1), 1) - 1) * GREATEST(COALESCE(page_size, 12), 1)
  LIMIT GREATEST(COALESCE(page_size, 12), 1);
$$;

CREATE OR REPLACE FUNCTION public.contar_busqueda_mercado(
  termino_busqueda text,
  filtro_categoria public.categoria_mercado DEFAULT NULL,
  filtro_operacion public.tipo_operacion DEFAULT NULL,
  precio_min numeric DEFAULT NULL,
  precio_max numeric DEFAULT NULL
) RETURNS bigint
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT COUNT(*)::bigint
  FROM public.anuncios_mercado am
  WHERE am.activo = TRUE
    AND am.estado_validacion = 'validado'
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
