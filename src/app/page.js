import HomePageClient from './HomePageClient'
import { getSearchParamValue } from '@/lib/utils'

export default async function HomePage({ searchParams }) {
    const resolvedSearchParams = await searchParams
    const reasonParam = getSearchParamValue(resolvedSearchParams, 'reason')

    return <HomePageClient accessDenied={reasonParam === 'admin'} />
}
