import { useMemo, type ReactNode } from 'react'
import { CEFR_LEVELS } from '@/core/packs'
import {
  EMPTY_FILTER,
  POS_GROUP_LABEL,
  facetCounts,
  isFilterActive,
  sourceLabel,
  toggle,
  type CefrKey,
  type PosGroup,
  type StatusKey,
  type WordFilter
} from '@/core/wordFilter'
import type { Word, WordProgress } from '@/types'
import { cx, inputCls } from './ui'

const STATUS: { key: StatusKey; label: string }[] = [
  { key: 'new', label: 'Chưa học' },
  { key: 'learning', label: 'Đang học' },
  { key: 'mastered', label: 'Đã thuộc' },
  { key: 'due', label: 'Cần ôn' }
]
const POS_ORDER: PosGroup[] = ['n', 'v', 'adj', 'adv', 'phr', 'idiom', 'other']
const CEFR_ORDER: CefrKey[] = [...CEFR_LEVELS, '?']

function Chip({
  active,
  count,
  onClick,
  children
}: {
  active: boolean
  count?: number
  onClick: () => void
  children: ReactNode
}): ReactNode {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!active && count === 0}
      className={cx(
        'cursor-pointer rounded-full px-3 py-1 text-sm transition-colors disabled:cursor-default disabled:opacity-40',
        active
          ? 'bg-indigo-600 text-white'
          : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800'
      )}
    >
      {children}
      {count !== undefined && <span className="ml-1 opacity-70">{count}</span>}
    </button>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }): ReactNode {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="w-20 shrink-0 text-xs font-medium text-slate-500 uppercase">{label}</span>
      {children}
    </div>
  )
}

/**
 * Thanh lọc từ nhiều chiều: trạng thái, CEFR, loại từ, nguồn (khi có hơn một nguồn), có định nghĩa, tìm kiếm.
 * Chip hiện số từ sẽ còn lại nếu chọn; chiều chỉ có một giá trị thì ẩn.
 */
export function WordFilterBar({
  words,
  progress,
  now,
  value,
  onChange
}: {
  words: readonly Word[]
  progress: ReadonlyMap<string, WordProgress>
  now: number
  value: WordFilter
  onChange: (f: WordFilter) => void
}): ReactNode {
  const c = useMemo(() => facetCounts(words, progress, value, now), [words, progress, value, now])
  const all = useMemo(() => facetCounts(words, progress, EMPTY_FILTER, now), [words, progress, now])
  const set = (patch: Partial<WordFilter>): void => onChange({ ...value, ...patch })
  const cefrs = CEFR_ORDER.filter((k) => all.cefr.has(k))
  const poses = POS_ORDER.filter((k) => all.pos.has(k))
  const sources = [...all.source.keys()]
  const defCount = words.filter((w) => w.definitionEn?.trim()).length

  return (
    <div className="space-y-2 rounded-2xl bg-slate-50 p-3 dark:bg-slate-900/60" data-role="word-filter">
      <div className="flex flex-wrap items-center gap-2">
        <input
          className={cx(inputCls, 'max-w-xs py-1.5')}
          value={value.q}
          onChange={(e) => set({ q: e.target.value })}
          placeholder="🔍 Tìm từ, nghĩa, định nghĩa…"
        />
        {defCount > 0 && defCount < words.length && (
          <Chip active={value.definitionOnly} onClick={() => set({ definitionOnly: !value.definitionOnly })}>
            📖 Có định nghĩa
          </Chip>
        )}
        {isFilterActive(value) && (
          <button
            type="button"
            onClick={() => onChange(EMPTY_FILTER)}
            className="cursor-pointer text-sm text-indigo-600 hover:underline dark:text-indigo-400"
          >
            ✕ Bỏ lọc
          </button>
        )}
      </div>
      <Row label="Trạng thái">
        <Chip active={!value.status} onClick={() => set({ status: null })}>
          Tất cả
        </Chip>
        {STATUS.map((s) => (
          <Chip
            key={s.key}
            active={value.status === s.key}
            count={c.status[s.key]}
            onClick={() => set({ status: value.status === s.key ? null : s.key })}
          >
            {s.label}
          </Chip>
        ))}
      </Row>
      {cefrs.length > 1 && (
        <Row label="Cấp độ">
          {cefrs.map((k) => (
            <Chip key={k} active={value.cefr.includes(k)} count={c.cefr.get(k) ?? 0} onClick={() => set({ cefr: toggle(value.cefr, k) })}>
              {k === '?' ? 'Chưa rõ' : k}
            </Chip>
          ))}
        </Row>
      )}
      {poses.length > 1 && (
        <Row label="Loại từ">
          {poses.map((k) => (
            <Chip key={k} active={value.pos.includes(k)} count={c.pos.get(k) ?? 0} onClick={() => set({ pos: toggle(value.pos, k) })}>
              {POS_GROUP_LABEL[k]}
            </Chip>
          ))}
        </Row>
      )}
      {sources.length > 1 && (
        <Row label="Nguồn">
          {sources.map((k) => (
            <Chip
              key={k}
              active={value.source.includes(k)}
              count={c.source.get(k) ?? 0}
              onClick={() => set({ source: toggle(value.source, k) })}
            >
              {sourceLabel(k)}
            </Chip>
          ))}
        </Row>
      )}
    </div>
  )
}
