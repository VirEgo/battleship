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

function autoPlaceShips(random = Math.random) {
  const cells = createEmptyBoard();
  const ships = [];

  SHIP_CONFIGS.forEach((config, index) => {
    let placed = false;
    let attempts = 0;
    while (!placed && attempts < 1000) {
      const isHorizontal = random() > 0.5;
      const row = Math.floor(random() * BOARD_SIZE);
      const col = Math.floor(random() * BOARD_SIZE);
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

  if (ships.length === SHIP_CONFIGS.length) return { cells, ships };
  // No incomplete fleets even if random placement reaches a dead end.
  const starts = [[0,0],[0,5],[2,0],[2,4],[2,7],[4,0],[4,3],[4,5],[4,7],[4,9]];
  return boardFromFleet(SHIP_CONFIGS.map((config, index) => {
    const [row, col] = starts[index];
    return { id: index, type: config.type, positions: Array.from({ length: config.size }, (_, i) => ({ row, col: col + i })) };
  }));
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

function validCoordinate(value) {
  return Number.isInteger(value) && value >= 0 && value < BOARD_SIZE;
}

// Rebuild authoritative state from validated ship selections; ignore client cell states and hit counts.
function boardFromFleet(fleet) {
  if (!Array.isArray(fleet) || fleet.length !== SHIP_CONFIGS.length) return null;
  const cells = createEmptyBoard();
  const ships = [];
  for (const [id, config] of SHIP_CONFIGS.entries()) {
    const input = fleet.find(ship => ship?.id === id);
    if (!input || input.type !== config.type || !Array.isArray(input.positions) ||
        input.positions.length !== config.size ||
        !input.positions.every(p => p && validCoordinate(p.row) && validCoordinate(p.col))) return null;
    const points = [...input.positions].sort((a, b) => a.row - b.row || a.col - b.col);
    const { row, col } = points[0];
    const isHorizontal = config.size === 1 ? input.isHorizontal !== false : points.every(p => p.row === row);
    if (!points.every((p, i) => p.row === row + (isHorizontal ? 0 : i) &&
        p.col === col + (isHorizontal ? i : 0)) ||
        !canPlaceShip(cells, row, col, config.size, isHorizontal)) return null;
    const positions = placeShip(cells, row, col, config.size, isHorizontal, id);
    ships.push({ id, ...config, positions, hits: 0, isSunk: false, isHorizontal });
  }
  return { cells, ships };
}

function publicBoard(board) {
  return board ? board.cells.map(line => line.map(({ row, col, state }) => ({
    row, col, state: state === 'ship' ? 'empty' : state
  }))) : null;
}

module.exports = { BOARD_SIZE, SHIP_CONFIGS, autoPlaceShips, validCoordinate, boardFromFleet, publicBoard, checkHit, allShipsSunk };
