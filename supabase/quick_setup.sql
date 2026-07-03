-- =====================================================
-- BrillanteSeguro - Script de Configuración Rápida
-- =====================================================
-- Ejecuta este script PRIMERO en Supabase SQL Editor
-- si tienes errores de permisos o base de datos
-- =====================================================

-- 1. Eliminar trigger problemático (si existe)
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP FUNCTION IF EXISTS handle_new_user();

-- 2. Habilitar RLS en todas las tablas
ALTER TABLE perfiles_usuarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE incidentes ENABLE ROW LEVEL SECURITY;
ALTER TABLE timos ENABLE ROW LEVEL SECURITY;
ALTER TABLE incidencias_publicas ENABLE ROW LEVEL SECURITY;
ALTER TABLE anuncios_mercado ENABLE ROW LEVEL SECURITY;
ALTER TABLE fotos_anuncios ENABLE ROW LEVEL SECURITY;
ALTER TABLE checklist_respuestas ENABLE ROW LEVEL SECURITY;
ALTER TABLE animales_perdidos ENABLE ROW LEVEL SECURITY;

-- 3. Función helper para admin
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

-- 4. Eliminar políticas existentes para recrearlas
DO $$ 
DECLARE
    pol RECORD;
BEGIN
    FOR pol IN SELECT policyname, tablename FROM pg_policies WHERE schemaname = 'public' LOOP
        EXECUTE 'DROP POLICY IF EXISTS "' || pol.policyname || '" ON "' || pol.tablename || '"';
    END LOOP;
END $$;

-- =====================================================
-- POLÍTICAS PARA perfiles_usuarios
-- =====================================================

CREATE POLICY "perfiles_select" ON perfiles_usuarios
  FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY "perfiles_insert" ON perfiles_usuarios
  FOR INSERT WITH CHECK (auth.uid() = id);

CREATE POLICY "perfiles_update" ON perfiles_usuarios
  FOR UPDATE USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND rol = (SELECT p.rol FROM perfiles_usuarios p WHERE p.id = auth.uid())
  );

-- =====================================================
-- POLÍTICAS PARA incidentes
-- =====================================================

CREATE POLICY "incidentes_select" ON incidentes
  FOR SELECT USING ((auth.role() = 'authenticated' AND estado_validacion = 'validado') OR auth.uid() = usuario_id OR es_staff());

CREATE POLICY "incidentes_insert" ON incidentes
  FOR INSERT WITH CHECK (auth.uid() = usuario_id);

CREATE POLICY "incidentes_update" ON incidentes
  FOR UPDATE USING (auth.uid() = usuario_id) WITH CHECK (auth.uid() = usuario_id);

CREATE POLICY "incidentes_delete" ON incidentes
  FOR DELETE USING (auth.uid() = usuario_id);

-- =====================================================
-- POLÍTICAS PARA timos
-- =====================================================

CREATE POLICY "timos_select" ON timos
  FOR SELECT USING ((auth.role() = 'authenticated' AND estado_validacion = 'validado') OR auth.uid() = usuario_id OR es_staff());

CREATE POLICY "timos_insert" ON timos
  FOR INSERT WITH CHECK (auth.uid() = usuario_id);

CREATE POLICY "timos_update" ON timos
  FOR UPDATE USING (auth.uid() = usuario_id) WITH CHECK (auth.uid() = usuario_id);

CREATE POLICY "timos_delete" ON timos
  FOR DELETE USING (auth.uid() = usuario_id);

-- =====================================================
-- POLÍTICAS PARA incidencias_publicas  
-- =====================================================

CREATE POLICY "incidencias_select" ON incidencias_publicas
  FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY "incidencias_insert" ON incidencias_publicas
  FOR INSERT WITH CHECK (auth.uid() = usuario_id);

CREATE POLICY "incidencias_update" ON incidencias_publicas
  FOR UPDATE USING (auth.uid() = usuario_id) WITH CHECK (auth.uid() = usuario_id);

CREATE POLICY "incidencias_delete" ON incidencias_publicas
  FOR DELETE USING (auth.uid() = usuario_id);

-- =====================================================
-- POLÍTICAS PARA anuncios_mercado
-- =====================================================

CREATE POLICY "anuncios_select" ON anuncios_mercado
  FOR SELECT USING ((activo = TRUE AND auth.role() = 'authenticated') OR auth.uid() = usuario_id OR es_staff());

CREATE POLICY "anuncios_insert" ON anuncios_mercado
  FOR INSERT WITH CHECK (auth.uid() = usuario_id);

CREATE POLICY "anuncios_update" ON anuncios_mercado
  FOR UPDATE USING (auth.uid() = usuario_id) WITH CHECK (auth.uid() = usuario_id);

CREATE POLICY "anuncios_delete" ON anuncios_mercado
  FOR DELETE USING (auth.uid() = usuario_id);

-- =====================================================
-- POLÍTICAS PARA fotos_anuncios
-- =====================================================

CREATE POLICY "fotos_select" ON fotos_anuncios
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM anuncios_mercado
      WHERE id = fotos_anuncios.anuncio_id
      AND (
        (activo = TRUE)
        OR usuario_id = auth.uid()
        OR es_staff()
      )
    )
  );

-- =====================================================
-- POLÍTICAS PARA animales_perdidos
-- =====================================================

CREATE POLICY "animales_select" ON animales_perdidos
  FOR SELECT USING ((auth.role() = 'authenticated' AND encontrado = FALSE) OR auth.uid() = usuario_id OR es_staff());

CREATE POLICY "animales_insert" ON animales_perdidos
  FOR INSERT WITH CHECK (auth.uid() = usuario_id);

CREATE POLICY "animales_update" ON animales_perdidos
  FOR UPDATE USING (auth.uid() = usuario_id) WITH CHECK (auth.uid() = usuario_id);

CREATE POLICY "animales_delete" ON animales_perdidos
  FOR DELETE USING (auth.uid() = usuario_id OR es_staff());

CREATE POLICY "fotos_insert" ON fotos_anuncios
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM anuncios_mercado WHERE id = fotos_anuncios.anuncio_id AND usuario_id = auth.uid())
  );

CREATE POLICY "fotos_update" ON fotos_anuncios
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM anuncios_mercado WHERE id = fotos_anuncios.anuncio_id AND usuario_id = auth.uid())
  );

CREATE POLICY "fotos_delete" ON fotos_anuncios
  FOR DELETE USING (
    EXISTS (SELECT 1 FROM anuncios_mercado WHERE id = fotos_anuncios.anuncio_id AND usuario_id = auth.uid())
  );

-- =====================================================
-- POLÍTICAS PARA checklist_respuestas
-- =====================================================

CREATE POLICY "checklist_select" ON checklist_respuestas
  FOR SELECT USING (auth.uid() = usuario_id);

CREATE POLICY "checklist_insert" ON checklist_respuestas
  FOR INSERT WITH CHECK (auth.uid() = usuario_id);

CREATE POLICY "checklist_update" ON checklist_respuestas
  FOR UPDATE USING (auth.uid() = usuario_id) WITH CHECK (auth.uid() = usuario_id);

CREATE POLICY "checklist_delete" ON checklist_respuestas
  FOR DELETE USING (auth.uid() = usuario_id);

-- =====================================================
-- VERIFICAR CONFIGURACIÓN
-- =====================================================
SELECT 'RLS configurado correctamente' as status;
