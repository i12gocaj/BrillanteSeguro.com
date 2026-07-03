import { LegalLayout } from '@/components/legal/LegalLayout'
import { LEGAL_ASSOCIATION, LEGAL_OWNER } from '@/lib/legal'

export default function TerminosPage() {
    return (
        <LegalLayout
            eyebrow="Condiciones"
            title="Términos de uso"
            intro="Estas condiciones regulan el acceso y el uso de brillanteseguro.es como portal vecinal de información, alertas y herramientas comunitarias vinculadas al barrio de El Brillante."
        >
            <section>
                <h2 className="text-xl font-semibold text-dark-100">1. Objeto del servicio</h2>
                <p className="mt-4">
                    brillanteseguro.es ofrece un entorno digital para compartir alertas de seguridad, timos, incidencias públicas, avisos sobre mascotas, anuncios vecinales, estadísticas y sugerencias relacionadas con la comunidad.
                </p>
            </section>

            <section>
                <h2 className="text-xl font-semibold text-dark-100">2. Aceptación y ámbito</h2>
                <p className="mt-4">
                    El acceso al portal implica aceptar estas condiciones, el aviso legal, la política de privacidad y la política de cookies en lo que resulte aplicable. Si no estás de acuerdo con ellas, no debes utilizar el servicio.
                </p>
            </section>

            <section>
                <h2 className="text-xl font-semibold text-dark-100">3. Registro de usuario</h2>
                <ul className="mt-4 list-disc space-y-2 pl-6">
                    <li>Debes facilitar datos veraces, actuales y suficientes para gestionar la cuenta.</li>
                    <li>Eres responsable de custodiar tu contraseña y de la actividad realizada desde tu cuenta.</li>
                    <li>El alta en el portal es actualmente abierta: no existe un filtro previo que valide que cada persona registrada sea realmente vecina del barrio.</li>
                    <li>Cualquier contenido que publiques y que el portal muestre a usuarios registrados podrá ser visible para cualquier persona con cuenta activa, no solo para vecinos verificados de El Brillante.</li>
                    <li>No está permitido suplantar a terceros ni crear cuentas con datos falsos o engañosos.</li>
                    <li>La cuenta podrá suspenderse o cancelarse si se detecta uso abusivo, fraudulento o contrario a estas condiciones.</li>
                </ul>
            </section>

            <section>
                <h2 className="text-xl font-semibold text-dark-100">4. Normas de uso</h2>
                <ul className="mt-4 list-disc space-y-2 pl-6">
                    <li>No publiques información falsa, inexacta o presentada de forma deliberadamente engañosa.</li>
                    <li>No difundas amenazas, insultos, datos sensibles de terceros ni contenido ilegal.</li>
                    <li>No utilices el portal para spam, captación automatizada ni fines ajenos a la comunidad.</li>
                    <li>No intentes acceder a cuentas, rutas o datos para los que no tengas autorización.</li>
                    <li>No subas archivos maliciosos ni intentes degradar la disponibilidad del servicio.</li>
                </ul>
            </section>

            <section>
                <h2 className="text-xl font-semibold text-dark-100">5. Publicaciones y moderación</h2>
                <p className="mt-4">
                    Cada usuario responde del contenido que publica. El titular del portal puede revisar, ocultar, validar, rechazar o eliminar contenido cuando resulte necesario para cumplir estas condiciones, preservar la convivencia o atender obligaciones legales.
                </p>
            </section>

            <section>
                <h2 className="text-xl font-semibold text-dark-100">6. Marketplace y datos de contacto</h2>
                <p className="mt-4">
                    Los anuncios del marketplace y los datos de contacto que el usuario decida mostrar se publican bajo su exclusiva responsabilidad. brillanteseguro.es no interviene en la compraventa, cesión, pago, entrega ni estado real de los objetos anunciados.
                </p>
            </section>

            <section>
                <h2 className="text-xl font-semibold text-dark-100">7. Inscripción en la asociación</h2>
                <p className="mt-4">
                    El trámite digital de inscripción permite completar el formulario, adjuntar documentación, generar la solicitud final y firmarla mediante certificado digital o firma manuscrita digital, conservando además una evidencia técnica de firma en documento separado. La mera presentación del formulario no garantiza la aceptación automática como socio.
                </p>
                <p className="mt-3">
                    Las solicitudes quedan sujetas a revisión interna por personal autorizado desde los paneles de administración o moderación. Una vez enviada una solicitud, el usuario no puede reenviarla ni modificarla salvo que se le requiera subsanación.
                </p>
            </section>

            <section>
                <h2 className="text-xl font-semibold text-dark-100">8. Propiedad intelectual</h2>
                <p className="mt-4">
                    El diseño, la marca, la estructura y el software del portal están protegidos por la normativa aplicable. El usuario conserva los derechos sobre el contenido propio que publique, pero concede la autorización necesaria para alojarlo, mostrarlo y gestionarlo dentro del servicio mientras permanezca publicado.
                </p>
            </section>

            <section>
                <h2 className="text-xl font-semibold text-dark-100">9. Disponibilidad y responsabilidad</h2>
                <p className="mt-4">
                    Se intentará mantener el servicio disponible y razonablemente actualizado, pero no se garantiza continuidad absoluta ni ausencia total de errores. La información aportada por usuarios es meramente informativa y no sustituye la actuación de autoridades, servicios de emergencia o profesionales competentes.
                </p>
                <p className="mt-3">
                    En situaciones de urgencia o riesgo inmediato debe contactarse con el 112 o con la autoridad correspondiente.
                </p>
                <p className="mt-3">
                    Las funcionalidades asociativas y la representación frente a terceros se entienden prestadas en nombre de {LEGAL_ASSOCIATION.name}. El desarrollo, la propiedad tecnológica y la administración del portal brillanteseguro.es corresponden a {LEGAL_OWNER.name}.
                </p>
                <p className="mt-3">
                    Créditos técnicos: <a href={LEGAL_OWNER.linkedin} target="_blank" rel="noreferrer" className="text-primary-300 underline decoration-primary-500/40 underline-offset-4">{LEGAL_OWNER.linkedin}</a>.
                </p>
            </section>

            <section>
                <h2 className="text-xl font-semibold text-dark-100">10. Suspensión, baja y eliminación</h2>
                <p className="mt-4">
                    El titular podrá limitar o cancelar el acceso a usuarios que incumplan estas condiciones. El usuario también puede solicitar la baja o eliminar su cuenta conforme a las opciones disponibles en la plataforma y a la política de privacidad.
                </p>
            </section>

            <section>
                <h2 className="text-xl font-semibold text-dark-100">11. Legislación aplicable y contacto</h2>
                <p className="mt-4">
                    Estas condiciones se interpretan conforme al derecho español. Para cualquier consulta relacionada con el uso del portal puedes escribir a <span className="text-primary-300">{LEGAL_OWNER.email}</span>. Para cuestiones asociativas formales, datos de la entidad: {LEGAL_ASSOCIATION.name}, CIF {LEGAL_ASSOCIATION.taxId}, domicilio {LEGAL_ASSOCIATION.address}.
                </p>
            </section>
        </LegalLayout>
    )
}
