DO $$
BEGIN
  CREATE TYPE public.categoria_profesional AS ENUM (
    'seguridad',
    'reformas',
    'jardineria',
    'limpieza',
    'cuidados',
    'tecnologia',
    'asesoria',
    'otros'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS public.contactos_profesionales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id uuid NOT NULL UNIQUE REFERENCES public.perfiles_usuarios(id) ON DELETE CASCADE,
  nombre_publico text NOT NULL,
  categoria public.categoria_profesional NOT NULL,
  descripcion text NOT NULL,
  zona_texto text,
  contacto_telefono text,
  contacto_email text,
  enlace_externo text,
  activo boolean NOT NULL DEFAULT true,
  fecha_creacion timestamptz NOT NULL DEFAULT now(),
  fecha_actualizacion timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT contactos_profesionales_nombre_no_vacio_chk
    CHECK (NULLIF(BTRIM(nombre_publico), '') IS NOT NULL),
  CONSTRAINT contactos_profesionales_descripcion_no_vacia_chk
    CHECK (NULLIF(BTRIM(descripcion), '') IS NOT NULL),
  CONSTRAINT contactos_profesionales_contacto_chk
    CHECK (
      NULLIF(BTRIM(COALESCE(contacto_telefono, '')), '') IS NOT NULL
      OR NULLIF(BTRIM(COALESCE(contacto_email, '')), '') IS NOT NULL
      OR NULLIF(BTRIM(COALESCE(enlace_externo, '')), '') IS NOT NULL
    )
);

CREATE INDEX IF NOT EXISTS idx_contactos_profesionales_activo
  ON public.contactos_profesionales (activo, fecha_creacion DESC);

CREATE INDEX IF NOT EXISTS idx_contactos_profesionales_categoria
  ON public.contactos_profesionales (categoria);

CREATE INDEX IF NOT EXISTS idx_contactos_profesionales_search
  ON public.contactos_profesionales
  USING gin (to_tsvector('spanish', coalesce(nombre_publico, '') || ' ' || coalesce(descripcion, '') || ' ' || coalesce(zona_texto, '')));

ALTER TABLE public.contactos_profesionales ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "contactos_profesionales_select_active" ON public.contactos_profesionales;
CREATE POLICY "contactos_profesionales_select_active" ON public.contactos_profesionales
  FOR SELECT TO authenticated
  USING (activo = true OR usuario_id = auth.uid() OR public.es_staff());

DROP POLICY IF EXISTS "contactos_profesionales_insert_own" ON public.contactos_profesionales;
CREATE POLICY "contactos_profesionales_insert_own" ON public.contactos_profesionales
  FOR INSERT TO authenticated
  WITH CHECK (usuario_id = auth.uid());

DROP POLICY IF EXISTS "contactos_profesionales_update_own" ON public.contactos_profesionales;
CREATE POLICY "contactos_profesionales_update_own" ON public.contactos_profesionales
  FOR UPDATE TO authenticated
  USING (usuario_id = auth.uid() OR public.es_staff())
  WITH CHECK (usuario_id = auth.uid() OR public.es_staff());

DROP POLICY IF EXISTS "contactos_profesionales_delete_own" ON public.contactos_profesionales;
CREATE POLICY "contactos_profesionales_delete_own" ON public.contactos_profesionales
  FOR DELETE TO authenticated
  USING (usuario_id = auth.uid() OR public.es_staff());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.contactos_profesionales TO authenticated;

DROP TRIGGER IF EXISTS update_contactos_profesionales_updated_at ON public.contactos_profesionales;
CREATE TRIGGER update_contactos_profesionales_updated_at
  BEFORE UPDATE ON public.contactos_profesionales
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.audit_professional_contacts_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.write_audit_event(
      'created',
      'contactos_profesionales',
      NEW.id,
      jsonb_build_object(
        'nombre_publico', NEW.nombre_publico,
        'categoria', NEW.categoria,
        'activo', NEW.activo
      )
    );
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.activo IS DISTINCT FROM OLD.activo THEN
      PERFORM public.write_audit_event(
        'visibility_changed',
        'contactos_profesionales',
        NEW.id,
        jsonb_build_object(
          'before', jsonb_build_object('activo', OLD.activo),
          'after', jsonb_build_object('activo', NEW.activo),
          'nombre_publico', NEW.nombre_publico
        )
      );
    ELSE
      PERFORM public.write_audit_event(
        'updated',
        'contactos_profesionales',
        NEW.id,
        jsonb_build_object(
          'nombre_publico', NEW.nombre_publico,
          'categoria', NEW.categoria
        )
      );
    END IF;
    RETURN NEW;
  END IF;

  PERFORM public.write_audit_event(
    'deleted',
    'contactos_profesionales',
    OLD.id,
    jsonb_build_object(
      'nombre_publico', OLD.nombre_publico,
      'categoria', OLD.categoria
    )
  );
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_professional_contacts_changes ON public.contactos_profesionales;
CREATE TRIGGER trg_audit_professional_contacts_changes
  AFTER INSERT OR UPDATE OR DELETE ON public.contactos_profesionales
  FOR EACH ROW
  EXECUTE FUNCTION public.audit_professional_contacts_changes();
