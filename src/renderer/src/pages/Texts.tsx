import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '@/db/schema'
import { deleteUserText } from '@/db/textRepo'
import { textSetInfos } from '@/data/texts'
import { MY_SET, type TextSetInfo } from '@/core/texts'
import { CEFR_LEVELS } from '@/core/packs'
import { countWords } from '@/core/sentences'
import { foldVi, linkKey } from '@/core/notes'
import { speak } from '@/hooks/useSpeech'
import { useNow } from '@/hooks/useData'
import { TextImport } from '@/components/TextImport'
import { QuickNoteModal, RelatedNotes } from '@/components/NoteLinks'
import { toast } from '@/components/Toast'
import { Badge, Button, Card, EmptyState, Modal, PageHeader, StatTile, cx, inputCls } from '@/components/ui'
import type { TextItem, TextMode, TextProgress } from '@/types'

export const TEXT_MODES: { mode: TextMode; title: string; icon: string; desc: string }[] = [
  { mode: 'dictation', title: 'Nghe – chép chính tả', icon: '🎧', desc: 'Nghe máy đọc từng câu rồi gõ lại. Luyện nghe + chính tả.' },
  { mode: 'copy', title: 'Gõ chép', icon: '⌨️', desc: 'Nhìn câu tiếng Anh và gõ lại chính xác. Luyện đọc + viết, đo WPM.' },
  { mode: 'translate', title: 'Dịch Việt → Anh', icon: '🔁', desc: 'Thấy câu tiếng Việt, tự viết câu tiếng Anh rồi so với đáp án mẫu.' },
  { mode: 'reading', title: 'Đọc hiểu', icon: '📖', desc: 'Đọc đoạn văn, trả lời câu hỏi rồi điền từ còn thiếu.' }
]

/** Bài có dùng được cho chế độ này không. */
export function textSupports(t: TextItem, mode: TextMode): boolean {
  if (mode === 'translate') return t.sentences.some((s) => s.vi)
  if (mode === 'reading') return t.kind === 'passage'
  return true
}

type StatusFilter = 'all' | 'new' | 'due' | 'learned'

/** Số câu lẻ mỗi lượt luyện nhanh. */
const BATCH = 10

export default function Texts(): ReactNode {
  const navigate = useNavigate()
  const now = useNow()
  const [params, setParams] = useSearchParams()
  const texts = useLiveQuery(() => db.texts.toArray(), [])
  const progressList = useLiveQuery(() => db.textProgress.toArray(), [])
  const [sets, setSets] = useState<TextSetInfo[]>([])
  const [mode, setMode] = useState<TextMode>('dictation')
  const [setId, setSetId] = useState<string>('all')
  const [kind, setKind] = useState<'all' | 'sentence' | 'passage'>('all')
  const [cefr, setCefr] = useState<string>('all')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<TextItem | null>(null)

  useEffect(() => {
    void textSetInfos().then(setSets)
  }, [])

  const progress = useMemo(() => new Map((progressList ?? []).map((p) => [p.textId, p])), [progressList])

  const setRank = (id: string): number => (id === MY_SET ? -1 : sets.findIndex((s) => s.id === id))
  const filtered = useMemo(() => {
    if (!texts) return []
    const q = foldVi(query.trim())
    return texts
      .filter((t) => setId === 'all' || t.setId === setId)
      .filter((t) => kind === 'all' || t.kind === kind)
      .filter((t) => cefr === 'all' || t.cefr === cefr)
      .filter((t) => {
        const p = progress.get(t.id)
        if (status === 'new') return !p || p.box <= 0
        if (status === 'due') return !!p && p.box > 0 && p.nextReviewAt <= now
        if (status === 'learned') return !!p && p.box > 0
        return true
      })
      .filter((t) => !q || foldVi(`${t.title} ${t.en} ${t.vi ?? ''} ${(t.tags ?? []).join(' ')}`).includes(q))
      .sort((a, b) => setRank(a.setId) - setRank(b.setId) || a.createdAt - b.createdAt)
  }, [texts, setId, kind, cefr, status, query, progress, now, sets])

  if (!texts || !progressList) return null

  const viewing = texts.find((t) => t.id === params.get('text')) ?? null
  const usable = filtered.filter((t) => textSupports(t, mode))
  const dueAll = texts.filter((t) => {
    const p = progress.get(t.id)
    return p && p.box > 0 && p.nextReviewAt <= now
  })
  const learned = progressList.filter((p) => p.box > 0).length

  const start = (ids: string[], m: TextMode = mode): void => {
    if (!ids.length) return
    navigate('/reading/practice', { state: { mode: m, ids } })
  }

  /** Luyện nhanh: câu lẻ đến hạn trước, rồi câu mới; đoạn văn thì một bài. */
  const quickStart = (): void => {
    const pool = usable
    const due = pool.filter((t) => {
      const p = progress.get(t.id)
      return p && p.box > 0 && p.nextReviewAt <= now
    })
    const fresh = pool.filter((t) => !progress.get(t.id) || progress.get(t.id)!.box <= 0)
    const ordered = [...due, ...fresh, ...pool]
    const unique = [...new Map(ordered.map((t) => [t.id, t])).values()]
    const first = unique[0]
    if (!first) return
    const picked = first.kind === 'passage' || mode === 'reading' ? [first] : unique.filter((t) => t.kind === 'sentence').slice(0, BATCH)
    start(picked.map((t) => t.id))
  }

  const setName = (id: string): string => (id === MY_SET ? 'Bài của tôi' : (sets.find((s) => s.id === id)?.name ?? id))

  return (
    <div>
      <PageHeader
        title="Câu & đoạn văn"
        subtitle="Luyện nghe – viết – đọc với câu và đoạn văn hoàn chỉnh. Có sẵn bài soạn theo cấp độ, hoặc dán bài của bạn."
        actions={
          <Button variant="primary" onClick={() => setAdding(true)}>
            ＋ Thêm bài
          </Button>
        }
      />

      <Card className="mb-4">
        <h2 className="font-semibold">Đổi lịch họp</h2>
        <p className="my-2 text-sm text-slate-500">Nghe lời nhắn, đọc email và viết tin nhắn xác nhận lịch mới.</p>
        <Button onClick={() => navigate('/reading/meeting')}>Mở bài luyện</Button>
      </Card>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile label="Tổng số bài" value={texts.length} icon="📚" />
        <StatTile label="Đoạn văn" value={texts.filter((t) => t.kind === 'passage').length} icon="📖" />
        <StatTile label="Đã luyện" value={learned} icon="✅" tone="emerald" />
        <StatTile label="Cần ôn" value={dueAll.length} icon="🔁" tone={dueAll.length ? 'amber' : 'default'} />
      </div>

      <h2 className="mt-7 mb-3 text-lg font-semibold">Chọn chế độ</h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {TEXT_MODES.map((m) => (
          <button
            key={m.mode}
            type="button"
            onClick={() => setMode(m.mode)}
            data-mode={m.mode}
            className={cx(
              'flex cursor-pointer flex-col items-start rounded-2xl bg-white p-4 text-left ring-1 transition-all hover:-translate-y-0.5 hover:shadow-md dark:bg-slate-900',
              mode === m.mode ? 'ring-2 ring-indigo-500' : 'ring-slate-200 hover:ring-indigo-300 dark:ring-slate-800'
            )}
          >
            <span className="font-semibold">
              <span className="emoji mr-1.5">{m.icon}</span>
              {m.title}
            </span>
            <span className="mt-0.5 text-sm text-slate-500">{m.desc}</span>
          </button>
        ))}
      </div>

      <Card className="mt-6">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-[repeat(4,minmax(0,1fr))_minmax(0,1.5fr)_auto]">
          <select className={inputCls} value={setId} onChange={(e) => setSetId(e.target.value)} aria-label="Bộ bài">
            <option value="all">Mọi bộ bài</option>
            {sets.map((s) => (
              <option key={s.id} value={s.id}>
                {s.emoji} {s.name}
              </option>
            ))}
            <option value={MY_SET}>✍️ Bài của tôi</option>
          </select>
          <select className={inputCls} value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} aria-label="Loại">
            <option value="all">Câu + đoạn văn</option>
            <option value="sentence">Chỉ câu lẻ</option>
            <option value="passage">Chỉ đoạn văn</option>
          </select>
          <select className={inputCls} value={cefr} onChange={(e) => setCefr(e.target.value)} aria-label="Cấp độ">
            <option value="all">Mọi cấp độ</option>
            {CEFR_LEVELS.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
          <select className={inputCls} value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)} aria-label="Trạng thái">
            <option value="all">Mọi trạng thái</option>
            <option value="new">Chưa luyện</option>
            <option value="due">Cần ôn</option>
            <option value="learned">Đã luyện</option>
          </select>
          <input className={cx(inputCls, 'col-span-2 lg:col-span-1')} placeholder="🔍 Tìm…" value={query} onChange={(e) => setQuery(e.target.value)} />
          <Button variant="primary" onClick={quickStart} disabled={!usable.length}>
            ▶ Luyện ngay
          </Button>
        </div>
        <div className="mt-2 text-xs text-slate-500">
          {usable.length}/{filtered.length} bài dùng được cho chế độ “{TEXT_MODES.find((m) => m.mode === mode)?.title}”. “Luyện ngay” chọn bài đến hạn
          ôn trước, rồi bài mới ({BATCH} câu lẻ hoặc 1 đoạn văn).
        </div>
      </Card>

      {texts.length === 0 ? (
        <Card className="mt-6">
          <EmptyState icon="📖" title="Chưa có bài nào">
            Dán một đoạn văn tiếng Anh để bắt đầu luyện.
          </EmptyState>
        </Card>
      ) : (
        <Card className="mt-6 p-0">
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.slice(0, 300).map((t) => (
              <TextRow
                key={t.id}
                text={t}
                progress={progress.get(t.id)}
                now={now}
                setName={setName(t.setId)}
                canPractice={textSupports(t, mode)}
                onPractice={() => start([t.id])}
                onOpen={() => setParams({ text: t.id })}
              />
            ))}
            {filtered.length > 300 && (
              <li className="px-5 py-3 text-center text-sm text-slate-500">Còn {filtered.length - 300} bài — hãy lọc thêm.</li>
            )}
            {!filtered.length && <li className="px-5 py-8 text-center text-sm text-slate-500">Không có bài phù hợp bộ lọc.</li>}
          </ul>
        </Card>
      )}

      <Modal open={adding || !!editing} title={editing ? 'Sửa bài' : 'Thêm câu / đoạn văn'} onClose={() => (setAdding(false), setEditing(null))} wide>
        <TextImport
          key={editing?.id ?? 'new'}
          initial={editing ?? undefined}
          onCancel={() => (setAdding(false), setEditing(null))}
          onDone={(id) => {
            toast.success(editing ? 'Đã lưu bài.' : 'Đã thêm bài.')
            setAdding(false)
            setEditing(null)
            setParams({ text: id })
          }}
        />
      </Modal>

      {viewing && (
        <TextDetail
          text={viewing}
          progress={progress.get(viewing.id)}
          setName={setName(viewing.setId)}
          onClose={() => setParams({})}
          onPractice={(m) => start([viewing.id], m)}
          onEdit={() => {
            setParams({})
            setEditing(viewing)
          }}
        />
      )}
    </div>
  )
}

function progressBadge(p: TextProgress | undefined, now: number): ReactNode {
  if (!p || p.box <= 0) return <Badge>Mới</Badge>
  if (p.nextReviewAt <= now) return <Badge tone="amber">Cần ôn</Badge>
  if (p.status === 'mastered') return <Badge tone="emerald">Đã thuộc</Badge>
  return <Badge tone="indigo">Đang học</Badge>
}

function TextRow({
  text: t,
  progress: p,
  now,
  setName,
  canPractice,
  onPractice,
  onOpen
}: {
  text: TextItem
  progress?: TextProgress
  now: number
  setName: string
  canPractice: boolean
  onPractice: () => void
  onOpen: () => void
}): ReactNode {
  return (
    <li className="flex items-center gap-4 px-5 py-3">
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 cursor-pointer text-left">
        <div className="flex items-center gap-2">
          <span className="emoji">{t.kind === 'passage' ? '📖' : '💬'}</span>
          <span className="truncate font-medium">{t.kind === 'passage' ? t.title : t.en}</span>
        </div>
        <div className="mt-0.5 truncate text-sm text-slate-500">
          {t.kind === 'passage' ? `${t.sentences.length} câu · ${countWords(t.en)} từ` : t.vi}
        </div>
      </button>
      <div className="hidden shrink-0 items-center gap-1.5 md:flex">
        <span className="text-xs text-slate-400">{setName}</span>
        {t.cefr && <Badge tone="indigo">{t.cefr}</Badge>}
        {!!t.questions?.length && <Badge>{t.questions.length} câu hỏi</Badge>}
        {p && p.bestAccuracy > 0 && <span className="text-xs text-slate-500 tabular-nums">{p.bestAccuracy}%</span>}
        {progressBadge(p, now)}
      </div>
      <Button size="sm" onClick={onPractice} disabled={!canPractice} title={canPractice ? 'Luyện bài này' : 'Bài này không dùng được cho chế độ đang chọn'}>
        ▶
      </Button>
    </li>
  )
}

function TextDetail({
  text: t,
  progress: p,
  setName,
  onClose,
  onPractice,
  onEdit
}: {
  text: TextItem
  progress?: TextProgress
  setName: string
  onClose: () => void
  onPractice: (m: TextMode) => void
  onEdit: () => void
}): ReactNode {
  const [showVi, setShowVi] = useState(false)
  const [noting, setNoting] = useState(false)
  return (
    <Modal open title={t.title} onClose={onClose} wide>
      <div className="flex flex-wrap items-center gap-2 text-sm text-slate-500">
        <span>{setName}</span>
        {t.cefr && <Badge tone="indigo">{t.cefr}</Badge>}
        <span>
          {t.sentences.length} câu · {countWords(t.en)} từ
        </span>
        {p && p.bestAccuracy > 0 && <span>· Tốt nhất {p.bestAccuracy}%</span>}
        {(t.tags ?? []).map((tag) => (
          <Badge key={tag}>#{tag}</Badge>
        ))}
      </div>
      <div className="mt-4 space-y-2">
        {t.sentences.map((s, i) => (
          <div key={i} className="flex gap-2">
            <button type="button" className="emoji cursor-pointer text-sm opacity-60 hover:opacity-100" onClick={() => speak(s.en)} title="Nghe câu này">
              🔊
            </button>
            <div>
              <div className="text-[15px]">{s.en}</div>
              {showVi && s.vi && <div className="text-sm text-slate-500">{s.vi}</div>}
            </div>
          </div>
        ))}
      </div>
      <RelatedNotes keys={[linkKey('t', t.id)]} />
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => speak(t.en)}>
            🔊 Nghe cả bài
          </Button>
          {t.vi || t.sentences.some((s) => s.vi) ? (
            <Button size="sm" onClick={() => setShowVi(!showVi)}>
              {showVi ? 'Ẩn bản dịch' : 'Hiện bản dịch'}
            </Button>
          ) : null}
          <Button size="sm" onClick={() => setNoting(true)}>
            🗒️ Ghi chú
          </Button>
          {!t.isBuiltIn && (
            <>
              <Button size="sm" onClick={onEdit}>
                ✏️ Sửa
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={async () => {
                  if (!window.confirm(`Xoá bài “${t.title}” và tiến độ của nó?`)) return
                  await deleteUserText(t.id)
                  onClose()
                }}
              >
                🗑️ Xoá
              </Button>
            </>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {TEXT_MODES.filter((m) => textSupports(t, m.mode)).map((m) => (
            <Button key={m.mode} size="sm" variant={m.mode === 'dictation' ? 'primary' : 'secondary'} onClick={() => onPractice(m.mode)}>
              <span className="emoji">{m.icon}</span> {m.title}
            </Button>
          ))}
        </div>
      </div>
      <QuickNoteModal
        open={noting}
        onClose={() => setNoting(false)}
        title={`Ghi chú: ${t.title}`}
        body={`Bài: [[text:${t.id}|${t.title}]]\n\n`}
      />
    </Modal>
  )
}
