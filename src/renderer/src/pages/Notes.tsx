import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '@/db/schema'
import { createNote, deleteNote, notesToMarkdown, setNotePinned, updateNote } from '@/db/noteRepo'
import { NOTE_TEMPLATES, excerpt, linkKey, matchesQuery, parseTags } from '@/core/notes'
import { Markdown } from '@/components/Markdown'
import { RelatedNotes, useNoteLinkHandler } from '@/components/NoteLinks'
import { toast } from '@/components/Toast'
import { Badge, Button, Card, EmptyState, PageHeader, cx, inputCls } from '@/components/ui'
import type { Note } from '@/types'

type ViewMode = 'edit' | 'split' | 'preview'

const fmtDate = (ts: number): string =>
  new Date(ts).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })

/** Trang "Ghi chú": sổ tay kiến thức tiếng Anh (Markdown, tag, liên kết [[...]]). */
export default function Notes(): ReactNode {
  const { id } = useParams()
  const navigate = useNavigate()
  const notes = useLiveQuery(() => db.notes.toArray(), [])
  const [query, setQuery] = useState('')
  const [tag, setTag] = useState<string | null>(null)
  const { onLink, element: linkModal } = useNoteLinkHandler()

  const allTags = useMemo(() => {
    const count = new Map<string, number>()
    for (const n of notes ?? []) for (const t of n.tags) count.set(t, (count.get(t) ?? 0) + 1)
    return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  }, [notes])

  const list = useMemo(
    () =>
      (notes ?? [])
        .filter((n) => (!tag || n.tags.includes(tag)) && matchesQuery(n, query))
        .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt),
    [notes, query, tag]
  )

  if (!notes) return null
  const current = notes.find((n) => n.id === id) ?? null

  const create = async (tpl?: (typeof NOTE_TEMPLATES)[number]): Promise<void> => {
    const newId = await createNote({
      title: tpl?.title ?? 'Ghi chú mới',
      body: tpl?.body ?? '',
      tags: tpl?.tags ?? (tag ? [tag] : [])
    })
    navigate(`/notes/${newId}`)
  }

  const exportAll = (): void => {
    const md = notesToMarkdown([...notes].sort((a, b) => a.createdAt - b.createdAt))
    const url = URL.createObjectURL(new Blob([md], { type: 'text/markdown;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `ghi-chu-learnandtype-${new Date().toISOString().slice(0, 10)}.md`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div>
      <PageHeader
        title="Ghi chú"
        subtitle="Sổ tay kiến thức tiếng Anh: ngữ pháp, cấu trúc, từ dễ nhầm… Viết bằng Markdown, gắn tag, liên kết từ vựng bằng [[từ]]."
        actions={
          <>
            <Button onClick={exportAll} disabled={!notes.length}>
              ⬇️ Xuất .md
            </Button>
            <select
              className={cx(inputCls, 'w-48')}
              value=""
              onChange={(e) => {
                const tpl = NOTE_TEMPLATES.find((t) => t.id === e.target.value)
                if (tpl) void create(tpl)
              }}
              aria-label="Tạo ghi chú theo mẫu"
            >
              <option value="">＋ Tạo theo mẫu…</option>
              {NOTE_TEMPLATES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <Button variant="primary" onClick={() => void create()}>
              ＋ Ghi chú mới
            </Button>
          </>
        }
      />

      <div className="flex gap-5">
        <aside className="w-72 shrink-0">
          <input
            className={inputCls}
            placeholder="🔍 Tìm trong ghi chú…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Tìm ghi chú"
          />
          {allTags.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {allTags.map(([t, c]) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTag(tag === t ? null : t)}
                  className={cx(
                    'cursor-pointer rounded-full px-2.5 py-0.5 text-xs font-medium ring-1',
                    tag === t
                      ? 'bg-indigo-600 text-white ring-indigo-600'
                      : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700'
                  )}
                >
                  #{t} <span className="opacity-60">{c}</span>
                </button>
              ))}
            </div>
          )}
          <ul className="mt-3 max-h-[calc(100vh-240px)] space-y-1 overflow-y-auto pr-1">
            {list.map((n) => (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => navigate(`/notes/${n.id}`)}
                  className={cx(
                    'w-full cursor-pointer rounded-lg px-3 py-2 text-left transition-colors',
                    n.id === id
                      ? 'bg-indigo-50 ring-1 ring-indigo-200 dark:bg-indigo-950 dark:ring-indigo-800'
                      : 'hover:bg-white dark:hover:bg-slate-900'
                  )}
                >
                  <div className="flex items-center gap-1.5">
                    {n.pinned && <span className="emoji text-xs">📌</span>}
                    <span className="truncate font-medium">{n.title || 'Không tên'}</span>
                  </div>
                  <div className="truncate text-xs text-slate-500">{excerpt(n.body, 70) || 'Trống'}</div>
                </button>
              </li>
            ))}
            {!list.length && <li className="px-3 py-6 text-center text-sm text-slate-500">Không có ghi chú phù hợp.</li>}
          </ul>
        </aside>

        <section className="min-w-0 flex-1">
          {current ? (
            <NoteEditor key={current.id} note={current} onLink={onLink} />
          ) : (
            <Card>
              <EmptyState icon="🗒️" title={notes.length ? 'Chọn một ghi chú' : 'Chưa có ghi chú nào'}>
                Ghi lại kiến thức bạn học được: quy tắc ngữ pháp, cấu trúc câu, cặp từ dễ nhầm, lỗi hay mắc… Gõ <code>[[deadline]]</code>{' '}
                để liên kết tới từ vựng; ghi chú sẽ hiện ở thẻ từ đó.
                <div className="mt-5 flex justify-center">
                  <Button variant="primary" onClick={() => void create()}>
                    ＋ Ghi chú mới
                  </Button>
                </div>
              </EmptyState>
            </Card>
          )}
        </section>
      </div>
      {linkModal}
    </div>
  )
}

interface Suggestion {
  insert: string
  label: string
  hint: string
}

/** Vị trí đang gõ trong [[...]] (chưa đóng) → phần đã gõ. */
function openWikiQuery(text: string, caret: number): { start: number; query: string } | null {
  const before = text.slice(0, caret)
  const at = before.lastIndexOf('[[')
  if (at < 0) return null
  const q = before.slice(at + 2)
  if (q.includes(']]') || q.includes('\n') || q.length > 40) return null
  return { start: at + 2, query: q }
}

function NoteEditor({ note, onLink }: { note: Note; onLink: (key: string) => void }): ReactNode {
  const navigate = useNavigate()
  const [title, setTitle] = useState(note.title)
  const [body, setBody] = useState(note.body)
  const [tags, setTags] = useState(note.tags.join(', '))
  const [view, setView] = useState<ViewMode>(note.body ? 'preview' : 'split')
  const [suggest, setSuggest] = useState<{ start: number; items: Suggestion[]; active: number } | null>(null)
  const taRef = useRef<HTMLTextAreaElement>(null)
  const dirty = useRef(false)

  // Tự lưu sau khi ngừng gõ
  useEffect(() => {
    if (!dirty.current) return
    const t = setTimeout(() => {
      void updateNote(note.id, { title, body, tags: parseTags(tags) })
      dirty.current = false
    }, 500)
    return () => clearTimeout(t)
  }, [title, body, tags])
  // Lưu nốt khi rời ghi chú
  useEffect(
    () => () => {
      if (dirty.current) void updateNote(note.id, { title: titleRef.current, body: bodyRef.current, tags: parseTags(tagsRef.current) })
    },
    []
  )
  const titleRef = useRef(title)
  const bodyRef = useRef(body)
  const tagsRef = useRef(tags)
  titleRef.current = title
  bodyRef.current = body
  tagsRef.current = tags

  const change = (fn: () => void): void => {
    dirty.current = true
    fn()
  }

  const refreshSuggest = async (text: string, caret: number): Promise<void> => {
    const open = openWikiQuery(text, caret)
    if (!open || open.query.trim().length < 1) {
      setSuggest(null)
      return
    }
    const q = open.query.trim().toLowerCase()
    const isNote = q.startsWith('note:')
    const items: Suggestion[] = []
    if (!isNote) {
      const words = await db.words.where('word').startsWithIgnoreCase(q).limit(8).toArray()
      for (const w of words) items.push({ insert: `${w.word}]]`, label: w.word, hint: w.meaningVi })
    }
    const nq = isNote ? q.slice(5).trim() : q
    const notes = await db.notes.filter((n) => n.id !== note.id && n.title.toLowerCase().includes(nq)).limit(5).toArray()
    for (const n of notes) items.push({ insert: `note:${n.title}]]`, label: `🗒️ ${n.title}`, hint: 'ghi chú' })
    setSuggest(items.length ? { start: open.start, items, active: 0 } : null)
  }

  const applySuggestion = (s: Suggestion): void => {
    const ta = taRef.current
    if (!ta || !suggest) return
    const caret = ta.selectionStart
    const next = body.slice(0, suggest.start) + s.insert + body.slice(caret).replace(/^[^\s\]]*\]\]/, '')
    change(() => setBody(next))
    setSuggest(null)
    const pos = suggest.start + s.insert.length
    requestAnimationFrame(() => {
      ta.focus()
      ta.setSelectionRange(pos, pos)
    })
  }

  /** Bọc / chèn cú pháp Markdown quanh vùng chọn. */
  const wrap = (before: string, after = '', placeholder = ''): void => {
    const ta = taRef.current
    if (!ta) return
    const { selectionStart: s, selectionEnd: e } = ta
    const sel = body.slice(s, e) || placeholder
    const next = body.slice(0, s) + before + sel + after + body.slice(e)
    change(() => setBody(next))
    requestAnimationFrame(() => {
      ta.focus()
      ta.setSelectionRange(s + before.length, s + before.length + sel.length)
    })
  }
  const linePrefix = (prefix: string): void => {
    const ta = taRef.current
    if (!ta) return
    const s = body.lastIndexOf('\n', ta.selectionStart - 1) + 1
    change(() => setBody(body.slice(0, s) + prefix + body.slice(s)))
    requestAnimationFrame(() => ta.focus())
  }

  const remove = async (): Promise<void> => {
    if (!confirm(`Xoá ghi chú “${note.title}”?`)) return
    dirty.current = false
    await deleteNote(note.id)
    toast.success('Đã xoá ghi chú.')
    navigate('/notes')
  }

  const tools: { label: string; title: string; run: () => void }[] = [
    { label: 'B', title: 'In đậm (Ctrl+B)', run: () => wrap('**', '**', 'chữ đậm') },
    { label: 'I', title: 'In nghiêng (Ctrl+I)', run: () => wrap('_', '_', 'chữ nghiêng') },
    { label: 'H2', title: 'Tiêu đề', run: () => linePrefix('## ') },
    { label: '•', title: 'Danh sách', run: () => linePrefix('- ') },
    { label: '1.', title: 'Danh sách số', run: () => linePrefix('1. ') },
    { label: '❝', title: 'Trích dẫn / ví dụ', run: () => linePrefix('> ') },
    { label: '</>', title: 'Mã / cấu trúc', run: () => wrap('`', '`', 'S + V') },
    { label: '▦', title: 'Bảng', run: () => wrap('\n| Cột 1 | Cột 2 |\n|---|---|\n| ', ' |  |\n', 'nội dung') },
    { label: '[[ ]]', title: 'Liên kết từ vựng / ghi chú', run: () => wrap('[[', ']]', 'từ') }
  ]

  return (
    <Card className="p-0">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-5 py-3 dark:border-slate-800">
        <input
          className="min-w-0 flex-1 bg-transparent text-xl font-semibold outline-none"
          value={title}
          placeholder="Tiêu đề"
          onChange={(e) => change(() => setTitle(e.target.value))}
          aria-label="Tiêu đề ghi chú"
        />
        <Button size="sm" variant="ghost" onClick={() => void setNotePinned(note.id, !note.pinned)} title="Ghim lên đầu">
          {note.pinned ? '📌 Bỏ ghim' : '📌 Ghim'}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => void remove()}>
          🗑️ Xoá
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-5 py-2 dark:border-slate-800">
        <span className="text-sm text-slate-500">Tag:</span>
        <input
          className="min-w-40 flex-1 bg-transparent text-sm outline-none"
          value={tags}
          placeholder="ngữ pháp, thì, ..."
          onChange={(e) => change(() => setTags(e.target.value))}
          aria-label="Tag"
        />
        <div className="flex overflow-hidden rounded-lg ring-1 ring-slate-200 dark:ring-slate-700">
          {(
            [
              ['edit', 'Sửa'],
              ['split', 'Cả hai'],
              ['preview', 'Xem']
            ] as const
          ).map(([v, l]) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={cx(
                'cursor-pointer px-3 py-1 text-sm',
                view === v ? 'bg-indigo-600 text-white' : 'hover:bg-slate-100 dark:hover:bg-slate-800'
              )}
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      {view !== 'preview' && (
        <div className="flex flex-wrap gap-1 border-b border-slate-200 px-4 py-1.5 dark:border-slate-800">
          {tools.map((t) => (
            <button
              key={t.title}
              type="button"
              title={t.title}
              onClick={t.run}
              className="cursor-pointer rounded-md px-2 py-1 font-mono text-sm text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      <div className={cx('grid min-h-[420px]', view === 'split' && 'grid-cols-2 divide-x divide-slate-200 dark:divide-slate-800')}>
        {view !== 'preview' && (
          <div className="relative">
            <textarea
              ref={taRef}
              className="h-full min-h-[420px] w-full resize-none bg-transparent p-5 font-mono text-sm leading-relaxed outline-none"
              value={body}
              placeholder={'## Tiêu đề nhỏ\n\n- Ý chính…\n- Liên kết từ vựng: [[deadline]]'}
              onChange={(e) => {
                const v = e.target.value
                change(() => setBody(v))
                void refreshSuggest(v, e.target.selectionStart)
              }}
              onKeyDown={(e) => {
                if (suggest) {
                  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                    e.preventDefault()
                    const d = e.key === 'ArrowDown' ? 1 : -1
                    setSuggest({ ...suggest, active: (suggest.active + d + suggest.items.length) % suggest.items.length })
                    return
                  }
                  if (e.key === 'Enter' || e.key === 'Tab') {
                    e.preventDefault()
                    applySuggestion(suggest.items[suggest.active])
                    return
                  }
                  if (e.key === 'Escape') {
                    setSuggest(null)
                    return
                  }
                }
                if (e.ctrlKey && e.key.toLowerCase() === 'b') {
                  e.preventDefault()
                  wrap('**', '**', 'chữ đậm')
                } else if (e.ctrlKey && e.key.toLowerCase() === 'i') {
                  e.preventDefault()
                  wrap('_', '_', 'chữ nghiêng')
                }
              }}
              onBlur={() => setTimeout(() => setSuggest(null), 150)}
              aria-label="Nội dung ghi chú"
            />
            {suggest && (
              <ul className="absolute top-3 right-3 z-10 w-72 overflow-hidden rounded-xl bg-white shadow-lg ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700">
                {suggest.items.map((s, i) => (
                  <li key={s.insert}>
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault()
                        applySuggestion(s)
                      }}
                      className={cx(
                        'flex w-full cursor-pointer items-baseline gap-2 px-3 py-1.5 text-left text-sm',
                        i === suggest.active ? 'bg-indigo-50 dark:bg-indigo-950' : 'hover:bg-slate-50 dark:hover:bg-slate-800'
                      )}
                    >
                      <span className="font-medium">{s.label}</span>
                      <span className="truncate text-xs text-slate-500">{s.hint}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {view !== 'edit' && (
          <div className="min-w-0 p-5">
            {body.trim() ? <Markdown body={body} onLink={onLink} /> : <div className="text-slate-400">Chưa có nội dung.</div>}
            <RelatedNotes keys={[linkKey('n', title)]} title="Ghi chú trỏ tới ghi chú này" />
          </div>
        )}
      </div>
      <div className="flex items-center justify-between border-t border-slate-200 px-5 py-2 text-xs text-slate-500 dark:border-slate-800">
        <span>
          Tạo {fmtDate(note.createdAt)} · Sửa {fmtDate(note.updatedAt)}
          {note.isSample && (
            <>
              {' '}
              · <Badge tone="amber">Sổ tay mẫu</Badge>
            </>
          )}
        </span>
        <span>Tự lưu · Gõ [[ để liên kết từ vựng</span>
      </div>
    </Card>
  )
}
