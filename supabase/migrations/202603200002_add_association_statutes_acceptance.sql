ALTER TABLE public.solicitudes_asociacion
  ADD COLUMN IF NOT EXISTS acepta_estatutos boolean NOT NULL DEFAULT false;
