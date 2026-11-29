#!/usr/bin/env node
/**
 * Điền nháp cột `definition` cho vocab/<gói>/*.csv từ WordNet 3.1 (gói wordnet-db) — chỉ dòng còn trống.
 * Chọn nghĩa khớp loại từ, ưu tiên nghĩa có từ trùng với câu ví dụ / đồng nghĩa / collocation.
 * Bản nháp CẦN người rà lại (nghĩa sai, văn phong). Dòng đáng ngờ được in ra.
 *
 *   node scripts/draft-definitions.mjs toeic ielts              # các gói cần điền
 *   node scripts/draft-definitions.mjs --dry toeic --report r.json   # chỉ xem, không ghi file
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import Papa from 'papaparse'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DICT = path.join(ROOT, 'node_modules', 'wordnet-db', 'dict')
const args = process.argv.slice(2)
const DRY = args.includes('--dry')
const REPORT = args.includes('--report') ? args[args.indexOf('--report') + 1] : null
const packs = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--report')

const POS_FILES = { n: 'noun', v: 'verb', a: 'adj', r: 'adv' }
const index = {}
const data = {}
for (const [p, name] of Object.entries(POS_FILES)) {
  index[p] = new Map()
  for (const line of fs.readFileSync(path.join(DICT, 'index.' + name), 'utf8').split('\n')) {
    if (!line || line.startsWith(' ')) continue
    const parts = line.trim().split(' ')
    const synCnt = Number(parts[2])
    const ptrCnt = Number(parts[3])
    index[p].set(parts[0], parts.slice(4 + ptrCnt + 2, 4 + ptrCnt + 2 + synCnt))
  }
  data[p] = fs.readFileSync(path.join(DICT, 'data.' + name), 'utf8')
}

const synsetCache = new Map()
function synset(p, off) {
  const k = p + off
  if (synsetCache.has(k)) return synsetCache.get(k)
  const text = data[p]
  const i = text.indexOf('\n' + off + ' ')
  if (i < 0) return null
  const line = text.slice(i + 1, text.indexOf('\n', i + 1))
  const [head, gloss = ''] = line.split(' | ')
  const f = head.split(' ')
  const n = parseInt(f[3], 16)
  const words = []
  for (let j = 0; j < n; j++) words.push(f[4 + j * 2].replace(/\(.*\)$/, '').replace(/_/g, ' ').toLowerCase())
  const def = gloss
    .split(/;\s*"/)[0]
    .replace(/\s*"[^"]*"/g, '')
    .replace(/[;\s]+$/, '')
    .trim()
  const s = { words, def }
  synsetCache.set(k, s)
  return s
}

const STOP = new Set('a an the of to in on for and or with by at is are be as that this it from your you our their his her its'.split(' '))
const toks = (s) => new Set(String(s).toLowerCase().match(/[a-z]+/g)?.filter((t) => t.length > 2 && !STOP.has(t)) ?? [])
const posKey = (pos) => ({ n: 'n', v: 'v', adj: 'a', adv: 'r' })[String(pos).toLowerCase().split(/[,/ ]/)[0]] ?? null
export const containsWord = (def, word) => {
  const w = word.toLowerCase()
  if (w.includes(' ')) return def.toLowerCase().includes(w)
  const stem = (w.length > 3 && w.endsWith('e') ? w.slice(0, -1) : w).replace(/[^a-z]/g, '')
  return new RegExp('\\b' + stem + '(e|es|s|ed|d|ing|er|ers)?\\b', 'i').test(def)
}

function draft(row) {
  const lemma = row.word.toLowerCase().trim().replace(/\s+/g, '_')
  const want = posKey(row.pos)
  const order = want ? [want, ...Object.keys(POS_FILES).filter((p) => p !== want)] : Object.keys(POS_FILES)
  const ctx = toks([row.example, row.synonyms, row.collocations].join(' '))
  ctx.delete(row.word.toLowerCase())
  let best = null
  for (const p of order) {
    ;(index[p].get(lemma) ?? []).forEach((off, rank, offs) => {
      const s = synset(p, off)
      if (!s?.def) return
      const gl = toks(s.def + ' ' + s.words.join(' '))
      let overlap = 0
      for (const t of ctx) if (gl.has(t)) overlap++
      const score = overlap * 2 + (p === want ? 3 : 0) - rank * 0.6 - (containsWord(s.def, row.word) ? 1.5 : 0)
      if (!best || score > best.score) best = { def: s.def, score, pos: p, rank, overlap, senses: offs.length }
    })
    if (best && p === want) break
  }
  return best
}

const BOM = String.fromCharCode(0xfeff)
const report = []
for (const pack of packs) {
  const dir = path.join(ROOT, 'vocab', pack)
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.csv')).sort()) {
    const file = path.join(dir, f)
    const text = fs.readFileSync(file, 'utf8')
    const parsed = Papa.parse(text.startsWith(BOM) ? text.slice(1) : text, { header: true, skipEmptyLines: true })
    const fields = [...parsed.meta.fields]
    if (!fields.includes('definition')) fields.splice(fields.indexOf('meaning') + 1, 0, 'definition')
    let filled = 0
    for (const row of parsed.data) {
      if (row.definition?.trim()) continue
      const d = draft(row)
      const flag = !d ? 'none' : d.pos !== posKey(row.pos) ? 'pos' : d.overlap === 0 && d.senses > 1 ? 'ambiguous' : containsWord(d.def, row.word) ? 'self' : ''
      report.push({ pack, file: f, word: row.word, pos: row.pos, meaning: row.meaning, def: d?.def ?? '', flag })
      if (d) {
        row.definition = d.def
        filled++
      }
    }
    if (!DRY) fs.writeFileSync(file, Papa.unparse({ fields, data: parsed.data.map((r) => fields.map((k) => r[k] ?? '')) }, { newline: '\n' }) + '\n')
    console.log(`${pack}/${f}: ${filled} định nghĩa nháp`)
  }
}
if (REPORT) fs.writeFileSync(REPORT, JSON.stringify(report, null, 1))
console.log(`Tổng ${report.length} dòng, ${report.filter((r) => r.flag).length} cần xem kỹ (none/pos/ambiguous/self).`)
