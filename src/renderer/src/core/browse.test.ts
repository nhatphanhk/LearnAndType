import { describe, expect, it } from 'vitest'
import type { Word } from '@/types'
import { categoryOf, groupWords } from './browse'

const word = (w: string, extra: Partial<Word> = {}): Word => ({
  id: w,
  topicId: 't',
  word: w,
  ipa: '',
  partOfSpeech: 'n',
  meaningVi: '',
  emoji: '',
  example: '',
  exampleVi: '',
  isBuiltIn: false,
  createdAt: 0,
  ...extra
})

describe('browse', () => {
  it('xếp nhóm nghĩa theo nghĩa / định nghĩa tiếng Anh', () => {
    expect(categoryOf(word('zebra', { definitionEn: 'a wild African animal like a horse with black and white stripes' }))).toBe('animals')
    expect(categoryOf(word('invoice', { meaningVi: 'hóa đơn', definitionEn: 'a document listing goods supplied and the payment due' }))).toBe('business')
    expect(categoryOf(word('notion', { meaningVi: 'ý niệm' }))).toBe('other')
  })

  it('gom theo CEFR theo thứ tự A1 → C2, chưa rõ ở cuối', () => {
    const g = groupWords([word('b', { cefr: 'B1' }), word('a', { cefr: 'A1' }), word('x')], 'cefr')
    expect(g.map((x) => x.id)).toEqual(['A1', 'B1', '?'])
  })

  it('gom theo loại từ', () => {
    const g = groupWords([word('run', { partOfSpeech: 'v' }), word('break the ice', { partOfSpeech: 'idiom' }), word('cat')], 'pos')
    expect(g.map((x) => [x.id, x.words.length])).toEqual([
      ['n', 1],
      ['v', 1],
      ['idiom', 1]
    ])
  })

  it('nhóm nghĩa: nhóm lớn trước, "Chưa xếp nhóm" cuối', () => {
    const g = groupWords(
      [word('dog', { meaningVi: 'con chó' }), word('cat', { meaningVi: 'con mèo' }), word('notion'), word('bread', { meaningVi: 'bánh mì' })],
      'category'
    )
    expect(g[0].id).toBe('animals')
    expect(g.at(-1)!.id).toBe('other')
  })
})
