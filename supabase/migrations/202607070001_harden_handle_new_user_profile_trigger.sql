-- Hace que la creación del perfil en el alta NUNCA pueda abortar el registro en auth.
--
-- Problema (causa raíz):
--   `handle_new_user_profile` es un trigger AFTER INSERT sobre auth.users que inserta
--   en public.perfiles_usuarios. Las columnas `telefono` y `direccion_aproximada` son
--   NOT NULL y tienen CHECK de "no vacío". Si el metadata del alta no trae esos campos
--   (o llegan vacíos), el INSERT del perfil viola la constraint y lanza una excepción.
--   Como el trigger no captura el error, la excepción se propaga y Postgres hace ROLLBACK
--   de TODA la transacción de alta: el usuario no llega a crearse en auth.users y, por
--   tanto, Supabase nunca envía el email de confirmación. El usuario final ve "no me llega
--   el correo de confirmación" cuando en realidad su cuenta jamás se creó.
--
-- Arreglo:
--   Envolvemos el INSERT del perfil en un bloque BEGIN ... EXCEPTION. Si por cualquier
--   motivo no se puede crear el perfil, registramos un WARNING y devolvemos NEW igualmente,
--   de modo que el alta en auth se complete siempre y se envíe el email de confirmación.
--   El perfil se completa después en el primer login (ensureProfileExists) o desde /perfil.
--
--   Para las altas normales (formulario de registro, que exige y valida telefono y
--   direccion) el comportamiento no cambia: el perfil se crea igual que antes.

CREATE OR REPLACE FUNCTION public.handle_new_user_profile()
RETURNS TRIGGER AS $$
BEGIN
  BEGIN
    INSERT INTO public.perfiles_usuarios (
      id,
      nombre,
      direccion_aproximada,
      telefono,
      rol,
      fecha_alta
    )
    VALUES (
      NEW.id,
      COALESCE(
        NULLIF(TRIM(NEW.raw_user_meta_data ->> 'nombre'), ''),
        NULLIF(split_part(NEW.email, '@', 1), ''),
        'Usuario'
      ),
      NULLIF(TRIM(NEW.raw_user_meta_data ->> 'direccion_aproximada'), ''),
      NULLIF(TRIM(NEW.raw_user_meta_data ->> 'telefono'), ''),
      'usuario_normal',
      NOW()
    )
    ON CONFLICT (id) DO NOTHING;
  EXCEPTION WHEN OTHERS THEN
    -- Nunca abortamos el alta de auth por un fallo al crear el perfil.
    -- El perfil se completará en el primer login o desde la pantalla de perfil.
    RAISE WARNING 'handle_new_user_profile: no se pudo crear el perfil para % (email=%): % (%)',
      NEW.id, NEW.email, SQLERRM, SQLSTATE;
  END;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- El trigger on_auth_user_created ya apunta a esta función; no hace falta recrearlo.
