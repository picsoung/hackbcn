import type { ProjectEditContent } from './edit-content'

export const projectEditFields = [
  'name',
  'description',
  'website',
  'video',
  'image',
] as const
export type ProjectEditField = (typeof projectEditFields)[number]

export function projectEditChanges(
  current: ProjectEditContent,
  proposed: ProjectEditContent,
) {
  return projectEditFields.flatMap((field) => {
    const before = current[field] ?? '',
      after = proposed[field] ?? ''
    return before === after ? [] : [{ field, before, after }]
  })
}

/** Mark the changed words in each version; never interpret submitted text as markup. */
export function changedWords(before: string, after: string) {
  const a = before.match(/\s+|\S+/g) ?? [],
    b = after.match(/\s+|\S+/g) ?? []
  const left: { text: string; changed: boolean }[] = [],
    right: typeof left = []
  const push = (target: typeof left, text: string, changed: boolean) => {
    const last = target.at(-1)
    if (last?.changed === changed) last.text += text
    else target.push({ text, changed })
  }
  // Bound work for long URLs or unusually fragmented text.
  if (a.length * b.length > 160000) {
    let start = 0,
      end = 0
    while (start < a.length && start < b.length && a[start] === b[start])
      start++
    while (
      end < a.length - start &&
      end < b.length - start &&
      a[a.length - end - 1] === b[b.length - end - 1]
    )
      end++
    for (const [tokens, output] of [
      [a, left],
      [b, right],
    ] as const) {
      tokens.forEach((text, i) =>
        push(output, text, i >= start && i < tokens.length - end),
      )
    }
    return { before: left, after: right }
  }
  const matrix = Array.from(
    { length: a.length + 1 },
    () => new Uint16Array(b.length + 1),
  )
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      matrix[i][j] =
        a[i] === b[j]
          ? matrix[i + 1][j + 1] + 1
          : Math.max(matrix[i + 1][j], matrix[i][j + 1])
  let i = 0,
    j = 0
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      push(left, a[i++], false)
      push(right, b[j++], false)
    } else if (
      i < a.length &&
      (j === b.length || matrix[i + 1][j] >= matrix[i][j + 1])
    )
      push(left, a[i++], true)
    else push(right, b[j++], true)
  }
  return { before: left, after: right }
}
