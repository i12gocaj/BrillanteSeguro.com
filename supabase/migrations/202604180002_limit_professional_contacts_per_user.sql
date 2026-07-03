-- Enforce a per-user maximum of 5 professional contact cards.

CREATE OR REPLACE FUNCTION public.enforce_professional_contacts_limit()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  current_count integer;
BEGIN
  SELECT count(*) INTO current_count
  FROM public.contactos_profesionales
  WHERE usuario_id = NEW.usuario_id;

  IF current_count >= 5 THEN
    RAISE EXCEPTION 'Has alcanzado el límite de 5 fichas profesionales por usuario.'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_limit_contactos_profesionales ON public.contactos_profesionales;
CREATE TRIGGER trg_limit_contactos_profesionales
  BEFORE INSERT ON public.contactos_profesionales
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_professional_contacts_limit();
