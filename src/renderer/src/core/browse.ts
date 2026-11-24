import type { Word } from '@/types'
import { CEFR_LEVELS } from './packs'
import { CATEGORIES, categorize } from './classify'
import type { WordnetTopics } from './wordnet'
import { POS_GROUP_LABEL, posGroup, type PosGroup } from './wordFilter'

/**
 * Gom mọi từ đã có (có sẵn, gói luyện thi, tự thêm) thành nhóm để duyệt và luyện xuyên chủ đề.
 * Đây chỉ là cách xem — không đổi chủ đề của từ.
 */

export type GroupMode = 'category' | 'cefr' | 'pos'

export interface WordGroup {
  id: string
  name: string
  emoji: string
  description?: string
  words: Word[]
}

export const GROUP_MODES: { mode: GroupMode; label: string; hint: string }[] = [
  { mode: 'category', label: 'Theo nhóm nghĩa', hint: 'Động vật, kinh doanh, cảm xúc, khoa học… (đoán từ nghĩa, định nghĩa và WordNet)' },
  { mode: 'cefr', label: 'Theo cấp độ CEFR', hint: 'A1 → C2 theo Oxford 3000/5000' },
  { mode: 'pos', label: 'Theo loại từ', hint: 'Danh từ, động từ, tính từ, thành ngữ, cụm từ…' }
]

const OTHER = 'other'

/** Nhóm nghĩa của một từ (id trong CATEGORIES) hoặc "other". */
export function categoryOf(w: Word, wordnet?: WordnetTopics): string {
  const guess = categorize(
    {
      word: w.word,
      meaningVi: w.meaningVi,
      example: w.example,
      ...(w.definitionEn ? { definitions: [w.definitionEn] } : {})
    },
    undefined,
    wordnet
  )
  return guess?.id ?? OTHER
}

const POS_ORDER: PosGroup[] = ['n', 'v', 'adj', 'adv', 'phr', 'idiom', 'other']
const POS_EMOJI: Record<PosGroup, string> = { n: '📦', v: '🏃', adj: '🎨', adv: '⚡', phr: '🔗', idiom: '💡', other: '🔣' }

/**
 * `categoryKey`: nhóm nghĩa đã tính sẵn (trang Duyệt tính một lần cho cả kho rồi lọc), không có thì tự tính.
 */
export function groupWords(
  words: readonly Word[],
  mode: GroupMode,
  wordnet?: WordnetTopics,
  categoryKey?: (w: Word) => string
): WordGroup[] {
  const buckets = new Map<string, Word[]>()
  const key =
    mode === 'category'
      ? (categoryKey ?? ((w: Word) => categoryOf(w, wordnet)))
      : mode === 'cefr'
        ? (w: Word) => w.cefr ?? '?'
        : (w: Word) => posGroup(w)
  for (const w of words) {
    const k = key(w)
    const list = buckets.get(k)
    if (list) list.push(w)
    else buckets.set(k, [w])
  }
  const sortWords = (list: Word[]): Word[] => list.sort((a, b) => a.word.localeCompare(b.word))

  if (mode === 'cefr') {
    return [...CEFR_LEVELS, '?' as const]
      .filter((k) => buckets.has(k))
      .map((k) => ({
        id: k,
        name: k === '?' ? 'Chưa rõ cấp độ' : `Cấp độ ${k}`,
        emoji: k === '?' ? '❔' : '📶',
        words: sortWords(buckets.get(k)!)
      }))
  }
  if (mode === 'pos') {
    return POS_ORDER.filter((k) => buckets.has(k)).map((k) => ({
      id: k,
      name: POS_GROUP_LABEL[k],
      emoji: POS_EMOJI[k],
      words: sortWords(buckets.get(k)!)
    }))
  }
  const groups: WordGroup[] = CATEGORIES.filter((c) => buckets.has(c.id))
    .map((c) => ({ id: c.id, name: c.name, emoji: c.emoji, description: c.description, words: sortWords(buckets.get(c.id)!) }))
    .sort((a, b) => b.words.length - a.words.length)
  const other = buckets.get(OTHER)
  if (other) {
    groups.push({
      id: OTHER,
      name: 'Chưa xếp nhóm',
      emoji: '🗂️',
      description: 'Từ chung chung hoặc học thuật chưa thuộc nhóm nghĩa nào.',
      words: sortWords(other)
    })
  }
  return groups
}
