import { emailBrand, escapeHtml } from './brand-template.mjs'

const b = { ...emailBrand, paper: '#EFEADF' }
const text = (value, marks) => ({
  type: 'text',
  text: value,
  ...(marks ? { marks } : {}),
})
const p = (value, style = '') => ({
  type: 'paragraph',
  attrs: {
    style: `margin-top:0;margin-bottom:16px;font-size:16px;line-height:26px;color:${b.screen};${style}`,
  },
  content: Array.isArray(value) ? value : [text(value)],
})
const heading = (value, level = 2, style = '') => ({
  type: 'heading',
  attrs: {
    level,
    style: `margin-top:0;margin-bottom:16px;font-size:${level === 1 ? 38 : 26}px;line-height:${level === 1 ? 44 : 33}px;color:${b.screen};font-weight:700;${style}`,
  },
  content: Array.isArray(value) ? value : [text(value)],
})
const section = (content, style = '') => ({
  type: 'section',
  attrs: {
    style: `padding-top:28px;padding-right:24px;padding-bottom:24px;padding-left:24px;${style}`,
  },
  content,
})
const button = (label, href, secondary = false) => ({
  type: 'button',
  attrs: {
    href,
    alignment: 'left',
    style: `background-color:${secondary ? b.indigo : b.pink};color:${secondary ? b.screen : b.ink};border-radius:0px;border-width:1px;border-style:solid;border-color:${b.pink};padding-top:14px;padding-right:20px;padding-bottom:14px;padding-left:20px;font-size:16px;line-height:22px;font-weight:700;box-sizing:border-box;`,
  },
  content: [text(label, [{ type: 'bold' }])],
})
const link = (label, href, color) =>
  text(label, [
    {
      type: 'link',
      attrs: { href, target: '_blank', rel: 'noopener noreferrer nofollow' },
    },
    ...(color ? [{ type: 'textStyle', attrs: { color } }] : []),
  ])
const input = (classReference, prop, value) => ({
  label: prop,
  type:
    typeof value === 'number'
      ? 'number'
      : prop.toLowerCase().includes('color')
        ? 'color'
        : prop === 'align'
          ? 'select'
          : 'text',
  value,
  prop,
  classReference,
  ...(typeof value === 'number' ? { unit: 'px' } : {}),
})
const panel = (id, classReference, values) => ({
  id,
  title: id,
  classReference,
  inputs: Object.entries(values).map(([k, v]) => input(classReference, k, v)),
})

const illustration = (image, href) =>
  section(
    [
      {
        type: 'image',
        attrs: {
          src: image.src,
          alt: image.alt,
          href,
          width: String(image.width),
          height: String(image.height),
          alignment: 'left',
        },
      },
    ],
    'padding-top:0;padding-right:0;padding-bottom:20px;padding-left:0;',
  )

/** Editable Resend document; no recipient data, API keys or sending capability. */
export function communityUpdateDocument(copy, { locale = 'en' } = {}) {
  return {
    type: 'doc',
    content: [
      {
        type: 'globalContent',
        attrs: {
          data: {
            theme: 'basic',
            css: '',
            styles: [
              panel('body', 'body', { backgroundColor: b.ink }),
              panel('container', 'container', {
                backgroundColor: b.raised,
                width: 600,
                align: 'center',
                paddingTop: 0,
                paddingRight: 0,
                paddingBottom: 0,
                paddingLeft: 0,
                borderRadius: 0,
              }),
              panel('typography', 'paragraph', {
                color: b.screen,
                fontSize: 14,
                lineHeight: '160%',
              }),
              panel('link', 'link', {
                color: b.pink,
                textDecoration: 'underline',
              }),
              panel('image', 'image', { borderRadius: 0 }),
              panel('button', 'button', {
                backgroundColor: b.pink,
                color: b.ink,
                borderRadius: 0,
              }),
            ],
          },
        },
      },
      {
        type: 'container',
        content: [
          section(
            [
              p(
                copy.languages.flatMap((language, index) => [
                  ...(index ? [text(' · ')] : []),
                  language.locale === locale
                    ? text(language.label, [
                        { type: 'bold' },
                        { type: 'textStyle', attrs: { color: b.ink } },
                      ])
                    : link(language.label, language.url, b.ink),
                ]),
                `color:${b.ink};font-size:14px;line-height:24px;margin-bottom:16px;`,
              ),
              {
                type: 'image',
                attrs: {
                  src: b.logo,
                  href: `https://www.hackbarna.com/${locale}`,
                  alt: 'HackBarna',
                  width: '216',
                  height: '40',
                  alignment: 'left',
                },
              },
            ],
            `background-color:${b.pink};padding-top:24px;padding-bottom:24px;`,
          ),
          section([
            heading(
              [
                text(copy.headline[0]),
                { type: 'hardBreak' },
                text(copy.headline[1], [
                  { type: 'textStyle', attrs: { color: b.pink } },
                ]),
              ],
              1,
            ),
            p([
              text(copy.hello),
              {
                type: 'variable',
                attrs: {
                  id: '{{{FIRST_NAME}}}',
                  label: null,
                  fallback: copy.fallback,
                  mentionSuggestionChar: '{{',
                },
              },
              text(','),
            ]),
            p(copy.intro, 'margin-bottom:0;'),
          ]),
          section([
            illustration(copy.hero.illustration, copy.hero.url),
            heading(copy.hero.title),
            p(copy.hero.when, `color:${b.pink};font-weight:700;`),
            p(
              copy.hero.where,
              `color:${b.dim};font-size:14px;line-height:22px;`,
            ),
            p(copy.hero.body),
            p(
              copy.hero.partners,
              `color:${b.dim};font-size:13px;line-height:21px;`,
            ),
            button(copy.hero.cta, copy.hero.url),
          ]),
          section(
            [
              illustration(copy.party.illustration, copy.party.url),
              heading(copy.party.title),
              p(copy.party.when, `color:${b.pink};font-weight:700;`),
              p(
                copy.party.where,
                `color:${b.dim};font-size:14px;line-height:22px;`,
              ),
              p(copy.party.body),
              button(copy.party.cta, copy.party.url, true),
            ],
            `background-color:${b.indigo};`,
          ),
          section([
            illustration(copy.offer.illustration, copy.offer.url),
            heading(copy.offer.title),
            p(
              copy.offer.when,
              `color:${b.dim};font-size:14px;line-height:22px;`,
            ),
            ...(copy.offer.details ?? []).map((detail) => p(detail)),
            ...(copy.offer.accessNote
              ? [
                  p(
                    copy.offer.accessNote,
                    `color:${b.dim};font-size:13px;line-height:21px;`,
                  ),
                ]
              : []),
            p(copy.offer.body),
            section(
              [
                p(
                  copy.offer.codeLabel,
                  `color:${b.ink};font-size:13px;line-height:20px;margin-bottom:4px;`,
                ),
                p(
                  [text(copy.offer.code, [{ type: 'bold' }])],
                  `color:${b.ink};font-size:22px;line-height:30px;margin-bottom:0;`,
                ),
              ],
              `background-color:${b.paper};padding-top:16px;padding-right:16px;padding-bottom:16px;padding-left:16px;`,
            ),
            p(
              copy.offer.note,
              `color:${b.dim};font-size:13px;line-height:21px;margin-top:16px;`,
            ),
            button(copy.offer.cta, copy.offer.url),
            ...(copy.offer.meetup
              ? [
                  p(
                    copy.offer.meetup,
                    `color:${b.screen};font-size:14px;line-height:22px;margin-top:20px;margin-bottom:0;`,
                  ),
                ]
              : []),
          ]),
          section(
            [
              p(
                [
                  text('Fem communitat, hackejem'),
                  { type: 'hardBreak' },
                  text('Nico', [{ type: 'bold' }]),
                ],
                `color:${b.ink};margin-bottom:12px;`,
              ),
              p(
                [
                  text(copy.reply + ' '),
                  link(
                    'nico@hackbarna.com',
                    'mailto:nico@hackbarna.com',
                    b.ink,
                  ),
                ],
                `color:${b.ink};font-size:14px;line-height:22px;margin-bottom:0;`,
              ),
              ...(copy.community
                ? [
                    p(
                      [
                        text(copy.community.digestIntro),
                        link(
                          'HackBarna Digest',
                          copy.community.digestUrl,
                          b.ink,
                        ),
                      ],
                      `color:${b.ink};font-size:14px;line-height:22px;margin-top:20px;margin-bottom:12px;`,
                    ),
                    p(
                      [
                        text(copy.community.socialIntro),
                        link('LinkedIn', copy.community.linkedinUrl, b.ink),
                        text(' · '),
                        link('Instagram', copy.community.instagramUrl, b.ink),
                      ],
                      `color:${b.ink};font-size:14px;line-height:22px;margin-bottom:0;`,
                    ),
                  ]
                : []),
            ],
            `background-color:${b.cyan};`,
          ),
          {
            type: 'footer',
            attrs: {
              style: `background-color:${b.ink};padding-top:24px;padding-right:24px;padding-bottom:28px;padding-left:24px;`,
            },
            content: [
              {
                type: 'horizontalRule',
                attrs: { style: `border-color:${b.edge};margin-bottom:16px;` },
              },
              p(
                copy.reason,
                `color:${b.dim};font-size:12px;line-height:19px;margin-bottom:8px;`,
              ),
              p(
                'HackBarna · Barcelona, Spain · © 2026',
                `color:${b.dim};font-size:12px;line-height:19px;margin-bottom:8px;`,
              ),
              p(
                [link(copy.unsubscribe, '{{{RESEND_UNSUBSCRIBE_URL}}}')],
                `color:${b.dim};font-size:12px;line-height:19px;margin-bottom:0;`,
              ),
            ],
          },
        ],
      },
    ],
  }
}

// HTML for the web versions and design previews. Resend owns the final email rendering.
export function renderCommunityPreview(
  doc,
  { locale, subject, webVersion = false, unsubscribeMessage = '' },
) {
  const e = escapeHtml
  const inline = (nodes) =>
    (nodes ?? [])
      .map((n) => {
        if (n.type === 'hardBreak') return '<br>'
        if (n.type === 'variable') return e(n.attrs.fallback)
        let value = e(n.text ?? '')
        for (const mark of n.marks ?? []) {
          if (mark.type === 'bold') value = `<strong>${value}</strong>`
          if (mark.type === 'textStyle')
            value = `<span style="color:${e(mark.attrs.color)}">${value}</span>`
          if (mark.type === 'link')
            value = `<a href="${e(mark.attrs.href)}" style="color:inherit;text-decoration:underline">${value}</a>`
        }
        return value
      })
      .join('')
  const blocks = (nodes) =>
    nodes
      .map((n) => {
        const a = n.attrs ?? {}
        if (n.type === 'globalContent') return ''
        if (n.type === 'container') return blocks(n.content)
        if (n.type === 'section' || n.type === 'footer')
          return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="${e(a.style ?? '')}">${blocks(n.content ?? [])}</td></tr></table>`
        if (n.type === 'paragraph')
          return `<p style="${e(a.style ?? '')}">${webVersion && n.content?.some((c) => c.marks?.some((m) => m.type === 'link' && m.attrs.href === '{{{RESEND_UNSUBSCRIBE_URL}}}')) ? e(unsubscribeMessage) : inline(n.content)}</p>`
        if (n.type === 'heading')
          return `<h${a.level} style="${e(a.style ?? '')}">${inline(n.content)}</h${a.level}>`
        if (n.type === 'horizontalRule')
          return `<hr style="border-style:solid;border-width:1px 0 0;${e(a.style ?? '')}">`
        if (n.type === 'image')
          return `<a href="${e(a.href)}"><img src="${e(a.src)}" width="${e(a.width)}" height="${e(a.height)}" alt="${e(a.alt)}" border="0" style="display:block;max-width:100%;height:auto;width:${a.width === '100%' ? '100%' : e(a.width) + 'px'}"></a>`
        if (n.type === 'button')
          return `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td><a href="${e(a.href)}" style="display:inline-block;text-decoration:none;${e(a.style ?? '')}">${inline(n.content)}</a></td></tr></table>`
        throw new Error('Unsupported preview node: ' + n.type)
      })
      .join('')
  return `<!doctype html><html lang="${e(locale)}"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">${webVersion ? '<meta name="robots" content="noindex,follow">' : ''}<title>${e(subject)}</title></head><body style="margin:0;background-color:${b.ink};color:${b.screen};font-family:Inter,Arial,Helvetica,sans-serif"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${b.ink}"><tr><td align="center" style="padding-top:24px;padding-bottom:24px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${b.raised}" style="max-width:600px;"><tr><td>${blocks(doc.content)}</td></tr></table></td></tr></table></body></html>`
}
