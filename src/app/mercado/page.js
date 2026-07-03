import MercadoPageClient from './MercadoPageClient'
import { getSearchParamValue } from '@/lib/utils'

export default async function MercadoPage({ searchParams }) {
    const resolvedSearchParams = await searchParams
    const tabParam = getSearchParamValue(resolvedSearchParams, 'tab')
    const nuevoParam = getSearchParamValue(resolvedSearchParams, 'nuevo')
    const tutorialParam = getSearchParamValue(resolvedSearchParams, 'tutorial')

    return (
        <MercadoPageClient
            initialTab={tabParam === 'mis' ? 'mis' : tabParam === 'profesionales' ? 'profesionales' : 'todos'}
            initialComposer={nuevoParam === '1' || nuevoParam === 'true'}
            tutorialMode={tutorialParam === 'mercado'}
        />
    )
}
