-- Harden SECURITY DEFINER role helpers with an explicit search_path.

CREATE OR REPLACE FUNCTION public.es_administrador()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1
    FROM public.perfiles_usuarios
    WHERE id = auth.uid()
      AND rol = 'administrador_barrio'
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.es_staff()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1
    FROM public.perfiles_usuarios
    WHERE id = auth.uid()
      AND rol IN ('administrador_barrio', 'moderador_barrio')
  );
END;
$$;
