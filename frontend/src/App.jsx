import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { io } from "socket.io-client";
import "./App.css";

// Dev: Vite runs on :5173, API/socket on :5000. Production build: the
// backend serves this frontend from the same origin, so both REST and
// Socket.io calls are relative. VITE_API_URL overrides everything.
const API_URL = (
  import.meta.env.VITE_API_URL || (import.meta.env.DEV ? "http://localhost:5000" : "")
).replace(/\/$/, "");

const USERNAME_KEY = "chatUsernameV1";
const AVATAR_COLORS = ["#8b5cf6", "#ec4899", "#0ea5e9", "#10b981", "#f59e0b", "#f97316", "#14b8a6", "#6366f1"];

function initials(name) {
  return (name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
}

function pickColor(value) {
  let hash = 0;
  for (let i = 0; i < (value || "").length; i++) hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

function formatTime(value) {
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

function slugifyRoom(name) {
  return name.trim().toLowerCase().replace(/\s+/g, "-");
}

function App() {
  const [savedName] = useState(() => {
    try { return localStorage.getItem(USERNAME_KEY) || ""; } catch (e) { return ""; }
  });
  const [username, setUsername] = useState(savedName);
  const [nameInput, setNameInput] = useState(savedName);
  const [nameError, setNameError] = useState("");

  const [connected, setConnected] = useState(false);
  const [rooms, setRooms] = useState([]);
  const [activeRoom, setActiveRoom] = useState("general");
  const [messages, setMessages] = useState([]);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [typingUsers, setTypingUsers] = useState([]);
  const [draft, setDraft] = useState("");
  const [newRoom, setNewRoom] = useState("");
  const [roomError, setRoomError] = useState("");
  const [toast, setToast] = useState(null);

  const socketRef = useRef(null);
  const activeRoomRef = useRef(activeRoom);
  const usernameRef = useRef(username);
  const messagesEndRef = useRef(null);
  const typingStopRef = useRef(null);
  const typingTimersRef = useRef({});

  useEffect(() => { activeRoomRef.current = activeRoom; }, [activeRoom]);
  useEffect(() => { usernameRef.current = username; }, [username]);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 3400);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ block: "end" });
    }
  }, [messages, typingUsers]);

  const loadRooms = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/api/rooms`);
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data)) setRooms(data);
    } catch (e) { /* server may be waking up — rooms refresh on join too */ }
  }, []);

  useEffect(() => {
    loadRooms();
  }, [loadRooms]);

  /* ---------- socket connection (after choosing a name) ---------- */
  useEffect(() => {
    if (!username) return undefined;

    const socket = io(API_URL || undefined, { transports: ["websocket", "polling"] });
    socketRef.current = socket;

    socket.on("connect", () => {
      setConnected(true);
      socket.emit("joinRoom", { room: activeRoomRef.current, username: usernameRef.current });
    });
    socket.on("disconnect", () => setConnected(false));

    socket.on("roomHistory", ({ room, messages: history }) => {
      if (room !== activeRoomRef.current) return;
      setMessages(Array.isArray(history) ? history : []);
    });

    socket.on("message", (msg) => {
      if (msg.room !== activeRoomRef.current) return;
      setMessages((prev) => {
        if (prev.some((m) => m._id === msg._id)) return prev;
        return [...prev, msg];
      });
    });

    socket.on("onlineUsers", ({ room, users }) => {
      if (room !== activeRoomRef.current) return;
      setOnlineUsers(Array.isArray(users) ? users : []);
    });

    socket.on("typing", ({ room, username: who, isTyping }) => {
      if (room !== activeRoomRef.current || who === usernameRef.current) return;
      setTypingUsers((prev) => {
        const without = prev.filter((u) => u !== who);
        return isTyping ? [...without, who] : without;
      });
      if (typingTimersRef.current[who]) clearTimeout(typingTimersRef.current[who]);
      if (isTyping) {
        typingTimersRef.current[who] = setTimeout(() => {
          setTypingUsers((prev) => prev.filter((u) => u !== who));
        }, 2600);
      }
    });

    socket.on("systemError", ({ message }) => setToast(message || "Something went wrong."));

    return () => {
      socket.disconnect();
      socketRef.current = null;
      setConnected(false);
    };
  }, [username]);

  /* ---------- actions ---------- */

  function handleJoin(e) {
    e.preventDefault();
    const name = nameInput.trim().replace(/\s+/g, " ");
    if (!/^[A-Za-z0-9 _-]{2,24}$/.test(name)) {
      setNameError("Use 2–24 characters: letters, numbers, spaces, _ or -.");
      return;
    }
    setNameError("");
    try { localStorage.setItem(USERNAME_KEY, name); } catch (err) {}
    setUsername(name);
    setToast(`Welcome, ${name}!`);
  }

  function joinRoom(room) {
    if (room === activeRoomRef.current) return;
    setActiveRoom(room);
    activeRoomRef.current = room;
    setMessages([]);
    setOnlineUsers([]);
    setTypingUsers([]);
    const socket = socketRef.current;
    if (socket && socket.connected) {
      socket.emit("joinRoom", { room, username: usernameRef.current });
    }
  }

  async function handleCreateRoom(e) {
    e.preventDefault();
    const room = slugifyRoom(newRoom);
    if (!/^[a-z0-9][a-z0-9_-]{1,31}$/.test(room)) {
      setRoomError("Room names: 2–32 chars — lowercase letters, digits, - or _.");
      return;
    }
    setRoomError("");
    try {
      const res = await fetch(`${API_URL}/api/rooms`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: room, createdBy: username }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok && res.status !== 409) throw new Error(data.message || `Server responded ${res.status}`);
      setNewRoom("");
      await loadRooms();
      joinRoom(room);
      setToast(`Room #${room} is open.`);
    } catch (err) {
      setRoomError(err.message || "Could not create that room.");
    }
  }

  function handleDraftChange(e) {
    const value = e.target.value;
    setDraft(value);
    const socket = socketRef.current;
    if (!socket || !socket.connected) return;
    socket.emit("typing", { isTyping: value.trim().length > 0 });
    if (typingStopRef.current) clearTimeout(typingStopRef.current);
    typingStopRef.current = setTimeout(() => {
      socket.emit("typing", { isTyping: false });
    }, 1400);
  }

  function handleSend(e) {
    e.preventDefault();
    const text = draft.trim();
    const socket = socketRef.current;
    if (!text || !socket || !socket.connected) return;
    socket.emit("sendMessage", { text });
    setDraft("");
    socket.emit("typing", { isTyping: false });
    if (typingStopRef.current) clearTimeout(typingStopRef.current);
  }

  const typingLabel = useMemo(() => {
    if (!typingUsers.length) return "";
    if (typingUsers.length === 1) return `${typingUsers[0]} is typing…`;
    if (typingUsers.length === 2) return `${typingUsers[0]} and ${typingUsers[1]} are typing…`;
    return `${typingUsers.length} people are typing…`;
  }, [typingUsers]);

  /* ---------- gate screen ---------- */
  if (!username) {
    return (
      <main className="gate-shell">
        <section className="gate-card" aria-label="Choose your chat name">
          <div className="gate-icon" aria-hidden="true">💬</div>
          <p className="eyebrow mono">Atharva's Realtime Chat</p>
          <h1>Pick a name &amp; jump in</h1>
          <p className="gate-sub">
            Rooms, live typing indicators, online users and full message history —
            everything updates the instant someone sends. No account needed.
          </p>
          <form onSubmit={handleJoin} className="gate-form">
            <label>
              Display name
              <input
                autoFocus
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="e.g. Atharva"
                maxLength={24}
                aria-label="Display name"
              />
            </label>
            {nameError && <p className="form-error" role="alert">{nameError}</p>}
            <button className="btn primary big" type="submit">Join the chat →</button>
          </form>
          <p className="gate-note mono">YOUR NAME IS SAVED ONLY IN THIS BROWSER</p>
        </section>
      </main>
    );
  }

  /* ---------- chat app ---------- */
  return (
    <main className="shell">
      <header className="app-head">
        <div>
          <p className="eyebrow mono">Atharva's Realtime Chat</p>
          <h1>
            #{activeRoom}
            <span className={`conn-pill ${connected ? "on" : ""}`}>
              <i /> {connected ? "LIVE" : "CONNECTING…"}
            </span>
          </h1>
        </div>
        <div className="me-chip">
          <span className="avatar" style={{ background: pickColor(username) }}>{initials(username)}</span>
          <span>{username}</span>
        </div>
      </header>

      <div className="layout">
        <aside className="side card" aria-label="Rooms and online users">
          <h2>Rooms</h2>
          <ul className="room-list">
            {rooms.map((room) => (
              <li key={room.name}>
                <button
                  type="button"
                  className={"room-btn" + (room.name === activeRoom ? " active" : "")}
                  onClick={() => joinRoom(room.name)}
                  aria-current={room.name === activeRoom}
                >
                  <span className="room-name">#{room.name}</span>
                  <span className="room-count">{room.messageCount || 0} msgs</span>
                </button>
              </li>
            ))}
          </ul>

          <form onSubmit={handleCreateRoom} className="room-form">
            <input
              type="text"
              value={newRoom}
              onChange={(e) => setNewRoom(e.target.value)}
              placeholder="new-room-name"
              aria-label="New room name"
              maxLength={32}
            />
            <button className="btn primary small" type="submit">+ Room</button>
          </form>
          {roomError && <p className="form-error inline" role="alert">{roomError}</p>}

          <h2 className="online-head">Online now <span>({onlineUsers.length})</span></h2>
          <ul className="online-list">
            {onlineUsers.length === 0 ? (
              <li className="muted-note">Just you so far — invite a friend.</li>
            ) : (
              onlineUsers.map((user) => (
                <li key={user}>
                  <span className="avatar sm" style={{ background: pickColor(user) }}>{initials(user)}</span>
                  <span>{user}{user === username ? " (you)" : ""}</span>
                </li>
              ))
            )}
          </ul>
        </aside>

        <section className="chat card" aria-label={`Chat room ${activeRoom}`}>
          <div className="messages" role="log" aria-live="polite" aria-label={messages.map((m) => `${m.username}: ${m.text}`).join("\n")}>
            {messages.length === 0 ? (
              <div className="chat-empty">
                <div className="chat-empty-icon">👋</div>
                <p>No messages in #{activeRoom} yet — say hello!</p>
              </div>
            ) : (
              messages.map((msg) => {
                const mine = msg.username === username;
                return (
                  <div key={msg._id} className={"msg-row" + (mine ? " mine" : "")}>
                    {!mine && (
                      <span className="avatar sm" style={{ background: pickColor(msg.username) }}>{initials(msg.username)}</span>
                    )}
                    <div className="msg-bubble-wrap">
                      {!mine && <div className="msg-author">{msg.username}</div>}
                      <div className={"msg-bubble" + (mine ? " mine" : "")}>{msg.text}</div>
                      <div className="msg-time">{formatTime(msg.createdAt)}</div>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          <div className="typing-line" aria-live="polite">{typingLabel || " "}</div>

          <form className="composer" onSubmit={handleSend}>
            <input
              type="text"
              value={draft}
              onChange={handleDraftChange}
              placeholder={connected ? `Message #${activeRoom}…` : "Connecting…"}
              aria-label={`Message ${activeRoom}`}
              maxLength={500}
              autoComplete="off"
            />
            <button className="btn primary" type="submit" disabled={!connected || !draft.trim()}>
              Send
            </button>
          </form>
        </section>
      </div>

      {toast && <div className="toast" role="status">{toast}</div>}

      <footer className="foot">
        Realtime Chat by Atharva Suryawanshi · history stored in MongoDB · API:{" "}
        <a href={`${API_URL}/health`} target="_blank" rel="noreferrer">/health</a>
      </footer>
    </main>
  );
}

export default App;
