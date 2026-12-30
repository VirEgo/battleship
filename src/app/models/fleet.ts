import { Board, BOARD_SIZE } from './board.model';
import { SHIP_CONFIGS, ShipType } from './ship.model';

export const FLEET_HEALTH = SHIP_CONFIGS.reduce((total, ship) => total + ship.size, 0);

export function createEmptyBoard(): Board {
  return {
    cells: Array.from({ length: BOARD_SIZE }, (_, row) =>
      Array.from({ length: BOARD_SIZE }, (_, col) => ({ row, col, state: 'empty' as const }))
    ),
    ships: [],
  };
}

export function canPlaceShip(board: Board, row: number, col: number, size: number, isHorizontal: boolean): boolean {
  if (![row, col, size].every(Number.isInteger) || size < 1 || size > BOARD_SIZE) return false;
  const endRow = row + (isHorizontal ? 0 : size - 1);
  const endCol = col + (isHorizontal ? size - 1 : 0);
  if (row < 0 || col < 0 || endRow >= BOARD_SIZE || endCol >= BOARD_SIZE) return false;

  // The footprint and its one-cell margin must be unoccupied (including diagonals).
  for (let r = Math.max(0, row - 1); r <= Math.min(BOARD_SIZE - 1, endRow + 1); r++) {
    for (let c = Math.max(0, col - 1); c <= Math.min(BOARD_SIZE - 1, endCol + 1); c++) {
      if (board.cells[r][c].state !== 'empty') return false;
    }
  }
  return true;
}

export function placeShip(
  board: Board, row: number, col: number, size: number, type: ShipType, isHorizontal: boolean, id: number
): boolean {
  const allowance = SHIP_CONFIGS.filter(s => s.type === type && s.size === size).length;
  if (!Number.isInteger(id) || id < 0 || board.ships.some(s => s.id === id) ||
      board.ships.filter(s => s.type === type).length >= allowance ||
      !canPlaceShip(board, row, col, size, isHorizontal)) return false;

  const positions = Array.from({ length: size }, (_, i) =>
    ({ row: row + (isHorizontal ? 0 : i), col: col + (isHorizontal ? i : 0) })
  );
  for (const pos of positions) board.cells[pos.row][pos.col] = { ...pos, state: 'ship', shipId: id };
  board.ships.push({ id, type, size, positions, hits: 0, isSunk: false, isHorizontal });
  return true;
}

/** Randomized backtracking: try each candidate at most once per prefix, never return a partial fleet. */
export function createRandomBoard(): Board {
  const board = createEmptyBoard();
  function fill(id: number): boolean {
    if (id === SHIP_CONFIGS.length) return true;
    const { type, size } = SHIP_CONFIGS[id];
    const orientations = size === 1 ? 1 : 2;
    const candidates = Array.from({ length: BOARD_SIZE * BOARD_SIZE * orientations }, (_, n) => n);
    for (let remaining = candidates.length; remaining > 0; remaining--) {
      const i = Math.floor(Math.random() * remaining);
      const n = candidates[i];
      candidates[i] = candidates[remaining - 1];
      const row = Math.floor(n / orientations / BOARD_SIZE);
      const col = Math.floor(n / orientations) % BOARD_SIZE;
      if (!placeShip(board, row, col, size, type, n % orientations === 0, id)) continue;
      if (fill(id + 1)) return true;
      for (const pos of board.ships.pop()!.positions) board.cells[pos.row][pos.col] = { ...pos, state: 'empty' };
    }
    return false;
  }
  if (!fill(0)) throw new Error('Configured fleet cannot fit on the board');
  return board;
}


/** Canonicalize a draft from ship geometry, never trusting cells or combat metadata. */
export function rebuildPlacement(ships: Board['ships']): Board | null {
  if (ships.length > SHIP_CONFIGS.length) return null;
  const board = createEmptyBoard();
  for (const ship of ships) {
    const config = SHIP_CONFIGS[ship.id];
    const start = ship.positions[0];
    if (!config || !start || config.type !== ship.type || config.size !== ship.size ||
        ship.positions.length !== config.size ||
        !ship.positions.every((p, i) => p.row === start.row + (ship.isHorizontal ? 0 : i) &&
                                      p.col === start.col + (ship.isHorizontal ? i : 0)) ||
        !placeShip(board, start.row, start.col, config.size, config.type, ship.isHorizontal, ship.id)) return null;
  }
  return board;
}

/** Atomic move/new placement. Own footprint is free, all other ships retain their margin. */
export function editPlacement(board: Board, id: number, row: number, col: number, horizontal: boolean): Board | null {
  const config = SHIP_CONFIGS[id];
  const draft = rebuildPlacement(board.ships.filter(ship => ship.id !== id));
  return config && draft && placeShip(draft, row, col, config.size, config.type, horizontal, id) ? draft : null;
}

export function completePlacement(board: Board): boolean {
  return board.ships.length === SHIP_CONFIGS.length && rebuildPlacement(board.ships) !== null;
}
