import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  build: {
    target: ['es2020', 'chrome95', 'safari15', 'firefox102'],
    cssTarget: ['chrome95', 'safari15', 'firefox102'],
  },
})
