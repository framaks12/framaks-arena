# Deploying Framaks Arena to `https://arena.framaks.online`

This project is pre-configured to run in production on **`https://arena.framaks.online`**.

---

## 1. DNS Configuration (`framaks.online`)
In your domain registrar / DNS panel for `framaks.online`, add one of the following records:

- **For a VPS / Docker server**:
  - Type: `A`
  - Host / Name: `arena`
  - Value: `<YOUR_SERVER_PUBLIC_IPV4>`
  - TTL: `Auto` or `300`
- **For Vercel**:
  - Type: `CNAME`
  - Host / Name: `arena`
  - Value: `cname.vercel-dns.com`

---

## 2. Environment Variables (`.env`)
Copy `.env.example` to `.env` and fill in your real production values:

```bash
cp .env.example .env
```

Required production keys:
```env
NODE_ENV="production"
NEXT_PUBLIC_APP_URL="https://arena.framaks.online"
SESSION_SECRET="<generate with: openssl rand -hex 32>"
DATABASE_PATH="./data/framaks-arena.db"

# Safaricom Daraja M-Pesa (server-side only)
MPESA_MODE="production"
MPESA_CONSUMER_KEY="<your-daraja-consumer-key>"
MPESA_CONSUMER_SECRET="<your-daraja-consumer-secret>"
MPESA_PASSKEY="<your-daraja-passkey>"
MPESA_SHORTCODE="<your-paybill-or-till>"
MPESA_TRANSACTION_TYPE="CustomerPayBillOnline"
MPESA_CALLBACK_URL="https://arena.framaks.online/api/mpesa/callback"
```

> **Note:** Until your live Safaricom Daraja credentials are approved, keep `MPESA_MODE="sandbox"` so members can test the built-in interactive simulator cleanly.

---

## 3. Recommended Deployment Option A — VPS with Docker + Nginx + HTTPS
Ideal because local SQLite (`./data/framaks-arena.db`) persists directly on disk with zero extra database fees!

```bash
# 1. Start the app container on 127.0.0.1:3000 with persistent ./data volume
docker compose up -d --build

# 2. Verify the health endpoint
curl http://127.0.0.1:3000/api/health

# 3. Install Nginx reverse proxy & free Let's Encrypt SSL certificate
sudo cp deploy/nginx-arena.framaks.online.conf /etc/nginx/sites-available/arena.framaks.online
sudo ln -s /etc/nginx/sites-available/arena.framaks.online /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d arena.framaks.online
```

---

## 4. Deployment Option B — VPS with Node.js 22 + PM2 + Nginx
```bash
npm ci
npm run build
pm2 start deploy/ecosystem.config.cjs
pm2 save && pm2 startup
```
Then apply the same Nginx + Certbot commands from Option A.

---

## 5. Post-Launch Verification Checklist
1. Visit `https://arena.framaks.online/api/health` → expect `{ "ok": true, "domain": "https://arena.framaks.online", "tables": 3 }`.
2. Visit `https://arena.framaks.online/robots.txt` and `https://arena.framaks.online/sitemap.xml`.
3. Sign in to `https://arena.framaks.online/admin` (`admin@framaks.online` / `Admin@2026!`) and **change the default admin/staff passwords immediately** before public launch.
4. Register `https://arena.framaks.online/api/mpesa/callback` in the Safaricom Daraja portal and test a live STK Push transaction.
5. Schedule nightly backups of `./data/framaks-arena.db` (e.g. `sqlite3 /var/www/framaks-arena/data/framaks-arena.db ".backup '/backups/framaks-$(date +%F).db'"`).
