// Vite dev / preview 中间件：把 /api/* 交给同一套 LLM 网关，key 留在服务端。
import { handleApi } from './llm-gateway.mjs'

export function apiMiddleware() {
  return async (req, res, next) => {
    const pathname = (req.url || '').split('?')[0]
    if (!pathname.startsWith('/api/')) {
      next?.()
      return
    }
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    const rawBody = Buffer.concat(chunks).toString('utf8')
    try {
      const { status, body } = await handleApi(pathname, req.method || 'GET', rawBody)
      res.statusCode = status
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.setHeader('Cache-Control', 'no-store')
      res.end(JSON.stringify(body))
    } catch {
      res.statusCode = 500
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.end(JSON.stringify({ ok: false, error: 'internal_error' }))
    }
  }
}
