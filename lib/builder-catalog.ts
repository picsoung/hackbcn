import 'server-only'
import { getProjectCatalog } from './project-catalog'
import { projectBuilder, type ProjectBuilder } from './project-detail'
import { relatedProjectCards, type ProjectCard } from './project-cards'
import {
  buildBuilderDirectory,
  builderForCredit,
  builderProfilePath,
} from './builders'
import { claimedBuilderDisplays } from './community/claimed-profiles'
import {
  combineBuilderProfiles,
  builderAliases,
} from './community/builder-matches'
import { applyClaimedDisplays } from './community/claimed-display'
import { applyBuilderDisplays } from './community/builder-display'
import { builderDisplayOverrides } from './community/builder-profiles'
import {
  createCreatorPrivacyReader,
  type CreatorPrivacyReader,
  globalBuilderFields,
} from '@/lib/projects/creator-privacy'
import { maskBuilderFields } from './projects/privacy-model'

export function sourceBuilderProfiles(projects: ProjectCard[]) {
  return buildBuilderDirectory(
    projects.map((project) => ({
      projectKey: project.key,
      builders: project.builders ?? project.hackers.map(projectBuilder),
    })),
  )
}

export async function getBuilderCatalog(
  locale: string,
  readPrivacy: CreatorPrivacyReader = createCreatorPrivacyReader(),
) {
  const projects = await getProjectCatalog(locale, readPrivacy)
  const sourceProfiles = sourceBuilderProfiles(projects)
  const privacy = await readPrivacy()
  // Only surviving, publicly visible source credits can establish a redirect.
  const aliases = builderAliases(
    privacy.emailGroups,
    sourceProfiles,
    privacy.publicProfiles,
  )
  const combined = combineBuilderProfiles(sourceProfiles, aliases)
  const profiles = applyClaimedDisplays(
    applyBuilderDisplays(
      combined,
      await builderDisplayOverrides(combined.map((profile) => profile.slug)),
    ),
    privacy.rosters,
    await claimedBuilderDisplays(projects.map((project) => project.key)),
  )
  return {
    aliases,
    profiles: profiles.map((profile) =>
      maskBuilderFields(profile, globalBuilderFields(privacy, profile.credits)),
    ),
    projects,
  }
}

export async function getProjectPageContext(
  current: ProjectCard,
  builders: ProjectBuilder[],
  locale: string,
  readPrivacy: CreatorPrivacyReader = createCreatorPrivacyReader(),
) {
  const { profiles, projects, aliases } = await getBuilderCatalog(
    locale,
    readPrivacy,
  )
  const combined = new Set(Array.from(aliases.values()))
  return {
    related: relatedProjectCards(current, projects),
    builders: builders.flatMap((builder, index) => {
      const profile = builderForCredit(
        profiles,
        current.key,
        builder.creditIndex ?? index,
      )
      if (!profile) return []
      return [
        maskBuilderFields(
          {
            ...builder,
            ...(profile.claimed || profile.edited || combined.has(profile.slug)
              ? {
                  name: profile.name,
                  image: profile.image,
                  links: profile.links,
                }
              : {}),
            profileSlug: profile.slug,
            href: builderProfilePath(locale, profile.slug),
          },
          builder.hiddenFields ?? [],
        ),
      ]
    }),
  }
}
