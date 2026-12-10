import Link from 'next/link'
import { LEGAL_ASSOCIATION } from '@/lib/legal'

export function DataProtectionNotice({ inbox = false }) {
    return (
        <aside aria-label="Información sobre protección de datos" className="rounded-2xl border border-primary-500/30 bg-primary-500/10 p-4 text-sm leading-6 text-dark-200">
            <p className="font-semibold text-dark-50">Protección de datos · Art. 13 RGPD y Ley Orgánica 3/2018</p>
            <p className="mt-2">
                {LEGAL_ASSOCIATION.name} trata tus datos para {inbox ? 'gestionar y responder tu solicitud del buzón' : 'gestionar tu cuenta y los servicios o trámites que solicites'}, sobre la base de la relación de servicio o asociativa y, para los datos opcionales que lo requieran, tu consentimiento.
                {inbox && ' Tu mensaje y los datos necesarios para atenderlo son accesibles al equipo autorizado de administración y moderación.'}
            </p>
            <p className="mt-2">
                Puedes ejercer tus derechos de acceso, rectificación, supresión, oposición, limitación y portabilidad en{' '}
                <a href={`mailto:${LEGAL_ASSOCIATION.email}`} className="underline underline-offset-4">{LEGAL_ASSOCIATION.email}</a>.
                Consulta los destinatarios, la conservación y el resto de información en la{' '}
                <Link href="/privacidad#proteccion-de-datos" className="font-semibold text-primary-300 underline underline-offset-4">cláusula de protección de datos y política de privacidad</Link>.
            </p>
        </aside>
    )
}
