import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import AuthShell from '@/app/components/auth/AuthShell'
import AuthForm from '@/app/components/auth/AuthForm'
import { getIdentityConfig } from '@/lib/auth/identity-config'
import { getCurrentIdentity } from '@/lib/auth/identity-server'
import { getAuthLocale, getSafeReturnPath } from '@/lib/auth/shared'
import { accountWorkspaceCopy } from '@/data/account-workspace'

export function generateMetadata({ params }: { params: { locale: string } }) {
  return {
    title: `${accountWorkspaceCopy(getAuthLocale(params.locale)).account} · HackBarna`,
    robots: { index: false, follow: false },
  }
}
export const dynamic = 'force-dynamic'

export default async function AuthPage({
  params,
  searchParams,
}: {
  params: { locale: string }
  searchParams: { next?: string; error?: string }
}) {
  const locale = getAuthLocale(params.locale)
  let configured = false
  let signedIn = false
  let canonicalLogin: string | undefined
  try {
    const config = getIdentityConfig()
    configured = !!config
    if (config) {
      const callback = new URL(config.redirectUri)
      const requestHeaders = headers()
      const host =
        requestHeaders.get('x-forwarded-host')?.split(',')[0].trim() ||
        requestHeaders.get('host')
      if (host && host !== callback.host) {
        const url = new URL(`/${locale}/auth`, callback.origin)
        url.searchParams.set(
          'next',
          getSafeReturnPath(searchParams.next, `/${locale}/account`),
        )
        canonicalLogin = url.toString()
      }
    }
    signedIn = !!(await getCurrentIdentity())
  } catch {}
  if (signedIn)
    redirect(getSafeReturnPath(searchParams.next, `/${locale}/account`))
  return (
    <AuthShell>
      <AuthForm
        configured={configured}
        canonicalLogin={canonicalLogin}
        returnPath={searchParams.next}
        failed={!!searchParams.error}
      />
    </AuthShell>
  )
}
