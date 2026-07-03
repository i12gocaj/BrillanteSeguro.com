CREATE OR REPLACE FUNCTION public.update_association_updated_at_column()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS update_solicitudes_asociacion_updated_at ON public.solicitudes_asociacion;
CREATE TRIGGER update_solicitudes_asociacion_updated_at
  BEFORE UPDATE ON public.solicitudes_asociacion
  FOR EACH ROW
  EXECUTE FUNCTION public.update_association_updated_at_column();
