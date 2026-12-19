import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  plugins: [react()],
  // GitHub Pages では https://<ユーザー名>.github.io/mahjong-log/ に置くので、本番だけ base を合わせる
  base: command === 'build' ? '/mahjong-log/' : '/',
}))
