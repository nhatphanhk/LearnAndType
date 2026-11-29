import fs from 'node:fs'
import path from 'node:path'
import Papa from 'papaparse'
import { describe, expect, it } from 'vitest'
import { maskTerm } from './definitions'

/** Kiểm tra nội dung tự soạn trong vocab/ (định nghĩa tiếng Anh, thành ngữ không trùng). */
const VOCAB = path.resolve(import.meta.dirname, '../../../../vocab')
const packs = fs
  .readdirSync(VOCAB, { withFileTypes: true })
  .filter((d) => d.isDirectory() && !d.name.startsWith('_') && fs.existsSync(path.join(VOCAB, d.name, 'pack.json')))
  .map((d) => d.name)

type Row = { word: string; definition?: string; example?: string }
const read = (pack: string): { file: string; rows: Row[] }[] =>
  fs
    .readdirSync(path.join(VOCAB, pack))
    .filter((f) => f.endsWith('.csv'))
    .map((f) => ({
      file: `${pack}/${f}`,
      rows: Papa.parse<Row>(fs.readFileSync(path.join(VOCAB, pack, f), 'utf8'), { header: true, skipEmptyLines: true }).data
    }))

describe('vocab/', () => {
  it('có các gói toeic, ielts, idioms', () => {
    expect(packs).toEqual(expect.arrayContaining(['toeic', 'ielts', 'idioms']))
  })

  for (const pack of packs) {
    it(`${pack}: mọi từ có định nghĩa tiếng Anh, không lộ chính từ đó`, () => {
      const missing: string[] = []
      const leaks: string[] = []
      for (const { file, rows } of read(pack)) {
        for (const r of rows) {
          const d = r.definition?.trim() ?? ''
          if (!d) missing.push(`${file}: ${r.word}`)
          else if (maskTerm(d, r.word) !== d) leaks.push(`${file}: ${r.word}`)
        }
      }
      expect(missing).toEqual([])
      expect(leaks).toEqual([])
    })
  }

  it('idioms: không trùng mục, thành ngữ thông dụng có ít nhất 100 mục', () => {
    const files = read('idioms')
    const words = files.flatMap((f) => f.rows.map((r) => r.word.toLowerCase()))
    expect(words.length - new Set(words).size).toBe(0)
    const common = files.find((f) => f.file.endsWith('common-idioms.csv'))!
    expect(common.rows.length).toBeGreaterThanOrEqual(100)
  })
})
