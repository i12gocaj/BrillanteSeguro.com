CREATE SCHEMA IF NOT EXISTS private;
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

CREATE OR REPLACE FUNCTION private.normalize_professional_text(value text)
RETURNS text
LANGUAGE sql
STABLE
SET search_path = pg_catalog, public, extensions
AS $$
  SELECT btrim(regexp_replace(lower(unaccent(normalize(coalesce(value, ''), NFKC))), '[^[:alnum:]]+', ' ', 'g'));
$$;

CREATE OR REPLACE FUNCTION private.professional_text_matches(first_text text, second_text text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = pg_catalog, extensions
AS $$
  WITH words AS (
    SELECT string_to_array(first_text, ' ') AS first_words,
           string_to_array(second_text, ' ') AS second_words
  )
  SELECT first_text <> '' AND second_text <> '' AND (
    first_text = second_text
    OR extensions.similarity(first_text, second_text) >= 0.75
    OR (
      greatest(cardinality(first_words), cardinality(second_words)) >= 2
      AND (
        SELECT count(*) FROM (
          SELECT unnest(first_words)
          INTERSECT ALL
          SELECT unnest(second_words)
        ) AS shared_words
      ) >= greatest(cardinality(first_words), cardinality(second_words)) - 1
    )
  )
  FROM words;
$$;

CREATE OR REPLACE FUNCTION private.professional_contacts_match(
  first_contact public.contactos_profesionales,
  second_contact public.contactos_profesionales
)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = pg_catalog, private
AS $$
  SELECT private.professional_text_matches(
    private.normalize_professional_text(first_contact.descripcion),
    private.normalize_professional_text(second_contact.descripcion)
  ) AND (
    private.professional_text_matches(
      private.normalize_professional_text(first_contact.nombre_publico),
      private.normalize_professional_text(second_contact.nombre_publico)
    )
    OR nullif(lower(btrim(first_contact.contacto_email)), '') = nullif(lower(btrim(second_contact.contacto_email)), '')
    OR nullif(regexp_replace(first_contact.contacto_telefono, '[^0-9]+', '', 'g'), '')
      = nullif(regexp_replace(second_contact.contacto_telefono, '[^0-9]+', '', 'g'), '')
    OR nullif(lower(btrim(first_contact.enlace_externo, '/ ')), '') = nullif(lower(btrim(second_contact.enlace_externo, '/ ')), '')
  );
$$;

GRANT USAGE ON SCHEMA private TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION private.normalize_professional_text(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION private.professional_text_matches(text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION private.professional_contacts_match(public.contactos_profesionales, public.contactos_profesionales) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.normalize_professional_text(text),
  private.professional_text_matches(text, text),
  private.professional_contacts_match(public.contactos_profesionales, public.contactos_profesionales)
  TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.enforce_professional_contacts_limit()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
  previous_contact public.contactos_profesionales;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.usuario_id IS DISTINCT FROM OLD.usuario_id THEN
      RAISE EXCEPTION 'No se puede cambiar el propietario de una ficha profesional.'
        USING ERRCODE = 'check_violation';
    END IF;

    -- Existing copies can be paused or have their cover replaced.
    IF NOT NEW.activo OR (
      OLD.activo AND
      (NEW.nombre_publico, NEW.descripcion, NEW.contacto_email, NEW.contacto_telefono, NEW.enlace_externo)
      IS NOT DISTINCT FROM
      (OLD.nombre_publico, OLD.descripcion, OLD.contacto_email, OLD.contacto_telefono, OLD.enlace_externo)
    ) THEN
      RETURN NEW;
    END IF;

    previous_contact := OLD;
  END IF;

  -- The duplicate and quota checks run in the same lock for each publisher.
  PERFORM pg_advisory_xact_lock(hashtextextended('brillanteseguro:agenda:' || NEW.usuario_id::text, 0));

  IF EXISTS (
    SELECT 1
    FROM public.contactos_profesionales candidate
    WHERE candidate.usuario_id = NEW.usuario_id
      AND candidate.id <> NEW.id
      AND (TG_OP = 'INSERT' OR previous_contact.activo OR candidate.activo)
      AND private.professional_contacts_match(candidate, NEW)
      AND (
        previous_contact.activo IS DISTINCT FROM TRUE
        OR NOT coalesce(private.professional_contacts_match(candidate, previous_contact), false)
      )
  ) THEN
    RAISE EXCEPTION 'Ya tienes una ficha para este servicio. Edita la ficha existente desde la agenda.'
      USING ERRCODE = 'unique_violation';
  END IF;

  IF TG_OP = 'INSERT' AND (
    SELECT count(*) FROM public.contactos_profesionales WHERE usuario_id = NEW.usuario_id
  ) >= 5 THEN
    RAISE EXCEPTION 'Has alcanzado el límite de 5 fichas profesionales por usuario.'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_limit_contactos_profesionales ON public.contactos_profesionales;
CREATE TRIGGER trg_limit_contactos_profesionales
  BEFORE INSERT OR UPDATE ON public.contactos_profesionales
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_professional_contacts_limit();
