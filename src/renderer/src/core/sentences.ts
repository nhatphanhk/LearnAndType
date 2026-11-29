/**
 * Tách đoạn văn tiếng Anh thành câu (để chép chính tả / dịch từng câu).
 * Không cắt sau chữ viết tắt thường gặp (Mr., Dr., e.g., U.S.…), số thập phân, dấu ba chấm giữa câu viết thường.
 */
/** Viết tắt viết hoa chữ đầu (Mr., Dr., No., Jan., Mon.…) — "sat." / "no." viết thường vẫn là hết câu. */
const TITLE_ABBREVIATIONS = new Set(
  [
    'mr', 'mrs', 'ms', 'dr', 'prof', 'sr', 'jr', 'st', 'mt', 'dept', 'no', 'vol', 'fig',
    'jan', 'feb', 'mar', 'apr', 'jun', 'jul', 'aug', 'sep', 'sept', 'oct', 'nov', 'dec',
    'mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'
  ]
)
/** Viết tắt không bao giờ đứng cuối câu, viết hoa hay thường đều được. */
const INLINE_ABBREVIATIONS = new Set(['vs', 'approx', 'e.g', 'i.e', 'cf'])
// a.m. / p.m. / etc. / Inc. / U.S. có thể đứng cuối câu: chỉ không cắt khi câu sau viết thường (xử lý chung bên dưới)

/** Từ đứng ngay trước dấu chấm là chữ viết tắt (không kết thúc câu). */
function isAbbreviation(before: string): boolean {
  const m = /([A-Za-z.]+)\.$/.exec(before)
  if (!m) return false
  const raw = m[1]
  const token = raw.toLowerCase()
  if (INLINE_ABBREVIATIONS.has(token)) return true
  if (TITLE_ABBREVIATIONS.has(token) && /^[A-Z]/.test(raw)) return true
  // Chữ cái đầu tên người: "J. K. Rowling"
  return /^[A-Z]$/.test(raw)
}

export function splitSentences(text: string): string[] {
  const out: string[] = []
  for (const para of text.normalize('NFC').split(/\n\s*\n|\r?\n/)) {
    const src = para.replace(/\s+/g, ' ').trim()
    if (!src) continue
    let start = 0
    const re = /[.!?…]+["'”’)\]]*(\s+|$)/g
    let m: RegExpExecArray | null
    while ((m = re.exec(src))) {
      const end = m.index + m[0].length
      const piece = src.slice(start, m.index + m[0].trimEnd().length)
      const next = src.slice(end)
      // Không cắt: chữ viết tắt, hoặc câu sau bắt đầu bằng chữ thường / số
      if (m[0].startsWith('.') && isAbbreviation(src.slice(0, m.index + 1))) continue
      if (next && /^[a-z]/.test(next)) continue
      out.push(piece.trim())
      start = end
    }
    const rest = src.slice(start).trim()
    if (rest) out.push(rest)
  }
  return out.filter(Boolean)
}

/** Số từ tiếng Anh trong một chuỗi. */
export function countWords(text: string): number {
  return (text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length
}
