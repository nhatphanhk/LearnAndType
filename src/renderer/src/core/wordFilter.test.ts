import { describe, expect, it } from 'vitest'
import type { Word, WordProgress } from '@/types'
import { EMPTY_FILTER, applyWordFilter, facetCounts, isFilterActive, posGroup, sourceOf } from './wordFilter'

const word = (id: string, extra: Partial<Word> = {}): Word => ({
  id,
  topicId: 't',
  word: id,
  ipa: '',
  partOfSpeech: 'n',
  meaningVi: 'nghĩa ' + id,
  emoji: '',
  example: '',
  exampleVi: '',
  isBuiltIn: true,
  createdAt: 0,
  ...extra
})
const prog = (wordId: string, box: number, status: WordProgress['status'], nextReviewAt = 1e15): WordProgress => ({
  wordId,
  topicId: 't',
  box,
  status,
  correct: 0,
  wrong: 0,
  lastSeenAt: 0,
  nextReviewAt,
  firstLearnedAt: 0,
  masteredAt: null
})

const words = [
  word('cat', { cefr: 'A1' }),
  word('decide', { partOfSpeech: 'v', cefr: 'B1', packId: 'toeic', definitionEn: 'to make a choice' }),
  word('break the ice', { partOfSpeech: 'idiom', packId: 'idioms' }),
  word('look after', { partOfSpeech: '', isBuiltIn: false, meaningVi: 'chăm sóc' })
]
const progress = new Map([
  ['cat', prog('cat', 5, 'mastered')],
  ['decide', prog('decide', 2, 'learning', 0)]
])

describe('wordFilter', () => {
  it('posGroup / sourceOf', () => {
    expect(posGroup({ word: 'access', partOfSpeech: 'n, v' })).toBe('n')
    expect(posGroup({ word: 'look after', partOfSpeech: '' })).toBe('phr')
    expect(posGroup({ word: 'look after', partOfSpeech: 'phrasal verb' })).toBe('phr')
    expect(posGroup({ word: 'hello', partOfSpeech: 'exclam' })).toBe('other')
    expect(sourceOf(words[1])).toBe('toeic')
    expect(sourceOf(words[3])).toBe('mine')
    expect(sourceOf(words[0])).toBe('builtin')
  })
  it('lọc theo nhiều chiều (VÀ giữa các chiều, HOẶC trong một chiều)', () => {
    const ids = (f: Partial<typeof EMPTY_FILTER>): string[] =>
      applyWordFilter(words, progress, { ...EMPTY_FILTER, ...f }, 1).map((w) => w.id)
    expect(ids({})).toHaveLength(4)
    expect(ids({ cefr: ['A1', 'B1'] })).toEqual(['cat', 'decide'])
    expect(ids({ cefr: ['?'] })).toEqual(['break the ice', 'look after'])
    expect(ids({ pos: ['idiom', 'phr'] })).toEqual(['break the ice', 'look after'])
    expect(ids({ status: 'new' })).toEqual(['break the ice', 'look after'])
    expect(ids({ status: 'due' })).toEqual(['decide'])
    expect(ids({ source: ['toeic'], status: 'mastered' })).toEqual([])
    expect(ids({ definitionOnly: true })).toEqual(['decide'])
    expect(ids({ q: 'cham soc' })).toEqual(['look after'])
    expect(ids({ q: 'choice' })).toEqual(['decide'])
  })
  it('đếm theo từng chiều, bỏ qua chính chiều đó', () => {
    const c = facetCounts(words, progress, { ...EMPTY_FILTER, cefr: ['A1'] }, 1)
    expect(c.cefr.get('B1')).toBe(1)
    expect(c.pos.get('n')).toBe(1)
    expect(c.status.mastered).toBe(1)
    expect(c.status.new).toBe(0)
  })
  it('isFilterActive', () => {
    expect(isFilterActive(EMPTY_FILTER)).toBe(false)
    expect(isFilterActive({ ...EMPTY_FILTER, q: ' x ' })).toBe(true)
  })
})
