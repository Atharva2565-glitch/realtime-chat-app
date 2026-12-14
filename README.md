# Realtime Chat App

A full-stack realtime chat (React + Express + Socket.io + MongoDB): pick a display name, join a room, and chat with live typing indicators, online-user lists and persistent message history. One server hosts the API, the Socket.io layer and the built frontend.

![Chat UI: #general room with messages from two users, rooms sidebar with message counts, online list](docs/screenshot.png)

**Live demo:** https://realtime-chat-app-td7i.onrender.com/

## Features

- **Realtime messaging** — Socket.io rooms with instant delivery, per-room history (last 50 messages loaded on join, stored in MongoDB)
- **Live presence** — online-user list per room with colored avatars, connection status pill, join/leave broadcasts
- **Typing indicators** — "Priya is typing…" appears in real time (and clears on send/idle)
- **Rooms** — `general`, `random`, `dev-talk` built in, plus create-your-own rooms (validated names) from the sidebar; room list shows message counts
- **Guest identity** — a display name (validated, remembered in the browser); no account needed to demo
- **Server safeguards** — username/room/message validation on every socket event, 500-char message cap, basic per-socket flood guard (10 msg/sec), custom rooms persisted on first join
- **Production shape** — `/health` with DB status, env-based CORS for REST + Socket.io, guarded Mongo connection, SPA fallback on the same origin

## How the realtime flow works

```
Client A ──sendMessage──▶ Socket.io ──▶ MongoDB (Message.create)
                                      └─▶ io.to(room).emit("message") ──▶ everyone in the room
Client B ──typing───────▶ Socket.io ──▶ socket.to(room).emit("typing") ──▶ everyone EXCEPT sender
joinRoom ───────────────▶ leave old room, join new, emit roomHistory + onlineUsers
```

## API

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/rooms` | Rooms with message counts (built-in + custom) |
| `POST` | `/api/rooms` | Create/fetch `{ name, createdBy }` → `201` |
| `GET` | `/api/rooms/:room/messages?limit=50` | Recent history, oldest first |
| `GET` | `/health` | `{ status, db, uptimeSeconds }` |

Socket events: `joinRoom`, `sendMessage`, `typing` → `roomHistory`, `message`, `onlineUsers`, `typing`, `systemError`.

## Run locally

**Prerequisites:** Node.js 18+ and MongoDB (local) or an Atlas string.

```bash
# Backend (terminal 1)
cd backend
cp .env.example .env   # set MONGO_URI
npm install
npm start              # http://localhost:5000 (+ socket.io on the same port)

# Frontend (terminal 2)
cd frontend
cp .env.example .env   # VITE_API_URL=http://localhost:5000
npm install
npm run dev            # http://localhost:5173
```

Open the frontend in two browsers (or a normal + incognito window), pick different display names, and chat between them.

## Deployment (Render + MongoDB Atlas, free)

One-click Blueprint — a single web service runs Express, Socket.io and the built frontend:

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/Atharva2565-glitch/realtime-chat-app)

Full step-by-step: **[DEPLOY.md](DEPLOY.md)**.

## Project structure

```
backend/
  models/Room.js            # custom rooms
  models/Message.js         # persisted chat messages
  routes/chatRoutes.js      # rooms + history REST API
  socket/chatSocket.js      # join/send/typing/presence handlers
  utils/validation.js       # username/room/message rules
  server.js                 # HTTP server = Express + Socket.io + static frontend
frontend/
  src/App.jsx               # gate screen, rooms sidebar, chat window, typing UI
  src/App.css
render.yaml                 # Render Blueprint (one free web service)
```

## Tech

React 18 + Vite · Node.js + Express · Socket.io · MongoDB + Mongoose

## Author

**Atharva Suryawanshi** — BCA student & developer
Portfolio: https://atharva2565-glitch.github.io/code-with-atharva-portfolio/

## License

MIT — see [LICENSE](LICENSE).
