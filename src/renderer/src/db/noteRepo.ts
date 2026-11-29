/** Sổ tay ghi chú (Markdown + liên kết [[...]]). */
import { db } from './schema'
import { noteLinks } from '@/core/notes'
import type { Note } from '@/types'

export interface NoteInput {
  title: string
  body: string
  tags?: string[]
  pinned?: boolean
}

export async function createNote(input: NoteInput, now = Date.now()): Promise<string> {
  const id = crypto.randomUUID()
  await db.notes.add({
    id,
    title: input.title.trim() || 'Ghi chú không tên',
    body: input.body,
    tags: input.tags ?? [],
    links: noteLinks(input.body),
    pinned: !!input.pinned,
    createdAt: now,
    updatedAt: now
  })
  return id
}

export async function updateNote(id: string, patch: Partial<NoteInput>, now = Date.now()): Promise<void> {
  const changes: Partial<Note> = { updatedAt: now }
  if (patch.title !== undefined) changes.title = patch.title
  if (patch.body !== undefined) {
    changes.body = patch.body
    changes.links = noteLinks(patch.body)
  }
  if (patch.tags !== undefined) changes.tags = patch.tags
  if (patch.pinned !== undefined) changes.pinned = patch.pinned
  await db.notes.update(id, changes)
}

/** Ghim / bỏ ghim không đổi thời gian sửa. */
export async function setNotePinned(id: string, pinned: boolean): Promise<void> {
  await db.notes.update(id, { pinned })
}

export async function deleteNote(id: string): Promise<void> {
  await db.notes.delete(id)
}

/** Ghi chú trỏ tới một khoá liên kết (VD "w:deadline"). */
export async function backlinks(key: string): Promise<Note[]> {
  return db.notes.where('links').equals(key).toArray()
}

export const SAMPLE_NOTES_KEY = 'sampleNotes'

/** Cài sổ tay mẫu một lần (người dùng xoá rồi thì không cài lại). */
export async function ensureSampleNotes(samples: readonly NoteInput[], now = Date.now()): Promise<void> {
  const done = await db.meta.get(SAMPLE_NOTES_KEY)
  if (done?.value) return
  await db.transaction('rw', [db.notes, db.meta], async () => {
    let t = now
    for (const s of samples) {
      await db.notes.add({
        id: crypto.randomUUID(),
        title: s.title,
        body: s.body,
        tags: s.tags ?? [],
        links: noteLinks(s.body),
        pinned: false,
        isSample: true,
        createdAt: t,
        updatedAt: t--
      })
    }
    await db.meta.put({ key: SAMPLE_NOTES_KEY, value: true })
  })
}

/** Gộp mọi ghi chú thành một file Markdown để xuất. */
export function notesToMarkdown(notes: readonly Note[]): string {
  return notes
    .map((n) => {
      const tags = n.tags.length ? `\n\n_Tag: ${n.tags.map((t) => `#${t}`).join(' ')}_` : ''
      return `# ${n.title}${tags}\n\n${n.body.trim()}\n`
    })
    .join('\n---\n\n')
}
