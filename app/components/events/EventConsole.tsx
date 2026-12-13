'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { eventRequest } from './participation-api'
import { hubCopy } from '@/data/event-hub'
import { accountWorkspaceCopy } from '@/data/account-workspace'
import { organiserCopy } from '@/data/organiser'
import {
  accountField,
  accountButton,
  accountSecondary,
} from '../auth/account-styles'
import { eventTime, resourceNames, editPath } from '@/lib/live/participation'
import type { eventAdmin } from '@/lib/live/event-store'

export default function EventConsole({
  data,
  locale,
  slug,
}: {
  data: Awaited<ReturnType<typeof eventAdmin>>
  locale: string
  slug: string
}) {
  const router = useRouter(),
    t = hubCopy(locale),
    ui = accountWorkspaceCopy(locale),
    admin = organiserCopy(locale)
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const demos = data.entries.filter((e) => e.demo),
    others = data.entries.filter((e) => !e.demo)
  async function update(input: Record<string, unknown>) {
    setBusy(true)
    setError('')
    try {
      await eventRequest(slug, locale, input)
      router.refresh()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="ph-no-capture ph-mask space-y-8">
      <div className="flex flex-wrap items-center gap-4">
        <Link
          href={'/' + locale + '/events/' + slug + '#participate'}
          className="font-semibold underline underline-offset-4"
        >
          {t.open}
        </Link>
        <span className="text-sm">
          {t.verified} · {data.attendance}
        </span>
        <span className="text-sm">
          {t.closes} {eventTime(data.window.closes, locale, data.window.zone)} ·{' '}
          {data.window.zone}
        </span>
        <button onClick={() => router.refresh()} className={accountSecondary}>
          {t.refresh}
        </button>
      </div>
      <details className="max-w-3xl border-y border-ink/15">
        <summary className="cursor-pointer py-5 font-semibold">
          {t.config} · {t.room}
        </summary>
        <form
          className="mb-6 space-y-5"
          onSubmit={(e) => {
            e.preventDefault()
            const f = new FormData(e.currentTarget)
            void update({
              ...Object.fromEntries(f),
              enabled: f.has('enabled'),
              action: 'settings',
              revision: data.revision,
              hours: Number(f.get('hours')),
              roomCode: String(f.get('roomCode')).toUpperCase(),
            })
          }}
        >
          <p className="text-sm text-ink-dim">{t.privateCodes}</p>
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="text-sm font-semibold">
              {t.room}
              <input
                className={accountField}
                name="roomCode"
                defaultValue={data.roomCode}
                required
                autoComplete="off"
                maxLength={32}
                pattern={'[a-zA-Z0-9\\-]{6,32}'}
              />
            </label>
            {resourceNames.map((name) => (
              <label className="text-sm font-semibold" key={name}>
                {name === 'wifi'
                  ? 'Wi-Fi'
                  : name === 'lovable'
                    ? 'Lovable'
                    : 'Hanse'}
                <input
                  autoComplete="off"
                  className={accountField}
                  name={name}
                  defaultValue={data.perks[name] ?? ''}
                  placeholder={
                    name === 'lovable' && data.managed ? '✓ Netlify' : ''
                  }
                  maxLength={240}
                />
              </label>
            ))}
          </div>
          <label className="block text-sm font-medium">
            {t.hours}
            <input
              className={accountField}
              required
              type="number"
              step={1}
              name="hours"
              min={0}
              max={8760}
              defaultValue={(data.window.closes - data.window.ends) / 3600000}
            />
          </label>
          <label className="flex gap-3">
            <input
              type="checkbox"
              name="enabled"
              defaultChecked={data.window.enabled}
            />
            {t.enabled}
          </label>
          <button className={accountButton} disabled={busy}>
            {admin.save}
          </button>
        </form>
      </details>
      {error && (
        <p role="alert" className="text-accent">
          {error}
        </p>
      )}
      {[
        { name: t.queue, rows: demos },
        { name: t.other, rows: others },
      ].map(({ name, rows }) => (
        <section key={name}>
          <h2 className="mb-4 text-xl font-bold">
            {name} ({rows.length})
          </h2>
          <ol className="divide-y divide-ink/15">
            {rows.map((entry, i) => (
              <li
                className="flex flex-wrap items-center justify-between gap-4 py-4"
                key={entry.id}
              >
                <div className="min-w-0 flex-1 basis-60">
                  <h3 className="break-words font-semibold">
                    {i + 1}. {entry.content?.name}
                  </h3>
                  <p className="mt-1 line-clamp-2 break-words text-sm text-ink-dim">
                    {entry.content?.description}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-4 text-sm">
                    {entry.content?.website && (
                      <a
                        target="_blank"
                        rel="noopener noreferrer"
                        href={entry.content.website}
                        className="underline underline-offset-4"
                      >
                        {ui.website}
                      </a>
                    )}
                    <Link
                      className="underline underline-offset-4"
                      href={editPath(locale, entry.key)}
                    >
                      {ui.edit}
                    </Link>
                    {entry.status === 'pending' ? (
                      <Link
                        className="font-semibold text-accent-alt underline underline-offset-4"
                        href={
                          '/' +
                          locale +
                          '/account/review?project=' +
                          encodeURIComponent(entry.key) +
                          '#project-review'
                        }
                      >
                        {admin.review}
                      </Link>
                    ) : (
                      entry.status && ui[entry.status]
                    )}
                  </div>
                </div>
                {entry.demo && (
                  <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
                    <input
                      type="checkbox"
                      className="h-5 w-5"
                      checked={entry.presented}
                      disabled={busy}
                      onChange={(e) =>
                        void update({
                          action: 'presented',
                          id: entry.id,
                          presented: e.target.checked,
                        })
                      }
                    />
                    {t.presented}
                  </label>
                )}
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  )
}
