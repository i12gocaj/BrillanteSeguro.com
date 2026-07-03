import IncidentesPageClient from './IncidentesPageClient'
import { getSearchParamValue } from '@/lib/utils'

const VALID_SECTIONS = new Set(['seguridad', 'publica', 'timos', 'mascotas'])
const VALID_VIEWS = new Set(['todos', 'mis'])

export default async function IncidentesPage({ searchParams }) {
    const resolvedSearchParams = await searchParams
    const rawSection = getSearchParamValue(resolvedSearchParams, 'seccion')
    const rawView = getSearchParamValue(resolvedSearchParams, 'vista')
    const rawCreated = getSearchParamValue(resolvedSearchParams, 'creado')
    const rawNuevo = getSearchParamValue(resolvedSearchParams, 'nuevo')
    const rawTutorial = getSearchParamValue(resolvedSearchParams, 'tutorial')

    const initialSection = VALID_SECTIONS.has(rawSection) ? rawSection : 'seguridad'
    const initialTab = VALID_VIEWS.has(rawView) ? rawView : 'todos'
    const createdItemId = typeof rawCreated === 'string' && rawCreated.trim() ? rawCreated : null
    const initialComposer = rawNuevo === '1' || rawNuevo === 'true' ? initialSection : null

    return (
        <IncidentesPageClient
            initialSection={initialSection}
            initialTab={initialTab}
            createdItemId={createdItemId}
            initialComposer={initialComposer}
            tutorialMode={rawTutorial === 'incidencias'}
        />
    )
}
