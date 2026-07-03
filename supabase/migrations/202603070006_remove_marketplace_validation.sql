-- Remove marketplace validation as a business rule and keep listings immediate.

ALTER TABLE public.anuncios_mercado
ALTER COLUMN estado_validacion SET DEFAULT 'validado';

UPDATE public.anuncios_mercado
SET estado_validacion = 'validado'
WHERE estado_validacion IS DISTINCT FROM 'validado';

CREATE OR REPLACE FUNCTION public.reset_incidencia_publica_validation_on_owner_edit()
RETURNS trigger AS $$
BEGIN
  IF public.es_staff() THEN
    RETURN NEW;
  END IF;

  NEW.estado_validacion := OLD.estado_validacion;

  IF ROW(
    NEW.tipo_incidencia,
    NEW.descripcion,
    NEW.zona_texto,
    NEW.latitud_mostrada,
    NEW.longitud_mostrada,
    NEW.fecha_detectada,
    NEW.url_foto
  ) IS DISTINCT FROM ROW(
    OLD.tipo_incidencia,
    OLD.descripcion,
    OLD.zona_texto,
    OLD.latitud_mostrada,
    OLD.longitud_mostrada,
    OLD.fecha_detectada,
    OLD.url_foto
  ) THEN
    NEW.estado_validacion := 'pendiente';
  END IF;

  IF NEW.estado = 'solucionada' AND NEW.estado_validacion <> 'validado' THEN
    RAISE EXCEPTION 'La incidencia debe estar validada antes de marcarla como resuelta.'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION public.force_marketplace_validation_on_insert()
RETURNS trigger AS $$
BEGIN
  NEW.estado_validacion := 'validado';
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION public.reset_anuncio_validation_on_owner_edit()
RETURNS trigger AS $$
BEGIN
  NEW.estado_validacion := 'validado';
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP POLICY IF EXISTS "anuncios_select_active" ON public.anuncios_mercado;
CREATE POLICY "anuncios_select_active" ON public.anuncios_mercado
  FOR SELECT TO authenticated
  USING (activo = TRUE);

DROP POLICY IF EXISTS "fotos_select" ON public.fotos_anuncios;
CREATE POLICY "fotos_select" ON public.fotos_anuncios
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.anuncios_mercado am
      WHERE am.id = fotos_anuncios.anuncio_id
        AND (
          am.activo = TRUE
          OR am.usuario_id = auth.uid()
          OR public.es_staff()
        )
    )
  );

CREATE OR REPLACE FUNCTION public.buscar_mercado(
  termino_busqueda TEXT,
  filtro_categoria public.categoria_mercado DEFAULT NULL,
  filtro_operacion public.tipo_operacion DEFAULT NULL,
  precio_min NUMERIC DEFAULT NULL,
  precio_max NUMERIC DEFAULT NULL
) RETURNS SETOF public.anuncios_mercado AS $$
BEGIN
  RETURN QUERY
  SELECT am.*
  FROM public.anuncios_mercado am
  WHERE am.activo = TRUE
    AND (
      termino_busqueda IS NULL
      OR termino_busqueda = ''
      OR unaccent(am.titulo) ILIKE '%' || unaccent(termino_busqueda) || '%'
      OR unaccent(am.descripcion) ILIKE '%' || unaccent(termino_busqueda) || '%'
    )
    AND (filtro_categoria IS NULL OR am.categoria = filtro_categoria)
    AND (filtro_operacion IS NULL OR am.tipo_operacion = filtro_operacion)
    AND (precio_min IS NULL OR am.precio >= precio_min)
    AND (precio_max IS NULL OR am.precio <= precio_max)
  ORDER BY am.fecha_creacion DESC;
END;
$$ LANGUAGE plpgsql;
