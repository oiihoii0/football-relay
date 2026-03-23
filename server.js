const WebSocket = require("ws");
const server = new WebSocket.Server({ port: process.env.PORT || 3000 });

// rooms[code] = { host: ws, client: ws | null }
const rooms = {};

function generateCode() {
  let code;
  do { code = Math.floor(1000 + Math.random() * 9000).toString(); }
  while (rooms[code]);
  return code;
}

function send(ws, obj) {
  if (ws && ws.readyState === WebSocket.OPEN)
    ws.send(JSON.stringify(obj));
}

server.on("connection", (ws) => {
  ws.room = null;
  ws.role = null; // "host" or "client"

  ws.on("message", (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }

    // ── HOST: register a new room ────────────────────────────────
    if (msg.type === "host") {
      const code = generateCode();
      rooms[code] = { host: ws, client: null };
      ws.room = code;
      ws.role = "host";
      send(ws, { type: "code", code });
      console.log(`Room created: ${code}`);
      return;
    }

    // ── CLIENT: join an existing room ────────────────────────────
    if (msg.type === "join") {
      const room = rooms[msg.code];
      if (!room) { send(ws, { type: "error", msg: "Room not found" }); return; }
      if (room.client) { send(ws, { type: "error", msg: "Room full" }); return; }
      room.client = ws;
      ws.room = msg.code;
      ws.role = "client";
      send(ws, { type: "joined" });
      send(room.host, { type: "peer_connected" });
      console.log(`Client joined room: ${msg.code}`);
      return;
    }

    // ── GAME DATA: forward to the other peer ─────────────────────
    if (msg.type === "game") {
      const room = rooms[ws.room];
      if (!room) return;
      const target = ws.role === "host" ? room.client : room.host;
      send(target, { type: "game", data: msg.data });
      return;
    }
  });

  ws.on("close", () => {
    if (!ws.room) return;
    const room = rooms[ws.room];
    if (!room) return;
    // Notify the other peer
    const other = ws.role === "host" ? room.client : room.host;
    send(other, { type: "peer_disconnected" });
    delete rooms[ws.room];
    console.log(`Room closed: ${ws.room}`);
  });
});

console.log("Relay server running");
