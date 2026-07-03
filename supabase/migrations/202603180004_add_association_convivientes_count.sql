ALTER TABLE public.solicitudes_asociacion
ADD COLUMN IF NOT EXISTS convivientes_count integer NOT NULL DEFAULT 0;

ALTER TABLE public.solicitudes_asociacion
DROP CONSTRAINT IF EXISTS solicitudes_asociacion_convivientes_count_check;

ALTER TABLE public.solicitudes_asociacion
ADD CONSTRAINT solicitudes_asociacion_convivientes_count_check
CHECK (convivientes_count >= 0 AND convivientes_count <= 50);
