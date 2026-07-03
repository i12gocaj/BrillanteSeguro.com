-- =====================================================
-- MIGRACIÓN: Añadir tabla de animales desaparecidos
-- Ejecutar en Supabase SQL Editor
-- =====================================================

-- Crear tabla de animales desaparecidos
CREATE TABLE IF NOT EXISTS animales_perdidos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL REFERENCES perfiles_usuarios(id) ON DELETE CASCADE,
    nombre_animal TEXT NOT NULL,
    descripcion TEXT,
    zona_texto TEXT NOT NULL,
    latitud_mostrada NUMERIC(10, 8),
    longitud_mostrada NUMERIC(11, 8),
    url_foto TEXT,
    encontrado BOOLEAN DEFAULT FALSE NOT NULL,
    fecha_desaparicion DATE NOT NULL DEFAULT CURRENT_DATE,
    fecha_encontrado TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- Crear índices
CREATE INDEX IF NOT EXISTS idx_animales_perdidos_usuario ON animales_perdidos(usuario_id);
CREATE INDEX IF NOT EXISTS idx_animales_perdidos_encontrado ON animales_perdidos(encontrado);
CREATE INDEX IF NOT EXISTS idx_animales_perdidos_fecha ON animales_perdidos(fecha_desaparicion DESC);

-- Habilitar RLS
ALTER TABLE animales_perdidos ENABLE ROW LEVEL SECURITY;

-- Políticas RLS
-- Solo usuarios autenticados ven animales activos; staff y propietarios pueden ver el resto
CREATE POLICY "animales_perdidos_select" ON animales_perdidos
    FOR SELECT TO authenticated
    USING (encontrado = FALSE OR auth.uid() = usuario_id OR es_staff());

-- Solo el propietario puede insertar
CREATE POLICY "animales_perdidos_insert" ON animales_perdidos
    FOR INSERT WITH CHECK (auth.uid() = usuario_id);

-- Solo el propietario puede actualizar
CREATE POLICY "animales_perdidos_update" ON animales_perdidos
    FOR UPDATE USING (auth.uid() = usuario_id);

-- Solo el propietario puede eliminar
CREATE POLICY "animales_perdidos_delete" ON animales_perdidos
    FOR DELETE USING (auth.uid() = usuario_id);

-- Staff puede moderar animales reportados
CREATE POLICY "animales_perdidos_staff_delete" ON animales_perdidos
    FOR DELETE TO authenticated USING (es_staff());

-- Trigger para updated_at
CREATE OR REPLACE FUNCTION update_animales_perdidos_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_animales_perdidos_updated_at
    BEFORE UPDATE ON animales_perdidos
    FOR EACH ROW
    EXECUTE FUNCTION update_animales_perdidos_updated_at();
