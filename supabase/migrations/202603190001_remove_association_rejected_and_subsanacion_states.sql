UPDATE public.solicitudes_asociacion
SET estado = 'enviada_pendiente_revision'
WHERE estado IN ('rechazada', 'subsanacion_requerida');

DROP INDEX IF EXISTS public.idx_solicitudes_asociacion_unica_activa_por_usuario;

CREATE UNIQUE INDEX IF NOT EXISTS idx_solicitudes_asociacion_unica_activa_por_usuario
  ON public.solicitudes_asociacion (usuario_id)
  WHERE estado IN (
    'borrador',
    'documentacion_completa',
    'firma_pendiente',
    'firma_pendiente_reintento',
    'enviada_pendiente_revision'
  );
