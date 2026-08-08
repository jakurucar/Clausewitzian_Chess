# Deployment Notes

Running checklist for Sessions 17–19. Add to this file as deployment requirements surface.

---

## Reverse Proxy — nginx (required before going public)

Use nginx (or Caddy) as the public-facing reverse proxy. The Node server stays on localhost and is never directly exposed.

**Why nginx:**

- Terminates TLS (HTTPS/WSS) — Node handles plain HTTP/WS behind it
- WebSocket upgrade: Socket.io works without code changes once TLS terminates at nginx
- Static file caching (optional — Vite build output in `dist/`)
- Rate limiting at network layer (supplement to in-app `isRateLimited`)

**Minimum nginx config sketch:**

```nginx
server {
    listen 443 ssl;
    server_name your-domain.com;

    ssl_certificate     /etc/letsencrypt/live/your-domain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/your-domain.com/privkey.pem;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}

server {
    listen 80;
    server_name your-domain.com;
    return 301 https://$host$request_uri;
}
```

Use Let's Encrypt (Certbot) for the TLS cert. Free, auto-renewing.

**Socket.io note:** `socket.handshake.address` will be `127.0.0.1` for all connections once nginx is in front. Rate limiting state is per-socket; `getClientIp` reads the leftmost `X-Forwarded-For` entry (correct for single-proxy setup) when `TRUST_PROXY=true`. Persistent IP-based rate limiting deferred to Session 17 (requires Redis or similar).

---

## MongoDB — bind to localhost only

MongoDB must NOT listen on a public interface. Verify:

```bash
# mongod.conf (or Docker run flags)
net:
  bindIp: 127.0.0.1   # localhost only — never 0.0.0.0
  port: 27017
```

If deploying with Docker, do NOT publish port 27017 to the host with `-p 27017:27017`. The Node server and MongoDB container communicate over the internal Docker network only.

**Auth is now required:** `database/mongo.js` refuses to start if `DB_USER`/`DB_PASS` are unset. Ensure `.env` has strong credentials before deployment — not the defaults from `.env.example`.

**MongoDB TLS (app ↔ DB):** Optional for localhost-only deployments where the connection never leaves the machine. Required if Node and MongoDB run on separate hosts. See `docs/mongodb-tls.md`.

---

## Environment variables to set before go-live

| Variable      | Required    | Notes                                      |
| ------------- | ----------- | ------------------------------------------ |
| `DB_USER`     | Yes         | Mongo user — not the default               |
| `DB_PASS`     | Yes         | Strong password                            |
| `DB_HOST`     | No          | Defaults to `localhost`                    |
| `DB_NAME`     | No          | Defaults to `dcchess`                      |
| `CORS_ORIGIN` | Yes         | Exact production frontend URL              |
| `NODE_ENV`    | Yes         | Set to `production`                        |
| `PORT`        | No          | Defaults to `3000`                         |
| `DB_TLS`      | Recommended | `true` if Node and Mongo on separate hosts |

---

## Deferred from Session 14

| Item                              | Notes                                                                                            |
| --------------------------------- | ------------------------------------------------------------------------------------------------ |
| Persistent rate limiting          | Per-socket limiter resets on reconnect. Redis or similar needed for IP-based persistence.        |
| `sendscores` FEN validation       | Type + length only — structural validation weaker than `isValidFenString`. Punted to Session 15. |
| `inviterescinded` ownership check | Any valid username can be removed from quickMatchQueue. Session 15.                              |
