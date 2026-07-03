-- =====================================================
-- RLS Policies para Storage Buckets
-- Ejecutar en Supabase SQL Editor
-- =====================================================

-- =====================================================
-- SEGURIDAD-FOTOS
-- =====================================================

-- Permitir a usuarios autenticados subir archivos
CREATE POLICY "seguridad_upload" ON storage.objects
    FOR INSERT 
    TO authenticated 
    WITH CHECK (bucket_id = 'seguridad-fotos');

-- Permitir a todos ver las imágenes (bucket público)
CREATE POLICY "seguridad_select" ON storage.objects
    FOR SELECT 
    TO public 
    USING (bucket_id = 'seguridad-fotos');

-- Permitir a usuarios eliminar sus propios archivos
CREATE POLICY "seguridad_delete" ON storage.objects
    FOR DELETE 
    TO authenticated 
    USING (bucket_id = 'seguridad-fotos' AND auth.uid()::text = (storage.foldername(name))[1]);

-- Permitir a usuarios actualizar sus propios archivos
CREATE POLICY "seguridad_update" ON storage.objects
    FOR UPDATE 
    TO authenticated 
    USING (bucket_id = 'seguridad-fotos' AND auth.uid()::text = (storage.foldername(name))[1]);

-- =====================================================
-- VIA-FOTOS
-- =====================================================

CREATE POLICY "via_upload" ON storage.objects
    FOR INSERT 
    TO authenticated 
    WITH CHECK (bucket_id = 'via-fotos');

CREATE POLICY "via_select" ON storage.objects
    FOR SELECT 
    TO public 
    USING (bucket_id = 'via-fotos');

CREATE POLICY "via_delete" ON storage.objects
    FOR DELETE 
    TO authenticated 
    USING (bucket_id = 'via-fotos' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "via_update" ON storage.objects
    FOR UPDATE 
    TO authenticated 
    USING (bucket_id = 'via-fotos' AND auth.uid()::text = (storage.foldername(name))[1]);

-- =====================================================
-- MASCOTAS-FOTOS
-- =====================================================

CREATE POLICY "mascotas_upload" ON storage.objects
    FOR INSERT 
    TO authenticated 
    WITH CHECK (bucket_id = 'mascotas-fotos');

CREATE POLICY "mascotas_select" ON storage.objects
    FOR SELECT 
    TO public 
    USING (bucket_id = 'mascotas-fotos');

CREATE POLICY "mascotas_delete" ON storage.objects
    FOR DELETE 
    TO authenticated 
    USING (bucket_id = 'mascotas-fotos' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "mascotas_update" ON storage.objects
    FOR UPDATE 
    TO authenticated 
    USING (bucket_id = 'mascotas-fotos' AND auth.uid()::text = (storage.foldername(name))[1]);
