/**
 * Bộ câu & đoạn văn soạn sẵn (nội dung tự soạn, có commit): mọi file `*.json` trong thư mục này.
 * Định dạng: xem `core/texts.ts`. App tự đồng bộ vào IndexedDB khi nội dung đổi.
 */
import { isTextSetFile, type TextSetFile, type TextSetInfo } from '@/core/texts'

const modules = import.meta.glob<{ default: unknown }>('./*.json')

export async function loadTextSets(): Promise<TextSetFile[]> {
  const loaded = await Promise.all(Object.values(modules).map((load) => load().then((m) => m.default)))
  return loaded.filter(isTextSetFile).sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.id.localeCompare(b.id))
}

export async function textSetInfos(): Promise<TextSetInfo[]> {
  return (await loadTextSets()).map((s) => ({ id: s.id, name: s.name, emoji: s.emoji ?? '📄', description: s.description }))
}
