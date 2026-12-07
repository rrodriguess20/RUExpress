import { readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'

// Multi-page: sem isto o `vite build` so empacota o index.html e as outras telas
// (cozinha, painel, dashboard, ...) ficam de fora do build de producao.
const raiz = import.meta.dirname
const paginas = Object.fromEntries(
  readdirSync(raiz)
    .filter((arquivo) => arquivo.endsWith('.html'))
    .map((arquivo) => [arquivo.replace(/\.html$/, ''), resolve(raiz, arquivo)])
)

export default defineConfig({
  build: {
    rollupOptions: { input: paginas }
  }
})
