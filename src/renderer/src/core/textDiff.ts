/**
 * So sánh câu đã gõ với câu đúng theo từng TỪ (LCS) — dùng cho nghe-chép, dịch, gõ chép.
 * Mặc định bỏ qua hoa/thường và dấu câu; dấu nháy/gạch ngang được thống nhất như `normalize`.
 */
import { normalize } from './typing'

export type DiffOp =
  | { type: 'ok'; text: string }
  | { type: 'missing'; expected: string }
  | { type: 'extra'; got: string }
  | { type: 'wrong'; expected: string; got: string }

export interface DiffOptions {
  /** Phân biệt hoa/thường. */
  caseSensitive?: boolean
  /** Tính cả dấu câu. */
  punctuation?: boolean
}

export interface DiffResult {
  ops: DiffOp[]
  /** 0–100. */
  accuracy: number
  /** Số từ của câu đúng. */
  total: number
  okCount: number
  /** Các cặp "đúng>đã gõ" (thiếu từ: "đúng>"). */
  wrongWords: string[]
}

export function tokenize(text: string): string[] {
  return normalize(text, true).split(' ').filter(Boolean)
}

/** Khoá so sánh của một từ. */
export function wordKey(token: string, opts: DiffOptions = {}): string {
  let t = normalize(token, !!opts.caseSensitive)
  if (!opts.punctuation) t = t.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
  return t
}

export function diffWords(target: string, typed: string, opts: DiffOptions = {}): DiffResult {
  const a = tokenize(target)
  const b = tokenize(typed)
  const ka = a.map((t) => wordKey(t, opts))
  const kb = b.map((t) => wordKey(t, opts))
  // Bảng LCS
  const n = a.length
  const m = b.length
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--) dp[i][j] = ka[i] === kb[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])

  const raw: DiffOp[] = []
  let i = 0
  let j = 0
  while (i < n || j < m) {
    if (i < n && j < m && ka[i] === kb[j]) {
      raw.push({ type: 'ok', text: a[i] })
      i++
      j++
    } else if (j < m && (i >= n || dp[i][j + 1] > dp[i + 1][j])) {
      raw.push({ type: 'extra', got: b[j++] })
    } else {
      raw.push({ type: 'missing', expected: a[i++] })
    }
  }

  // Gộp đoạn thiếu + thừa liền nhau thành "sai" theo cặp
  const ops: DiffOp[] = []
  for (let k = 0; k < raw.length; ) {
    if (raw[k].type === 'ok') {
      ops.push(raw[k++])
      continue
    }
    const missing: string[] = []
    const extra: string[] = []
    while (k < raw.length && raw[k].type !== 'ok') {
      const op = raw[k++]
      if (op.type === 'missing') missing.push(op.expected)
      else if (op.type === 'extra') extra.push(op.got)
    }
    const pairs = Math.min(missing.length, extra.length)
    for (let p = 0; p < pairs; p++) ops.push({ type: 'wrong', expected: missing[p], got: extra[p] })
    for (const e of missing.slice(pairs)) ops.push({ type: 'missing', expected: e })
    for (const g of extra.slice(pairs)) ops.push({ type: 'extra', got: g })
  }

  const okCount = ops.filter((o) => o.type === 'ok').length
  const extraCount = ops.filter((o) => o.type === 'extra').length
  const denom = n + extraCount
  const accuracy = denom === 0 ? 100 : Math.round((okCount / denom) * 100)
  const wrongWords = ops.flatMap((o) =>
    o.type === 'wrong' ? [`${wordKey(o.expected)}>${wordKey(o.got)}`] : o.type === 'missing' ? [`${wordKey(o.expected)}>`] : []
  )
  return { ops, accuracy, total: n, okCount, wrongWords }
}

/** Từ kế tiếp cần gõ (gợi ý): từ đầu tiên chưa khớp tính theo vị trí. */
export function nextWordHint(target: string, typed: string, opts: DiffOptions = {}): string {
  const a = tokenize(target)
  const b = tokenize(typed)
  let i = 0
  while (i < a.length && i < b.length && wordKey(a[i], opts) === wordKey(b[i], opts)) i++
  return a[i] ?? ''
}

/**
 * Bài điền từ cho đọc hiểu: ẩn khoảng `ratio` số từ nội dung (dài ≥ 4 chữ cái), cách đều nhau, tối đa `max`.
 * Trả về các đoạn chữ xen kẽ ô trống.
 */
export type ClozePart = { type: 'text'; text: string } | { type: 'blank'; answer: string; index: number }

export function makePassageCloze(text: string, ratio = 0.1, max = 12): ClozePart[] {
  const tokens = text.split(/(\s+)/)
  const candidates: number[] = []
  tokens.forEach((t, idx) => {
    const core = t.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '')
    if (core.length >= 4 && /^\p{Ll}+$/u.test(core) && !STOP.has(core)) candidates.push(idx)
  })
  const want = Math.min(max, Math.max(1, Math.round(candidates.length * ratio * 2)))
  const step = candidates.length / want
  const chosen = new Set<number>()
  for (let k = 0; k < want && candidates.length; k++) chosen.add(candidates[Math.floor(k * step + step / 2)])
  const parts: ClozePart[] = []
  let buf = ''
  let blank = 0
  tokens.forEach((t, idx) => {
    if (!chosen.has(idx)) {
      buf += t
      return
    }
    const m = /^([^\p{L}]*)(\p{L}+)([^\p{L}]*)$/u.exec(t)
    if (!m) {
      buf += t
      return
    }
    buf += m[1]
    if (buf) parts.push({ type: 'text', text: buf })
    parts.push({ type: 'blank', answer: m[2], index: blank++ })
    buf = m[3]
  })
  if (buf) parts.push({ type: 'text', text: buf })
  return parts
}

const STOP = new Set(
  'that this with from have were been they their there which would could should about into than then them these those what when where while your will just also only very much more most some such each other after before because'.split(
    ' '
  )
)
