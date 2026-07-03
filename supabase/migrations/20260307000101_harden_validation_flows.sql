-- Harden moderation flows for incidents, scams, and marketplace.
-- This restores owner visibility for pending items and prevents validation bypasses.

DROP POLICY IF EXISTS "incidentes_select_own" ON incidentes;
CREATE POLICY "incidentes_select_own" ON incidentes
  FOR SELECT TO authenticated
  USING (auth.uid() = usuario_id);

DROP POLICY IF EXISTS "anuncios_select_own" ON anuncios_mercado;
CREATE POLICY "anuncios_select_own" ON anuncios_mercado
  FOR SELECT TO authenticated
  USING (auth.uid() = usuario_id);

CREATE OR REPLACE FUNCTION force_pending_validation_on_insert()
RETURNS TRIGGER AS $$
BEGIN
  IF NOT es_staff() THEN
    NEW.estado_validacion := 'pendiente';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION reset_incidente_validation_on_owner_edit()
RETURNS TRIGGER AS $$
BEGIN
  IF es_staff() THEN
    RETURN NEW;
  END IF;

  NEW.estado_validacion := OLD.estado_validacion;

  IF ROW(
    NEW.tipo_incidente,
    NEW.descripcion_corta,
    NEW.fecha_incidente_aproximada,
    NEW.franja_horaria,
    NEW.hay_denuncia,
    NEW.numero_denuncia,
    NEW.zona_texto,
    NEW.hay_camaras_cerca,
    NEW.latitud_precisa,
    NEW.longitud_precisa,
    NEW.latitud_mostrada,
    NEW.longitud_mostrada,
    NEW.url_foto
  ) IS DISTINCT FROM ROW(
    OLD.tipo_incidente,
    OLD.descripcion_corta,
    OLD.fecha_incidente_aproximada,
    OLD.franja_horaria,
    OLD.hay_denuncia,
    OLD.numero_denuncia,
    OLD.zona_texto,
    OLD.hay_camaras_cerca,
    OLD.latitud_precisa,
    OLD.longitud_precisa,
    OLD.latitud_mostrada,
    OLD.longitud_mostrada,
    OLD.url_foto
  ) THEN
    NEW.estado_validacion := 'pendiente';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION reset_timo_validation_on_owner_edit()
RETURNS TRIGGER AS $$
BEGIN
  IF es_staff() THEN
    RETURN NEW;
  END IF;

  NEW.estado_validacion := OLD.estado_validacion;

  IF ROW(
    NEW.tipo_timo,
    NEW.titulo,
    NEW.descripcion,
    NEW.fecha_suceso,
    NEW.zona_texto,
    NEW.latitud_mostrada,
    NEW.longitud_mostrada,
    NEW.url_foto
  ) IS DISTINCT FROM ROW(
    OLD.tipo_timo,
    OLD.titulo,
    OLD.descripcion,
    OLD.fecha_suceso,
    OLD.zona_texto,
    OLD.latitud_mostrada,
    OLD.longitud_mostrada,
    OLD.url_foto
  ) THEN
    NEW.estado_validacion := 'pendiente';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION reset_anuncio_validation_on_owner_edit()
RETURNS TRIGGER AS $$
BEGIN
  IF es_staff() THEN
    RETURN NEW;
  END IF;

  NEW.estado_validacion := OLD.estado_validacion;

  IF ROW(
    NEW.tipo_operacion,
    NEW.titulo,
    NEW.descripcion,
    NEW.categoria,
    NEW.precio,
    NEW.zona_texto,
    NEW.contacto_telefono,
    NEW.contacto_email
  ) IS DISTINCT FROM ROW(
    OLD.tipo_operacion,
    OLD.titulo,
    OLD.descripcion,
    OLD.categoria,
    OLD.precio,
    OLD.zona_texto,
    OLD.contacto_telefono,
    OLD.contacto_email
  ) THEN
    NEW.estado_validacion := 'pendiente';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_incidentes_force_pending_insert ON incidentes;
CREATE TRIGGER trg_incidentes_force_pending_insert
BEFORE INSERT ON incidentes
FOR EACH ROW
EXECUTE FUNCTION force_pending_validation_on_insert();

DROP TRIGGER IF EXISTS trg_timos_force_pending_insert ON timos;
CREATE TRIGGER trg_timos_force_pending_insert
BEFORE INSERT ON timos
FOR EACH ROW
EXECUTE FUNCTION force_pending_validation_on_insert();

DROP TRIGGER IF EXISTS trg_anuncios_force_pending_insert ON anuncios_mercado;
CREATE TRIGGER trg_anuncios_force_pending_insert
BEFORE INSERT ON anuncios_mercado
FOR EACH ROW
EXECUTE FUNCTION force_pending_validation_on_insert();

DROP TRIGGER IF EXISTS trg_incidentes_owner_update_validation ON incidentes;
CREATE TRIGGER trg_incidentes_owner_update_validation
BEFORE UPDATE ON incidentes
FOR EACH ROW
EXECUTE FUNCTION reset_incidente_validation_on_owner_edit();

DROP TRIGGER IF EXISTS trg_timos_owner_update_validation ON timos;
CREATE TRIGGER trg_timos_owner_update_validation
BEFORE UPDATE ON timos
FOR EACH ROW
EXECUTE FUNCTION reset_timo_validation_on_owner_edit();

DROP TRIGGER IF EXISTS trg_anuncios_owner_update_validation ON anuncios_mercado;
CREATE TRIGGER trg_anuncios_owner_update_validation
BEFORE UPDATE ON anuncios_mercado
FOR EACH ROW
EXECUTE FUNCTION reset_anuncio_validation_on_owner_edit();
