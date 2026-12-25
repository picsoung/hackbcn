import type { MetadataRoute } from 'next'
import { siteLocales } from '@/lib/page-seo'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      // Public events, builders and projects remain discoverable. These are
      // workflow endpoints, not content; robots is not an authorization layer.
      disallow: [
        '/auth/',
        '/api/auth/',
        '/api/account/',
        ...siteLocales.flatMap((locale) => [
          `/${locale}/auth`,
          `/${locale}/account`,
        ]),
      ],
    },
    sitemap: 'https://www.hackbarna.com/sitemap.xml',
  }
}
