const { createServer: createHttpServer } = require('node:http');
const { WebSocketServer, WebSocket } = require('ws');

function isLoopbackAddress(address) {
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1';
}

function isLoopbackOrigin(origin) {
  try {
    const url = new URL(origin);
    return ['http:', 'https:'].includes(url.protocol) &&
      ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) &&
      url.origin === origin;
  } catch {
    return false;
  }
}

function createTransport({
  port, host, production = process.env.NODE_ENV === 'production',
  allowedOrigins = process.env.ALLOWED_ORIGINS || '',
  maxClients = 750, heartbeatMs = 30_000
}) {
  const origins = new Set((Array.isArray(allowedOrigins) ? allowedOrigins : allowedOrigins.split(','))
    .map(origin => origin.trim()).filter(Boolean));
  if (production && origins.size === 0) {
    throw new Error('Production requires ALLOWED_ORIGINS (comma-separated browser origins)');
  }
  for (const origin of origins) {
    const parsed = new URL(origin);
    if (!['https:', 'http:'].includes(parsed.protocol) || parsed.origin !== origin) {
      throw new Error('ALLOWED_ORIGINS must contain exact HTTP(S) origins without a path');
    }
  }

  const http = createHttpServer((req, res) => {
    const health = req.url === '/health' && (req.method === 'GET' || req.method === 'HEAD');
    const body = JSON.stringify({ ok: health });
    res.writeHead(health ? 200 : 404, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Length': Buffer.byteLength(body)
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  });
  const wss = new WebSocketServer({
    server: http,
    path: '/',
    maxPayload: 64 * 1024,
    verifyClient(info, done) {
      const { origin, req } = info;
      // Do not use forwarded IP, host or origin headers. Render's ingress is a proxy.
      const allowed = typeof origin === 'string'
        ? origins.has(origin) || (!production && isLoopbackOrigin(origin))
        : !production && origin === undefined && isLoopbackAddress(req.socket.remoteAddress);
      if (!allowed) return done(false, 403, 'Origin not allowed');
      if (wss.clients.size >= maxClients) return done(false, 503, 'Server busy');
      return done(true);
    }
  });

  // Release disappeared clients even when a network interruption prevents a proper close.
  const alive = new WeakSet();
  wss.on('connection', ws => {
    alive.add(ws);
    ws.on('pong', () => alive.add(ws));
  });
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (ws.readyState !== WebSocket.OPEN) continue;
      if (!alive.has(ws)) ws.terminate();
      else {
        alive.delete(ws);
        ws.ping();
      }
    }
  }, heartbeatMs);
  heartbeat.unref();
  wss.once('close', () => {
    clearInterval(heartbeat);
    http.close();
    http.closeIdleConnections?.();
  });
  http.listen(port, host);
  return wss;
}

function requestWindow(limit, windowMs) {
  let count = 0;
  let resetAt = 0;
  return () => {
    const now = Date.now();
    if (now >= resetAt) {
      resetAt = now + windowMs;
      count = 0;
    }
    if (count >= limit) return false;
    count++;
    return true;
  };
}

module.exports = { createTransport, requestWindow };
