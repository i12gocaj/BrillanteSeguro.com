-- Primero eliminamos la función anterior porque vamos a cambiar los tipos de retorno (de ENUM a TEXT)
DROP FUNCTION IF EXISTS estadisticas_incidentes(date, date);

-- Ahora la recreamos para aceptar texto (necesario para mezclar incidentes y timos)
CREATE OR REPLACE FUNCTION estadisticas_incidentes(
  fecha_inicio DATE DEFAULT NULL,
  fecha_fin DATE DEFAULT NULL
) RETURNS TABLE(
  tipo TEXT,
  franja TEXT,
  total BIGINT
) AS $$
BEGIN
  RETURN QUERY
  -- Incidentes (casteamos ENUMs a TEXT)
  SELECT 
    i.tipo_incidente::TEXT as tipo,
    i.franja_horaria::TEXT as franja,
    COUNT(*)::BIGINT as total
  FROM incidentes i
  WHERE i.estado_validacion = 'validado'
    AND (fecha_inicio IS NULL OR i.fecha_incidente_aproximada >= fecha_inicio)
    AND (fecha_fin IS NULL OR i.fecha_incidente_aproximada <= fecha_fin)
  GROUP BY i.tipo_incidente, i.franja_horaria

  UNION ALL

  -- Timos (Asignamos 'timo' como tipo general y 'mañana' como franja por defecto)
  SELECT 
    'timo' as tipo,
    'mañana' as franja,
    COUNT(*)::BIGINT as total
  FROM timos t
  WHERE t.estado_validacion = 'validado'
    AND (fecha_inicio IS NULL OR t.fecha_suceso >= fecha_inicio)
    AND (fecha_fin IS NULL OR t.fecha_suceso <= fecha_fin)
  GROUP BY tipo, franja;
END;
$$ LANGUAGE plpgsql;
