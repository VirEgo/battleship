import { Injectable, signal, computed, NgZone, inject } from '@angular/core';
import { environment } from '../../environments/environment';
import { Cell } from '../models/cell.model';
import { Ship, SHIP_CONFIGS } from '../models/ship.model';
import { Board, BOARD_SIZE } from '../models/board.model';

import { createEmptyBoard, createRandomBoard, placeShip, rebuildPlacement, completePlacement } from '../models/fleet';

interface ResumeSession {
  code: string;
  playerId: string;
  resumeToken: string;
}

const SESSION_KEY = 'battleship.multiplayer.session';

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
  private connection: Promise<void> | null = null;
  private cancelHandshake: (() => void) | null = null;
  private resumeToken: string | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryUntil = 0;
  private readonly online = signal(false);
  readonly opponentConnected = signal(true);
  private readonly shotPending = signal(false);
  readonly myShotCount = signal(0);
  readonly enemyShotCount = signal(0);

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
  readonly paused = computed(() => !this.online() || !this.opponentConnected());
  readonly isMyTurn = computed(() => this.phase() === 'playing' && !this.paused() && this.currentTurn() === this.playerId());
  readonly canShoot = computed(() => this.isMyTurn() && !this.shotPending());

  readonly myBoard = signal<Cell[][]>([]);
  readonly myShips = signal<Ship[]>([]);
  readonly enemyBoard = signal<Cell[][]>(createEmptyBoard().cells);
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
  readonly allShipsPlaced = computed(() => completePlacement(this.myBoardData()));

  setPlacementBoard(draft: Board): boolean {
    if (this.phase() !== 'placement' || this.isPlacementReady()) return false;
    const board = rebuildPlacement(draft.ships);
    if (!board) return false;
    this.myBoard.set(board.cells);
    this.myShips.set(board.ships);
    const next = SHIP_CONFIGS.findIndex((_, id) => !board.ships.some(ship => ship.id === id));
    this.selectedShipIndex.set(next < 0 ? SHIP_CONFIGS.length : next);
    return true;
  }

  placeShip(row: number, col: number): boolean {
    const config = this.currentShipConfig();
    if (this.phase() !== 'placement' || this.isPlacementReady() || !config) return false;
    const board = { cells: this.myBoard().map(line => [...line]), ships: [...this.myShips()] };
    if (!placeShip(board, row, col, config.size, config.type, this.isHorizontal(), this.selectedShipIndex())) return false;
    this.myBoard.set(board.cells);
    this.myShips.set(board.ships);
    const next = SHIP_CONFIGS.findIndex((_, id) => !board.ships.some(ship => ship.id === id));
    this.selectedShipIndex.set(next < 0 ? SHIP_CONFIGS.length : next);
    return true;
  }

  randomizeShips(): void {
    if (this.phase() !== 'placement' || this.isPlacementReady()) return;
    const board = createRandomBoard();
    this.myBoard.set(board.cells);
    this.myShips.set(board.ships);
    this.selectedShipIndex.set(SHIP_CONFIGS.length);
  }

  confirmPlacement(): void {
    if (this.phase() !== 'placement' || !this.allShipsPlaced() || this.isPlacementReady()) return;
    if (this.send('place_ships', { ships: this.myShips() })) this.isPlacementReady.set(true);
  }

  resetPlacement(): void {
    this.selectedShipIndex.set(0);
    this.isHorizontal.set(true);
    this.isPlacementReady.set(false);
    this.myBoard.set([]);
    this.myShips.set([]);
  }

  getPlacementPreviewCells(row: number, col: number): { row: number; col: number }[] {
    if (this.isPlacementReady() || !this.currentShipConfig()) return [];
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

  private savedSession(): ResumeSession | null {
    try {
      const session = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
      return session?.code && session?.playerId && session?.resumeToken ? session : null;
    } catch {
      return null;
    }
  }

  private rememberRoom(code: string): void {
    const playerId = this.playerId();
    if (playerId && this.resumeToken) {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify({ code, playerId, resumeToken: this.resumeToken }));
    }
  }

  // Resolve only after the handshake (and a possible resume) so an invite never
  // races its own reconnect. Multiple UI actions share the same socket.
  connect(roomCode?: string): Promise<void> {
    if (this.connection) return this.connection;
    const session = this.savedSession();
    const resume = session && (!roomCode || session.code === roomCode.toUpperCase()) ? session : null;
    this.joining.set(true);
    let socket: WebSocket;
    try {
      socket = new WebSocket(this.SERVER_URL);
    } catch (error) {
      this.joining.set(false);
      this.state.update(s => ({ ...s, message: 'Не удалось подключиться к серверу' }));
      return Promise.reject(error);
    }
    this.ws = socket;
    this.connection = new Promise((resolve, reject) => {
      let resuming = false;
      const timer = setTimeout(() => {
        if (this.ws === socket) socket.close();
      }, 10000);
      const ready = () => {
        clearTimeout(timer);
        this.cancelHandshake = null;
        this.joining.set(false);
        this.online.set(true);
        this.cancelRetry();
        resolve();
      };
      this.cancelHandshake = () => {
        clearTimeout(timer);
        reject(new Error('Connection closed'));
      };
      socket.onmessage = event => this.zone.run(() => {
        if (this.ws !== socket) return;
        const msg = JSON.parse(event.data);
        if (msg.type === 'connected') {
          this.resumeToken = msg.resumeToken;
          this.state.update(s => ({ ...s, playerId: msg.playerId, message: 'Подключено к серверу' }));
          if (resume) {
            resuming = true;
            this.send('reconnect', { code: resume.code, oldPlayerId: resume.playerId, resumeToken: resume.resumeToken });
          } else {
            ready();
          }
        } else if (resuming && msg.type === 'reconnected') {
          this.handleMessage(msg);
          resuming = false;
          ready();
        } else if (resuming && msg.type === 'error') {
          // The room expired or the session cannot resume. This is still a valid
          // fresh connection: allow entry via invite or creation of another room.
          resuming = false;
          this.reset();
          this.state.update(s => ({ ...s, message: msg.message }));
          ready();
        } else {
          this.handleMessage(msg);
        }
      });
      // Browsers report connection failures with error followed by close.
      socket.onclose = event => this.zone.run(() => {
        clearTimeout(timer);
        if (this.ws !== socket) return;
        this.ws = null;
        this.connection = null;
        this.cancelHandshake?.();
        this.cancelHandshake = null;
        this.online.set(false);
        this.joining.set(false);
        this.shotPending.set(false);
        if (event.code === 4001) {
          this.reset();
          this.state.update(s => ({ ...s, message: 'Игра открыта в другой вкладке' }));
          return;
        }
        this.state.update(s => ({ ...s, message: 'Соединение с сервером прервано' }));
        if (this.roomCode() && this.phase() !== 'gameOver') this.scheduleRetry();
      });
    });
    return this.connection;
  }

  private scheduleRetry(): void {
    if (!this.retryUntil) this.retryUntil = Date.now() + 60000;
    if (Date.now() >= this.retryUntil) {
      this.reset();
      this.state.update(s => ({ ...s, message: 'Не удалось восстановить игру. Создайте новую комнату.' }));
      return;
    }
    this.state.update(s => ({ ...s, message: 'Связь прервана. Восстанавливаем соединение…' }));
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      if (this.roomCode()) void this.connect(this.roomCode()!).catch(() => { /* onclose retries */ });
    }, 1000);
  }

  private cancelRetry(): void {
    if (this.retryTimer !== null) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.retryUntil = 0;
  }

  private handleMessage(msg: any): void {
    switch (msg.type) {
      case 'reconnected': {
        this.resumeToken = msg.resumeToken;
        const preserveDraft = msg.phase === 'placement' && this.phase() === 'placement' &&
          !msg.myBoard && this.roomCode() === msg.code && this.myBoard().length === BOARD_SIZE;
        if (!preserveDraft) {
          this.myBoard.set(this.ensureFullBoard(msg.myBoard));
          this.myShips.set(msg.myShips || []);
          this.selectedShipIndex.set(msg.myShips?.length ? SHIP_CONFIGS.length : 0);
        }
        this.isPlacementReady.set(!!msg.myBoard);
        this.myShotCount.set(msg.myShotCount);
        this.enemyShotCount.set(msg.enemyShotCount);
        this.enemyBoard.set(this.ensureFullBoard(msg.enemyBoard));
        this.opponentConnected.set(msg.opponentConnected);
        this.state.update(s => ({
          ...s,
          phase: msg.phase === 'finished' ? 'gameOver' : msg.phase,
          playerId: msg.playerId,
          roomCode: msg.code,
          role: msg.role,
          winner: msg.winner,
          currentTurn: msg.currentTurn,
          message: msg.opponentConnected || msg.phase === 'waiting' ? 'Соединение восстановлено' : 'Ждём возвращения противника…',
        }));
        this.rememberRoom(msg.code);
        this.onReconnected?.();
        break;
      }

      case 'opponent_disconnected':
        this.opponentConnected.set(false);
        this.state.update(s => ({ ...s, message: 'Противник потерял связь. Ждём возвращения…' }));
        break;

      case 'opponent_reconnected':
        this.opponentConnected.set(true);
        this.state.update(s => ({ ...s, message: 'Противник вернулся в игру' }));
        break;

      case 'room_created':
        this.rememberRoom(msg.code);
        this.joining.set(false);
        this.state.update(s => ({
          ...s,
          phase: 'waiting',
          roomCode: msg.code,
          role: 'host',
          message: `Комната создана. Код: ${msg.code}`,
        }));
        break;

      case 'room_joined':
        this.opponentConnected.set(msg.opponentConnected !== false);
        this.rememberRoom(msg.code);
        this.joining.set(false);
        this.myBoard.set(createEmptyBoard().cells);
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
        this.opponentConnected.set(true);
        this.myBoard.set(createEmptyBoard().cells);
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
        this.isPlacementReady.set(true);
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
        const isMyShot = msg.shotBy === this.playerId();
        (isMyShot ? this.myShotCount : this.enemyShotCount).update(n => n + 1);
        const target = isMyShot ? this.enemyBoard : this.myBoard;
        const board = this.ensureFullBoard(target());
        const { row, col, result } = msg;
        board[row][col] = { ...board[row][col], state: result.hit ? 'hit' : 'miss' };
        for (const p of result.sunkPositions || []) {
          board[p.row][p.col] = { ...board[p.row][p.col], state: 'sunk' };
        }
        for (const p of result.adjacentMisses || []) {
          const cell = board[p.row][p.col];
          if (cell.state === 'empty') board[p.row][p.col] = { ...cell, state: 'miss' };
        }
        if (!isMyShot && result.hit) {
          this.myShips.update(ships => ships.map(ship =>
            ship.positions.some(p => p.row === row && p.col === col)
              ? { ...ship, hits: ship.hits + 1, isSunk: result.sunk }
              : ship
          ));
        }
        target.set(board);
        this.onShotResult?.(msg);
        break;
      }

      case 'turn_change':
        this.shotPending.set(false);
        this.state.update(s => ({
          ...s,
          currentTurn: msg.currentTurn,
          message: msg.currentTurn === s.playerId ? 'Ваш ход!' : 'Ход противника...',
        }));
        this.onTurnChange?.(msg);
        break;

      case 'game_over':
        this.shotPending.set(false);
        this.state.update(s => ({
          ...s,
          phase: 'gameOver',
          winner: msg.winner,
          message: msg.winner === s.role ? 'Победа!' : 'Поражение!',
        }));
        this.onGameOver?.(msg);
        break;

      case 'opponent_left':
        sessionStorage.removeItem(SESSION_KEY);
        // Keep the result visible until the local player dismisses it.
        if (this.phase() === 'gameOver') break;
        this.reset();
        this.state.update(s => ({
          ...s,
          phase: 'idle',
          message: 'Противник покинул игру',
        }));
        this.onOpponentLeft?.();
        break;

      case 'error':
        this.shotPending.set(false);
        if (this.phase() === 'placement') this.isPlacementReady.set(false);
        this.joining.set(false);
        this.state.update(s => ({ ...s, message: msg.message }));
        break;
    }
  }

  createRoom(): void {
    if (this.phase() !== 'idle' || this.joining()) return;
    this.joining.set(this.send('create_room', {}));
  }

  joinRoom(code: string): void {
    if (this.phase() !== 'idle' || this.joining()) return;
    this.joining.set(this.send('join_room', { code: code.trim().toUpperCase() }));
  }

  shoot(row: number, col: number): void {
    if (!this.canShoot() || this.enemyBoard()[row]?.[col]?.state !== 'empty') return;
    this.shotPending.set(this.send('shoot', { row, col }));
  }

  leaveRoom(): void {
    this.disconnect();
  }

  private send(type: string, data: object): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify({ type, ...data }));
    return true;
  }

  private ensureFullBoard(board: any): Cell[][] {
    const full: Cell[][] = [];
    for (let r = 0; r < BOARD_SIZE; r++) {
      full[r] = [];
      for (let c = 0; c < BOARD_SIZE; c++) {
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
    sessionStorage.removeItem(SESSION_KEY);
    this.cancelRetry();
    this.opponentConnected.set(true);
    this.shotPending.set(false);
    this.myShotCount.set(0);
    this.enemyShotCount.set(0);
    this.joining.set(false);
    this.myBoard.set([]);
    this.myShips.set([]);
    this.enemyBoard.set(createEmptyBoard().cells);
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
    if (this.roomCode() || this.joining()) this.send('leave_room', {});
    const socket = this.ws;
    this.ws = null;
    this.connection = null;
    this.cancelHandshake?.();
    this.cancelHandshake = null;
    socket?.close();
    this.online.set(false);
    this.resumeToken = null;
    this.reset();
    this.state.update(s => ({ ...s, playerId: null }));
  }
}
