import EditarIncidenteClient from './EditarIncidenteClient'

export const dynamic = 'force-dynamic'

export default async function EditarIncidentePage({ params }) {
    const resolvedParams = await params
    return <EditarIncidenteClient id={resolvedParams.id} />
}
