const Message = require("../models/Message");
const Room = require("../models/Room");
const { cleanUsername, cleanRoom, cleanText } = require("../utils/validation");

// room -> Map<socketId, username>
const roomMembers = new Map();

function membersOf(room) {
  if (!roomMembers.has(room)) roomMembers.set(room, new Map());
  return roomMembers.get(room);
}

function onlineUsers(room) {
  const members = roomMembers.get(room);
  if (!members) return [];
  return Array.from(new Set(members.values())).sort();
}

function broadcastOnline(io, room) {
  io.to(room).emit("onlineUsers", { room: room, users: onlineUsers(room) });
}

function leaveCurrentRoom(io, socket) {
  const room = socket.data.room;
  if (!room) return;
  const members = roomMembers.get(room);
  if (members) {
    members.delete(socket.id);
    if (members.size === 0) roomMembers.delete(room);
  }
  socket.leave(room);
  broadcastOnline(io, room);
  socket.data.room = null;
}

function registerChatSocket(io) {
  io.on("connection", (socket) => {
    const sendTimestamps = [];

    socket.on("joinRoom", async (payload) => {
      try {
        const username = cleanUsername(payload && payload.username);
        const room = cleanRoom(payload && payload.room);
        if (!username || !room) {
          socket.emit("systemError", { message: "Invalid username or room name." });
          return;
        }
        leaveCurrentRoom(io, socket);
        socket.data.username = username;
        socket.data.room = room;
        socket.join(room);
        membersOf(room).set(socket.id, username);

        // Persist custom rooms on first join.
        await Room.findOneAndUpdate(
          { name: room },
          { $setOnInsert: { name: room, createdBy: username } },
          { upsert: true, new: true }
        ).catch(() => {});

        const history = await Message.find({ room: room }).sort({ createdAt: -1 }).limit(50);
        history.reverse();
        socket.emit("roomHistory", { room: room, messages: history });
        broadcastOnline(io, room);
      } catch (error) {
        socket.emit("systemError", { message: "Could not join that room." });
      }
    });

    socket.on("sendMessage", async (payload) => {
      try {
        const room = socket.data.room;
        const username = socket.data.username;
        const text = cleanText(payload && payload.text);
        if (!room || !username || !text) return;

        // Basic flood guard: max 10 messages per second per socket.
        const now = Date.now();
        while (sendTimestamps.length && now - sendTimestamps[0] > 1000) sendTimestamps.shift();
        if (sendTimestamps.length >= 10) return;
        sendTimestamps.push(now);

        const saved = await Message.create({ room: room, username: username, text: text });
        const message = {
          _id: saved._id,
          room: saved.room,
          username: saved.username,
          text: saved.text,
          createdAt: saved.createdAt,
        };
        io.to(room).emit("message", message);
        // Sender stops "typing" once the message lands.
        socket.to(room).emit("typing", { room: room, username: username, isTyping: false });
      } catch (error) {
        socket.emit("systemError", { message: "Could not send that message." });
      }
    });

    socket.on("typing", (payload) => {
      const room = socket.data.room;
      const username = socket.data.username;
      if (!room || !username) return;
      socket.to(room).emit("typing", {
        room: room,
        username: username,
        isTyping: !!(payload && payload.isTyping),
      });
    });

    socket.on("disconnect", () => {
      leaveCurrentRoom(io, socket);
    });
  });
}

module.exports = registerChatSocket;
