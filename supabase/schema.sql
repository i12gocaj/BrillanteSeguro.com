-- =====================================================
-- BrillanteSeguro - Esquema de Base de Datos Supabase
-- =====================================================
-- Ejecutar este script en el SQL Editor de Supabase
-- =====================================================

-- =====================================================
-- 1. TIPOS ENUM
-- =====================================================

-- Roles de usuario
CREATE TYPE rol_usuario AS ENUM ('usuario_normal', 'administrador_barrio');

-- Tipos de incidente de seguridad
CREATE TYPE tipo_incidente AS ENUM (
  'robo_vivienda',
  'robo_garaje_trastero', 
  'robo_vehiculo',
  'intento_robo',
  'timo',
  'presencia_sospechosa'
);

-- Franjas horarias
CREATE TYPE franja_horaria AS ENUM ('mañana', 'tarde', 'noche', 'madrugada');

-- Estados de validación
CREATE TYPE estado_validacion AS ENUM ('pendiente', 'validado', 'rechazado');

-- Tipos de timo
CREATE TYPE tipo_timo AS ENUM (
  'falso_tecnico',
  'llamada_telefonica',
  'phishing_papel',
  'vendedor_puerta',
  'otro'
);

-- Tipos de incidencia pública
CREATE TYPE tipo_incidencia_publica AS ENUM (
  'farola_fundida',
  'acera_peligrosa',
  'cristal_roto',
  'mobiliario_urbano_roto',
  'otra'
);

-- Estados de incidencia pública
CREATE TYPE estado_incidencia AS ENUM ('abierta', 'en_curso', 'solucionada');

-- Tipos de operación en mercado
CREATE TYPE tipo_operacion AS ENUM ('venta', 'alquiler', 'prestamo');

-- Categorías de mercado
CREATE TYPE categoria_mercado AS ENUM (
  'hogar',
  'herramientas',
  'deporte',
  'seguridad',
  'otros'
);

-- Niveles de exposición de seguridad
CREATE TYPE nivel_exposicion AS ENUM ('bajo', 'medio', 'alto');


-- =====================================================
-- 2. TABLAS PRINCIPALES
-- =====================================================

-- Perfiles de usuarios (complementa auth.users)
CREATE TABLE perfiles_usuarios (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  nombre TEXT NOT NULL,
  direccion_aproximada TEXT NOT NULL,
  telefono TEXT NOT NULL,
  rol rol_usuario DEFAULT 'usuario_normal' NOT NULL,
  fecha_alta TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  fecha_ultimo_login TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  CONSTRAINT perfiles_usuarios_direccion_aproximada_no_vacia_chk
    CHECK (NULLIF(BTRIM(direccion_aproximada), '') IS NOT NULL)
);

-- Incidentes de seguridad
CREATE TABLE incidentes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id UUID NOT NULL REFERENCES perfiles_usuarios(id) ON DELETE CASCADE,
  tipo_incidente tipo_incidente NOT NULL,
  descripcion_corta TEXT CHECK (char_length(descripcion_corta) <= 500),
  fecha_incidente_aproximada DATE NOT NULL,
  franja_horaria franja_horaria NOT NULL,
  hay_denuncia BOOLEAN DEFAULT FALSE NOT NULL,
  numero_denuncia TEXT,
  latitud_precisa NUMERIC(10, 8),
  longitud_precisa NUMERIC(11, 8),
  latitud_mostrada NUMERIC(10, 8),
  longitud_mostrada NUMERIC(11, 8),
  zona_texto TEXT,
  hay_camaras_cerca BOOLEAN DEFAULT FALSE,
  url_foto TEXT,
  estado_validacion estado_validacion DEFAULT 'pendiente' NOT NULL,
  fecha_creacion TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  fecha_actualizacion TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- Avisos de timos y objetos sospechosos
CREATE TABLE timos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id UUID NOT NULL REFERENCES perfiles_usuarios(id) ON DELETE CASCADE,
  tipo_timo tipo_timo NOT NULL,
  titulo TEXT NOT NULL CHECK (char_length(titulo) <= 150),
  descripcion TEXT CHECK (char_length(descripcion) <= 1000),
  zona_texto TEXT,
  fecha_suceso DATE,
  latitud_mostrada NUMERIC(10, 8),
  longitud_mostrada NUMERIC(11, 8),
  url_foto TEXT,
  fecha_creacion TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  fecha_actualizacion TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- Incidencias en vía pública
CREATE TABLE incidencias_publicas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id UUID NOT NULL REFERENCES perfiles_usuarios(id) ON DELETE CASCADE,
  tipo_incidencia tipo_incidencia_publica NOT NULL,
  descripcion TEXT CHECK (char_length(descripcion) <= 1000),
  zona_texto TEXT,
  latitud_mostrada NUMERIC(10, 8),
  longitud_mostrada NUMERIC(11, 8),
  fecha_detectada DATE NOT NULL,
  url_foto TEXT,
  estado estado_incidencia DEFAULT 'abierta' NOT NULL,
  fecha_creacion TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  fecha_actualizacion TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- Anuncios del mercado vecinal
CREATE TABLE anuncios_mercado (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id UUID NOT NULL REFERENCES perfiles_usuarios(id) ON DELETE CASCADE,
  tipo_operacion tipo_operacion NOT NULL,
  titulo TEXT NOT NULL CHECK (char_length(titulo) <= 150),
  descripcion TEXT CHECK (char_length(descripcion) <= 2000),
  categoria categoria_mercado NOT NULL,
  precio NUMERIC(10, 2),
  zona_texto TEXT,
  contacto_telefono TEXT,
  contacto_email TEXT,
  activo BOOLEAN DEFAULT TRUE NOT NULL,
  fecha_creacion TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  fecha_actualizacion TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- Fotos de anuncios (máximo 4 por anuncio)
CREATE TABLE fotos_anuncios (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  anuncio_id UUID NOT NULL REFERENCES anuncios_mercado(id) ON DELETE CASCADE,
  url_foto TEXT NOT NULL,
  orden INTEGER NOT NULL CHECK (orden >= 1 AND orden <= 4),
  fecha_creacion TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  UNIQUE(anuncio_id, orden)
);

-- Respuestas del checklist de seguridad
CREATE TABLE checklist_respuestas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id UUID NOT NULL REFERENCES perfiles_usuarios(id) ON DELETE CASCADE,
  fecha_respuesta TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  nivel_exposicion_calculado nivel_exposicion NOT NULL,
  datos_json JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- Buzon de sugerencias
CREATE TYPE tipo_buzon_sugerencia AS ENUM ('mejora', 'problema', 'idea');
CREATE TYPE estado_buzon_sugerencia AS ENUM ('pendiente', 'en_revision', 'solucionada');

CREATE TABLE buzon_sugerencias (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id UUID NOT NULL REFERENCES perfiles_usuarios(id) ON DELETE CASCADE,
  tipo tipo_buzon_sugerencia NOT NULL DEFAULT 'mejora',
  titulo TEXT NOT NULL CHECK (char_length(titulo) <= 120),
  mensaje TEXT NOT NULL CHECK (char_length(mensaje) <= 1500),
  estado estado_buzon_sugerencia NOT NULL DEFAULT 'pendiente',
  respuesta_admin TEXT,
  fecha_creacion TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  fecha_actualizacion TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  fecha_solucion TIMESTAMPTZ
);


-- =====================================================
-- 3. ÍNDICES PARA RENDIMIENTO
-- =====================================================

-- Índices de incidentes
CREATE INDEX idx_incidentes_usuario ON incidentes(usuario_id);
CREATE INDEX idx_incidentes_tipo ON incidentes(tipo_incidente);
CREATE INDEX idx_incidentes_fecha ON incidentes(fecha_incidente_aproximada DESC);
CREATE INDEX idx_incidentes_franja ON incidentes(franja_horaria);
CREATE INDEX idx_incidentes_estado ON incidentes(estado_validacion);
CREATE INDEX idx_incidentes_zona ON incidentes(zona_texto);
CREATE INDEX idx_incidentes_coords ON incidentes(latitud_mostrada, longitud_mostrada);

-- Índices de timos
CREATE INDEX idx_timos_usuario ON timos(usuario_id);
CREATE INDEX idx_timos_tipo ON timos(tipo_timo);
CREATE INDEX idx_timos_fecha ON timos(fecha_creacion DESC);

-- Índices de incidencias públicas
CREATE INDEX idx_incidencias_usuario ON incidencias_publicas(usuario_id);
CREATE INDEX idx_incidencias_tipo ON incidencias_publicas(tipo_incidencia);
CREATE INDEX idx_incidencias_estado ON incidencias_publicas(estado);
CREATE INDEX idx_incidencias_fecha ON incidencias_publicas(fecha_creacion DESC);

-- Índices de mercado
CREATE INDEX idx_anuncios_usuario ON anuncios_mercado(usuario_id);
CREATE INDEX idx_anuncios_tipo ON anuncios_mercado(tipo_operacion);
CREATE INDEX idx_anuncios_categoria ON anuncios_mercado(categoria);
CREATE INDEX idx_anuncios_precio ON anuncios_mercado(precio);
CREATE INDEX idx_anuncios_activo ON anuncios_mercado(activo);
CREATE INDEX idx_anuncios_fecha ON anuncios_mercado(fecha_creacion DESC);

-- Full-text search en mercado (español)
CREATE INDEX idx_anuncios_fts ON anuncios_mercado 
  USING gin(to_tsvector('spanish', coalesce(titulo, '') || ' ' || coalesce(descripcion, '')));

-- Índices de fotos
CREATE INDEX idx_fotos_anuncio ON fotos_anuncios(anuncio_id);

-- Índices de checklist
CREATE INDEX idx_checklist_usuario ON checklist_respuestas(usuario_id);
CREATE INDEX idx_checklist_fecha ON checklist_respuestas(fecha_respuesta DESC);

-- Índices del buzón
CREATE INDEX idx_buzon_sugerencias_usuario ON buzon_sugerencias(usuario_id);
CREATE INDEX idx_buzon_sugerencias_estado ON buzon_sugerencias(estado);
CREATE INDEX idx_buzon_sugerencias_fecha ON buzon_sugerencias(fecha_creacion DESC);


-- =====================================================
-- 4. FUNCIONES AUXILIARES
-- =====================================================

-- Función para ofuscar coordenadas (añade ruido aleatorio de ~50-100m)
CREATE OR REPLACE FUNCTION ofuscar_coordenadas(
  lat_precisa NUMERIC,
  lng_precisa NUMERIC
) RETURNS TABLE(lat_ofuscada NUMERIC, lng_ofuscada NUMERIC) AS $$
BEGIN
  -- Añade offset aleatorio de aproximadamente 50-100 metros
  RETURN QUERY SELECT 
    lat_precisa + (random() - 0.5) * 0.002,
    lng_precisa + (random() - 0.5) * 0.002;
END;
$$ LANGUAGE plpgsql;

-- Función para búsqueda full-text en mercado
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
    AND (termino_busqueda IS NULL OR termino_busqueda = '' OR 
         to_tsvector('spanish', coalesce(am.titulo, '') || ' ' || coalesce(am.descripcion, '')) 
         @@ plainto_tsquery('spanish', termino_busqueda))
    AND (filtro_categoria IS NULL OR am.categoria = filtro_categoria)
    AND (filtro_operacion IS NULL OR am.tipo_operacion = filtro_operacion)
    AND (precio_min IS NULL OR am.precio >= precio_min)
    AND (precio_max IS NULL OR am.precio <= precio_max)
  ORDER BY am.fecha_creacion DESC;
END;
$$ LANGUAGE plpgsql;

-- Función para estadísticas de incidentes
CREATE OR REPLACE FUNCTION estadisticas_incidentes(
  fecha_inicio DATE DEFAULT NULL,
  fecha_fin DATE DEFAULT NULL
) RETURNS TABLE(
  tipo tipo_incidente,
  franja franja_horaria,
  total BIGINT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    i.tipo_incidente,
    i.franja_horaria,
    COUNT(*)::BIGINT
  FROM incidentes i
  WHERE i.estado_validacion = 'validado'
    AND (fecha_inicio IS NULL OR i.fecha_incidente_aproximada >= fecha_inicio)
    AND (fecha_fin IS NULL OR i.fecha_incidente_aproximada <= fecha_fin)
  GROUP BY i.tipo_incidente, i.franja_horaria
  ORDER BY i.tipo_incidente, i.franja_horaria;
END;
$$ LANGUAGE plpgsql;

-- Trigger para actualizar fecha_actualizacion
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.fecha_actualizacion = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION update_updated_at_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Aplicar trigger a todas las tablas con fecha_actualizacion
CREATE TRIGGER update_incidentes_updated_at
    BEFORE UPDATE ON incidentes
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_timos_updated_at
    BEFORE UPDATE ON timos
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_incidencias_updated_at
    BEFORE UPDATE ON incidencias_publicas
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_anuncios_updated_at
    BEFORE UPDATE ON anuncios_mercado
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_buzon_sugerencias_updated_at
    BEFORE UPDATE ON buzon_sugerencias
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_perfiles_updated_at
    BEFORE UPDATE ON perfiles_usuarios
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_timestamp();

-- Trigger para crear perfil automáticamente al registrar usuario
-- NOTA: Este trigger está deshabilitado porque la aplicación maneja
-- la creación del perfil después del registro para evitar errores.
-- Si quieres habilitarlo, asegúrate de que las políticas RLS permitan
-- la inserción y que los valores del trigger sean válidos.

-- CREATE OR REPLACE FUNCTION handle_new_user()
-- RETURNS TRIGGER AS $$
-- BEGIN
--   INSERT INTO perfiles_usuarios (id, nombre, rol, fecha_alta)
--   VALUES (
--     NEW.id,
--     COALESCE(NEW.raw_user_meta_data->>'nombre', NEW.email),
--     'usuario_normal',
--     NOW()
--   );
--   RETURN NEW;
-- END;
-- $$ LANGUAGE plpgsql SECURITY DEFINER;

-- CREATE TRIGGER on_auth_user_created
--   AFTER INSERT ON auth.users
--   FOR EACH ROW EXECUTE FUNCTION handle_new_user();


-- =====================================================
-- 5. CONSTRAINT ADICIONAL: Máximo 4 fotos por anuncio
-- =====================================================

CREATE OR REPLACE FUNCTION check_max_fotos()
RETURNS TRIGGER AS $$
BEGIN
  IF (SELECT COUNT(*) FROM fotos_anuncios WHERE anuncio_id = NEW.anuncio_id) >= 4 THEN
    RAISE EXCEPTION 'No se pueden añadir más de 4 fotos por anuncio';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER enforce_max_fotos
  BEFORE INSERT ON fotos_anuncios
  FOR EACH ROW EXECUTE FUNCTION check_max_fotos();
