# Deploy Blanket Run to AWS EC2 (Ubuntu + Nginx + PM2 / Docker)

This repository runs as a single Node.js 22 server (`server.js`) that serves:
- Built Vite React SPA from `dist/`
- Authenticated certificate APIs at `/api/v1/certificates` and `/api/certificates`
- Health endpoint at `/api/health` (`{"ok":true}`)

Firebase Auth and Firestore are configured via `firebase-applet-config.json` (which must remain present in the app directory at runtime). Certificate PDFs are generated in memory with `pdfkit` — no local database or persistent disk is required.

---

## 1. Launch an Ubuntu EC2 instance

1. Go to **AWS Console → EC2 → Launch instance**.
2. **AMI:** Ubuntu Server 24.04 LTS (or 22.04 LTS).
3. **Instance type:** `t3.micro` or `t2.micro` (Free Tier eligible).
4. **Key pair:** Create/select a `.pem` key pair so you can SSH in.
5. **Security Group inbound rules:**
   - **SSH (22):** Your IP
   - **HTTP (80):** `0.0.0.0/0`
   - **HTTPS (443):** `0.0.0.0/0`
   *(Do NOT expose port `3000` publicly — Nginx handles external traffic.)*
6. **Storage:** 20 GB gp3 recommended (default 8 GB can be tight during `npm install` + Docker builds).
7. Launch the instance and note its **Public IPv4 address**.

> **Tip:** Point a domain name's DNS `A` record to your EC2 Public IP (or Elastic IP) before enabling HTTPS with Certbot. Google Sign-In works best over HTTPS on a real domain.

---

## 2. SSH in and clone the repository

```bash
ssh -i /path/to/your-key.pem ubuntu@YOUR_EC2_PUBLIC_IP

git clone https://github.com/neo-kunalpatil/Donate_cloths.git blanket-run
cd blanket-run
```

---

## 3. Deploy with PM2 + Nginx (Recommended for Free Tier)

### A. One-time server setup

Pass your domain name (or your EC2 Public IP if you don't have a domain yet):

```bash
bash deploy/ec2/setup.sh yourdomain.com
```

*(If using an IP address, e.g. `bash deploy/ec2/setup.sh 13.232.10.20`.)*

### B. Configure `.env`

Edit `.env` if you want to customize the organization name printed on donor certificates:

```bash
nano .env
```

Relevant variables:
- `ORG_NAME` — issuing NGO name printed on certificates (default: `"Blanket Run Foundation"`)
- `VITE_API_BASE_URL` — leave empty (`""`) for same-origin requests behind Nginx
- `PORT` — defaults to `3000` (must match `deploy/nginx/blanket-run.conf`)
- Optional overrides for `firebase-applet-config.json`: `FIREBASE_PROJECT_ID`, `FIREBASE_API_KEY`, `FIRESTORE_DATABASE_ID`

### C. Build & start the app

```bash
bash deploy/ec2/deploy.sh
```

This installs dependencies, runs `npm run build`, starts/reloads the app via [ecosystem.config.cjs](ecosystem.config.cjs), and verifies `http://127.0.0.1:3000/api/health`.

### D. Enable PM2 auto-start on reboot

```bash
pm2 startup
```

Run the exact `sudo env ...` command PM2 prints, then save:

```bash
pm2 save
```

---

## 4. Enable HTTPS (recommended — required for Google Sign-In on a domain)

Once your domain's `A` record points to the EC2 IP:

```bash
sudo apt-get install -y certbot python3-certbot-nginx
sudo certbot --nginx -d yourdomain.com -d www.yourdomain.com
```

Certbot automatically configures TLS in Nginx and sets up auto-renewal.

---

## 5. CRITICAL: Authorize your domain in Firebase

For **Google Sign-In** and Firebase Auth to work on AWS:

1. Open **Firebase Console** → select project `gen-lang-client-0283079175` (from `firebase-applet-config.json`).
2. Go to **Authentication → Settings → Authorized domains**.
3. Click **Add domain** and add your domain (e.g. `yourdomain.com`) or EC2 public hostname/IP.

Without this step, sign-in will fail with `auth/unauthorized-domain`.

---

## 6. Alternative: Deploy with Docker (instead of PM2)

If you prefer running the server inside a container on the same EC2 instance:

```bash
# Install Docker
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker ubuntu
# Log out and back in, then from the repo directory:

docker build -t blanket-run .
docker run -d \
  --name blanket-run \
  --restart unless-stopped \
  -p 127.0.0.1:3000:3000 \
  --env-file .env \
  -e NODE_ENV=production \
  blanket-run
```

Then keep using the same Nginx config (`deploy/nginx/blanket-run.conf`) to proxy ports `80`/`443` → `127.0.0.1:3000`.

Check container health:

```bash
docker ps
docker logs -f blanket-run
curl http://127.0.0.1:3000/api/health
```

---

## 7. Updating after future code changes

**PM2:**
```bash
cd ~/blanket-run
git pull
bash deploy/ec2/deploy.sh
```

**Docker:**
```bash
cd ~/blanket-run
git pull
docker build -t blanket-run .
docker rm -f blanket-run
docker run -d --name blanket-run --restart unless-stopped -p 127.0.0.1:3000:3000 --env-file .env -e NODE_ENV=production blanket-run
```

---

## 8. Quick troubleshooting

- **Health check:** `curl -i http://127.0.0.1:3000/api/health` and `curl -i http://YOUR_DOMAIN_OR_IP/api/health`
- **App logs (PM2):** `pm2 status` and `pm2 logs blanket-run`
- **Nginx logs:** `sudo nginx -t`, `sudo tail -f /var/log/nginx/error.log`
- **Out of memory during `npm run build` on `t2.micro` (1 GB RAM):** add a 2 GB swap file:
  ```bash
  sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile
  sudo mkswap /swapfile && sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
  ```
- **Firebase unauthorized domain error:** verify step 5 above.
