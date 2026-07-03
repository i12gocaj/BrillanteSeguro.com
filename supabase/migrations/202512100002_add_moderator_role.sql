-- 1. Add moderator role to enum (run this first if separate transaction needed, but pg handles it)
ALTER TYPE rol_usuario ADD VALUE IF NOT EXISTS 'moderador_barrio';

-- 2. Create Helper Functions
CREATE OR REPLACE FUNCTION es_staff()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM perfiles_usuarios 
    WHERE id = auth.uid() 
    AND rol IN ('administrador_barrio', 'moderador_barrio')
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. RLS Policies for Staff (Admin + Moderator) on Content

-- Incidentes
CREATE POLICY "staff_update_incidentes" ON incidentes FOR UPDATE TO authenticated USING (es_staff());
CREATE POLICY "staff_delete_incidentes" ON incidentes FOR DELETE TO authenticated USING (es_staff());
-- Incidentes Read is already open to validated/owner, maybe staff should see all?
CREATE POLICY "staff_select_incidentes" ON incidentes FOR SELECT TO authenticated USING (es_staff());

-- Timos
CREATE POLICY "staff_update_timos" ON timos FOR UPDATE TO authenticated USING (es_staff());
CREATE POLICY "staff_delete_timos" ON timos FOR DELETE TO authenticated USING (es_staff());
-- Timos Read is already open to authenticated

-- Incidencias Publicas
CREATE POLICY "staff_update_publicas" ON incidencias_publicas FOR UPDATE TO authenticated USING (es_staff());
CREATE POLICY "staff_delete_publicas" ON incidencias_publicas FOR DELETE TO authenticated USING (es_staff());

-- Mercado
CREATE POLICY "staff_update_mercado" ON anuncios_mercado FOR UPDATE TO authenticated USING (es_staff());
CREATE POLICY "staff_delete_mercado" ON anuncios_mercado FOR DELETE TO authenticated USING (es_staff());

-- 4. RLS Policy for Admin on Users
-- Only Admins can update other user profiles (to change roles)
CREATE POLICY "admin_update_perfiles" ON perfiles_usuarios 
FOR UPDATE TO authenticated 
USING (es_administrador()) 
WITH CHECK (es_administrador());
