import type { MetadataRoute } from 'next'
import {
  getAllUnifiedEvents,
  getFeaturedUpcomingEvent,
} from '@/lib/events-server'
import { hackNights } from '@/data/hacknights'
import i18nConfig from '../i18n.json'
import { createCreatorPrivacyReader } from '@/lib/projects/creator-privacy'
import { getPublicArchivedProjects } from '@/lib/projects/archive-visibility'
import { LIVE_EVENTS } from '@/lib/live/config'
import { listProjectSitemapEntries } from '@/lib/live/projects'
import { getBuilderCatalog } from '@/lib/builder-catalog'
import { builderProfilePath } from '@/lib/builders'
import {
  projectListPath,
  siteOrigin,
  validProjectDate,
} from '@/lib/project-seo'

export const dynamic = 'force-dynamic'

// Past events keep their legacy URL as canonical. Newer events live at /events/<slug>.
const PAST_LEGACY_SLUGS = ['v1-2024', 'aisummit25']

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const SITE = siteOrigin()
  const locales = [i18nConfig.locale.source, ...i18nConfig.locale.targets]
  const featured = getFeaturedUpcomingEvent()
  const allEvents = getAllUnifiedEvents()
  const newEventSlugs = allEvents
    .map((e) => e.slug)
    .filter((s) => !PAST_LEGACY_SLUGS.includes(s))
  const hackNightSlugs = hackNights.map((hn) => hn.slug)
  const readPrivacy = createCreatorPrivacyReader()
  const archivedProjects = await getPublicArchivedProjects(
    undefined,
    readPrivacy,
  )
  const liveProjects = (await listProjectSitemapEntries()).filter((p) =>
    Object.hasOwn(LIVE_EVENTS, p.eventSlug),
  )
  const { profiles: builders } = await getBuilderCatalog('en', readPrivacy)

  function safeDate(input: unknown): Date | undefined {
    if (input instanceof Date && !isNaN(input.getTime())) return input
    const d = new Date(input as string)
    return isNaN(d.getTime()) ? undefined : d
  }

  const out: MetadataRoute.Sitemap = []

  for (const locale of locales) {
    // Homepage
    out.push({
      url: `${SITE}/${locale}`,
      changeFrequency: 'weekly',
      priority: 1.0,
    })
    // Events list
    out.push({
      url: `${SITE}/${locale}/events`,
      changeFrequency: 'weekly',
      priority: 0.9,
    })

    // Partnership page
    out.push({
      url: `${SITE}/${locale}/sponsor`,
      changeFrequency: 'monthly',
      priority: 0.8,
    })

    // Past editions on legacy URL (canonical)
    for (const slug of PAST_LEGACY_SLUGS) {
      out.push({
        url: `${SITE}/${locale}/${slug}`,
        changeFrequency: 'yearly',
        priority: 0.5,
      })
    }

    // New events at canonical /events/<slug>
    for (const slug of newEventSlugs) {
      const event = allEvents.find((e) => e.slug === slug)
      out.push({
        url: `${SITE}/${locale}/events/${slug}`,
        lastModified: event ? safeDate(event.endDate) : undefined,
        changeFrequency: 'monthly',
        priority: featured?.slug === slug ? 0.95 : 0.7,
      })
    }

    // Hack nights
    for (const slug of hackNightSlugs) {
      const hn = hackNights.find((x) => x.slug === slug)
      out.push({
        url: `${SITE}/${locale}/events/${slug}`,
        lastModified: hn ? safeDate(hn.endDate) : undefined,
        changeFrequency: 'yearly',
        priority: 0.4,
      })
    }

    out.push({
      url: `${SITE}/${locale}/projects`,
      changeFrequency: 'weekly',
      priority: 0.7,
    })
    for (const builder of builders) {
      out.push({
        url: `${SITE}${builderProfilePath(locale, builder.slug)}`,
        changeFrequency: 'weekly',
        priority: 0.5,
      })
    }
    for (const project of liveProjects) {
      out.push({
        url: `${SITE}${projectListPath(locale, project.eventSlug, project.slug)}`,
        lastModified: project.createdAt,
        changeFrequency: LIVE_EVENTS[project.eventSlug].open
          ? 'daily'
          : 'monthly',
        priority: 0.6,
      })
    }
    for (const project of archivedProjects) {
      out.push({
        url: `${SITE}/${locale}/projects/${project.slug}`,
        lastModified:
          validProjectDate(project.data.modifiedDate) ??
          validProjectDate(project.data.publishedDate),
        changeFrequency: 'yearly',
        priority: 0.5,
      })
    }
  }

  return Array.from(new Map(out.map((entry) => [entry.url, entry])).values())
}
