const express = require("express");
const Room = require("../models/Room");
const Message = require("../models/Message");
const { DEFAULT_ROOMS, cleanRoom, cleanUsername } = require("../utils/validation");

const router = express.Router();

// GET /api/rooms — predefined rooms + user-created ones, with message counts
router.get("/rooms", async (req, res) => {
  try {
    const [dbRooms, counts] = await Promise.all([
      Room.find().sort({ createdAt: 1 }).select("name createdBy createdAt"),
      Message.aggregate([{ $group: { _id: "$room", count: { $sum: 1 } } }]),
    ]);
    const countByRoom = {};
    counts.forEach((c) => {
      countByRoom[c._id] = c.count;
    });

    const merged = new Map();
    DEFAULT_ROOMS.forEach((name) => {
      merged.set(name, { name: name, createdBy: "system", messageCount: countByRoom[name] || 0 });
    });
    dbRooms.forEach((room) => {
      if (!merged.has(room.name)) {
        merged.set(room.name, {
          name: room.name,
          createdBy: room.createdBy || "",
          messageCount: countByRoom[room.name] || 0,
          createdAt: room.createdAt,
        });
      }
    });
    res.json(Array.from(merged.values()));
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
});

// POST /api/rooms — create (or fetch) a custom room { name, createdBy }
router.post("/rooms", async (req, res) => {
  try {
    const room = cleanRoom((req.body || {}).name);
    if (!room) {
      return res.status(400).json({ message: "Room name must be 2-32 characters: lowercase letters, digits, - or _" });
    }
    const createdBy = cleanUsername((req.body || {}).createdBy) || "";
    let doc = await Room.findOne({ name: room });
    if (!doc) {
      doc = await Room.create({ name: room, createdBy: createdBy });
    }
    const messageCount = await Message.countDocuments({ room: room });
    res.status(201).json({ name: doc.name, createdBy: doc.createdBy, messageCount: messageCount });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "Room already exists" });
    }
    res.status(500).json({ message: "Server error" });
  }
});

// GET /api/rooms/:room/messages?limit=50 — recent history, oldest first
router.get("/rooms/:room/messages", async (req, res) => {
  try {
    const room = cleanRoom(req.params.room);
    if (!room) return res.status(400).json({ message: "Invalid room name" });
    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 50));
    const messages = await Message.find({ room: room }).sort({ createdAt: -1 }).limit(limit);
    messages.reverse();
    res.json(messages);
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;
