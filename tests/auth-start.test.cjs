const assert = require('node:assert/strict')
const { test } = require('node:test')
const path = require('node:path')
const { randomBytes } = require('node:crypto')
const { registerHooks } = require('node:module')
const root = path.resolve(__dirname, '..')
require('ts-node').register({
  skipProject: true,
  transpileOnly: true,
  compilerOptions: {
    module: 'commonjs',
    moduleResolution: 'node',
    esModuleInterop: true,
  },
})
const aliases = registerHooks({
  resolve(specifier, context, next) {
    return next(
      specifier.startsWith('@/')
        ? path.join(root, specifier.slice(2))
        : specifier,
      context,
    )
  },
})
const { NextRequest } = require('next/server')
const { readTransaction } = require('../lib/auth/security.ts')
const oidcPath = require.resolve('../lib/auth/oidc.ts')
let calls = []
// The real provider, PKCE and token exchange are exercised in auth.test.mjs.
// This fixture verifies HTTP routing and whether a transaction starts at all.
require.cache[oidcPath] = {
  id: oidcPath,
  filename: oidcPath,
  loaded: true,
  exports: {
    beginSignIn: async (config, returnPath, locale) => {
      calls.push({ returnPath, locale })
      const now = Date.now()
      return {
        url: new URL(
          'https://identity.example.test/authorize?code_challenge=fixture',
        ),
        transaction: {
          state: randomBytes(32).toString('base64url'),
          nonce: randomBytes(32).toString('base64url'),
          verifier: randomBytes(32).toString('base64url'),
          redirectUri: config.redirectUri,
          returnPath,
          locale,
          issuedAt: now,
          expiresAt: now + 600000,
        },
      }
    },
  },
}
const { GET, POST } = require('../app/auth/start/route.ts')
aliases.deregister()
const origin = 'https://website.example.test'
const fixtureKey = randomBytes(32).toString('hex')
const config = {
  HACKBARNA_OIDC_CLIENT_ID: 'fixture-client',
  HACKBARNA_OIDC_CLIENT_SECRET: 'fixture-secret',
  HACKBARNA_OIDC_REDIRECT_URI: `${origin}/auth/callback`,
  HACKBARNA_OIDC_ISSUER: 'https://identity.example.test',
  HACKBARNA_SESSION_KEY: fixtureKey,
}
function postRequest(requestOrigin, body, host = 'website.example.test') {
  return new NextRequest(`${origin}/auth/start`, {
    method: 'POST',
    headers: {
      host,
      ...(requestOrigin ? { origin: requestOrigin } : {}),
      'content-type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams(body),
  })
}
test('passive GETs and cross-origin POSTs do not start transactions; explicit same-origin POST preserves locale/return path', async (t) => {
  const previous = Object.fromEntries(
    Object.keys(config).map((key) => [key, process.env[key]]),
  )
  Object.assign(process.env, config)
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  })
  calls = []
  const get = await GET(
    new NextRequest(`${origin}/auth/start?locale=fr&next=%2Ffr%2Fprojects`),
  )
  assert.equal(get.status, 303)
  assert.equal(
    get.headers.get('location'),
    `${origin}/fr/auth?next=%2Ffr%2Fprojects`,
  )
  assert.equal(get.headers.get('set-cookie'), null)
  assert.match(get.headers.get('cache-control'), /no-store/)
  const fallback = await GET(
    new NextRequest(
      `${origin}/auth/start?locale=es&next=https%3A%2F%2Fevil.test`,
    ),
  )
  assert.equal(
    fallback.headers.get('location'),
    `${origin}/es/auth?next=%2Fes%2Faccount`,
  )
  for (const requestOrigin of [null, 'https://other.example.test', 'null']) {
    const response = await POST(
      postRequest(requestOrigin, { locale: 'fr', next: '/fr/projects' }),
    )
    assert.equal(response.status, 403)
    assert.equal(response.headers.get('set-cookie'), null)
  }
  const noncanonical = await POST(
    postRequest(
      origin,
      { locale: 'fr', next: '/fr/projects' },
      'internal.example.test',
    ),
  )
  assert.equal(noncanonical.status, 303)
  assert.equal(
    noncanonical.headers.get('location'),
    `${origin}/fr/auth?next=%2Ffr%2Fprojects`,
  )
  assert.equal(noncanonical.headers.get('set-cookie'), null)
  assert.equal(calls.length, 0)

  const response = await POST(
    postRequest(origin, { locale: 'ca', next: '/ca/events/example?tab=team' }),
  )
  assert.equal(
    response.status,
    303,
    'POST must redirect to provider with GET semantics',
  )
  assert.equal(
    response.headers.get('location'),
    'https://identity.example.test/authorize?code_challenge=fixture',
  )
  assert.match(response.headers.get('cache-control'), /no-store/)
  const cookie = response.headers.get('set-cookie')
  assert.match(cookie, /^__Host-hb_auth_transaction=/)
  assert.match(cookie, /HttpOnly/i)
  assert.match(cookie, /Secure/i)
  const transaction = readTransaction(
    cookie.split(';')[0].split('=')[1],
    fixtureKey,
    config.HACKBARNA_OIDC_REDIRECT_URI,
  )
  assert.equal(transaction.returnPath, '/ca/events/example?tab=team')
  assert.equal(transaction.locale, 'ca')
  assert.deepEqual(calls, [
    { returnPath: '/ca/events/example?tab=team', locale: 'ca' },
  ])
})
