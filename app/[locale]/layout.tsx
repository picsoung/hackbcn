import type { Metadata } from 'next'
import { IntlProvider } from '@/app/components/Intl'
import { AuthProvider } from '@/app/components/auth/AuthProvider'
import { getFeaturedUpcomingEvent } from '@/lib/events-server'
import { buildOgImagePath, formatOgDate } from '@/lib/og'
import { siteOrigin } from '@/lib/project-seo'
import { siteLocales } from '@/lib/page-seo'
import { notFound } from 'next/navigation'
import i18nConfig from '../../i18n.json'

// Pre-render the public, file-backed pages. Account, project and live event
// routes opt out with force-dynamic. Refresh date-based event listings on demand.
export function generateStaticParams() {
  return siteLocales.map((locale) => ({ locale }))
}

export const revalidate = 900

function getMetadataBase() {
  return new URL(siteOrigin())
}

export async function generateMetadata(args: any) {
  const finalLocale = [
    i18nConfig.locale.source,
    ...i18nConfig.locale.targets,
  ].includes(args.params.locale)
    ? args.params.locale
    : i18nConfig.locale.source

  const localeData = await loadLocaleData(finalLocale)
  const upcoming = getFeaturedUpcomingEvent()
  const metadataBase = getMetadataBase()
  const ogImage = buildOgImagePath({
    title: 'HackBarna',
    eyebrow: "Barcelona's builder community",
    date: upcoming
      ? `Next up · ${formatOgDate(upcoming.startDate, upcoming.endDate)}`
      : undefined,
    location: upcoming?.location ?? 'Barcelona, Spain',
    image: upcoming?.imageUrl,
  })

  return {
    title: localeData['meta.title'],
    description: localeData['meta.description'],
    // SVG first so modern browsers take the pixel signet; the .ico stays as
    // the fallback for clients that can't render one. Cache-bust bumped, or
    // browsers keep serving the old mark for weeks.
    icons: {
      icon: [
        { url: '/icon.svg?v=5', type: 'image/svg+xml' },
        { url: '/favicon.ico?v=5', sizes: '48x48' },
      ],
      apple: [{ url: '/apple-touch-icon.png?v=5', sizes: '180x180' }],
    },
    manifest: '/site.webmanifest',
    metadataBase,
    openGraph: {
      type: 'website',
      url: `/${args.params.locale}`,
      title: localeData['meta.title'],
      description: localeData['meta.description-og'],
      siteName: localeData['meta.name'],
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: 'HackBarna — Barcelona AI & tech community',
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: localeData['meta.title'],
      description: localeData['meta.description-og'],
      images: [ogImage],
    },
  } satisfies Metadata
}
interface HomeLayoutProps {
  children: React.ReactNode
  params: {
    locale: string
  }
}

export default async function HomeLayout({
  children,
  params,
}: HomeLayoutProps) {
  if (!siteLocales.includes(params.locale)) notFound()

  // Load translation data for the current locale
  const localeData = await loadLocaleData(params.locale)

  // Get all available locales from config
  const allLocales = [i18nConfig.locale.source, ...i18nConfig.locale.targets]

  return (
    <IntlProvider locale={params.locale} data={localeData} locales={allLocales}>
      <AuthProvider>{children}</AuthProvider>
    </IntlProvider>
  )
}

async function loadLocaleData(locale: string) {
  // Load the locale JSON file dynamically
  const finalLocale = [
    i18nConfig.locale.source,
    ...i18nConfig.locale.targets,
  ].includes(locale)
    ? locale
    : i18nConfig.locale.source

  const localeData = await import(`@/i18n/${finalLocale}.json`)
  return localeData.default
}
