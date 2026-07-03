ALTER TABLE public.solicitudes_asociacion
  ADD COLUMN IF NOT EXISTS entidad_bancaria text NOT NULL DEFAULT '';
