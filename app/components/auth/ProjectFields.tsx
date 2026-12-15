'use client'
import { hubCopy } from '@/data/event-hub'
import ImageUpload from './ImageUpload'
import { accountField } from './account-styles'
import { accountMediaCopy } from '@/data/account-media'
import { accountWorkspaceCopy } from '@/data/account-workspace'
import type { ProjectEditContent } from '@/lib/projects/edit-content'

export default function ProjectFields({
  content,
  onChange,
  locale,
  project,
  busy,
  uploading,
  setUploading,
  creating = false,
}: {
  content: ProjectEditContent
  onChange: (value: ProjectEditContent) => void
  locale: string
  project?: string
  busy: boolean
  uploading: boolean
  setUploading: (value: boolean) => void
  creating?: boolean
}) {
  const ui = accountWorkspaceCopy(locale),
    media = accountMediaCopy(locale)
  const picture = project ? (
    <ImageUpload
      value={content.image ?? ''}
      purpose="project"
      project={project}
      locale={locale}
      disabled={busy}
      onBusyChange={setUploading}
      onChange={(image) => {
        onChange({ ...content, image })
      }}
    />
  ) : (
    <p className="text-sm text-ink-dim">{hubCopy(locale).attachmentHelp}</p>
  )
  return (
    <div className="space-y-6">
      <label className="block text-sm font-medium">
        {ui.name}
        <input
          name="name"
          required
          maxLength={160}
          disabled={busy || uploading}
          value={content.name}
          onChange={(e) => {
            onChange({ ...content, name: e.target.value })
          }}
          className={accountField}
        />
      </label>
      <label className="block text-sm font-medium">
        {ui.description}
        <textarea
          name="description"
          required={!creating}
          rows={5}
          maxLength={2000}
          disabled={busy || uploading}
          value={content.description}
          onChange={(e) => {
            onChange({ ...content, description: e.target.value })
          }}
          className={`${accountField} leading-relaxed`}
        />
      </label>
      {creating ? (
        <details className="border-y border-ink/15 pb-2">
          <summary className="cursor-pointer py-3 font-semibold">
            {media.projectPicture}{' '}
            <span className="font-normal text-ink-dim">({ui.optional})</span>{' '}
            {content.image && '✓'}
          </summary>
          {picture}
        </details>
      ) : (
        <fieldset className="border-t border-ink/15 pt-6">
          <legend className="pr-4 text-base font-semibold">
            {media.projectPicture}
          </legend>
          {picture}
        </fieldset>
      )}
      <fieldset className="border-t border-ink/15 pt-6">
        <legend className="pr-4 text-base font-semibold">
          {ui.projectLinks}
        </legend>
        <div className="grid gap-6 sm:grid-cols-2">
          {(['website', 'video'] as const).map((key) => (
            <label key={key} className="block text-sm font-medium">
              {ui[key]}{' '}
              <span className="font-normal text-ink-dim">({ui.optional})</span>
              <input
                name={key}
                type="url"
                maxLength={2048}
                disabled={busy || uploading}
                value={content[key]}
                placeholder="https://"
                onChange={(e) => {
                  onChange({ ...content, [key]: e.target.value })
                }}
                className={accountField}
              />
            </label>
          ))}
        </div>
        {!content.image && !content.video && (
          <p className="mt-3 text-sm text-ink-dim">
            {hubCopy(locale).websitePreview}
          </p>
        )}
      </fieldset>
    </div>
  )
}
