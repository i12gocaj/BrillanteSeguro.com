-- Supabase Storage blocks direct DELETEs on storage.objects from SQL functions.
-- Keep account deletion flows focused on auth/users so the relational data cascades cleanly.

DROP FUNCTION IF EXISTS public.remove_account_storage_objects(uuid);

CREATE OR REPLACE FUNCTION public.delete_my_account()
RETURNS void AS $$
DECLARE
  current_user_id uuid := auth.uid();
  current_role public.rol_usuario;
  remaining_admins integer;
BEGIN
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Debes iniciar sesión para eliminar tu cuenta.'
      USING ERRCODE = '42501';
  END IF;

  SELECT rol
  INTO current_role
  FROM public.perfiles_usuarios
  WHERE id = current_user_id;

  IF current_role = 'administrador_barrio' THEN
    SELECT COUNT(*)
    INTO remaining_admins
    FROM public.perfiles_usuarios
    WHERE rol = 'administrador_barrio'
      AND id <> current_user_id;

    IF remaining_admins = 0 THEN
      RAISE EXCEPTION 'Debe quedar al menos un administrador activo antes de eliminar esta cuenta.'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  DELETE FROM auth.users
  WHERE id = current_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

GRANT EXECUTE ON FUNCTION public.delete_my_account() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_delete_user_account(target_user_id uuid)
RETURNS void AS $$
DECLARE
  target_role public.rol_usuario;
  remaining_admins integer;
BEGIN
  IF auth.uid() IS NULL OR NOT public.es_administrador() THEN
    RAISE EXCEPTION 'Solo un administrador puede eliminar cuentas desde este panel.'
      USING ERRCODE = '42501';
  END IF;

  IF target_user_id IS NULL THEN
    RAISE EXCEPTION 'Debes indicar un usuario válido.'
      USING ERRCODE = '22004';
  END IF;

  IF target_user_id = auth.uid() THEN
    RAISE EXCEPTION 'Usa tu perfil para eliminar tu propia cuenta.'
      USING ERRCODE = '42501';
  END IF;

  SELECT rol
  INTO target_role
  FROM public.perfiles_usuarios
  WHERE id = target_user_id;

  IF target_role IS NULL THEN
    RAISE EXCEPTION 'El usuario ya no existe o no está disponible.'
      USING ERRCODE = 'P0002';
  END IF;

  IF target_role = 'administrador_barrio' THEN
    SELECT COUNT(*)
    INTO remaining_admins
    FROM public.perfiles_usuarios
    WHERE rol = 'administrador_barrio'
      AND id <> target_user_id;

    IF remaining_admins = 0 THEN
      RAISE EXCEPTION 'Debe permanecer al menos un administrador activo en la comunidad.'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  DELETE FROM auth.users
  WHERE id = target_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

GRANT EXECUTE ON FUNCTION public.admin_delete_user_account(uuid) TO authenticated;
