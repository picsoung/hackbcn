import { NextResponse, type NextRequest } from 'next/server'
import { getIdentityConfig } from '@/lib/auth/identity-config'
import { beginSignIn } from '@/lib/auth/oidc'
import {
  getAuthCookieOptions,
  getAuthLocale,
  getSafeReturnPath,
} from '@/lib/auth/shared'
import {
  identityCookieName,
  seal,
  TRANSACTION_TTL_SECONDS,
} from '@/lib/auth/security'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const headers = {
  'Cache-Control': 'private, no-store',
  'X-Robots-Tag': 'noindex, nofollow',
}

function loginPage(
  origin: string,
  locale: string,
  next: string,
  failed = false,
) {
  const url = new URL(`/${locale}/auth`, origin)
  url.searchParams.set('next', next)
  if (failed) url.searchParams.set('error', 'signin')
  return NextResponse.redirect(url, { status: 303, headers })
}

// Old bookmarks and crawlers can reach the sign-in page, but fetching a link
// must never allocate an OIDC transaction or contact the identity provider.
export async function GET(request: NextRequest) {
  const locale = getAuthLocale(request.nextUrl.searchParams.get('locale'))
  const next = getSafeReturnPath(
    request.nextUrl.searchParams.get('next'),
    `/${locale}/account`,
  )
  try {
    const config = getIdentityConfig()
    const origin = config
      ? new URL(config.redirectUri).origin
      : request.nextUrl.origin
    return loginPage(origin, locale, next)
  } catch {
    return NextResponse.json(
      { error: 'signin_unavailable' },
      { status: 503, headers },
    )
  }
}

export async function POST(request: NextRequest) {
  let locale = 'en'
  let next = '/en/account'
  let callback: URL | undefined
  try {
    const config = getIdentityConfig()
    if (!config)
      return NextResponse.json(
        { error: 'signin_unavailable' },
        { status: 503, headers },
      )
    callback = new URL(config.redirectUri)
    // Same exact-origin check as sign-out; never infer trust from Host or a
    // forwarded header. Browsers supply Origin on a native form POST.
    if (request.headers.get('origin') !== callback.origin)
      return new NextResponse('Forbidden', { status: 403, headers })
    const host =
      request.headers.get('x-forwarded-host')?.split(',')[0].trim() ||
      request.headers.get('host')
    const form = await request.formData()
    const localeValue = form.get('locale')
    const nextValue = form.get('next')
    locale = getAuthLocale(typeof localeValue === 'string' ? localeValue : null)
    next = getSafeReturnPath(
      typeof nextValue === 'string' ? nextValue : null,
      `/${locale}/account`,
    )
    // A non-canonical host may redirect to the fixed, configured login page;
    // never start a transaction with cookies scoped to the wrong host.
    if (host !== callback.host) return loginPage(callback.origin, locale, next)
    const { url, transaction } = await beginSignIn(config, next, locale)
    // 303 makes this a GET navigation to the authorization provider rather
    // than forwarding the form POST.
    const response = NextResponse.redirect(url, { status: 303, headers })
    response.cookies.set(
      identityCookieName('transaction', callback.protocol === 'https:'),
      seal(transaction, config.encryptionKey, 'transaction'),
      {
        ...getAuthCookieOptions(
          callback.hostname,
          callback.protocol === 'https:',
        ),
        maxAge: TRANSACTION_TTL_SECONDS,
      },
    )
    return response
  } catch {
    console.error('HackBarna identity start failed')
    return callback
      ? loginPage(callback.origin, locale, next, true)
      : NextResponse.json(
          { error: 'signin_unavailable' },
          { status: 503, headers },
        )
  }
}
