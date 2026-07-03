ALTER TABLE public.solicitudes_asociacion
  ADD COLUMN IF NOT EXISTS numero_socio_titular integer;

ALTER TABLE public.solicitud_asociacion_convivientes
  ADD COLUMN IF NOT EXISTS numero_socio integer;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'solicitudes_asociacion_numero_socio_titular_chk'
  ) THEN
    ALTER TABLE public.solicitudes_asociacion
      ADD CONSTRAINT solicitudes_asociacion_numero_socio_titular_chk
      CHECK (numero_socio_titular IS NULL OR numero_socio_titular > 0);
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'solicitud_asociacion_convivientes_numero_socio_chk'
  ) THEN
    ALTER TABLE public.solicitud_asociacion_convivientes
      ADD CONSTRAINT solicitud_asociacion_convivientes_numero_socio_chk
      CHECK (numero_socio IS NULL OR numero_socio > 0);
  END IF;
END
$$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_solicitudes_asociacion_numero_socio_titular_unique
  ON public.solicitudes_asociacion (numero_socio_titular)
  WHERE numero_socio_titular IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_solicitud_asociacion_convivientes_numero_socio_unique
  ON public.solicitud_asociacion_convivientes (numero_socio)
  WHERE numero_socio IS NOT NULL;
