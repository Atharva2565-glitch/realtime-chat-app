const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
const http = require("http");
const { Server } = require("socket.io");
require("dotenv").config();

const chatRoutes = require("./routes/chatRoutes");
const registerChatSocket = require("./socket/chatSocket");

const app = express();
const server = http.createServer(app);

// Middleware — in production the frontend is served from this same
// origin, so CORS only matters for local dev. Set
// CORS_ORIGIN=https://your-site.example.com[,more] to restrict it.
const corsOrigins = (process.env.CORS_ORIGIN || "")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);
app.use(cors(corsOrigins.length ? { origin: corsOrigins } : {}));
app.use(express.json());

// Realtime layer (same HTTP server as Express — one deploy hosts all)
const io = new Server(server, {
  cors: corsOrigins.length ? { origin: corsOrigins } : { origin: true },
});
registerChatSocket(io);

// MongoDB Connection (guarded so the server still starts — with a clear
// warning — when MONGO_URI is not configured yet)
if (process.env.MONGO_URI) {
  mongoose
    .connect(process.env.MONGO_URI)
    .then(() => {
      console.log("MongoDB Connected Successfully");
    })
    .catch((error) => {
      console.log("MongoDB Connection Error:", error.message);
    });
} else {
  console.warn(
    "MONGO_URI is not set — chat history will fail until it is configured. See backend/.env.example"
  );
}

// Health check (used by Render + handy for smoke tests)
const DB_STATES = ["disconnected", "connected", "connecting", "disconnecting"];
app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    db: DB_STATES[mongoose.connection.readyState] || "unknown",
    uptimeSeconds: Math.round(process.uptime()),
  });
});

// REST API: rooms + message history
app.use("/api", chatRoutes);

// Production: serve the built frontend (frontend/dist) from this server.
// The Render build command builds it before starting the backend, so a
// single web service hosts the whole app — no CORS or API-URL config.
const frontendDist = path.join(__dirname, "..", "frontend", "dist");
const hasFrontend = fs.existsSync(path.join(frontendDist, "index.html"));
if (hasFrontend) {
  app.use(express.static(frontendDist));
  // SPA fallback: non-API GETs get index.html (client-side routing)
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api/")) return next();
    res.sendFile(path.join(frontendDist, "index.html"));
  });
} else {
  // Local dev without a frontend build
  app.get("/", (req, res) => {
    res.json({ message: "Realtime Chat API — connect a Socket.io client or use /api/rooms" });
  });
}

// Error handler
app.use((err, req, res, next) => {
  console.error("Unhandled error:", err.message);
  if (res.headersSent) return next(err);
  res.status(500).json({ message: "Server error" });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ message: "Route not found" });
});

// Port (Render provides PORT in production)
const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
