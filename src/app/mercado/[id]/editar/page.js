import EditarAnuncioClient from './EditarAnuncioClient'

export const dynamic = 'force-dynamic'

export default async function EditarAnuncioPage({ params }) {
    const resolvedParams = await params
    return <EditarAnuncioClient id={resolvedParams.id} />
}
