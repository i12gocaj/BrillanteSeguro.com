import { LegalLayout } from '@/components/legal/LegalLayout'
import { LEGAL_ASSOCIATION, LEGAL_OWNER } from '@/lib/legal'

export default function AvisoLegalPage() {
    return (
        <LegalLayout
            eyebrow="Aviso legal"
            title="Aviso legal"
            intro="Este aviso identifica al titular de brillanteseguro.es y regula las condiciones generales de acceso y uso del sitio web, de acuerdo con la normativa española aplicable a servicios de la sociedad de la información."
        >
            <section>
                <h2 className="text-xl font-semibold text-dark-100">1. Identificación del sitio y de la asociación</h2>
                <div className="mt-4 rounded-2xl border border-white/10 bg-dark-950/55 p-5">
                    <p><span className="font-semibold text-dark-100">Entidad representada en los trámites de asociación:</span> {LEGAL_ASSOCIATION.name}</p>
                    <p><span className="font-semibold text-dark-100">CIF:</span> {LEGAL_ASSOCIATION.taxId}</p>
                    <p><span className="font-semibold text-dark-100">Domicilio fiscal y social:</span> {LEGAL_ASSOCIATION.address}</p>
                    <p><span className="font-semibold text-dark-100">Contacto asociativo:</span> {LEGAL_ASSOCIATION.email}</p>
                    <p className="mt-4"><span className="font-semibold text-dark-100">Créditos web:</span> {LEGAL_OWNER.name}</p>
                    <p><span className="font-semibold text-dark-100">Función:</span> {LEGAL_OWNER.role}</p>
                    <p><span className="font-semibold text-dark-100">Contacto técnico:</span> {LEGAL_OWNER.email}</p>
                    <p>
                        <span className="font-semibold text-dark-100">LinkedIn:</span>{' '}
                        <a href={LEGAL_OWNER.linkedin} target="_blank" rel="noreferrer" className="text-primary-300 underline decoration-primary-500/40 underline-offset-4">
                            {LEGAL_OWNER.linkedin}
                        </a>
                    </p>
                    <p><span className="font-semibold text-dark-100">Sitio web:</span> brillanteseguro.es</p>
                </div>
            </section>

            <section>
                <h2 className="text-xl font-semibold text-dark-100">2. Finalidad del sitio</h2>
                <p className="mt-4">
                    brillanteseguro.es es un portal comunitario orientado a centralizar información útil para los vecinos de El Brillante, incluyendo alertas, incidencias, estadísticas, marketplace vecinal y herramientas de participación.
                </p>
            </section>

            <section>
                <h2 className="text-xl font-semibold text-dark-100">3. Condiciones de acceso y uso</h2>
                <p className="mt-4">
                    El usuario se compromete a utilizar el sitio y sus contenidos de forma lícita, diligente y respetuosa, evitando cualquier actuación que pueda perjudicar el funcionamiento del portal, los derechos del titular o los derechos de otros usuarios.
                </p>
            </section>

            <section>
                <h2 className="text-xl font-semibold text-dark-100">4. Contenidos y responsabilidad</h2>
                <p className="mt-4">
                    La representación y el descargo de responsabilidad respecto de la actividad asociativa corresponden a {LEGAL_ASSOCIATION.name}. El desarrollo y la administración técnica del portal se realizan desde brillanteseguro.es bajo la dirección de {LEGAL_OWNER.name}. Se realizan esfuerzos razonables para mantener la información y el funcionamiento del sitio actualizados, pero no se garantiza la ausencia total de errores, interrupciones o inexactitudes. Los contenidos publicados por usuarios pertenecen a sus respectivos autores y se muestran bajo su responsabilidad.
                </p>
            </section>

            <section>
                <h2 className="text-xl font-semibold text-dark-100">5. Propiedad intelectual e industrial</h2>
                <p className="mt-4">
                    El diseño, textos, elementos gráficos, estructura del portal y signos distintivos de brillanteseguro.es están protegidos por la normativa de propiedad intelectual e industrial. Queda prohibida su reproducción, distribución o transformación sin autorización, salvo en los casos legalmente permitidos.
                </p>
            </section>

            <section>
                <h2 className="text-xl font-semibold text-dark-100">6. Enlaces externos</h2>
                <p className="mt-4">
                    El sitio puede contener enlaces a servicios o recursos de terceros. El titular no asume responsabilidad directa sobre el contenido, disponibilidad o políticas de dichos sitios externos.
                </p>
            </section>

            <section>
                <h2 className="text-xl font-semibold text-dark-100">7. Medidas de seguridad</h2>
                <p className="mt-4">
                    Se adoptan medidas razonables para proteger el acceso y la integridad del servicio. No obstante, el usuario debe actuar con prudencia y abstenerse de intentar vulnerar controles técnicos, restricciones de acceso o mecanismos de autenticación.
                </p>
            </section>

            <section>
                <h2 className="text-xl font-semibold text-dark-100">8. Legislación aplicable</h2>
                <p className="mt-4">
                    Este aviso legal se rige por la legislación española. Cualquier controversia se someterá a los juzgados y tribunales que correspondan conforme a la normativa aplicable.
                </p>
            </section>
        </LegalLayout>
    )
}
