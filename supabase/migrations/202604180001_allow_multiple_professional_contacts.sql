-- Allow neighbours to publish multiple professional contact cards: their own
-- services and/or trusted third-party professionals they recommend.

DO $$
BEGIN
  CREATE TYPE public.tipo_contacto_profesional AS ENUM (
    'propio',
    'recomendado'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE public.contactos_profesionales
  DROP CONSTRAINT IF EXISTS contactos_profesionales_usuario_id_key;

ALTER TABLE public.contactos_profesionales
  ADD COLUMN IF NOT EXISTS tipo_contacto public.tipo_contacto_profesional
    NOT NULL DEFAULT 'propio';

ALTER TABLE public.contactos_profesionales
  ADD COLUMN IF NOT EXISTS nombre_recomendador text;

CREATE INDEX IF NOT EXISTS idx_contactos_profesionales_usuario_id
  ON public.contactos_profesionales (usuario_id, fecha_creacion DESC);

CREATE INDEX IF NOT EXISTS idx_contactos_profesionales_tipo
  ON public.contactos_profesionales (tipo_contacto);
