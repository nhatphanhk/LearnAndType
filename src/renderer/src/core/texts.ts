/**
 * Bộ câu & đoạn văn soạn sẵn (src/renderer/src/data/texts/*.json) và bài người dùng tự nhập.
 *
 * Định dạng file bộ bài:
 * {
 *   "app": "LearnAndType-texts", "id": "daily", "name": "Câu giao tiếp hằng ngày", "emoji": "💬",
 *   "description": "…", "tags": ["daily"],
 *   "items": [
 *     { "id": "s01", "en": "Could you say that again?", "vi": "Bạn nói lại được không?", "cefr": "A2" },
 *     { "id": "p01", "title": "A new job", "cefr": "B1",
 *       "s": [["I started a new job last week.", "Tuần trước tôi bắt đầu công việc mới."], …],
 *       "questions": [{ "q": "…", "options": ["…", "…", "…", "…"], "answer": 1, "explainVi": "…" }] }
 *   ]
 * }
 * Mục có "s" (danh sách câu [en, vi]) là đoạn văn; mục chỉ có "en" là câu lẻ.
 * Id bài = "<id bộ>:<id mục>" — ổn định để cập nhật nội dung không mất tiến độ.
 */
import { CEFR_LEVELS } from './packs'
import { splitSentences } from './sentences'
import type { Cefr, TextItem, TextQuestion, TextSentence } from '@/types'

export const TEXTS_APP = 'LearnAndType-texts'
export const MY_SET = 'mine'

export interface TextSetItem {
  id: string
  title?: string
  cefr?: string
  tags?: string[]
  en?: string
  vi?: string
  s?: [string, string?][]
  questions?: TextQuestion[]
}

export interface TextSetFile {
  app: typeof TEXTS_APP
  id: string
  name: string
  emoji?: string
  description?: string
  tags?: string[]
  /** Thứ tự hiển thị (nhỏ trước). */
  order?: number
  items: TextSetItem[]
}

export interface TextSetInfo {
  id: string
  name: string
  emoji: string
  description?: string
}

export function isTextSetFile(x: unknown): x is TextSetFile {
  const f = x as TextSetFile
  return !!f && f.app === TEXTS_APP && typeof f.id === 'string' && typeof f.name === 'string' && Array.isArray(f.items)
}

const toCefr = (v: unknown): Cefr | undefined =>
  typeof v === 'string' && (CEFR_LEVELS as readonly string[]).includes(v.toUpperCase()) ? (v.toUpperCase() as Cefr) : undefined

/** Tiêu đề mặc định: vài từ đầu của câu. */
export function autoTitle(en: string, words = 7): string {
  const ws = en.replace(/\s+/g, ' ').trim().split(' ')
  return ws.length > words ? `${ws.slice(0, words).join(' ')}…` : ws.join(' ')
}

function validQuestions(qs: unknown): TextQuestion[] | undefined {
  if (!Array.isArray(qs)) return undefined
  const list = qs.filter(
    (q: TextQuestion) =>
      q &&
      typeof q.q === 'string' &&
      Array.isArray(q.options) &&
      q.options.length >= 2 &&
      Number.isInteger(q.answer) &&
      q.answer >= 0 &&
      q.answer < q.options.length
  )
  return list.length ? list : undefined
}

/** Chuyển một bộ bài sang các bản ghi `TextItem` (bỏ mục không hợp lệ). */
export function textSetEntities(file: TextSetFile, now: number): TextItem[] {
  const out: TextItem[] = []
  file.items.forEach((it, i) => {
    if (!it || typeof it.id !== 'string') return
    let sentences: TextSentence[]
    if (Array.isArray(it.s) && it.s.length) {
      sentences = it.s
        .filter((p) => Array.isArray(p) && typeof p[0] === 'string' && p[0].trim())
        .map(([en, vi]) => ({ en: en.trim(), ...(vi ? { vi: vi.trim() } : {}) }))
    } else if (typeof it.en === 'string' && it.en.trim()) {
      sentences = [{ en: it.en.trim(), ...(it.vi ? { vi: it.vi.trim() } : {}) }]
    } else return
    if (!sentences.length) return
    const passage = sentences.length > 1 || Array.isArray(it.s)
    const en = sentences.map((s) => s.en).join(' ')
    const vi = sentences.every((s) => s.vi) ? sentences.map((s) => s.vi).join(' ') : undefined
    const cefr = toCefr(it.cefr)
    const questions = validQuestions(it.questions)
    out.push({
      id: `${file.id}:${it.id}`,
      kind: passage ? 'passage' : 'sentence',
      title: it.title?.trim() || autoTitle(en),
      setId: file.id,
      ...(cefr ? { cefr } : {}),
      tags: [...new Set([...(file.tags ?? []), ...(it.tags ?? [])])],
      en,
      ...(vi ? { vi } : {}),
      sentences,
      ...(questions ? { questions } : {}),
      isBuiltIn: true,
      // Giữ thứ tự trong bộ
      createdAt: now + i
    })
  })
  return out
}

export interface UserTextInput {
  title?: string
  en: string
  /** Bản dịch theo từng câu (cùng thứ tự với câu tách được), có thể thiếu. */
  vi?: (string | undefined)[]
  cefr?: Cefr
  tags?: string[]
  questions?: TextQuestion[]
}

/** Tách đoạn người dùng dán thành bài: một câu → câu lẻ, nhiều câu → đoạn văn. */
export function buildUserText(input: UserTextInput, id: string, now: number): TextItem | null {
  const parts = splitSentences(input.en)
  if (!parts.length) return null
  const sentences = parts.map((en, i) => {
    const vi = input.vi?.[i]?.trim()
    return { en, ...(vi ? { vi } : {}) }
  })
  const en = parts.join(' ')
  const vi = sentences.every((s) => s.vi) ? sentences.map((s) => s.vi).join(' ') : undefined
  return {
    id,
    kind: sentences.length > 1 ? 'passage' : 'sentence',
    title: input.title?.trim() || autoTitle(en),
    setId: MY_SET,
    ...(input.cefr ? { cefr: input.cefr } : {}),
    tags: input.tags ?? [],
    en,
    ...(vi ? { vi } : {}),
    sentences,
    ...(input.questions?.length ? { questions: input.questions } : {}),
    isBuiltIn: false,
    createdAt: now
  }
}

/** Mã băm nội dung (FNV-1a) — đổi nội dung bộ có sẵn thì app tự cập nhật. */
export function hashString(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h
}
