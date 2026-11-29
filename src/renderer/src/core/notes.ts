/**
 * Sổ tay ghi chú: liên kết nội bộ kiểu wiki trong Markdown.
 *   [[deadline]]              → từ vựng "deadline"
 *   [[take off|cất cánh]]     → từ vựng, hiển thị nhãn khác
 *   [[note:Thì hiện tại]]     → ghi chú khác (theo tiêu đề)
 *   [[text:daily-01]]         → bài câu / đoạn văn (theo id)
 */
export type LinkKind = 'w' | 'n' | 't'

export interface WikiLink {
  kind: LinkKind
  /** Giá trị gốc (từ, tiêu đề, id). */
  target: string
  label: string
  /** Khoá lưu trong `Note.links`, VD "w:deadline". */
  key: string
  /** Vị trí trong chuỗi gốc. */
  start: number
  end: number
}

const WIKI_RE = /\[\[([^[\]|]+?)(?:\|([^[\]]+?))?\]\]/g

export function linkKey(kind: LinkKind, target: string): string {
  return `${kind}:${target.trim().replace(/\s+/g, ' ').toLowerCase()}`
}

export function parseWikiLinks(body: string): WikiLink[] {
  const out: WikiLink[] = []
  for (const m of body.matchAll(WIKI_RE)) {
    const raw = m[1].trim()
    let kind: LinkKind = 'w'
    let target = raw
    const prefix = /^(note|text|word):\s*(.+)$/i.exec(raw)
    if (prefix) {
      kind = prefix[1].toLowerCase() === 'note' ? 'n' : prefix[1].toLowerCase() === 'text' ? 't' : 'w'
      target = prefix[2].trim()
    }
    if (!target) continue
    out.push({
      kind,
      target,
      label: (m[2] ?? target).trim(),
      key: linkKey(kind, target),
      start: m.index ?? 0,
      end: (m.index ?? 0) + m[0].length
    })
  }
  return out
}

/** Danh sách khoá liên kết (không trùng) để lưu vào `Note.links`. */
export function noteLinks(body: string): string[] {
  return [...new Set(parseWikiLinks(body).map((l) => l.key))]
}

const escapeHtml = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

/**
 * Thay [[...]] bằng thẻ <a data-link="…"> trước khi đưa cho trình dựng Markdown.
 * Bỏ qua phần nằm trong khối mã (```…``` và `…`).
 */
export function wikiToHtml(body: string): string {
  const parts = body.split(/(```[\s\S]*?```|`[^`\n]*`)/g)
  return parts
    .map((part, i) => {
      if (i % 2 === 1) return part
      return part.replace(WIKI_RE, (whole) => {
        const [l] = parseWikiLinks(whole)
        if (!l) return whole
        return `<a href="#" class="wiki-link wiki-${l.kind}" data-link="${escapeHtml(l.key)}">${escapeHtml(l.label)}</a>`
      })
    })
    .join('')
}

/** Tách khoá liên kết thành loại + giá trị. */
export function splitKey(key: string): { kind: LinkKind; value: string } | null {
  const m = /^([wnt]):(.+)$/.exec(key)
  return m ? { kind: m[1] as LinkKind, value: m[2] } : null
}

/** Chuẩn hoá danh sách tag người dùng nhập: "Ngữ pháp, #thì" → ["ngữ pháp", "thì"]. */
export function parseTags(input: string): string[] {
  return [
    ...new Set(
      input
        .split(/[,;\n]/)
        .map((t) => t.trim().replace(/^#/, '').trim().toLowerCase())
        .filter(Boolean)
    )
  ]
}

/** Tìm kiếm đơn giản: mọi từ khoá đều phải có trong tiêu đề / nội dung / tag (không dấu, không phân biệt hoa thường). */
export function foldVi(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
}

export function matchesQuery(note: { title: string; body: string; tags: string[] }, query: string): boolean {
  const q = foldVi(query).split(/\s+/).filter(Boolean)
  if (!q.length) return true
  const hay = foldVi(`${note.title}\n${note.body}\n${note.tags.join(' ')}`)
  return q.every((t) => hay.includes(t))
}

/** Đoạn trích ngắn (bỏ cú pháp Markdown) để hiện trong danh sách. */
export function excerpt(body: string, max = 120): string {
  const plain = body
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(WIKI_RE, (_w, a: string, b?: string) => b ?? a.replace(/^(note|text|word):/i, ''))
    .replace(/[#>*_`|~-]+/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
  return plain.length > max ? `${plain.slice(0, max - 1)}…` : plain
}

/** Mẫu ghi chú nhanh. */
export const NOTE_TEMPLATES: { id: string; name: string; title: string; body: string; tags: string[] }[] = [
  {
    id: 'grammar',
    name: 'Ngữ pháp',
    title: 'Ngữ pháp: ',
    tags: ['ngữ pháp'],
    body: '## Cấu trúc\n\n- (+) \n- (−) \n- (?) \n\n## Cách dùng\n\n1. \n\n## Ví dụ\n\n- \n\n## Lưu ý / lỗi hay gặp\n\n- \n'
  },
  {
    id: 'pattern',
    name: 'Cấu trúc câu',
    title: 'Cấu trúc: ',
    tags: ['cấu trúc'],
    body: '**Mẫu:** `...`\n\n**Nghĩa:** \n\n## Ví dụ\n\n- \n\n## Liên quan\n\n- [[...]]\n'
  },
  {
    id: 'confusing',
    name: 'Phân biệt từ dễ nhầm',
    title: 'Phân biệt: ... / ...',
    tags: ['phân biệt'],
    body: '| | [[từ 1]] | [[từ 2]] |\n|---|---|---|\n| Nghĩa | | |\n| Cách dùng | | |\n| Ví dụ | | |\n\n**Mẹo nhớ:** \n'
  },
  {
    id: 'mistake',
    name: 'Lỗi hay mắc',
    title: 'Lỗi: ',
    tags: ['lỗi sai'],
    body: '❌ **Sai:** \n\n✅ **Đúng:** \n\n**Vì sao:** \n'
  }
]
