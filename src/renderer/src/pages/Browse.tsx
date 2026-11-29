import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { GROUP_MODES, categoryOf, groupWords, type GroupMode, type WordGroup } from '@/core/browse'
import { hasDefinition } from '@/core/definitions'
import { canCloze, pickWordsForKind } from '@/core/queue'
import { isDue } from '@/core/srs'
import { topicProgress } from '@/core/stats'
import { loadWordnetTopics, type WordnetTopics } from '@/core/wordnet'
import { EMPTY_FILTER, applyWordFilter, isFilterActive, sourceLabel, sourceOf, type WordFilter } from '@/core/wordFilter'
import { useNow, useProgressMap, useTopics, useWords } from '@/hooks/useData'
import { speak } from '@/hooks/useSpeech'
import { useSettings } from '@/store/settingsStore'
import { WordFilterBar } from '@/components/WordFilterBar'
import { Badge, Button, Card, EmptyState, PageHeader, ProgressBar, cx } from '@/components/ui'
import { KIND_INFO, posLabel, statusBadge } from '@/labels'
import { launchSession } from '@/launch'
import type { SessionKind, Word, WordProgress } from '@/types'

/** Số từ hiện trong danh sách của một nhóm (nhóm lớn có thể vài trăm từ). */
const LIST_LIMIT = 120

/**
 * Duyệt toàn bộ kho từ theo nhóm nghĩa / CEFR / loại từ — xuyên mọi chủ đề và gói — rồi luyện cả nhóm.
 */
export default function Browse(): ReactNode {
  const words = useWords()
  const progress = useProgressMap()
  const topics = useTopics()
  const now = useNow()
  const [mode, setMode] = useState<GroupMode>('category')
  const [filter, setFilter] = useState<WordFilter>(EMPTY_FILTER)
  const [open, setOpen] = useState<string | null>(null)
  const [wordnet, setWordnet] = useState<WordnetTopics>()

  useEffect(() => {
    let alive = true
    loadWordnetTopics()
      .then((w) => alive && setWordnet(w))
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [])

  // Nhóm nghĩa tính một lần cho cả kho (đổi bộ lọc không phải đoán lại)
  const categoryMap = useMemo(
    () => (mode === 'category' && words ? new Map(words.map((w) => [w.id, categoryOf(w, wordnet)])) : null),
    [mode, words, wordnet]
  )
  const filtered = useMemo(
    () => (words && progress ? applyWordFilter(words, progress, filter, now) : []),
    [words, progress, filter, now]
  )
  const groups = useMemo(
    () => groupWords(filtered, mode, wordnet, categoryMap ? (w) => categoryMap.get(w.id) ?? 'other' : undefined),
    [filtered, mode, wordnet, categoryMap]
  )
  const topicName = useMemo(() => new Map((topics ?? []).map((t) => [t.id, t.name])), [topics])

  if (!words || !progress) return null
  const current = groups.find((g) => g.id === open) ?? null

  return (
    <div>
      <PageHeader
        title="Duyệt theo nhóm"
        subtitle="Xem toàn bộ từ vựng (chủ đề có sẵn, gói luyện thi, từ của bạn) gom theo nhóm nghĩa, cấp độ hoặc loại từ — rồi luyện cả nhóm."
      />

      <div className="mb-3 flex flex-wrap gap-2">
        {GROUP_MODES.map((m) => (
          <button
            key={m.mode}
            type="button"
            title={m.hint}
            onClick={() => {
              setMode(m.mode)
              setOpen(null)
            }}
            className={cx(
              'cursor-pointer rounded-xl px-4 py-2 text-sm font-medium transition-colors',
              mode === m.mode
                ? 'bg-indigo-600 text-white'
                : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800'
            )}
          >
            {m.label}
          </button>
        ))}
      </div>
      <div className="mb-5">
        <WordFilterBar words={words} progress={progress} now={now} value={filter} onChange={setFilter} />
        {isFilterActive(filter) && (
          <p className="mt-2 text-sm text-slate-500">
            Đang lọc: {filtered.length}/{words.length} từ.
          </p>
        )}
      </div>

      {groups.length === 0 ? (
        <Card>
          <EmptyState icon="🔍" title="Không có từ nào khớp bộ lọc" />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {groups.map((g) => (
            <GroupCard key={g.id} group={g} progress={progress} now={now} active={g.id === open} onClick={() => setOpen(g.id === open ? null : g.id)} />
          ))}
        </div>
      )}

      {current && (
        <GroupPanel
          group={current}
          progress={progress}
          now={now}
          pool={words}
          topicName={topicName}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  )
}

function GroupCard({
  group,
  progress,
  now,
  active,
  onClick
}: {
  group: WordGroup
  progress: ReadonlyMap<string, WordProgress>
  now: number
  active: boolean
  onClick: () => void
}): ReactNode {
  const tp = topicProgress(
    group.words.map((w) => w.id),
    progress,
    now
  )
  return (
    <button
      type="button"
      onClick={onClick}
      data-role="browse-group"
      className={cx(
        'cursor-pointer rounded-2xl bg-white p-4 text-left ring-1 transition-all hover:-translate-y-0.5 hover:shadow-md dark:bg-slate-900',
        active ? 'ring-2 ring-indigo-500' : 'ring-slate-200 hover:ring-indigo-300 dark:ring-slate-800'
      )}
    >
      <div className="flex items-center gap-3">
        <span className="emoji text-3xl">{group.emoji}</span>
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{group.name}</div>
          <div className="text-sm text-slate-500">
            {tp.total} từ{tp.due > 0 && <span className="text-amber-600"> · {tp.due} cần ôn</span>}
          </div>
        </div>
      </div>
      <ProgressBar className="mt-3" total={tp.total} learned={tp.learned} mastered={tp.mastered} />
    </button>
  )
}

function GroupPanel({
  group,
  progress,
  now,
  pool,
  topicName,
  onClose
}: {
  group: WordGroup
  progress: ReadonlyMap<string, WordProgress>
  now: number
  pool: Word[]
  topicName: ReadonlyMap<string, string>
  onClose: () => void
}): ReactNode {
  const navigate = useNavigate()
  const lessonSize = useSettings((s) => s.lessonSize)
  const words = group.words
  const due = words.filter((w) => isDue(progress.get(w.id), now)).length
  const defCount = words.filter(hasDefinition).length
  const clozeCount = words.filter(canCloze).length

  const start = (kind: SessionKind): void => {
    const picked = pickWordsForKind(kind, words, progress, lessonSize, now)
    void launchSession(navigate, kind, null, picked, { pool })
  }
  const actions: { kind: SessionKind; disabled?: boolean; note?: string }[] = [
    { kind: 'lesson' },
    { kind: 'recall' },
    { kind: 'listen' },
    { kind: 'cloze', disabled: clozeCount === 0 },
    { kind: 'choice', disabled: words.length < 2 },
    { kind: 'definition', disabled: defCount === 0, note: `${defCount}` },
    { kind: 'review', disabled: due === 0, note: `${due}` }
  ]

  return (
    <div className="mt-6" data-role="browse-panel">
    <Card className="p-0">
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
        <span className="emoji text-3xl">{group.emoji}</span>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold">
            {group.name} <span className="text-sm font-normal text-slate-500">· {words.length} từ</span>
          </h2>
          {group.description && <div className="text-sm text-slate-500">{group.description}</div>}
        </div>
        <Button variant="ghost" size="sm" onClick={onClose}>
          ✕ Đóng
        </Button>
      </div>
      <div className="flex flex-wrap gap-2 border-b border-slate-200 px-5 py-3 dark:border-slate-800">
        {actions.map((a) => {
          const info = KIND_INFO[a.kind]
          return (
            <Button key={a.kind} size="sm" variant={a.kind === 'lesson' ? 'primary' : 'secondary'} disabled={a.disabled} onClick={() => start(a.kind)} title={info.desc}>
              <span className="emoji">{info.icon}</span> {info.title}
              {a.note !== undefined && <span className="opacity-70"> ({a.note})</span>}
            </Button>
          )
        })}
      </div>
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {words.slice(0, LIST_LIMIT).map((w) => {
          const b = statusBadge(progress.get(w.id))
          return (
            <li key={w.id} className="flex items-center gap-4 px-5 py-2.5">
              <div className="w-56 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="truncate font-semibold">{w.word}</span>
                  {w.cefr && <Badge tone="indigo">{w.cefr}</Badge>}
                </div>
                <div className="truncate text-xs text-slate-500">
                  {w.ipa} {w.partOfSpeech && <i>· {posLabel(w.partOfSpeech)}</i>}
                </div>
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate">{w.meaningVi}</div>
                {w.definitionEn && (
                  <div className="truncate text-sm text-slate-500 italic" title={w.definitionEn}>
                    {w.definitionEn}
                  </div>
                )}
              </div>
              <div className="hidden w-40 truncate text-right text-xs text-slate-500 md:block" title={topicName.get(w.topicId)}>
                {sourceLabel(sourceOf(w))} · {topicName.get(w.topicId) ?? ''}
              </div>
              <Badge tone={b.tone}>{b.text}</Badge>
              <button
                type="button"
                onClick={() => speak(w.word)}
                className="emoji cursor-pointer rounded-full p-1.5 text-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                title="Nghe phát âm"
              >
                🔊
              </button>
            </li>
          )
        })}
        {words.length > LIST_LIMIT && (
          <li className="px-5 py-3 text-center text-sm text-slate-500">
            … và {words.length - LIST_LIMIT} từ khác. Dùng bộ lọc phía trên để thu hẹp, hoặc bấm luyện để học cả nhóm.
          </li>
        )}
      </ul>
    </Card>
    </div>
  )
}
