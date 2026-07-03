-- Add validation state to timos table
ALTER TABLE timos 
ADD COLUMN IF NOT EXISTS estado_validacion estado_validacion DEFAULT 'pendiente' NOT NULL;

-- Create index for performance
CREATE INDEX IF NOT EXISTS idx_timos_estado ON timos(estado_validacion);

-- Update existing timos to 'validado' so they don't disappear immediately
UPDATE timos SET estado_validacion = 'validado' WHERE estado_validacion = 'pendiente';

-- Ensure new timos default to 'pendiente' (already set in ADD COLUMN, but good to be explicit for future inserts if default changed)
ALTER TABLE timos ALTER COLUMN estado_validacion SET DEFAULT 'pendiente';
