import { Injectable, signal, computed, NgZone, inject, ApplicationRef } from '@angular/core';
import { environment } from '../../environments/environment';
import { Cell } from '../models/cell.model';
import { Ship, ShipType, SHIP_CONFIGS } from '../models/ship.model';
import { Board, BOARD_SIZE } from '../models/board.model';

export type MultiplayerPhase = 'idle' | 'lobby' | 'waiting' | 'placement' | 'playing' | 'gameOver';

export interface MultiplayerState {
  phase: MultiplayerPhase;
  playerId: string | null;
  roomCode: string | null;
  role: 'host' | 'guest' | null;
  currentTurn: string | null;
  winner: 'host' | 'guest' | null;
  message: string;
}

@Injectable({ providedIn: 'root' })
export class MultiplayerService {
  private ws: WebSocket | null = null;
  private readonly SERVER_URL = environment.wsUrl;
  private readonly zone = inject(NgZone);
  private readonly appRef = inject(ApplicationRef);

  private readonly state = signal<MultiplayerState>({
    phase: 'idle',
    playerId: null,
    roomCode: null,
    role: null,
    currentTurn: null,
    winner: null,
    message: '',
  });

  readonly phase = computed(() => this.state().phase);
  readonly roomCode = computed(() => this.state().roomCode);
  readonly role = computed(() => this.state().role);
  readonly currentTurn = computed(() => this.state().currentTurn);
  readonly winner = computed(() => this.state().winner);
  readonly message = computed(() => this.state().message);
  readonly playerId = computed(() => this.state().playerId);
  readonly isMyTurn = computed(() => this.state().currentTurn === this.state().playerId);

  readonly myBoard = signal<Cell[][]>([]);
  readonly myShips = signal<Ship[]>([]);
  readonly enemyBoard = signal<Cell[][]>(this.createEmptyBoard());
  readonly enemyShots = signal<Set<string>>(new Set());
  readonly joining = signal(false);

  readonly myBoardData = computed<Board>(() => ({
    cells: this.myBoard(),
    ships: this.myShips(),
  }));

  readonly enemyBoardData = computed<Board>(() => ({
    cells: this.enemyBoard(),
    ships: [],
  }));

  readonly selectedShipIndex = signal(0);
  readonly isHorizontal = signal(true);
  readonly isPlacementReady = signal(false);

  readonly currentShipConfig = computed(() => SHIP_CONFIGS[this.selectedShipIndex()]);
  readonly allShipsPlaced = computed(() => this.myShips().length === SHIP_CONFIGS.length);

  canPlaceShip(row: number, col: number, size: number, isHorizontal: boolean): boolean {
    const board = this.myBoard();
    for (let i = 0; i < size; i++) {
      const r = isHorizontal ? row : row + i;
      const c = isHorizontal ? col + i : col;
      if (r < 0 || r >= BOARD_SIZE || c < 0 || c >= BOARD_SIZE) return false;
      if (board[r]?.[c]?.state === 'ship') return false;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < BOARD_SIZE && nc >= 0 && nc < BOARD_SIZE && board[nr]?.[nc]?.state === 'ship') return false;
        }
      }
    }
    return true;
  }

  placeShip(row: number, col: number): boolean {
    if (this.selectedShipIndex() >= SHIP_CONFIGS.length || this.isPlacementReady()) return false;

    const config = SHIP_CONFIGS[this.selectedShipIndex()];
    const size = config.size;
    const type = config.type;
    const horizontal = this.isHorizontal();
    const shipId = this.selectedShipIndex();

    if (!this.canPlaceShip(row, col, size, horizontal)) return false;

    const board = this.myBoard();
    const newCells = board.map(r => [...r]);
    const positions: { row: number; col: number }[] = [];

    for (let i = 0; i < size; i++) {
      const r = horizontal ? row : row + i;
      const c = horizontal ? col + i : col;
      newCells[r][c] = { row: r, col: c, state: 'ship', shipId };
      positions.push({ row: r, col: c });
    }

    const ships = [...this.myShips()];
    ships.push({ id: shipId, type, size, positions, hits: 0, isSunk: false, isHorizontal: horizontal });

    this.myBoard.set(newCells);
    this.myShips.set(ships);
    this.selectedShipIndex.update(i => Math.min(i + 1, SHIP_CONFIGS.length - 1));
    return true;
  }

  randomizeShips(): void {
    const cells = this.createEmptyBoard();
    const ships: Ship[] = [];

    SHIP_CONFIGS.forEach((config, index) => {
      let placed = false;
      let attempts = 0;
      while (!placed && attempts < 1000) {
        const horizontal = Math.random() > 0.5;
        const row = Math.floor(Math.random() * BOARD_SIZE);
        const col = Math.floor(Math.random() * BOARD_SIZE);
        placed = this.tryPlaceShipAt(cells, ships, row, col, config.size, config.type, horizontal, index);
        attempts++;
      }
    });

    this.myBoard.set(cells);
    this.myShips.set(ships);
    this.selectedShipIndex.set(SHIP_CONFIGS.length);
  }

  private tryPlaceShipAt(cells: Cell[][], ships: Ship[], row: number, col: number, size: number, type: ShipType, horizontal: boolean, shipId: number): boolean {
    for (let i = 0; i < size; i++) {
      const r = horizontal ? row : row + i;
      const c = horizontal ? col + i : col;
      if (r < 0 || r >= BOARD_SIZE || c < 0 || c >= BOARD_SIZE) return false;
      if (cells[r][c].state === 'ship') return false;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < BOARD_SIZE && nc >= 0 && nc < BOARD_SIZE && cells[nr][nc].state === 'ship') return false;
        }
      }
    }

    const positions: { row: number; col: number }[] = [];
    for (let i = 0; i < size; i++) {
      const r = horizontal ? row : row + i;
      const c = horizontal ? col + i : col;
      cells[r][c] = { row: r, col: c, state: 'ship', shipId };
      positions.push({ row: r, col: c });
    }
    ships.push({ id: shipId, type, size, positions, hits: 0, isSunk: false, isHorizontal: horizontal });
    return true;
  }

  confirmPlacement(): void {
    if (!this.allShipsPlaced() || this.isPlacementReady()) return;
    this.isPlacementReady.set(true);
    this.send('place_ships', { board: this.myBoard(), ships: this.myShips() });
  }

  resetPlacement(): void {
    this.selectedShipIndex.set(0);
    this.isHorizontal.set(true);
    this.isPlacementReady.set(false);
    this.myBoard.set([]);
    this.myShips.set([]);
  }

  getPlacementPreviewCells(row: number, col: number): { row: number; col: number }[] {
    if (this.selectedShipIndex() >= SHIP_CONFIGS.length) return [];
    const config = SHIP_CONFIGS[this.selectedShipIndex()];
    const horizontal = this.isHorizontal();
    const cells: { row: number; col: number }[] = [];
    for (let i = 0; i < config.size; i++) {
      const r = horizontal ? row : row + i;
      const c = horizontal ? col + i : col;
      if (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE) {
        cells.push({ row: r, col: c });
      }
    }
    return cells;
  }

  onShotResult: ((data: { row: number; col: number; result: { hit: boolean; sunk: boolean }; shotBy: string }) => void) | null = null;
  onTurnChange: ((data: { currentTurn: string }) => void) | null = null;
  onGameOver: ((data: { winner: string }) => void) | null = null;
  onGameStart: (() => void) | null = null;
  onOpponentLeft: (() => void) | null = null;
  onOpponentJoined: (() => void) | null = null;
  onReconnected: (() => void) | null = null;

  private createEmptyBoard(): Cell[][] {
    const cells: Cell[][] = [];
    for (let r = 0; r < 10; r++) {
      cells[r] = [];
      for (let c = 0; c < 10; c++) {
        cells[r][c] = { row: r, col: c, state: 'empty' };
      }
    }
    return cells;
  }

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.SERVER_URL);

      this.ws.onopen = () => {
        this.zone.run(() => {
          this.state.update(s => ({ ...s, message: 'Подключено к серверу' }));
          resolve();
        });
      };

      this.ws.onerror = () => {
        this.zone.run(() => {
          this.state.update(s => ({ ...s, message: 'Ошибка подключения' }));
          reject(new Error('Connection failed'));
        });
      };

      this.ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        this.zone.run(() => this.handleMessage(msg));
      };

      this.ws.onclose = () => {
        this.zone.run(() => {
          this.state.update(s => ({ ...s, phase: 'idle', message: 'Соединение разорвано' }));
        });
      };
    });
  }

  reconnect(roomCode: string): void {
    const oldPlayerId = this.state().playerId;
    this.send('reconnect', { code: roomCode, oldPlayerId });
  }

  private handleMessage(msg: any): void {
    switch (msg.type) {
      case 'connected': {
        const savedId = localStorage.getItem('playerId');
        const savedRoom = localStorage.getItem('roomCode');
        this.state.update(s => ({ ...s, playerId: msg.playerId }));
        localStorage.setItem('playerId', msg.playerId);
        if (savedId && savedRoom) {
          this.send('reconnect', { code: savedRoom, oldPlayerId: savedId });
        }
        break;
      }

      case 'reconnected': {
        this.state.update(s => ({ ...s, playerId: msg.playerId || s.playerId }));
        this.myBoard.set(this.ensureFullBoard(msg.myBoard));
        this.myShips.set(msg.ships || []);
        this.state.update(s => ({
          ...s,
          phase: msg.phase,
          roomCode: msg.code,
          role: msg.role,
          currentTurn: msg.currentTurn,
          message: 'Вы восстановили соединение!',
        }));
        this.onReconnected?.();
        break;
      }

      case 'opponent_reconnected':
        this.state.update(s => ({ ...s, message: 'Противник вернулся в игру' }));
        break;

      case 'room_created':
        localStorage.setItem('roomCode', msg.code);
        this.state.update(s => ({
          ...s,
          phase: 'waiting',
          roomCode: msg.code,
          role: 'host',
          message: `Комната создана. Код: ${msg.code}`,
        }));
        break;

      case 'room_joined':
        this.joining.set(false);
        localStorage.setItem('roomCode', msg.code);
        this.myBoard.set(this.createEmptyBoard());
        this.selectedShipIndex.set(0);
        this.isHorizontal.set(true);
        this.isPlacementReady.set(false);
        this.state.update(s => ({
          ...s,
          phase: 'placement',
          roomCode: msg.code,
          role: 'guest',
          message: 'Вы присоединились. Расставляйте корабли!',
        }));
        break;

      case 'opponent_joined':
        this.myBoard.set(this.createEmptyBoard());
        this.selectedShipIndex.set(0);
        this.isHorizontal.set(true);
        this.isPlacementReady.set(false);
        this.state.update(s => ({
          ...s,
          phase: 'placement',
          message: 'Противник присоединился! Расставляйте корабли.',
        }));
        this.onOpponentJoined?.();
        break;

      case 'ships_placed': {
        const fullBoard = this.ensureFullBoard(msg.board);
        this.myBoard.set(fullBoard);
        this.myShips.set(msg.ships);
        this.state.update(s => ({ ...s, message: 'Корабли расставлены. Ожидание противника...' }));
        break;
      }

      case 'game_start':
        this.state.update(s => ({
          ...s,
          phase: 'playing',
          currentTurn: msg.currentTurn,
          message: msg.currentTurn === s.playerId ? 'Ваш ход!' : 'Ход противника...',
        }));
        this.onGameStart?.();
        break;

      case 'shot_result': {
        const isMyShot = msg.shotBy === this.state().playerId;
        if (isMyShot) {
          const board = this.ensureFullBoard(this.enemyBoard());
          const prevCell = board[msg.row][msg.col];
          board[msg.row][msg.col] = { ...prevCell, state: msg.result.hit ? 'hit' : 'miss' };

          if (msg.result.sunk && msg.result.sunkPositions) {
            msg.result.sunkPositions.forEach((p: { row: number; col: number }) => {
              board[p.row][p.col] = { ...board[p.row][p.col], state: 'sunk' };
            });
          }

          if (msg.result.adjacentMisses) {
            msg.result.adjacentMisses.forEach((p: { row: number; col: number }) => {
              if (board[p.row][p.col].state === 'empty') {
                board[p.row][p.col] = { ...board[p.row][p.col], state: 'miss' };
              }
            });
          }

          this.enemyBoard.set(board);
          this.appRef.tick();
        } else {
          const board = this.ensureFullBoard(this.myBoard());
          const prevCell = board[msg.row][msg.col];
          board[msg.row][msg.col] = { ...prevCell, state: msg.result.hit ? 'hit' : 'miss' };

          if (msg.result.sunk) {
            const sunkShip = this.myShips().find(s =>
              s.positions.some(p => p.row === msg.row && p.col === msg.col)
            );
            if (sunkShip) {
              sunkShip.positions.forEach(p => {
                board[p.row][p.col] = { ...board[p.row][p.col], state: 'sunk' };
              });
              sunkShip.isSunk = true;
            }
          }

          if (msg.result.adjacentMisses) {
            msg.result.adjacentMisses.forEach((p: { row: number; col: number }) => {
              if (board[p.row][p.col].state === 'empty') {
                board[p.row][p.col] = { ...board[p.row][p.col], state: 'miss' };
              }
            });
          }

          this.myBoard.set(board);
          this.appRef.tick();
        }

        this.onShotResult?.(msg);
        break;
      }

      case 'turn_change':
        this.state.update(s => ({
          ...s,
          currentTurn: msg.currentTurn,
          message: msg.currentTurn === s.playerId ? 'Ваш ход!' : 'Ход противника...',
        }));
        this.onTurnChange?.(msg);
        break;

      case 'game_over':
        this.state.update(s => ({
          ...s,
          phase: 'gameOver',
          winner: msg.winner,
          message: msg.winner === s.role ? 'Победа!' : 'Поражение!',
        }));
        this.onGameOver?.(msg);
        break;

      case 'opponent_left':
        this.state.update(s => ({
          ...s,
          phase: 'idle',
          message: 'Противник покинул игру',
        }));
        this.onOpponentLeft?.();
        break;

      case 'error':
        this.joining.set(false);
        this.state.update(s => ({ ...s, message: msg.message }));
        break;
    }
  }

  createRoom(): void {
    this.send('create_room', {});
  }

  joinRoom(code: string): void {
    this.joining.set(true);
    this.send('join_room', { code: code.toUpperCase() });
  }

  placeShips(): void {
    this.send('place_ships', {});
  }

  shoot(row: number, col: number): void {
    this.send('shoot', { row, col });
  }

  leaveRoom(): void {
    this.send('leave_room', {});
    this.reset();
  }

  private send(type: string, data: any): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type, ...data }));
    }
  }

  private ensureFullBoard(board: any): Cell[][] {
    const full: Cell[][] = [];
    for (let r = 0; r < 10; r++) {
      full[r] = [];
      for (let c = 0; c < 10; c++) {
        if (board && board[r] && board[r][c]) {
          full[r][c] = { ...board[r][c] };
        } else {
          full[r][c] = { row: r, col: c, state: 'empty' };
        }
      }
    }
    return full;
  }

  reset(): void {
    localStorage.removeItem('roomCode');
    this.joining.set(false);
    this.myBoard.set([]);
    this.myShips.set([]);
    this.enemyBoard.set(this.createEmptyBoard());
    this.enemyShots.set(new Set());
    this.selectedShipIndex.set(0);
    this.isHorizontal.set(true);
    this.isPlacementReady.set(false);
    this.state.set({
      phase: 'idle',
      playerId: this.state().playerId,
      roomCode: null,
      role: null,
      currentTurn: null,
      winner: null,
      message: '',
    });
  }

  disconnect(): void {
    this.ws?.close();
    this.reset();
  }
}
