'use client'

import { usePathname } from 'next/navigation'
import Link from 'next/link'
import { useAuth } from './AuthProvider'
import { useIntl } from '../Intl'

export default function AuthNav() {
  const { user, loading } = useAuth()
  const intl = useIntl()
  const path = usePathname()
  const next = path?.startsWith('/' + intl.locale + '/events/')
    ? '?next=' + encodeURIComponent(path)
    : ''
  if (loading)
    return (
      <span className="inline-block h-8 w-20 bg-band-2" aria-hidden="true" />
    )
  return (
    <Link
      href={`/${intl.locale}/${user ? 'account' : 'auth' + next}`}
      prefetch={false}
      className="inline-flex min-h-10 items-center rounded-pixel px-2 text-sm font-semibold text-ink hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      {intl.t(user ? 'auth.navAccount' : 'auth.signIn')}
    </Link>
  )
}
