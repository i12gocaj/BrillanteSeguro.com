-- Add validation state to anuncios_mercado table
ALTER TABLE anuncios_mercado 
ADD COLUMN IF NOT EXISTS estado_validacion estado_validacion DEFAULT 'pendiente' NOT NULL;

-- Create index for performance
CREATE INDEX IF NOT EXISTS idx_mercado_estado ON anuncios_mercado(estado_validacion);

-- Update existing ads to 'validado'
UPDATE anuncios_mercado SET estado_validacion = 'validado' WHERE estado_validacion = 'pendiente';

-- Ensure new ads default to 'pendiente'
ALTER TABLE anuncios_mercado ALTER COLUMN estado_validacion SET DEFAULT 'pendiente';
