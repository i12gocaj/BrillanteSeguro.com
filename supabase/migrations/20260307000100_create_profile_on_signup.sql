-- Ensure every auth user gets a profile row at signup time.

CREATE OR REPLACE FUNCTION public.handle_new_user_profile()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.perfiles_usuarios (
    id,
    nombre,
    zona_barrio,
    direccion_aproximada,
    telefono,
    correo_alternativo,
    rol,
    fecha_alta
  )
  VALUES (
    NEW.id,
    COALESCE(
      NULLIF(TRIM(NEW.raw_user_meta_data->>'nombre'), ''),
      NULLIF(split_part(NEW.email, '@', 1), ''),
      'Usuario'
    ),
    NULLIF(TRIM(NEW.raw_user_meta_data->>'zona_barrio'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data->>'direccion_aproximada'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data->>'telefono'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data->>'correo_alternativo'), ''),
    'usuario_normal',
    NOW()
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user_profile();
