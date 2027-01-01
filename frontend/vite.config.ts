import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The app is served under /cars on test.ledgeracuity.com, so every asset URL starts with /cars/.
export default defineConfig({
  base: '/cars/',
  plugins: [react()],
})