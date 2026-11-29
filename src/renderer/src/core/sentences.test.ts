import { describe, expect, it } from 'vitest'
import { countWords, splitSentences } from './sentences'

describe('splitSentences', () => {
  it('tách theo dấu kết câu', () => {
    expect(splitSentences('I started a new job. Everyone is friendly! Do you like it?')).toEqual([
      'I started a new job.',
      'Everyone is friendly!',
      'Do you like it?'
    ])
  })

  it('không cắt sau chữ viết tắt và số thập phân', () => {
    expect(splitSentences('Mr. Smith arrived at 3 p.m. today. Prices rose 2.5 percent, e.g. food and fuel.')).toEqual([
      'Mr. Smith arrived at 3 p.m. today.',
      'Prices rose 2.5 percent, e.g. food and fuel.'
    ])
  })

  it('a.m./p.m. cuối câu thì vẫn cắt; từ thường như "sat." là hết câu', () => {
    expect(splitSentences('Mr. Brown arrived at 9 a.m. He said hello. The cat sat. Then it slept. Dr. J. K. Lee left.')).toEqual([
      'Mr. Brown arrived at 9 a.m.',
      'He said hello.',
      'The cat sat.',
      'Then it slept.',
      'Dr. J. K. Lee left.'
    ])
  })

  it('giữ dấu ngoặc kép sau dấu chấm và tách theo dòng', () => {
    expect(splitSentences('He said, "Thank you." Then he left.\nNew line here')).toEqual([
      'He said, "Thank you."',
      'Then he left.',
      'New line here'
    ])
  })

  it('đếm từ', () => {
    expect(countWords("I don't know, well-known 42.")).toBe(5)
  })
})
