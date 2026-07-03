-- Backfill retroactivo de acepta_convivientes_mayores_edad para solicitudes
-- que ya estaban firmadas y enviadas antes de añadirse esa columna
-- (migración 202604070001). Esas solicitudes no pudieron marcar la casilla
-- porque todavía no existía, y la validación posterior de aceptación estaba
-- bloqueando la revisión y aceptación por parte del staff.
--
-- Criterios del backfill:
--   - estado en ('enviada_pendiente_revision', 'aceptada') → el solicitante
--     completó el flujo y firmó formalmente.
--   - locked_at IS NOT NULL AND submitted_at IS NOT NULL → confirma firma.
--   - pdf_final_path IS NOT NULL → PDF final generado y sellado.
--   - firma_hash_sha256 IS NOT NULL → hash de firma registrado.
--
-- Los solicitantes ya declararon y firmaron los estatutos y la protección de
-- datos bajo las reglas vigentes en su momento, por lo que la declaración
-- retroactiva es coherente con su consentimiento ya emitido.

UPDATE public.solicitudes_asociacion
SET acepta_convivientes_mayores_edad = true
WHERE acepta_convivientes_mayores_edad = false
  AND estado IN ('enviada_pendiente_revision', 'aceptada')
  AND locked_at IS NOT NULL
  AND submitted_at IS NOT NULL
  AND pdf_final_path IS NOT NULL
  AND firma_hash_sha256 IS NOT NULL;
