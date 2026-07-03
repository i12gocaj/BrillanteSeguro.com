ALTER TABLE public.solicitud_asociacion_convivientes
  ADD COLUMN IF NOT EXISTS dni_nif text NOT NULL DEFAULT '';

ALTER TABLE public.solicitud_asociacion_convivientes
  DROP CONSTRAINT IF EXISTS solicitud_asociacion_convivientes_nombre_completo_check;
