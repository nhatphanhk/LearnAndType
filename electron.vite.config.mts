import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/** Băm nội dung các bộ câu & đoạn văn: app so với IndexedDB để khỏi tải lại JSON mỗi lần mở. */
function textsHash(): string {
  const dir = resolve(import.meta.dirname, 'src/renderer/src/data/texts')
  const h = createHash('sha1')
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.json')).sort()) {
    h.update(f).update('\0').update(readFileSync(resolve(dir, f))).update('\0')
  }
  return 'b1-' + h.digest('hex').slice(0, 16)
}

export default defineConfig({
  main: {},
  preload: {},
  renderer: {
    resolve: {
      alias: {
        '@': resolve(import.meta.dirname, 'src/renderer/src')
      }
    },
    define: {
      __TEXTS_HASH__: JSON.stringify(textsHash())
    },
    build: {
      // electron-vite không nén code renderer mặc định: bật để bundle nhỏ và parse nhanh hơn
      minify: true,
      sourcemap: false,
      // wordnet-topics (~1.2 MB) là dữ liệu, chỉ tải khi cần
      chunkSizeWarningLimit: 1400
    },
    plugins: [react(), tailwindcss()]
  }
})
