// Shared input rules for REST + socket payloads.

const USERNAME_RE = /^[A-Za-z0-9 _-]{2,24}$/;
const ROOM_RE = /^[a-z0-9][a-z0-9_-]{1,31}$/;

const DEFAULT_ROOMS = ["general", "random", "dev-talk"];

function cleanUsername(value) {
  if (typeof value !== "string") return null;
  const name = value.trim().replace(/\s+/g, " ");
  return USERNAME_RE.test(name) ? name : null;
}

function cleanRoom(value) {
  if (typeof value !== "string") return null;
  const room = value.trim().toLowerCase().replace(/\s+/g, "-");
  return ROOM_RE.test(room) ? room : null;
}

function cleanText(value) {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text || text.length > 500) return null;
  return text;
}

module.exports = { USERNAME_RE, ROOM_RE, DEFAULT_ROOMS, cleanUsername, cleanRoom, cleanText };
