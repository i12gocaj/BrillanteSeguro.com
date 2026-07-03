-- Auto-validate incidents, scams, and public issues on insert and owner edits.

ALTER TABLE public.incidentes
ALTER COLUMN estado_validacion SET DEFAULT 'validado';

ALTER TABLE public.timos
ALTER COLUMN estado_validacion SET DEFAULT 'validado';

ALTER TABLE public.incidencias_publicas
ALTER COLUMN estado_validacion SET DEFAULT 'validado';

UPDATE public.incidentes
SET estado_validacion = 'validado'
WHERE estado_validacion = 'pendiente';

UPDATE public.timos
SET estado_validacion = 'validado'
WHERE estado_validacion = 'pendiente';

UPDATE public.incidencias_publicas
SET estado_validacion = 'validado'
WHERE estado_validacion = 'pendiente';

CREATE OR REPLACE FUNCTION public.force_pending_validation_on_insert()
RETURNS trigger AS $$
BEGIN
  NEW.estado_validacion := 'validado';
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION public.reset_incidente_validation_on_owner_edit()
RETURNS trigger AS $$
BEGIN
  IF public.es_staff() THEN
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
    NEW.estado_validacion := 'validado';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION public.reset_timo_validation_on_owner_edit()
RETURNS trigger AS $$
BEGIN
  IF public.es_staff() THEN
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
    NEW.estado_validacion := 'validado';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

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
    NEW.estado_validacion := 'validado';
  END IF;

  IF NEW.estado = 'solucionada' AND NEW.estado_validacion = 'rechazado' THEN
    RAISE EXCEPTION 'La incidencia no puede marcarse como resuelta mientras esté rechazada.'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
