import LoginPageClient from './LoginPageClient'
import { getSearchParamValue } from '@/lib/utils'

export default async function LoginPage({ searchParams }) {
    const resolvedSearchParams = await searchParams
    const pendingVerificationParam = getSearchParamValue(resolvedSearchParams, 'pendingVerification')
    const reasonParam = getSearchParamValue(resolvedSearchParams, 'reason')
    const nextParam = getSearchParamValue(resolvedSearchParams, 'next')
    const passwordResetParam = getSearchParamValue(resolvedSearchParams, 'passwordReset')

    return (
        <LoginPageClient
            pendingVerification={pendingVerificationParam === '1'}
            authRequired={reasonParam === 'auth'}
            redirectTo={typeof nextParam === 'string' ? nextParam : ''}
            passwordReset={passwordResetParam === '1'}
        />
    )
}
