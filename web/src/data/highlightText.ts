export interface HighlightSegment {
  text: string
  match: boolean
}

export function highlightText(text: string, query: string): HighlightSegment[] {
  const needle = query.trim().toLowerCase()
  if (needle.length === 0 || text.length === 0) {
    return [{ text, match: false }]
  }

  const haystack = text.toLowerCase()
  const segments: HighlightSegment[] = []
  let cursor = 0

  while (cursor < text.length) {
    const matchIndex = haystack.indexOf(needle, cursor)
    if (matchIndex === -1) break

    if (matchIndex > cursor) {
      segments.push({ text: text.slice(cursor, matchIndex), match: false })
    }

    const matchEnd = matchIndex + needle.length
    segments.push({ text: text.slice(matchIndex, matchEnd), match: true })
    cursor = matchEnd
  }

  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor), match: false })
  }

  return segments.length > 0 ? segments : [{ text, match: false }]
}
