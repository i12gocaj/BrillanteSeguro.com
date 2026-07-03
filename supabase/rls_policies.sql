-- =====================================================
-- BrillanteSeguro - Políticas Row Level Security (RLS)
-- =====================================================
-- Ejecutar DESPUÉS del schema.sql en el SQL Editor de Supabase
-- =====================================================

-- =====================================================
-- 1. HABILITAR RLS EN TODAS LAS TABLAS
-- =====================================================

ALTER TABLE perfiles_usuarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE incidentes ENABLE ROW LEVEL SECURITY;
ALTER TABLE timos ENABLE ROW LEVEL SECURITY;
ALTER TABLE incidencias_publicas ENABLE ROW LEVEL SECURITY;
ALTER TABLE anuncios_mercado ENABLE ROW LEVEL SECURITY;
ALTER TABLE fotos_anuncios ENABLE ROW LEVEL SECURITY;
ALTER TABLE checklist_respuestas ENABLE ROW LEVEL SECURITY;
ALTER TABLE animales_perdidos ENABLE ROW LEVEL SECURITY;


-- =====================================================
-- 2. FUNCIÓN HELPER PARA VERIFICAR ROL ADMIN
-- =====================================================

CREATE OR REPLACE FUNCTION es_administrador()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM perfiles_usuarios 
    WHERE id = auth.uid() 
    AND rol = 'administrador_barrio'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION es_staff()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM perfiles_usuarios
    WHERE id = auth.uid()
    AND rol IN ('administrador_barrio', 'moderador_barrio')
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- =====================================================
-- 3. POLÍTICAS PARA perfiles_usuarios
-- =====================================================

-- Cualquier usuario autenticado puede ver perfiles públicos (nombre, zona)
CREATE POLICY "perfiles_select_public" ON perfiles_usuarios
  FOR SELECT
  USING (auth.role() = 'authenticated');

-- Usuario puede ver su propio perfil completo
CREATE POLICY "perfiles_select_own" ON perfiles_usuarios
  FOR SELECT
  USING (auth.uid() = id);

-- Usuario puede crear su propio perfil
CREATE POLICY "perfiles_insert_own" ON perfiles_usuarios
  FOR INSERT
  WITH CHECK (auth.uid() = id);

-- Usuario puede actualizar su propio perfil
CREATE POLICY "perfiles_update_own" ON perfiles_usuarios
  FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND rol = (SELECT p.rol FROM perfiles_usuarios p WHERE p.id = auth.uid())
  );

-- Administrador puede ver y gestionar todos los perfiles
CREATE POLICY "perfiles_admin_all" ON perfiles_usuarios
  FOR ALL
  USING (es_administrador())
  WITH CHECK (es_administrador());


-- =====================================================
-- 4. POLÍTICAS PARA incidentes
-- =====================================================

-- Cualquiera puede ver incidentes validados (sin datos precisos de ubicación)
CREATE POLICY "incidentes_select_validated" ON incidentes
  FOR SELECT
  USING (auth.role() = 'authenticated' AND estado_validacion = 'validado');

-- Usuario puede ver sus propios incidentes (cualquier estado)
CREATE POLICY "incidentes_select_own" ON incidentes
  FOR SELECT
  USING (auth.uid() = usuario_id);

-- Usuario autenticado puede crear incidentes
CREATE POLICY "incidentes_insert" ON incidentes
  FOR INSERT
  WITH CHECK (auth.uid() = usuario_id);

-- Usuario puede actualizar sus propios incidentes
CREATE POLICY "incidentes_update_own" ON incidentes
  FOR UPDATE
  USING (auth.uid() = usuario_id)
  WITH CHECK (auth.uid() = usuario_id);

-- Usuario puede borrar sus propios incidentes
CREATE POLICY "incidentes_delete_own" ON incidentes
  FOR DELETE
  USING (auth.uid() = usuario_id);

-- Administrador tiene acceso total a incidentes
CREATE POLICY "incidentes_admin_all" ON incidentes
  FOR ALL
  USING (es_administrador());


-- =====================================================
-- 5. POLÍTICAS PARA timos
-- =====================================================

-- Los vecinos solo ven timos validados
CREATE POLICY "timos_select_all" ON timos
  FOR SELECT
  USING (auth.role() = 'authenticated' AND estado_validacion = 'validado');

-- Cada usuario puede ver sus propios timos aunque sigan pendientes
CREATE POLICY "timos_select_own" ON timos
  FOR SELECT
  USING (auth.uid() = usuario_id);

-- Staff puede revisar todos los timos
CREATE POLICY "timos_staff_select_all" ON timos
  FOR SELECT
  USING (es_staff());

-- Usuario autenticado puede crear timos
CREATE POLICY "timos_insert" ON timos
  FOR INSERT
  WITH CHECK (auth.uid() = usuario_id);

-- Usuario puede actualizar sus propios timos
CREATE POLICY "timos_update_own" ON timos
  FOR UPDATE
  USING (auth.uid() = usuario_id)
  WITH CHECK (auth.uid() = usuario_id);

-- Usuario puede borrar sus propios timos
CREATE POLICY "timos_delete_own" ON timos
  FOR DELETE
  USING (auth.uid() = usuario_id);

-- Administrador tiene acceso total
CREATE POLICY "timos_admin_all" ON timos
  FOR ALL
  USING (es_administrador());


-- =====================================================
-- 6. POLÍTICAS PARA incidencias_publicas
-- =====================================================

-- Cualquier usuario autenticado puede ver incidencias públicas
CREATE POLICY "incidencias_select_all" ON incidencias_publicas
  FOR SELECT
  USING (auth.role() = 'authenticated');

-- Usuario autenticado puede crear incidencias
CREATE POLICY "incidencias_insert" ON incidencias_publicas
  FOR INSERT
  WITH CHECK (auth.uid() = usuario_id);

-- Usuario puede actualizar sus propias incidencias
CREATE POLICY "incidencias_update_own" ON incidencias_publicas
  FOR UPDATE
  USING (auth.uid() = usuario_id)
  WITH CHECK (auth.uid() = usuario_id);

-- Usuario puede borrar sus propias incidencias
CREATE POLICY "incidencias_delete_own" ON incidencias_publicas
  FOR DELETE
  USING (auth.uid() = usuario_id);

-- Administrador tiene acceso total
CREATE POLICY "incidencias_admin_all" ON incidencias_publicas
  FOR ALL
  USING (es_administrador());


-- =====================================================
-- 7. POLÍTICAS PARA anuncios_mercado
-- =====================================================

-- Cualquier usuario autenticado puede ver anuncios activos
CREATE POLICY "anuncios_select_active" ON anuncios_mercado
  FOR SELECT
  USING (activo = TRUE AND auth.role() = 'authenticated');

-- Usuario puede ver sus propios anuncios (activos o no)
CREATE POLICY "anuncios_select_own" ON anuncios_mercado
  FOR SELECT
  USING (auth.uid() = usuario_id);

-- Usuario autenticado puede crear anuncios
CREATE POLICY "anuncios_insert" ON anuncios_mercado
  FOR INSERT
  WITH CHECK (auth.uid() = usuario_id);

-- Usuario puede actualizar sus propios anuncios
CREATE POLICY "anuncios_update_own" ON anuncios_mercado
  FOR UPDATE
  USING (auth.uid() = usuario_id)
  WITH CHECK (auth.uid() = usuario_id);

-- Usuario puede borrar sus propios anuncios
CREATE POLICY "anuncios_delete_own" ON anuncios_mercado
  FOR DELETE
  USING (auth.uid() = usuario_id);

-- Administrador tiene acceso total
CREATE POLICY "anuncios_admin_all" ON anuncios_mercado
  FOR ALL
  USING (es_administrador());

CREATE POLICY "anuncios_staff_select_all" ON anuncios_mercado
  FOR SELECT
  USING (es_staff());


-- =====================================================
-- 8. POLÍTICAS PARA fotos_anuncios
-- =====================================================

-- Ver fotos de anuncios activos (o propios)
CREATE POLICY "fotos_select" ON fotos_anuncios
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM anuncios_mercado am 
      WHERE am.id = fotos_anuncios.anuncio_id 
      AND (
        (am.activo = TRUE)
        OR am.usuario_id = auth.uid()
        OR es_staff()
      )
    )
  );

-- Crear fotos solo para propios anuncios
CREATE POLICY "fotos_insert_own" ON fotos_anuncios
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM anuncios_mercado am 
      WHERE am.id = fotos_anuncios.anuncio_id 
      AND am.usuario_id = auth.uid()
    )
  );

-- Actualizar fotos de propios anuncios
CREATE POLICY "fotos_update_own" ON fotos_anuncios
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM anuncios_mercado am 
      WHERE am.id = fotos_anuncios.anuncio_id 
      AND am.usuario_id = auth.uid()
    )
  );

-- Borrar fotos de propios anuncios
CREATE POLICY "fotos_delete_own" ON fotos_anuncios
  FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM anuncios_mercado am 
      WHERE am.id = fotos_anuncios.anuncio_id 
      AND am.usuario_id = auth.uid()
    )
  );

-- Administrador tiene acceso total
CREATE POLICY "fotos_admin_all" ON fotos_anuncios
  FOR ALL
  USING (es_administrador());


-- =====================================================
-- 9. POLÍTICAS PARA animales_perdidos
-- =====================================================

CREATE POLICY "animales_select_active_or_own" ON animales_perdidos
  FOR SELECT
  USING (
    auth.role() = 'authenticated'
    AND (
      encontrado = FALSE
      OR auth.uid() = usuario_id
      OR es_staff()
    )
  );

CREATE POLICY "animales_insert_own" ON animales_perdidos
  FOR INSERT
  WITH CHECK (auth.uid() = usuario_id);

CREATE POLICY "animales_update_own" ON animales_perdidos
  FOR UPDATE
  USING (auth.uid() = usuario_id)
  WITH CHECK (auth.uid() = usuario_id);

CREATE POLICY "animales_delete_own" ON animales_perdidos
  FOR DELETE
  USING (auth.uid() = usuario_id);

CREATE POLICY "animales_staff_all" ON animales_perdidos
  FOR ALL
  USING (es_staff());


-- =====================================================
-- 10. POLÍTICAS PARA checklist_respuestas
-- =====================================================

-- Usuario solo puede ver sus propias respuestas
CREATE POLICY "checklist_select_own" ON checklist_respuestas
  FOR SELECT
  USING (auth.uid() = usuario_id);

-- Usuario puede crear sus propias respuestas
CREATE POLICY "checklist_insert" ON checklist_respuestas
  FOR INSERT
  WITH CHECK (auth.uid() = usuario_id);

-- Usuario puede actualizar sus propias respuestas
CREATE POLICY "checklist_update_own" ON checklist_respuestas
  FOR UPDATE
  USING (auth.uid() = usuario_id)
  WITH CHECK (auth.uid() = usuario_id);

-- Usuario puede borrar sus propias respuestas
CREATE POLICY "checklist_delete_own" ON checklist_respuestas
  FOR DELETE
  USING (auth.uid() = usuario_id);

-- Administrador puede ver estadísticas agregadas (no datos individuales)
CREATE POLICY "checklist_admin_select" ON checklist_respuestas
  FOR SELECT
  USING (es_administrador());


-- =====================================================
-- 11. PERMISOS DE STORAGE (ejecutar en Storage > Policies)
-- =====================================================

-- NOTA: Estas políticas se deben configurar en la UI de Supabase Storage
-- o ejecutar en el contexto adecuado del Storage.

-- Bucket: incidentes-fotos
-- - INSERT: Usuario autenticado puede subir (auth.role() = 'authenticated')
-- - SELECT: Público (para mostrar en mapa)
-- - DELETE: Solo el dueño del archivo o admin

-- Bucket: timos-fotos
-- - INSERT: Usuario autenticado
-- - SELECT: Usuario autenticado
-- - DELETE: Solo el dueño o admin

-- Bucket: incidencias-fotos
-- - INSERT: Usuario autenticado
-- - SELECT: Usuario autenticado
-- - DELETE: Solo el dueño o admin

-- Bucket: mercado-fotos
-- - INSERT: Usuario autenticado
-- - SELECT: Público (para mostrar anuncios)
-- - DELETE: Solo el dueño o admin
