import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  define: {
    __APK_BUILD__: readFileSync(new URL('./public/assets/apk-manifest.json', import.meta.url), 'utf8'),
  },
  plugins: [react(), tailwindcss()],
})
