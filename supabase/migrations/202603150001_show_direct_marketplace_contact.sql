DROP FUNCTION IF EXISTS public.get_marketplace_public_page(
  text,
  public.categoria_mercado,
  public.tipo_operacion,
  numeric,
  numeric,
  integer,
  integer
);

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
  contacto_telefono text,
  contacto_email text,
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
      WHEN am.mostrar_contacto_telefono AND NULLIF(BTRIM(am.contacto_telefono), '') IS NOT NULL THEN am.contacto_telefono
      ELSE NULL
    END AS contacto_telefono,
    CASE
      WHEN am.mostrar_contacto_email AND NULLIF(BTRIM(am.contacto_email), '') IS NOT NULL THEN am.contacto_email
      ELSE NULL
    END AS contacto_email,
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

GRANT EXECUTE ON FUNCTION public.get_marketplace_public_page(text, public.categoria_mercado, public.tipo_operacion, numeric, numeric, integer, integer) TO authenticated;
