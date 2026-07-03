-- =====================================================
-- BrillanteSeguro - Script para eliminar el trigger problemático
-- =====================================================
-- Ejecuta este script si tienes el error "Database error saving new user"
-- Esto eliminará el trigger que causa el problema
-- =====================================================

-- Eliminar el trigger si existe
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

-- Eliminar la función si existe
DROP FUNCTION IF EXISTS handle_new_user();

-- Verificar que se eliminaron correctamente
-- SELECT 'Trigger eliminado correctamente' as status;
