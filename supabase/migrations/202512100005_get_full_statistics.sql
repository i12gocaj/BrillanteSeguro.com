-- Function to get comprehensive statistics
CREATE OR REPLACE FUNCTION get_full_statistics(
  fecha_inicio DATE DEFAULT NULL,
  fecha_fin DATE DEFAULT NULL
) RETURNS TABLE (
  tipo_general TEXT,
  tipo_especifico TEXT,
  total BIGINT,
  estado TEXT
) AS $$
BEGIN
  RETURN QUERY
  -- 1. Incidentes de Seguridad
  SELECT 
    'seguridad'::TEXT as tipo_general,
    tipo_incidente::TEXT as tipo_especifico,
    count(*)::BIGINT as total,
    'validado'::TEXT as estado
  FROM incidentes
  WHERE estado_validacion = 'validado'
    AND (fecha_inicio IS NULL OR fecha_incidente_aproximada >= fecha_inicio)
    AND (fecha_fin IS NULL OR fecha_incidente_aproximada <= fecha_fin)
  GROUP BY tipo_incidente

  UNION ALL

  -- 2. Incidencias Públicas
  SELECT 
    'publica'::TEXT as tipo_general,
    tipo_incidencia::TEXT as tipo_especifico,
    count(*)::BIGINT as total,
    estado::TEXT as estado
  FROM incidencias_publicas
  WHERE (fecha_inicio IS NULL OR fecha_creacion >= fecha_inicio)
    AND (fecha_fin IS NULL OR fecha_creacion <= fecha_fin)
  GROUP BY tipo_incidencia, estado

  UNION ALL

  -- 3. Timos
  SELECT 
    'timo'::TEXT as tipo_general,
    tipo_timo::TEXT as tipo_especifico,
    count(*)::BIGINT as total,
    'validado'::TEXT as estado
  FROM timos
  WHERE estado_validacion = 'validado'
    AND (fecha_inicio IS NULL OR fecha_suceso >= fecha_inicio)
    AND (fecha_fin IS NULL OR fecha_suceso <= fecha_fin)
  GROUP BY tipo_timo;
END;
$$ LANGUAGE plpgsql;
