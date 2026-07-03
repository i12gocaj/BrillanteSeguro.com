-- Align private access, staff moderation, and marketplace visibility rules

ALTER TYPE rol_usuario ADD VALUE IF NOT EXISTS 'moderador_barrio';

CREATE OR REPLACE FUNCTION es_administrador()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1
    FROM perfiles_usuarios
    WHERE id = auth.uid()
      AND rol = 'administrador_barrio'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION es_staff()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1
    FROM perfiles_usuarios
    WHERE id = auth.uid()
      AND rol IN ('administrador_barrio', 'moderador_barrio')
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

ALTER TABLE IF EXISTS animales_perdidos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "perfiles_update_own" ON perfiles_usuarios;
DROP POLICY IF EXISTS "perfiles_update" ON perfiles_usuarios;
CREATE POLICY "perfiles_update_own" ON perfiles_usuarios
  FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND rol = (SELECT p.rol FROM perfiles_usuarios p WHERE p.id = auth.uid())
  );

DROP POLICY IF EXISTS "incidentes_select_validated" ON incidentes;
DROP POLICY IF EXISTS "incidentes_select" ON incidentes;
CREATE POLICY "incidentes_select_validated" ON incidentes
  FOR SELECT TO authenticated
  USING (estado_validacion = 'validado');

DROP POLICY IF EXISTS "timos_select_all" ON timos;
DROP POLICY IF EXISTS "timos_select" ON timos;
DROP POLICY IF EXISTS "timos_select_own" ON timos;
DROP POLICY IF EXISTS "timos_staff_select_all" ON timos;
CREATE POLICY "timos_select_validated" ON timos
  FOR SELECT TO authenticated
  USING (estado_validacion = 'validado');
CREATE POLICY "timos_select_own" ON timos
  FOR SELECT TO authenticated
  USING (auth.uid() = usuario_id);
CREATE POLICY "timos_staff_select_all" ON timos
  FOR SELECT TO authenticated
  USING (es_staff());

DROP POLICY IF EXISTS "anuncios_select_active" ON anuncios_mercado;
DROP POLICY IF EXISTS "anuncios_select" ON anuncios_mercado;
DROP POLICY IF EXISTS "anuncios_staff_select_all" ON anuncios_mercado;
CREATE POLICY "anuncios_select_active" ON anuncios_mercado
  FOR SELECT TO authenticated
  USING (activo = TRUE AND estado_validacion = 'validado');
CREATE POLICY "anuncios_staff_select_all" ON anuncios_mercado
  FOR SELECT TO authenticated
  USING (es_staff());

DROP POLICY IF EXISTS "fotos_select" ON fotos_anuncios;
CREATE POLICY "fotos_select" ON fotos_anuncios
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM anuncios_mercado am
      WHERE am.id = fotos_anuncios.anuncio_id
        AND (
          (am.activo = TRUE AND am.estado_validacion = 'validado')
          OR am.usuario_id = auth.uid()
          OR es_staff()
        )
    )
  );

DROP POLICY IF EXISTS "animales_perdidos_select" ON animales_perdidos;
DROP POLICY IF EXISTS "animales_select" ON animales_perdidos;
DROP POLICY IF EXISTS "animales_select_active_or_own" ON animales_perdidos;
DROP POLICY IF EXISTS "animales_staff_all" ON animales_perdidos;
DROP POLICY IF EXISTS "animales_perdidos_staff_delete" ON animales_perdidos;
DROP POLICY IF EXISTS "animales_delete" ON animales_perdidos;
CREATE POLICY "animales_select_active_or_own" ON animales_perdidos
  FOR SELECT TO authenticated
  USING (encontrado = FALSE OR auth.uid() = usuario_id OR es_staff());
CREATE POLICY "animales_staff_all" ON animales_perdidos
  FOR ALL TO authenticated
  USING (es_staff());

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
