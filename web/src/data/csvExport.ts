import type { Review } from '../types'

export const REVIEW_CSV_HEADERS = [
  'review_id',
  'review_text',
  'rating',
  'date',
  'app_version',
  'source',
  'helpful_votes',
  'text_length',
] as const

const FORMULA_PREFIXES = ['=', '+', '-', '@'] as const

export function protectSpreadsheetFormula(value: string): string {
  const leadingTrimmed = stripLeadingFormulaPrefixChars(value)
  if (FORMULA_PREFIXES.some((prefix) => leadingTrimmed.startsWith(prefix))) {
    return `'${value}`
  }
  return value
}

function stripLeadingFormulaPrefixChars(value: string): string {
  let start = 0
  while (start < value.length) {
    const character = value[start]
    const code = value.charCodeAt(start)
    if (
      character.trim().length === 0 ||
      code <= 0x1f ||
      code === 0x7f ||
      code === 0x85 ||
      code === 0xfeff
    ) {
      start += 1
      continue
    }
    break
  }
  return value.slice(start)
}

export function escapeCsvCell(value: unknown): string {
  const text =
    value === null || value === undefined ? '' : String(value)
  const protectedText = protectSpreadsheetFormula(text)
  return `"${protectedText.replace(/"/g, '""')}"`
}

export function reviewsToCsv(reviews: readonly Review[]): string {
  const header = REVIEW_CSV_HEADERS.map(escapeCsvCell).join(',')
  const rows = reviews.map((review) =>
    [
      review.review_id,
      review.review_text,
      review.rating,
      review.date,
      review.app_version,
      review.source,
      review.helpful_votes,
      review.text_length,
    ]
      .map(escapeCsvCell)
      .join(','),
  )

  return [header, ...rows].join('\r\n')
}
