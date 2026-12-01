import type { Attempt, TextAttempt } from '@/types'

/** XP của một lượt gõ: Chép +2, Nhớ/Nghe/Điền +10; dùng gợi ý chỉ được một nửa; sai = 0. */
export function attemptXp(a: Pick<Attempt, 'correct' | 'hinted' | 'mode'>): number {
  if (!a.correct) return 0
  const base = a.mode === 'copy' ? 2 : 10
  return a.hinted ? Math.floor(base / 2) : base
}

export function totalXp(attempts: Iterable<Pick<Attempt, 'correct' | 'hinted' | 'mode'>>): number {
  let xp = 0
  for (const a of attempts) xp += attemptXp(a)
  return xp
}

/**
 * XP của một lượt luyện câu / đoạn văn: câu đúng ≥ 90% được +15 (dịch +20); câu hỏi đọc hiểu đúng +10;
 * còn lại được 1/5 theo độ chính xác.
 */
export function textAttemptXp(a: Pick<TextAttempt, 'mode' | 'accuracy' | 'correct'>): number {
  if (a.mode === 'reading') return a.correct ? 10 : 0
  const base = a.mode === 'translate' ? 20 : 15
  return a.correct ? base : Math.floor((base * Math.max(0, a.accuracy)) / 500)
}

export function totalTextXp(attempts: Iterable<Pick<TextAttempt, 'mode' | 'accuracy' | 'correct'>>): number {
  let xp = 0
  for (const a of attempts) xp += textAttemptXp(a)
  return xp
}

/** XP cần để đạt cấp `level` (cấp 1 = 0 XP). */
export function xpForLevel(level: number): number {
  return 50 * Math.max(0, level - 1) ** 2
}

export interface LevelInfo {
  level: number
  /** XP đã có trong cấp hiện tại. */
  current: number
  /** XP của cả cấp hiện tại (từ đầu cấp tới cấp sau). */
  needed: number
}

export function levelInfo(xp: number): LevelInfo {
  const level = Math.floor(Math.sqrt(Math.max(0, xp) / 50)) + 1
  const start = xpForLevel(level)
  return { level, current: xp - start, needed: xpForLevel(level + 1) - start }
}

/** Danh hiệu theo cấp. */
export function levelTitle(level: number): string {
  if (level >= 30) return 'Bậc thầy từ vựng'
  if (level >= 20) return 'Chuyên gia'
  if (level >= 12) return 'Cao thủ'
  if (level >= 7) return 'Thành thạo'
  if (level >= 3) return 'Người học chăm chỉ'
  return 'Người mới'
}

/** Số liệu cộng dồn từ bảng lượt gõ — cập nhật tăng dần, không phải nạp cả bảng vào RAM. */
export interface AttemptAgg {
  /** Số dòng đã cộng và id lớn nhất đã thấy (để chỉ đọc phần mới). */
  count: number
  maxId: number
  xp: number
  choiceCorrect: number
  drillCorrect: number
  bestCorrectRun: number
  /** Chuỗi đúng liên tiếp đang chạy ở cuối. */
  run: number
}

export function emptyAttemptAgg(): AttemptAgg {
  return { count: 0, maxId: 0, xp: 0, choiceCorrect: 0, drillCorrect: 0, bestCorrectRun: 0, run: 0 }
}

/** Cộng một lượt vào `agg` (sửa trực tiếp). Lượt phải đến theo thứ tự thời gian. */
export function addAttemptToAgg(
  agg: AttemptAgg,
  a: Pick<Attempt, 'correct' | 'hinted' | 'mode'> & { id?: number }
): AttemptAgg {
  agg.count++
  if (a.id !== undefined && a.id > agg.maxId) agg.maxId = a.id
  agg.xp += attemptXp(a)
  if (a.correct) {
    if (a.mode === 'choice') agg.choiceCorrect++
    else if (a.mode === 'family' || a.mode === 'synonym' || a.mode === 'collocation') agg.drillCorrect++
  }
  if (a.mode !== 'copy') {
    agg.run = a.correct && !a.hinted ? agg.run + 1 : 0
    if (agg.run > agg.bestCorrectRun) agg.bestCorrectRun = agg.run
  }
  return agg
}

export interface TextAttemptAgg {
  count: number
  maxId: number
  xp: number
  dictationCorrect: number
}

export function emptyTextAttemptAgg(): TextAttemptAgg {
  return { count: 0, maxId: 0, xp: 0, dictationCorrect: 0 }
}

export function addTextAttemptToAgg(
  agg: TextAttemptAgg,
  a: Pick<TextAttempt, 'mode' | 'accuracy' | 'correct'> & { id?: number }
): TextAttemptAgg {
  agg.count++
  if (a.id !== undefined && a.id > agg.maxId) agg.maxId = a.id
  agg.xp += textAttemptXp(a)
  if (a.mode === 'dictation' && a.correct) agg.dictationCorrect++
  return agg
}

/** Chuỗi dài nhất các lượt kiểm tra (không phải Chép) đúng liên tiếp, không dùng gợi ý. */
export function longestCorrectRun(attempts: readonly Pick<Attempt, 'correct' | 'hinted' | 'mode' | 'at'>[]): number {
  const sorted = attempts.filter((a) => a.mode !== 'copy').sort((x, y) => x.at - y.at)
  let best = 0
  let run = 0
  for (const a of sorted) {
    run = a.correct && !a.hinted ? run + 1 : 0
    best = Math.max(best, run)
  }
  return best
}
