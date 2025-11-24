import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'fs'
import path from 'path'

// Check if mkcert certificates exist
const certPath = path.resolve(__dirname, 'localhost+3.pem')
const keyPath = path.resolve(__dirname, 'localhost+3-key.pem')
const hasCert = fs.existsSync(certPath) && fs.existsSync(keyPath)

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0', // Allow access from network
    port: 5173,
    // Enable HTTPS if certificates exist, otherwise use HTTP
    // To set up HTTPS: install mkcert and run: mkcert localhost 127.0.0.1 ::1 YOUR_LOCAL_IP
    https: hasCert ? {
      key: fs.readFileSync(keyPath),
      cert: fs.readFileSync(certPath),
    } : false,
  },
})
