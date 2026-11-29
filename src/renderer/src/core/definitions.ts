import type { Word } from '@/types'

/** Từ có định nghĩa tiếng Anh (dùng được cho chế độ Định nghĩa). */
export function hasDefinition(w: Pick<Word, 'definitionEn'>): boolean {
  return !!w.definitionEn?.trim()
}

const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Che chính từ đang học (và dạng thêm -s/-es/-ed/-ing/-er) nếu lỡ xuất hiện trong định nghĩa, để không lộ đáp án.
 * Cụm nhiều từ (thành ngữ) chỉ che khi cả cụm xuất hiện.
 */
export function maskTerm(text: string, term: string): string {
  const t = term.trim()
  if (!t) return text
  const words = t.split(/\s+/)
  if (words.length > 1) return text.replace(new RegExp(`\\b${words.map(escape).join('\\s+')}\\b`, 'gi'), '___')
  const stem = t.length > 3 && /e$/i.test(t) ? t.slice(0, -1) : t
  return text.replace(new RegExp(`\\b${escape(stem)}(?:e|es|s|ed|d|ing|er|ers)?\\b`, 'gi'), (m) =>
    m.toLowerCase() === t.toLowerCase() || m.length <= t.length + 3 ? '___' : m
  )
}
