#!/usr/bin/env node
/**
 * dist/ 를 고정 포트로 서빙하는 아주 작은 정적 서버 (의존성 없음).
 * - index.html, sw.js, 매니페스트, 문제 데이터는 no-cache (새 묶음이 바로 반영되게)
 * - 해시가 붙은 assets/* 는 1년 캐시
 * 사용: node tools/static-server.mjs [포트=4874] [폴더=dist] [호스트=0.0.0.0]
 */
import { createServer } from 'node:http'
import { createReadStream, statSync } from 'node:fs'
import { extname, join, normalize, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const PORT = Number(process.argv[2] ?? process.env.PORT ?? 4874)
const ROOT = resolve(process.argv[3] ?? join(here, '..', 'dist'))
const HOST = process.argv[4] ?? process.env.HOST ?? '0.0.0.0'

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
}

function cacheHeader(urlPath) {
  if (urlPath.startsWith('/assets/')) return 'public, max-age=31536000, immutable'
  return 'no-cache'
}

const server = createServer((req, res) => {
  let urlPath
  try {
    urlPath = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname)
  } catch {
    res.writeHead(400).end('bad request')
    return
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end()
    return
  }
  if (urlPath === '/' || urlPath.endsWith('/')) urlPath += 'index.html'
  const file = normalize(join(ROOT, urlPath))
  // 폴더 밖으로 나가는 경로(../) 막기
  if (file !== ROOT && !file.startsWith(ROOT + sep)) {
    res.writeHead(403).end('forbidden')
    return
  }
  let st
  try {
    st = statSync(file)
    if (!st.isFile()) throw new Error('not file')
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('not found')
    return
  }
  res.writeHead(200, {
    'Content-Type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
    'Content-Length': st.size,
    'Cache-Control': cacheHeader(urlPath),
    'Last-Modified': st.mtime.toUTCString(),
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  })
  if (req.method === 'HEAD') return res.end()
  createReadStream(file).pipe(res)
})

server.listen(PORT, HOST, () => {
  console.log(`ipe-quiz: http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}  (폴더 ${ROOT})`)
})
