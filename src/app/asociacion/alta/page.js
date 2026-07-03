import { headers } from 'next/headers'
import AssociationEnrollmentPage from './AssociationEnrollmentPage'

export default async function AsociacionAltaPage({ searchParams }) {
    const nonce = (await headers()).get('x-nonce') || undefined
    const resolvedSearchParams = await searchParams
    const tutorialMode = resolvedSearchParams?.tutorial === 'inscripcion'

    return <AssociationEnrollmentPage nonce={nonce} tutorialMode={tutorialMode} />
}
