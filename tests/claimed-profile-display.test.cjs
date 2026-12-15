const assert = require('node:assert/strict')
const { test } = require('node:test')
require('ts-node').register({
  skipProject: true,
  transpileOnly: true,
  compilerOptions: {
    module: 'commonjs',
    moduleResolution: 'node',
    esModuleInterop: true,
  },
})
const { buildBuilderDirectory } = require('../lib/builders.ts')
const { claimRosterDigest } = require('../lib/projects/email-proof.ts')
const { applyClaimedDisplays } = require('../lib/community/claimed-display.ts')
const linked = (name) => `https://www.linkedin.com/in/${name}/`
const entries = [
  {
    projectKey: 'archive:one',
    builders: [
      {
        name: 'Ada',
        image: '/ada.png',
        links: { linkedin: linked('ada'), twitter: 'https://x.com/ada' },
      },
      { name: 'Bob', links: { linkedin: linked('bob') } },
    ],
  },
]
const rosters = new Map([
  [
    'archive:one',
    [
      { name: 'Ada', linkedinUrl: linked('ada') },
      { name: 'Bob', linkedinUrl: linked('bob') },
    ],
  ],
])
const binding = {
  projectKey: 'archive:one',
  creditIndex: 0,
  rosterDigest: claimRosterDigest(rosters.get('archive:one')),
  accountId: 'private-subject',
  displayName: 'Ada Updated',
  avatarUrl: '',
  bio: 'My confirmed bio',
  linkedinUrl: linked('bob'),
  githubUrl: 'https://github.com/ada',
}

test('verified display edits preserve builder URLs and grouping even when social links change', () => {
  const source = buildBuilderDirectory(entries)
  const result = applyClaimedDisplays(source, rosters, [binding])
  assert.equal(result.length, 2)
  const ada = result.find((p) => p.name === 'Ada Updated')
  assert.equal(ada.slug, source.find((p) => p.name === 'Ada').slug)
  assert.deepEqual(ada.credits, source.find((p) => p.name === 'Ada').credits)
  assert.equal(ada.image, undefined)
  assert.equal(ada.bio, binding.bio)
  assert.equal(ada.links.twitter, 'https://x.com/ada')
  assert.equal(ada.links.github, binding.githubUrl)
  assert.equal(result.find((p) => p.name === 'Bob').claimed, undefined)
  assert.doesNotMatch(
    JSON.stringify(result),
    /private-subject|accountId|rosterDigest|email/,
  )
})

test('stale rosters, foreign projects and invalid credit positions cannot overwrite public profiles', () => {
  const source = buildBuilderDirectory(entries)
  for (const changed of [
    { rosterDigest: 'stale' },
    { projectKey: 'archive:private' },
    { creditIndex: -1 },
    { creditIndex: 5 },
  ])
    assert.deepEqual(
      applyClaimedDisplays(source, rosters, [{ ...binding, ...changed }]),
      source,
    )
})

test('conflicting claimed accounts leave the historical identity unchanged', () => {
  const source = buildBuilderDirectory(entries)
  assert.deepEqual(
    applyClaimedDisplays(source, rosters, [
      binding,
      { ...binding, accountId: 'another-private-subject' },
    ]),
    source,
  )
})

const {
  verifiedEmailGroups,
  builderAliases,
  combineBuilderProfiles,
} = require('../lib/community/builder-matches.ts')

function matchingCredits() {
  const sources = [
    ...entries,
    {
      projectKey: 'submitted:two',
      builders: [{ name: 'A Completely Different Name', links: {} }],
    },
    {
      projectKey: 'submitted:three',
      builders: [{ name: 'Ada', links: { linkedin: linked('ada') } }],
    },
  ]
  const profiles = buildBuilderDirectory(sources)
  const rosterMap = new Map(
    sources.map(({ projectKey, builders }) => [
      projectKey,
      builders.map((builder) => ({
        name: builder.name,
        linkedinUrl: builder.links.linkedin,
      })),
    ]),
  )
  const claims = sources.slice(0, 2).map(({ projectKey }) => ({
    projectKey,
    creditIndex: 0,
    accountId: 'private-test-subject',
    rosterDigest: claimRosterDigest(rosterMap.get(projectKey)),
    emailHash: 'a'.repeat(64),
    keyId: 'b'.repeat(64),
  }))
  const primary = profiles.find((p) => p.name === 'Ada')
  const alias = profiles.find((p) => p.projectKeys.includes('submitted:two'))
  return { profiles, rosterMap, claims, primary, alias }
}

test('verified individual email joins use the richer source, keep the old URL and omit private keys', () => {
  const { profiles, rosterMap, claims, primary, alias } = matchingCredits()
  for (const order of [claims, [...claims].reverse()]) {
    const groups = verifiedEmailGroups(profiles, rosterMap, order)
    const aliases = builderAliases(groups, profiles)
    assert.deepEqual([...aliases], [[alias.slug, primary.slug]])
    const combined = combineBuilderProfiles(profiles, aliases)
    assert.equal(combined.length, 2)
    const ada = combined.find((p) => p.slug === primary.slug)
    assert.equal(ada.name, 'Ada')
    assert.deepEqual(ada.links, primary.links)
    assert.equal(ada.image, '/ada.png')
    assert.deepEqual(
      new Set(ada.projectKeys),
      new Set(['archive:one', 'submitted:two', 'submitted:three']),
    )
    assert.equal(ada.credits.length, 3)
    assert.doesNotMatch(
      JSON.stringify([combined, ...aliases, groups]),
      /private-test-subject|a{64}|b{64}|rosterDigest|emailHash|accountId/,
    )
    const hiddenProof = profiles.map((p) => ({
      ...p,
      credits: p.credits.filter((c) => c.projectKey !== 'archive:one'),
    }))
    assert.equal(builderAliases(groups, hiddenProof).size, 0)
  }
})

test('mismatched email proofs, key rotations, multiple owners, stale rosters and team collisions never join', () => {
  const { profiles, rosterMap, claims, primary, alias } = matchingCredits()
  const [a, b] = claims
  for (const patch of [
    { keyId: 'c'.repeat(64) },
    { emailHash: 'c'.repeat(64) },
    { accountId: 'other' },
    { creditIndex: 7 },
    { rosterDigest: 'stale' },
    { projectKey: 'archive:missing' },
  ])
    assert.deepEqual(
      verifiedEmailGroups(profiles, rosterMap, [a, { ...b, ...patch }]),
      [],
    )
  const conflict = {
    ...a,
    projectKey: 'submitted:three',
    rosterDigest: claimRosterDigest(rosterMap.get('submitted:three')),
    accountId: 'other',
  }
  for (const hash of [a.emailHash, 'c'.repeat(64)])
    assert.deepEqual(
      verifiedEmailGroups(profiles, rosterMap, [
        a,
        b,
        { ...conflict, emailHash: hash },
      ]),
      [],
    )
  assert.deepEqual(
    verifiedEmailGroups(
      [
        primary,
        { ...alias, projectKeys: [...alias.projectKeys, 'archive:one'] },
      ],
      rosterMap,
      claims,
    ),
    [],
  )
})
