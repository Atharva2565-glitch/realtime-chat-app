# Deploying Realtime Chat live (free: MongoDB Atlas + Render)

One **Render web service** runs everything: the Express API, the
Socket.io realtime server, and the built React frontend — all on one
URL, so there is no CORS/API-URL configuration to get wrong.

You need two free accounts (about 5 minutes):

1. [MongoDB Atlas](https://www.mongodb.com/atlas) — message history storage
2. [Render](https://render.com) — the server (sign up with GitHub)

## Step 1 — MongoDB Atlas (database)

1. Create an account → **Create Project** → **Create Cluster** → free **M0** tier → **Create Cluster**.
2. **Database Access** → **Add New Database User** → username + password (save it).
3. **Network Access** → **Add IP Address** → **Allow Access from Anywhere** (`0.0.0.0/0`) — Render IPs change, so the free tier needs this.
4. **Database** → **Connect** → **Drivers** → copy the string:
   `mongodb+srv://<username>:<password>@<cluster>.mongodb.net/<dbname>?retryWrites=true&w=majority`
   (replace username/password/dbname, e.g. `realtime_chat`).

## Step 2 — Render (server)

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/Atharva2565-glitch/realtime-chat-app)

1. Open the button above (or Render → **New +** → **Blueprint** → select this repo) and click **Apply**.
2. Paste your Atlas string as **`MONGO_URI`** when prompted.
3. Wait for the build (≈2–4 min): frontend builds, then backend installs (`--omit=dev`).
4. Open the service URL (e.g. `https://atharva-realtime-chat.onrender.com`):
   - `/` → pick a display name and chat
   - `/health` → `{"status":"ok","db":"connected",...}`

Open it in two browsers (or phone + laptop), join `#general` with
different names, and watch messages, typing indicators and the online
list update live. Messages persist in MongoDB across restarts.

## Notes & troubleshooting

- **Free tier sleeps** after ~15 min idle; the first visit (and first socket connection) takes ~50s to wake the service.
- **“db: disconnected” on `/health`** → re-check `MONGO_URI` in Render → Environment (password URL-encoding and the Network Access rule are the usual culprits). Chat still relays live while disconnected, but history won't persist.
- **Socket keeps reconnecting / “CONNECTING…” forever** → usually the service is still waking from sleep — wait ~1 minute and refresh; check `/health` returns ok.
- **Changing env vars:** Render → service → Environment → edit → **Manual Deploy → Deploy latest commit** (or push).
- **Local dev unchanged:** backend `:5000` (REST + Socket.io) with the Vite frontend on `:5173`.
