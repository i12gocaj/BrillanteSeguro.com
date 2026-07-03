-- Enable unaccent extension for accent-insensitive search
CREATE EXTENSION IF NOT EXISTS unaccent;

-- Updated function for flexible partial matching
CREATE OR REPLACE FUNCTION buscar_mercado(
  termino_busqueda TEXT,
  filtro_categoria categoria_mercado DEFAULT NULL,
  filtro_operacion tipo_operacion DEFAULT NULL,
  precio_min NUMERIC DEFAULT NULL,
  precio_max NUMERIC DEFAULT NULL
) RETURNS SETOF anuncios_mercado AS $$
BEGIN
  RETURN QUERY
  SELECT am.*
  FROM anuncios_mercado am
  WHERE am.activo = TRUE
    AND am.estado_validacion = 'validado'
    AND (termino_busqueda IS NULL OR termino_busqueda = '' OR 
         -- Use ILIKE + unaccent for flexible substring matching
         -- E.g. "air" matches "AirPods", "télé" matches "television" (if unaccented logic holds)
         unaccent(am.titulo) ILIKE '%' || unaccent(termino_busqueda) || '%' OR 
         unaccent(am.descripcion) ILIKE '%' || unaccent(termino_busqueda) || '%')
    AND (filtro_categoria IS NULL OR am.categoria = filtro_categoria)
    AND (filtro_operacion IS NULL OR am.tipo_operacion = filtro_operacion)
    AND (precio_min IS NULL OR am.precio >= precio_min)
    AND (precio_max IS NULL OR am.precio <= precio_max)
  ORDER BY am.fecha_creacion DESC;
END;
$$ LANGUAGE plpgsql;
