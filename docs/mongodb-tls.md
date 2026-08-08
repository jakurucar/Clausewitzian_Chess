# MongoDB TLS Setup — JK Gate

This document is a manual execution gate. Run these commands once before deploying with `DB_TLS=true`.

---

## What this does

Enables TLS encryption on the MongoDB connection so credentials and game data are not transmitted in plaintext. Uses self-signed certs for dev/staging; swap in a real CA cert for production.

---

## Step 1 — Generate self-signed CA + server cert

Run once. Creates `certs/` in the project root (gitignored).

```bash
mkdir -p certs

# Generate CA key + cert
openssl genrsa -out certs/ca.key 4096
openssl req -new -x509 -days 1826 -key certs/ca.key \
  -out certs/ca.crt \
  -subj "/C=US/ST=MA/O=CW Chess Dev/CN=dcchess-ca"

# Generate server key + CSR
openssl genrsa -out certs/mongo.key 4096
openssl req -new -key certs/mongo.key \
  -out certs/mongo.csr \
  -subj "/C=US/ST=MA/O=CW Chess Dev/CN=localhost"

# Sign the server cert with our CA
openssl x509 -req -days 730 \
  -in certs/mongo.csr \
  -CA certs/ca.crt -CAkey certs/ca.key -CAcreateserial \
  -out certs/mongo.crt

# MongoDB driver requires key + cert in a single PEM file
cat certs/mongo.key certs/mongo.crt > certs/mongo.pem

echo "Certs written to certs/"
```

---

## Step 2 — Add certs/ to .gitignore

```bash
echo "certs/" >> .gitignore
```

---

## Step 3 — Update your Docker Compose / docker run for MongoDB

If using `docker run`:

```bash
docker run -d \
  --name mongo7 \
  -p 27017:27017 \
  -v "$(pwd)/certs:/certs:ro" \
  -v mongo7_data:/data/db \
  -e MONGO_INITDB_ROOT_USERNAME=your_user \
  -e MONGO_INITDB_ROOT_PASSWORD=your_pass \
  mongo:7 \
  mongod \
    --tlsMode requireTLS \
    --tlsCertificateKeyFile /certs/mongo.pem \
    --tlsCAFile /certs/ca.crt
```

If using `docker-compose.yml`, add to your mongo service:

```yaml
services:
  mongo:
    image: mongo:7
    ports:
      - '27017:27017'
    volumes:
      - ./certs:/certs:ro
      - mongo_data:/data/db
    environment:
      MONGO_INITDB_ROOT_USERNAME: your_user
      MONGO_INITDB_ROOT_PASSWORD: your_pass
    command: >
      mongod
      --tlsMode requireTLS
      --tlsCertificateKeyFile /certs/mongo.pem
      --tlsCAFile /certs/ca.crt
```

---

## Step 4 — Set env vars in .env

```
DB_TLS=true
DB_TLS_CA=./certs/ca.crt
DB_TLS_CERT=./certs/mongo.pem
DB_TLS_ALLOW_INVALID_CERTS=true   # dev only — remove for production
```

---

## Step 5 — Verify connection

```bash
node -e "require('dotenv').config(); const m = require('./database/mongo'); m.init((err) => { if (err) { console.error('FAIL', err); process.exit(1); } console.log('TLS connection OK'); process.exit(0); });"
```

Expected output:

```
Initializing Mongo connection... please wait...
  TLS enabled for MongoDB connection
  Init took 0s Nms
TLS connection OK
```

---

## Production notes

- Replace self-signed CA with a real CA cert (Let's Encrypt or your org's CA)
- Remove `DB_TLS_ALLOW_INVALID_CERTS=true` from production `.env`
- Rotate certs before expiry (730 days for server cert as generated above)
