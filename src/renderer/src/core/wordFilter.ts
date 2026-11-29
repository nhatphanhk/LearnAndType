import type { Cefr, Word, WordProgress } from '@/types'
import { isDue } from './srs'
import { hasDefinition } from './definitions'

/**
 * Lọc từ nhiều chiều (trạng thái học, CEFR, loại từ, nguồn, tìm kiếm) — dùng ở trang chủ đề và trang Duyệt theo nhóm.
 * Mỗi chiều chọn nhiều giá trị = HOẶC; giữa các chiều = VÀ.
 */

export type StatusKey = 'new' | 'learning' | 'mastered' | 'due'
export type PosGroup = 'n' | 'v' | 'adj' | 'adv' | 'idiom' | 'phr' | 'other'
/** 'builtin' (chủ đề có sẵn), 'mine' (tự thêm) hoặc id gói (VD "toeic"). */
export type WordSource = string
export type CefrKey = Cefr | '?'

export interface WordFilter {
  status: StatusKey | null
  cefr: CefrKey[]
  pos: PosGroup[]
  source: WordSource[]
  /** Chỉ từ có định nghĩa tiếng Anh. */
  definitionOnly: boolean
  q: string
}

export const EMPTY_FILTER: WordFilter = { status: null, cefr: [], pos: [], source: [], definitionOnly: false, q: '' }

export function isFilterActive(f: WordFilter): boolean {
  return !!(f.status || f.cefr.length || f.pos.length || f.source.length || f.definitionOnly || f.q.trim())
}

export const POS_GROUP_LABEL: Record<PosGroup, string> = {
  n: 'Danh từ',
  v: 'Động từ',
  adj: 'Tính từ',
  adv: 'Trạng từ',
  idiom: 'Thành ngữ',
  phr: 'Cụm từ',
  other: 'Khác'
}

const POS_ALIASES: Record<string, PosGroup> = {
  n: 'n',
  noun: 'n',
  v: 'v',
  verb: 'v',
  adj: 'adj',
  adjective: 'adj',
  adv: 'adv',
  adverb: 'adv',
  idiom: 'idiom',
  phr: 'phr',
  phrase: 'phr',
  'phrasal verb': 'phr',
  'phr v': 'phr',
  phrv: 'phr'
}

/** Nhóm loại từ: lấy loại đầu tiên ("n, v" → danh từ); cụm nhiều chữ không rõ loại → cụm từ. */
export function posGroup(w: Pick<Word, 'partOfSpeech' | 'word'>): PosGroup {
  const raw = w.partOfSpeech.trim().toLowerCase().replace(/\./g, '')
  const whole = POS_ALIASES[raw]
  if (whole) return whole
  const first = raw.split(/[,/;]|\s+/)[0]
  const hit = POS_ALIASES[first]
  if (hit) return hit
  return /\s/.test(w.word.trim()) ? 'phr' : 'other'
}

export function sourceOf(w: Pick<Word, 'packId' | 'isBuiltIn'>): WordSource {
  return w.packId ?? (w.isBuiltIn ? 'builtin' : 'mine')
}

const SOURCE_NAMES: Record<string, string> = { builtin: 'Có sẵn', mine: 'Của tôi', toeic: 'TOEIC', ielts: 'IELTS', idioms: 'Thành ngữ' }
export const sourceLabel = (s: WordSource): string => SOURCE_NAMES[s] ?? s

export function statusOf(p: WordProgress | undefined): Exclude<StatusKey, 'due'> {
  if (!p || p.box <= 0) return 'new'
  return p.status === 'mastered' ? 'mastered' : 'learning'
}

const fold = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')

type Dim = 'status' | 'cefr' | 'pos' | 'source'

function matches(w: Word, p: WordProgress | undefined, f: WordFilter, now: number, q: string, skip?: Dim): boolean {
  if (skip !== 'status' && f.status) {
    if (f.status === 'due' ? !isDue(p, now) : statusOf(p) !== f.status) return false
  }
  if (skip !== 'cefr' && f.cefr.length && !f.cefr.includes(w.cefr ?? '?')) return false
  if (skip !== 'pos' && f.pos.length && !f.pos.includes(posGroup(w))) return false
  if (skip !== 'source' && f.source.length && !f.source.includes(sourceOf(w))) return false
  if (f.definitionOnly && !hasDefinition(w)) return false
  if (q && !fold(`${w.word}\n${w.meaningVi}\n${w.definitionEn ?? ''}`).includes(q)) return false
  return true
}

export function applyWordFilter(
  words: readonly Word[],
  progress: ReadonlyMap<string, WordProgress>,
  f: WordFilter,
  now: number
): Word[] {
  const q = fold(f.q.trim())
  return words.filter((w) => matches(w, progress.get(w.id), f, now, q))
}

export interface FacetCounts {
  status: Record<StatusKey, number>
  cefr: Map<CefrKey, number>
  pos: Map<PosGroup, number>
  source: Map<WordSource, number>
}

const inc = <K>(m: Map<K, number>, k: K): void => void m.set(k, (m.get(k) ?? 0) + 1)

/** Số từ cho từng giá trị của mỗi chiều, tính khi áp các chiều còn lại (chip cho biết chọn vào được bao nhiêu từ). */
export function facetCounts(
  words: readonly Word[],
  progress: ReadonlyMap<string, WordProgress>,
  f: WordFilter,
  now: number
): FacetCounts {
  const q = fold(f.q.trim())
  const out: FacetCounts = {
    status: { new: 0, learning: 0, mastered: 0, due: 0 },
    cefr: new Map(),
    pos: new Map(),
    source: new Map()
  }
  for (const w of words) {
    const p = progress.get(w.id)
    if (matches(w, p, f, now, q, 'status')) {
      out.status[statusOf(p)]++
      if (isDue(p, now)) out.status.due++
    }
    if (matches(w, p, f, now, q, 'cefr')) inc(out.cefr, w.cefr ?? '?')
    if (matches(w, p, f, now, q, 'pos')) inc(out.pos, posGroup(w))
    if (matches(w, p, f, now, q, 'source')) inc(out.source, sourceOf(w))
  }
  return out
}

/** Bật / tắt một giá trị trong danh sách chọn nhiều. */
export function toggle<T>(list: readonly T[], v: T): T[] {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v]
}
