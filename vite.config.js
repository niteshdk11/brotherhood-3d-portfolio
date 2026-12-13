import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFile, writeFile, rename } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'

function greetingSettings(server) {
  const file = resolve(server.config.root, 'public/greeting.json')
  server.middlewares.use('/greeting.json', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Type', 'application/json')
    try {
      if (req.method === 'GET') return res.end(await readFile(file))
      const host = req.headers.host
      if (req.method !== 'POST' || !['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
          || !/^(localhost|127\.0\.0\.1):\d+$/.test(host) || req.headers.origin !== 'http://' + host
          || req.headers['content-type'] !== 'application/json') {
        res.writeHead(403).end()
        return
      }
      let body = ''
      for await (const chunk of req) {
        body += chunk
        if (body.length > 2048) return res.writeHead(413).end()
      }
      const input = JSON.parse(body)
      const settings = {}
      for (const name of ['Nitesh','Rakesh']) {
        const {walk,wave,waveSpeed} = input[name] || {}
        if (!['Walking','Walking Turn 180','Strut Walking'].includes(walk)
            || !['Original wave','Waving','Waving (1)','Waving (2)','Waving Gesture'].includes(wave)
            || !Number.isFinite(waveSpeed) || waveSpeed < .5 || waveSpeed > 1.5) {
          return res.writeHead(400).end()
        }
        settings[name] = {walk,wave,waveSpeed}
      }
      const tmp = file + '.' + randomUUID() + '.tmp'
      const json = JSON.stringify(settings, null, 2) + '\n'
      await writeFile(tmp, json)
      await rename(tmp, file)
      res.end(json)
    } catch (err) {
      res.writeHead(err instanceof SyntaxError ? 400 : 500).end()
    }
  })
}

export default defineConfig({
  plugins: [react(), {name:'local-greeting-settings', configureServer:greetingSettings, configurePreviewServer:greetingSettings}],
})
