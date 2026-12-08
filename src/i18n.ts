/** Game languages: Indonesian (the original) and English. */
export type Lang = 'id' | 'en'

let current: Lang = 'id'

export function getLang(): Lang {
  return current
}

/** Switch the language; text is read again wherever it is next drawn. */
export function setLang(l: Lang): void {
  current = l
  if (typeof document !== 'undefined') document.documentElement.lang = l
}

export const isLang = (v: unknown): v is Lang => v === 'id' || v === 'en'

/** The text for the current language. */
export function t(id: string, en: string): string {
  return current === 'en' ? en : id
}

/** A whole number grouped for the current language (12.500 / 12,500). */
export function fmt(n: number): string {
  return n.toLocaleString(current === 'en' ? 'en-US' : 'id-ID')
}

/** First visit: Indonesian when the browser's first language is Indonesian, else English (none listed: Indonesian). */
export function detectLang(langs: readonly string[]): Lang {
  const first = langs[0]?.toLowerCase()
  if (!first) return 'id'
  return /^(id|in)\b/.test(first) ? 'id' : 'en'
}
