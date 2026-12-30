const { WebSocketServer } = require('ws');
const { v4: uuidv4 } = require('uuid');

const PORT = process.env.PORT || 3000;
const BOARD_SIZE = 10;
const SHIP_CONFIGS = [
  { type: 'battleship', size: 4 },
  { type: 'cruiser', size: 3 },
  { type: 'cruiser', size: 3 },
  { type: 'destroyer', size: 2 },
  { type: 'destroyer', size: 2 },
  { type: 'destroyer', size: 2 },
  { type: 'submarine', size: 1 },
  { type: 'submarine', size: 1 },
  { type: 'submarine', size: 1 },
  { type: 'submarine', size: 1 },
];

const wss = new WebSocketServer({ port: PORT });

const rooms = new Map();
const players = new Map();

function createRoom(hostId) {
  const code = uuidv4().slice(0, 6).toUpperCase();
  const room = {
    code,
    hostId,
    guestId: null,
    hostBoard: null,
    guestBoard: null,
    hostShots: new Set(),
    guestShots: new Set(),
    currentTurn: null,
    phase: 'waiting',
    hostHealth: SHIP_CONFIGS.reduce((a, c) => a + c.size, 0),
    guestHealth: SHIP_CONFIGS.reduce((a, c) => a + c.size, 0),
  };
  rooms.set(code, room);
  return room;
}

function createEmptyBoard() {
  const cells = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    cells[r] = [];
    for (let c = 0; c < BOARD_SIZE; c++) {
      cells[r][c] = { row: r, col: c, state: 'empty' };
    }
  }
  return cells;
}

function canPlaceShip(cells, row, col, size, horizontal) {
  for (let i = 0; i < size; i++) {
    const r = horizontal ? row : row + i;
    const c = horizontal ? col + i : col;
    if (r < 0 || r >= BOARD_SIZE || c < 0 || c >= BOARD_SIZE) return false;
    if (cells[r][c].state === 'ship') return false;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const nr = r + dr;
        const nc = c + dc;
        if (
          nr >= 0 &&
          nr < BOARD_SIZE &&
          nc >= 0 &&
          nc < BOARD_SIZE &&
          cells[nr][nc].state === 'ship'
        ) {
          return false;
        }
      }
    }
  }
  return true;
}

function placeShip(cells, row, col, size, horizontal, shipId) {
  const positions = [];
  for (let i = 0; i < size; i++) {
    const r = horizontal ? row : row + i;
    const c = horizontal ? col + i : col;
    cells[r][c] = { row: r, col: c, state: 'ship', shipId };
    positions.push({ row: r, col: c });
  }
  return positions;
}

function autoPlaceShips() {
  const cells = createEmptyBoard();
  const ships = [];

  SHIP_CONFIGS.forEach((config, index) => {
    let placed = false;
    let attempts = 0;
    while (!placed && attempts < 1000) {
      const isHorizontal = Math.random() > 0.5;
      const row = Math.floor(Math.random() * BOARD_SIZE);
      const col = Math.floor(Math.random() * BOARD_SIZE);
      if (canPlaceShip(cells, row, col, config.size, isHorizontal)) {
        const positions = placeShip(cells, row, col, config.size, isHorizontal, index);
        ships.push({
          id: index,
          type: config.type,
          size: config.size,
          positions,
          hits: 0,
          isSunk: false,
          isHorizontal,
        });
        placed = true;
      }
      attempts++;
    }
  });

  return { cells, ships };
}

function checkHit(board, row, col) {
  const cell = board.cells[row][col];
  if (cell.state === 'ship') {
    const ship = board.ships.find((s) => s.id === cell.shipId);
    if (ship) {
      ship.hits++;
      cell.state = 'hit';
      if (ship.hits === ship.size) {
        ship.isSunk = true;
        ship.positions.forEach((p) => {
          board.cells[p.row][p.col].state = 'sunk';
        });
        const adjacentMisses = markAdjacentMisses(board, ship);
        return { hit: true, sunk: true, shipType: ship.type, sunkPositions: ship.positions, adjacentMisses };
      }
      return { hit: true, sunk: false };
    }
  }
  cell.state = 'miss';
  return { hit: false, sunk: false };
}

function markAdjacentMisses(board, ship) {
  const adjacent = [];
  const directions = [
    { dr: -1, dc: -1 }, { dr: -1, dc: 0 }, { dr: -1, dc: 1 },
    { dr: 0, dc: -1 },                     { dr: 0, dc: 1 },
    { dr: 1, dc: -1 },  { dr: 1, dc: 0 },  { dr: 1, dc: 1 },
  ];
  ship.positions.forEach((pos) => {
    directions.forEach(({ dr, dc }) => {
      const r = pos.row + dr;
      const c = pos.col + dc;
      if (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && board.cells[r][c].state === 'empty') {
        board.cells[r][c].state = 'miss';
        adjacent.push({ row: r, col: c });
      }
    });
  });
  return adjacent;
}

function allShipsSunk(board) {
  return board.ships.every((s) => s.isSunk);
}

function send(ws, type, data) {
  if (ws.readyState === 1) {
    ws.send(JSON.stringify({ type, ...data }));
  }
}

function broadcastToRoom(roomCode, type, data, excludeId = null) {
  const room = rooms.get(roomCode);
  if (!room) return;
  [room.hostId, room.guestId].forEach((id) => {
    if (id && id !== excludeId) {
      const p = players.get(id);
      if (p && p.ws.readyState === 1) {
        send(p.ws, type, data);
      }
    }
  });
}

wss.on('connection', (ws) => {
  const playerId = uuidv4();
  players.set(playerId, { ws, roomCode: null });

  send(ws, 'connected', { playerId });

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }

    switch (msg.type) {
      case 'create_room': {
        const room = createRoom(playerId);
        players.get(playerId).roomCode = room.code;
        send(ws, 'room_created', { code: room.code });
        break;
      }

      case 'join_room': {
        const code = (msg.code || '').toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          send(ws, 'error', { message: 'Комната не найдена' });
          return;
        }
        if (room.guestId) {
          send(ws, 'error', { message: 'Комната уже заполнена' });
          return;
        }
        if (room.hostId === playerId) {
          send(ws, 'error', { message: 'Нельзя войти в свою комнату' });
          return;
        }

        room.guestId = playerId;
        players.get(playerId).roomCode = code;
        room.phase = 'placement';

        send(ws, 'room_joined', { code, role: 'guest' });
        const host = players.get(room.hostId);
        if (host) send(host.ws, 'opponent_joined', { code });
        break;
      }

      case 'reconnect': {
        const code = (msg.code || '').toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          send(ws, 'error', { message: 'Комната не найдена' });
          return;
        }

        let role = null;
        if (room.hostId === msg.oldPlayerId) {
          room.hostId = playerId;
          role = 'host';
        } else if (room.guestId === msg.oldPlayerId) {
          room.guestId = playerId;
          role = 'guest';
        }

        if (!role) {
          send(ws, 'error', { message: 'Игрок не найден в этой комнате' });
          return;
        }

        players.get(playerId).roomCode = code;

        const myBoard = role === 'host' ? room.hostBoard : room.guestBoard;
        const enemyBoard = role === 'host' ? room.guestBoard : room.hostBoard;

        send(ws, 'reconnected', {
          code,
          role,
          playerId,
          phase: room.phase,
          myBoard: myBoard ? myBoard.cells : null,
          myShips: myBoard ? myBoard.ships : null,
          currentTurn: room.currentTurn,
          hostHealth: room.hostHealth,
          guestHealth: room.guestHealth,
        });

        const otherId = role === 'host' ? room.guestId : room.hostId;
        if (otherId) {
          const other = players.get(otherId);
          if (other) {
            send(other.ws, 'opponent_reconnected', {});
          }
        }
        break;
      }

      case 'place_ships': {
        const player = players.get(playerId);
        if (!player || !player.roomCode) return;
        const room = rooms.get(player.roomCode);
        if (!room || room.phase !== 'placement') return;

        const isHost = room.hostId === playerId;
        const board = autoPlaceShips();

        if (isHost) {
          room.hostBoard = board;
        } else {
          room.guestBoard = board;
        }

        send(ws, 'ships_placed', {
          board: board.cells,
          ships: board.ships,
        });

        const bothPlaced = room.hostBoard && room.guestBoard;
        if (bothPlaced) {
          room.phase = 'playing';
          room.currentTurn = room.hostId;

          broadcastToRoom(player.roomCode, 'game_start', {
            currentTurn: room.currentTurn,
          });
        }
        break;
      }

      case 'shoot': {
        const player = players.get(playerId);
        if (!player || !player.roomCode) return;
        const room = rooms.get(player.roomCode);
        if (!room || room.phase !== 'playing') return;
        if (room.currentTurn !== playerId) {
          send(ws, 'error', { message: 'Не ваш ход' });
          return;
        }

        const { row, col } = msg;
        if (row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE) return;

        const isHost = room.hostId === playerId;
        const targetBoard = isHost ? room.guestBoard : room.hostBoard;
        const shots = isHost ? room.hostShots : room.guestShots;
        const shotKey = `${row},${col}`;

        if (shots.has(shotKey)) {
          send(ws, 'error', { message: 'Уже стреляли сюда' });
          return;
        }
        shots.add(shotKey);

        const result = checkHit(targetBoard, row, col);

        if (isHost) {
          room.guestHealth += result.hit ? -1 : 0;
        } else {
          room.hostHealth += result.hit ? -1 : 0;
        }

        const gameOver = allShipsSunk(targetBoard);
        if (gameOver) {
          room.phase = 'finished';
          const winner = isHost ? 'host' : 'guest';
          broadcastToRoom(player.roomCode, 'shot_result', {
            row,
            col,
            result,
            shotBy: playerId,
          });
          broadcastToRoom(player.roomCode, 'game_over', { winner });
          return;
        }

        if (result.sunk) {
          const ship = targetBoard.ships.find(
            (s) => s.isSunk && s.positions.some((p) => p.row === row && p.col === col),
          );
          if (ship) {
            ship.positions.forEach((p) => {
              targetBoard.cells[p.row][p.col].state = 'sunk';
            });
          }
        }

        broadcastToRoom(player.roomCode, 'shot_result', {
          row,
          col,
          result,
          shotBy: playerId,
        });

        if (result.hit) {
          send(ws, 'turn_change', { currentTurn: playerId });
        } else {
          room.currentTurn = isHost ? room.guestId : room.hostId;
          broadcastToRoom(player.roomCode, 'turn_change', {
            currentTurn: room.currentTurn,
          });
        }

        break;
      }

      case 'leave_room': {
        const player = players.get(playerId);
        if (!player || !player.roomCode) return;
        const room = rooms.get(player.roomCode);
        if (!room) return;

        const isHost = room.hostId === playerId;
        const otherId = isHost ? room.guestId : room.hostId;

        if (otherId) {
          const other = players.get(otherId);
          if (other) {
            other.roomCode = null;
            send(other.ws, 'opponent_left', {});
          }
        }

        rooms.delete(player.roomCode);
        player.roomCode = null;
        break;
      }
    }
  });

  ws.on('close', () => {
    const player = players.get(playerId);
    if (player && player.roomCode) {
      const room = rooms.get(player.roomCode);
      if (room) {
        const isHost = room.hostId === playerId;
        const otherId = isHost ? room.guestId : room.hostId;
        if (otherId) {
          const other = players.get(otherId);
          if (other) {
            other.roomCode = null;
            send(other.ws, 'opponent_left', {});
          }
        }
        rooms.delete(player.roomCode);
      }
    }
    players.delete(playerId);
  });
});

console.log(`Multiplayer server running on ws://localhost:${PORT}`);
