-- Refine publication rules, protect administrator role changes, and support legacy storage references.

ALTER TABLE public.incidencias_publicas
ADD COLUMN IF NOT EXISTS estado_validacion public.estado_validacion DEFAULT 'pendiente' NOT NULL;

CREATE INDEX IF NOT EXISTS idx_incidencias_publicas_validacion
ON public.incidencias_publicas(estado_validacion);

UPDATE public.incidencias_publicas
SET estado_validacion = 'validado'
WHERE estado_validacion = 'pendiente';

ALTER TABLE public.anuncios_mercado
ADD COLUMN IF NOT EXISTS estado_validacion public.estado_validacion DEFAULT 'validado' NOT NULL;

ALTER TABLE public.anuncios_mercado
ALTER COLUMN estado_validacion SET DEFAULT 'validado';

UPDATE public.anuncios_mercado
SET estado_validacion = 'validado'
WHERE estado_validacion = 'pendiente';

DROP POLICY IF EXISTS "incidencias_select_all" ON public.incidencias_publicas;
DROP POLICY IF EXISTS "incidencias_select" ON public.incidencias_publicas;
DROP POLICY IF EXISTS "incidencias_select_validated" ON public.incidencias_publicas;
DROP POLICY IF EXISTS "incidencias_select_own" ON public.incidencias_publicas;
DROP POLICY IF EXISTS "incidencias_staff_select_all" ON public.incidencias_publicas;

CREATE POLICY "incidencias_select_validated" ON public.incidencias_publicas
  FOR SELECT TO authenticated
  USING (estado_validacion = 'validado');

CREATE POLICY "incidencias_select_own" ON public.incidencias_publicas
  FOR SELECT TO authenticated
  USING (auth.uid() = usuario_id);

CREATE POLICY "incidencias_staff_select_all" ON public.incidencias_publicas
  FOR SELECT TO authenticated
  USING (public.es_staff());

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
    NEW.estado_validacion := 'pendiente';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION public.force_marketplace_validation_on_insert()
RETURNS trigger AS $$
BEGIN
  IF NOT public.es_staff() OR NEW.estado_validacion IS NULL THEN
    NEW.estado_validacion := 'validado';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION public.reset_anuncio_validation_on_owner_edit()
RETURNS trigger AS $$
BEGIN
  IF public.es_staff() THEN
    RETURN NEW;
  END IF;

  NEW.estado_validacion := OLD.estado_validacion;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_publicas_force_pending_insert ON public.incidencias_publicas;
CREATE TRIGGER trg_publicas_force_pending_insert
BEFORE INSERT ON public.incidencias_publicas
FOR EACH ROW
EXECUTE FUNCTION public.force_pending_validation_on_insert();

DROP TRIGGER IF EXISTS trg_publicas_owner_update_validation ON public.incidencias_publicas;
CREATE TRIGGER trg_publicas_owner_update_validation
BEFORE UPDATE ON public.incidencias_publicas
FOR EACH ROW
EXECUTE FUNCTION public.reset_incidencia_publica_validation_on_owner_edit();

DROP TRIGGER IF EXISTS trg_anuncios_force_pending_insert ON public.anuncios_mercado;
CREATE TRIGGER trg_anuncios_force_pending_insert
BEFORE INSERT ON public.anuncios_mercado
FOR EACH ROW
EXECUTE FUNCTION public.force_marketplace_validation_on_insert();

DROP TRIGGER IF EXISTS trg_anuncios_owner_update_validation ON public.anuncios_mercado;
CREATE TRIGGER trg_anuncios_owner_update_validation
BEFORE UPDATE ON public.anuncios_mercado
FOR EACH ROW
EXECUTE FUNCTION public.reset_anuncio_validation_on_owner_edit();

CREATE OR REPLACE FUNCTION public.protect_admin_role_changes()
RETURNS trigger AS $$
DECLARE
  remaining_admins integer;
BEGIN
  IF NEW.rol IS NOT DISTINCT FROM OLD.rol THEN
    RETURN NEW;
  END IF;

  IF OLD.rol = 'administrador_barrio' AND NEW.rol <> 'administrador_barrio' THEN
    IF auth.uid() = OLD.id THEN
      RAISE EXCEPTION 'No puedes quitarte a ti mismo el rol de administrador desde este panel.'
        USING ERRCODE = '42501';
    END IF;

    SELECT COUNT(*)
    INTO remaining_admins
    FROM public.perfiles_usuarios
    WHERE rol = 'administrador_barrio'
      AND id <> OLD.id;

    IF remaining_admins = 0 THEN
      RAISE EXCEPTION 'Debe existir al menos un administrador activo.'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_protect_admin_role_changes ON public.perfiles_usuarios;
CREATE TRIGGER trg_protect_admin_role_changes
BEFORE UPDATE OF rol ON public.perfiles_usuarios
FOR EACH ROW
EXECUTE FUNCTION public.protect_admin_role_changes();

CREATE OR REPLACE FUNCTION public.normalize_storage_reference(reference text, bucket text)
RETURNS text AS $$
DECLARE
  normalized text;
  pattern text;
  candidate_bucket text;
  candidate_buckets text[];
BEGIN
  IF reference IS NULL OR btrim(reference) = '' THEN
    RETURN NULL;
  END IF;

  normalized := split_part(btrim(reference), '?', 1);
  candidate_buckets := ARRAY[bucket];

  IF bucket = 'seguridad-fotos' THEN
    candidate_buckets := array_cat(candidate_buckets, ARRAY['incidentes-fotos']);
  END IF;

  FOREACH candidate_bucket IN ARRAY candidate_buckets
  LOOP
    FOREACH pattern IN ARRAY ARRAY[
      '/storage/v1/object/public/' || candidate_bucket || '/',
      '/storage/v1/object/sign/' || candidate_bucket || '/',
      '/storage/v1/object/authenticated/' || candidate_bucket || '/',
      '/storage/v1/object/' || candidate_bucket || '/'
    ]
    LOOP
      IF position(pattern IN normalized) > 0 THEN
        RETURN substring(normalized FROM position(pattern IN normalized) + char_length(pattern));
      END IF;
    END LOOP;
  END LOOP;

  RETURN ltrim(normalized, '/');
END;
$$ LANGUAGE plpgsql IMMUTABLE;

UPDATE public.incidentes
SET url_foto = public.normalize_storage_reference(url_foto, 'seguridad-fotos')
WHERE url_foto IS NOT NULL;
