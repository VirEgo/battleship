const { WebSocket, WebSocketServer } = require('ws');
const { randomUUID } = require('node:crypto');
const { SHIP_CONFIGS, autoPlaceShips, validCoordinate, boardFromFleet, publicBoard, checkHit, allShipsSunk } = require('./game');

function send(ws, type, data = {}) {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type, ...data }));
}

function createServer({ port = 3000, host, reconnectMs = 60_000 } = {}) {
  const wss = new WebSocketServer({ port, host, maxPayload: 64 * 1024 });
  const rooms = new Map();
  const players = new Map();
  const fleetHealth = SHIP_CONFIGS.reduce((a, ship) => a + ship.size, 0);

  function roleOf(room, id) {
    return room.hostId === id ? 'host' : room.guestId === id ? 'guest' : null;
  }

  function broadcast(room, type, data) {
    for (const id of [room.hostId, room.guestId]) send(players.get(id)?.ws, type, data);
  }

  function closeRoom(room, departingId) {
    rooms.delete(room.code);
    for (const id of [room.hostId, room.guestId]) {
      const member = players.get(id);
      if (!member) continue;
      clearTimeout(member.timer);
      member.timer = null;
      member.expiresAt = 0;
      member.roomCode = null;
      if (id !== departingId) send(member.ws, 'opponent_left');
      if (!member.ws) players.delete(id);
    }
  }

  wss.on('connection', ws => {
    let playerId = randomUUID();
    let player = { ws, roomCode: null, resumeToken: randomUUID(), timer: null, expiresAt: 0 };
    players.set(playerId, player);
    send(ws, 'connected', { playerId, resumeToken: player.resumeToken });

    function reject(message, code) { send(ws, 'error', { message, code }); }

    ws.on('error', () => { /* The subsequent close event handles room cleanup. */ });
    ws.on('message', raw => {
      if (player.ws !== ws) return;
      let msg;
      try { msg = JSON.parse(raw); } catch { return; }
      if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;
      const room = rooms.get(player.roomCode);
      const role = room && roleOf(room, playerId);
      const other = role === 'host' ? 'guest' : 'host';

      switch (msg.type) {
        case 'create_room': {
          if (room) return reject('Сначала покиньте текущую комнату');
          let code;
          do { code = randomUUID().slice(0, 6).toUpperCase(); } while (rooms.has(code));
          rooms.set(code, { code, hostId: playerId, guestId: null, hostBoard: null, guestBoard: null,
            hostShotCount: 0, guestShotCount: 0, currentTurn: null, winner: null, phase: 'waiting', hostHealth: fleetHealth, guestHealth: fleetHealth });
          player.roomCode = code;
          return send(ws, 'room_created', { code });
        }
        case 'join_room': {
          if (room) return reject('Сначала покиньте текущую комнату');
          const target = typeof msg.code === 'string' && rooms.get(msg.code.trim().toUpperCase());
          if (!target) return reject('Комната не найдена');
          if (target.phase !== 'waiting' || target.guestId) return reject('Комната уже заполнена');
          target.guestId = playerId;
          target.phase = 'placement';
          player.roomCode = target.code;
          send(ws, 'room_joined', { code: target.code, role: 'guest', opponentConnected: Boolean(players.get(target.hostId)?.ws) });
          return send(players.get(target.hostId)?.ws, 'opponent_joined', { code: target.code });
        }
        case 'reconnect': {
          const target = typeof msg.code === 'string' && rooms.get(msg.code.trim().toUpperCase());
          const old = players.get(msg.oldPlayerId);
          const resumedRole = target && roleOf(target, msg.oldPlayerId);
          if (room || !old || !resumedRole || old.roomCode !== target.code ||
              typeof msg.resumeToken !== 'string' || old.resumeToken !== msg.resumeToken ||
              (old.expiresAt && old.expiresAt <= Date.now())) return reject('Не удалось восстановить комнату', 'resume_rejected');

          // Preserve the seat ID used by turns and shot events; handle overlapping sockets on reload.
          clearTimeout(old.timer);
          old.timer = null;
          old.expiresAt = 0;
          const previousSocket = old.ws;
          players.delete(playerId);
          playerId = msg.oldPlayerId;
          player = old;
          player.ws = ws;
          if (previousSocket && previousSocket !== ws) previousSocket.close(4001, 'Session resumed elsewhere');
          const otherRole = resumedRole === 'host' ? 'guest' : 'host';
          const mine = target[resumedRole + 'Board'];
          send(ws, 'reconnected', {
            code: target.code, role: resumedRole, playerId, resumeToken: player.resumeToken, phase: target.phase,
            myBoard: mine?.cells ?? null, myShips: mine?.ships ?? null,
            enemyBoard: publicBoard(target[otherRole + 'Board']), winner: target.winner,
            currentTurn: target.currentTurn, hostHealth: target.hostHealth, guestHealth: target.guestHealth,
            myShotCount: target[resumedRole + 'ShotCount'], enemyShotCount: target[otherRole + 'ShotCount'],
            opponentConnected: Boolean(players.get(target[otherRole + 'Id'])?.ws)
          });
          return send(players.get(target[otherRole + 'Id'])?.ws, 'opponent_reconnected');
        }
        case 'place_ships': {
          if (!role || room.phase !== 'placement') return;
          let fleet = room[role + 'Board'];
          if (!fleet) {
            fleet = msg.ships === undefined && msg.board === undefined ? autoPlaceShips() : boardFromFleet(msg.ships);
            if (!fleet) return reject('Проверьте расстановку кораблей');
            room[role + 'Board'] = fleet;
          }
          send(ws, 'ships_placed', { board: fleet.cells, ships: fleet.ships });
          if (room.hostBoard && room.guestBoard) {
            room.phase = 'playing';
            room.currentTurn = room.hostId;
            broadcast(room, 'game_start', { currentTurn: room.currentTurn });
          }
          return;
        }
        case 'shoot': {
          if (!role || room.phase !== 'playing') return;
          if (room.currentTurn !== playerId) return reject('Не ваш ход');
          if (!players.get(room[other + 'Id'])?.ws) return reject('Дождитесь переподключения соперника');
          const { row, col } = msg;
          if (!validCoordinate(row) || !validCoordinate(col)) return reject('Некорректная клетка');
          const target = room[other + 'Board'];
          if (!['empty', 'ship'].includes(target.cells[row][col].state)) return reject('Уже стреляли сюда');
          const result = checkHit(target, row, col);
          room[role + 'ShotCount']++;
          if (result.hit) room[other + 'Health']--;
          broadcast(room, 'shot_result', { row, col, result, shotBy: playerId });
          if (allShipsSunk(target)) {
            room.phase = 'finished';
            room.winner = role;
            return broadcast(room, 'game_over', { winner: role });
          }
          if (!result.hit) room.currentTurn = room[other + 'Id'];
          return broadcast(room, 'turn_change', { currentTurn: room.currentTurn });
        }
        case 'leave_room':
          if (role) closeRoom(room, playerId);
          return;
      }
    });

    ws.on('close', () => {
      if (player.ws !== ws) return;
      player.ws = null;
      const room = rooms.get(player.roomCode);
      if (!room) { players.delete(playerId); return; }
      const otherId = room.hostId === playerId ? room.guestId : room.hostId;
      send(players.get(otherId)?.ws, 'opponent_disconnected');
      player.expiresAt = Date.now() + reconnectMs;
      player.timer = setTimeout(() => {
        if (!player.ws && rooms.get(room.code) === room) closeRoom(room, playerId);
      }, reconnectMs);
      player.timer.unref();
    });
  });
  wss.on('close', () => {
    for (const player of players.values()) clearTimeout(player.timer);
    players.clear();
    rooms.clear();
  });
  return wss;
}

if (require.main === module) {
  const port = Number(process.env.PORT ?? 3000);
  createServer({ port }).on('listening', () => console.log('Multiplayer server listening on port ' + port));
}
module.exports = { createServer };
