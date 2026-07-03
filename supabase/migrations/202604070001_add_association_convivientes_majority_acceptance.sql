ALTER TABLE public.solicitudes_asociacion
  ADD COLUMN IF NOT EXISTS acepta_convivientes_mayores_edad boolean NOT NULL DEFAULT false;