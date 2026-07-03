import { LegalLayout } from '@/components/legal/LegalLayout'

const cookies = [
    {
        name: 'bs_session',
        purpose: 'Mantener la sesión autenticada y permitir el acceso a zonas privadas del portal.',
        type: 'Técnica y estrictamente necesaria',
        duration: 'Variable, ligada a la expiración del token de sesión'
    },
    {
        name: 'bs_role',
        purpose: 'Aplicar controles básicos de acceso por rol en rutas protegidas.',
        type: 'Técnica y estrictamente necesaria',
        duration: 'Variable, ligada a la expiración de la sesión'
    }
]

export default function CookiesPage() {
    return (
        <LegalLayout
            eyebrow="Cookies"
            title="Política de cookies"
            intro="Esta política explica qué cookies utiliza brillanteseguro.es y con qué finalidad. En el estado actual del portal solo se emplean cookies técnicas necesarias para el funcionamiento básico de la cuenta y la navegación autenticada."
        >
            <section>
                <h2 className="text-xl font-semibold text-dark-100">1. Qué son las cookies</h2>
                <p className="mt-4">
                    Las cookies son pequeños archivos que un sitio web puede almacenar en tu navegador para recordar información técnica o funcional relacionada con tu visita.
                </p>
            </section>

            <section>
                <h2 className="text-xl font-semibold text-dark-100">2. Cookies utilizadas en brillanteseguro.es</h2>
                <div className="mt-4 space-y-4">
                    {cookies.map((cookie) => (
                        <div key={cookie.name} className="rounded-2xl border border-white/10 bg-dark-950/55 p-5">
                            <p className="font-semibold text-dark-100">{cookie.name}</p>
                            <p className="mt-2"><span className="font-medium text-dark-100">Finalidad:</span> {cookie.purpose}</p>
                            <p className="mt-1"><span className="font-medium text-dark-100">Tipo:</span> {cookie.type}</p>
                            <p className="mt-1"><span className="font-medium text-dark-100">Duración:</span> {cookie.duration}</p>
                        </div>
                    ))}
                </div>
            </section>

            <section>
                <h2 className="text-xl font-semibold text-dark-100">3. Qué no se usa actualmente</h2>
                <p className="mt-4">
                    En el estado actual del portal no se utilizan cookies publicitarias, de perfilado ni de analítica de terceros. Si esto cambia, esta política se actualizará y, cuando sea necesario, se solicitará el consentimiento correspondiente antes de activarlas.
                </p>
            </section>

            <section>
                <h2 className="text-xl font-semibold text-dark-100">4. Gestión desde el navegador</h2>
                <p className="mt-4">
                    Puedes bloquear o eliminar cookies desde la configuración de tu navegador. Ten en cuenta que, si desactivas las cookies técnicas descritas arriba, algunas funciones esenciales del portal pueden dejar de funcionar correctamente.
                </p>
            </section>
        </LegalLayout>
    )
}
