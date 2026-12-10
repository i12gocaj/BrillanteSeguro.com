import { LegalLayout } from '@/components/legal/LegalLayout'
import { LEGAL_ASSOCIATION, LEGAL_OWNER } from '@/lib/legal'

export default function PrivacidadPage() {
    return (
        <LegalLayout
            eyebrow="Privacidad"
            title="Política de privacidad"
            intro="Esta política explica qué datos trata brillanteseguro.es, con qué finalidad, sobre qué base jurídica y qué derechos puedes ejercer en relación con tu cuenta y tu actividad dentro del portal."
        >
            <section id="proteccion-de-datos" className="scroll-mt-24 rounded-2xl border border-primary-500/30 bg-primary-500/10 p-5">
                <h2 className="text-xl font-semibold text-dark-50">Cláusula de protección de datos</h2>
                <p className="mt-4">
                    Conforme al artículo 13 del Reglamento (UE) 2016/679, Reglamento General de Protección de Datos de la Unión Europea (RGPD), y a la Ley Orgánica 3/2018, de Protección de Datos Personales y garantía de los derechos digitales, se facilita a continuación la información sobre el responsable, las finalidades, las bases jurídicas, los destinatarios, la conservación y los derechos relativos al tratamiento de tus datos personales.
                </p>
                <p className="mt-3">
                    Los datos obligatorios de cada formulario son necesarios para atender el servicio o trámite solicitado; si no los facilitas, no podremos completarlo. Los datos opcionales son voluntarios. Cuando el tratamiento dependa de tu consentimiento, puedes retirarlo en cualquier momento contactando con la asociación, sin afectar al tratamiento realizado anteriormente.
                </p>
                <p className="mt-3">
                    Puedes consultar los textos oficiales del{' '}
                    <a href="https://www.boe.es/buscar/doc.php?id=DOUE-L-2016-80807" className="text-primary-300 underline">RGPD</a> y de la{' '}
                    <a href="https://www.boe.es/buscar/act.php?id=BOE-A-2018-16673" className="text-primary-300 underline">Ley Orgánica 3/2018</a>.
                </p>
            </section>

            <section>
                <h2 className="text-xl font-semibold text-dark-100">1. Responsable del tratamiento</h2>
                <div className="mt-4 rounded-2xl border border-white/10 bg-dark-950/55 p-5">
                    <p><span className="font-semibold text-dark-100">Responsable del tratamiento asociativo:</span> {LEGAL_ASSOCIATION.name}</p>
                    <p><span className="font-semibold text-dark-100">CIF:</span> {LEGAL_ASSOCIATION.taxId}</p>
                    <p><span className="font-semibold text-dark-100">Domicilio fiscal y social:</span> {LEGAL_ASSOCIATION.address}</p>
                    <p><span className="font-semibold text-dark-100">Email de la asociación:</span> {LEGAL_ASSOCIATION.email}</p>
                    <p className="mt-4"><span className="font-semibold text-dark-100">Desarrollo, propiedad tecnológica y administración web:</span> {LEGAL_OWNER.name}</p>
                    <p><span className="font-semibold text-dark-100">Contacto técnico del portal:</span> {LEGAL_OWNER.email}</p>
                    <p>
                        <span className="font-semibold text-dark-100">LinkedIn:</span>{' '}
                        <a href={LEGAL_OWNER.linkedin} target="_blank" rel="noreferrer" className="text-primary-300 underline decoration-primary-500/40 underline-offset-4">
                            {LEGAL_OWNER.linkedin}
                        </a>
                    </p>
                </div>
            </section>

            <section>
                <h2 className="text-xl font-semibold text-dark-100">2. Qué datos se recogen</h2>
                <ul className="mt-4 list-disc space-y-2 pl-6">
                    <li>Datos de registro: nombre, email, teléfono y dirección aproximada en Córdoba.</li>
                    <li>Datos de acceso y seguridad: credenciales gestionadas por Supabase Auth y metadatos básicos de sesión.</li>
                    <li>Contenido que publicas: incidentes, timos, incidencias públicas, mascotas, anuncios y sugerencias.</li>
                    <li>Imágenes y archivos que adjuntes a tus publicaciones.</li>
                    <li>Datos de inscripción en la asociación cuando uses ese trámite: nombre completo, DNI/NIF, domicilio, teléfonos, email, convivientes declarados, entidad bancaria, IBAN, consentimientos y observaciones.</li>
                    <li>Documentación justificativa subida para la inscripción, como DNI, empadronamiento u otros archivos exigidos por el formulario.</li>
                    <li>Documentos generados por la plataforma para la inscripción: borradores PDF, solicitud final cumplimentada, libro maestro incremental de altas, ficheros internos de exportación y evidencias técnicas de firma.</li>
                    <li>Datos de evidencia de firma manuscrita digital: OTP, hash del documento, sello de tiempo, auditoría de eventos y metadatos técnicos mínimos de sesión y dispositivo.</li>
                    <li>Datos derivados del uso del portal cuando sean necesarios para prevención de abuso, moderación y soporte.</li>
                </ul>
            </section>

            <section>
                <h2 className="text-xl font-semibold text-dark-100">3. Finalidades y base jurídica</h2>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <div className="rounded-2xl border border-white/10 bg-dark-950/55 p-5">
                        <h3 className="font-semibold text-dark-100">Prestación del servicio</h3>
                        <p className="mt-2">
                            Crear y mantener tu cuenta, permitir el acceso al mapa, las publicaciones, el marketplace y el resto de funcionalidades.
                        </p>
                        <p className="mt-2 text-dark-500">Base jurídica: ejecución de la relación de servicio solicitada por el usuario.</p>
                    </div>
                    <div className="rounded-2xl border border-white/10 bg-dark-950/55 p-5">
                        <h3 className="font-semibold text-dark-100">Seguridad y moderación</h3>
                        <p className="mt-2">
                            Revisar abusos, gestionar incidencias internas, prevenir accesos indebidos y mantener la integridad de la comunidad.
                        </p>
                        <p className="mt-2 text-dark-500">Base jurídica: interés legítimo en proteger el servicio y a sus usuarios.</p>
                    </div>
                    <div className="rounded-2xl border border-white/10 bg-dark-950/55 p-5">
                        <h3 className="font-semibold text-dark-100">Publicación voluntaria de contenido</h3>
                        <p className="mt-2">
                            Mostrar a otros usuarios la información que decides publicar dentro de cada módulo del portal.
                        </p>
                        <p className="mt-2 text-dark-500">Base jurídica: ejecución del servicio y, cuando proceda, consentimiento sobre datos opcionales visibles.</p>
                    </div>
                    <div className="rounded-2xl border border-white/10 bg-dark-950/55 p-5">
                        <h3 className="font-semibold text-dark-100">Comunicaciones operativas</h3>
                        <p className="mt-2">
                            Envío de emails de confirmación, recuperación de contraseña, cambios de seguridad y avisos necesarios para la cuenta.
                        </p>
                        <p className="mt-2 text-dark-500">Base jurídica: ejecución del servicio y obligaciones de seguridad asociadas a la cuenta.</p>
                    </div>
                    <div className="rounded-2xl border border-white/10 bg-dark-950/55 p-5 sm:col-span-2">
                        <h3 className="font-semibold text-dark-100">Gestión de inscripciones en la asociación</h3>
                        <p className="mt-2">
                            Tramitar la solicitud de alta, revisar la documentación, generar la solicitud final cumplimentada, conservar las evidencias de firma, emitir confirmaciones por email y permitir la gestión interna de expedientes desde los paneles de administración y moderación.
                        </p>
                        <p className="mt-2 text-dark-500">Base jurídica: ejecución de la solicitud iniciada por el usuario, consentimiento respecto de datos opcionales y cumplimiento de obligaciones administrativas o probatorias asociadas al trámite.</p>
                    </div>
                </div>
            </section>

            <section>
                <h2 className="text-xl font-semibold text-dark-100">4. Visibilidad de los datos</h2>
                <p className="mt-4">
                    Los datos no se venden ni se ceden con fines comerciales. Parte del contenido que publiques puede ser visible para otros usuarios del portal según la funcionalidad utilizada y el estado de publicación o moderación del contenido. Los datos de contacto solo deben mostrarse cuando la propia funcionalidad lo permita y tú los hayas facilitado para ese fin.
                </p>
                <p className="mt-3">
                    El portal permite actualmente el registro sin un filtro previo que valide si la persona registrada es realmente vecina del barrio. Por tanto, cualquier contenido que publiques y que la plataforma muestre a usuarios registrados puede ser visto por cualquier persona con una cuenta activa, no solo por vecinos verificados de El Brillante.
                </p>
                <p className="mt-3">
                    Las solicitudes del buzón no son públicas: pueden consultarlas su autor y el equipo autorizado de administración y moderación, que puede responderlas y gestionar su estado.
                </p>
                <p className="mt-3">
                    Los expedientes de inscripción, la documentación asociada, los IBAN y las evidencias de firma no son públicos: solo pueden acceder a ellos el propio solicitante y el personal autorizado con funciones de administración o moderación.
                </p>
            </section>

            <section>
                <h2 className="text-xl font-semibold text-dark-100">5. Destinatarios y encargados</h2>
                <p className="mt-4">
                    Para prestar el servicio pueden intervenir proveedores tecnológicos necesarios para alojamiento, autenticación, base de datos, almacenamiento de imágenes y documentos, envío de emails y sellado de tiempo de firmas. El acceso por parte de dichos proveedores se limita a lo necesario para la prestación técnica del servicio.
                </p>
                <p className="mt-3">
                    También podrán comunicarse datos cuando exista obligación legal o requerimiento válido de autoridades competentes.
                </p>
            </section>

            <section>
                <h2 className="text-xl font-semibold text-dark-100">6. Conservación</h2>
                <ul className="mt-4 list-disc space-y-2 pl-6">
                    <li>Los datos de cuenta se conservan mientras la cuenta permanezca activa.</li>
                    <li>El contenido publicado se conserva mientras siga visible en el portal o hasta que el usuario lo elimine, lo retire la moderación o se suprima la cuenta.</li>
                    <li>Las solicitudes de inscripción, sus documentos, PDFs, ficheros Excel y evidencias de firma se conservan mientras sean necesarios para gestionar la relación con la asociación, atender revisiones internas y cubrir posibles responsabilidades legales o reclamaciones.</li>
                    <li>Determinados datos podrán mantenerse bloqueados durante los plazos legalmente exigibles para atender responsabilidades o reclamaciones.</li>
                </ul>
            </section>

            <section>
                <h2 className="text-xl font-semibold text-dark-100">7. Derechos</h2>
                <p className="mt-4">
                    Puedes solicitar acceso, rectificación, supresión, oposición, limitación y portabilidad escribiendo a <span className="text-primary-300">{LEGAL_ASSOCIATION.email}</span> para cuestiones asociativas o a <span className="text-primary-300">{LEGAL_OWNER.email}</span> para incidencias técnicas del portal. Si consideras que el tratamiento no es correcto, también puedes presentar una reclamación ante la Agencia Española de Protección de Datos.
                </p>
            </section>

            <section>
                <h2 className="text-xl font-semibold text-dark-100">8. Seguridad</h2>
                <p className="mt-4">
                    Se aplican medidas técnicas y organizativas razonables para proteger la información, incluyendo autenticación, control de acceso, almacenamiento segregado y revisión de permisos. Aun así, ningún sistema conectado a internet puede garantizar seguridad absoluta.
                </p>
            </section>

            <section>
                <h2 className="text-xl font-semibold text-dark-100">9. Cambios en esta política</h2>
                <p className="mt-4">
                    Esta política podrá actualizarse cuando cambien las funcionalidades del portal, los proveedores utilizados o las obligaciones legales aplicables. La versión publicada en esta página será la vigente en cada momento.
                </p>
            </section>
        </LegalLayout>
    )
}
