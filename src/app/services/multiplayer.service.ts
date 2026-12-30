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

const CONNECT_WINDOW_MS = 75_000;
const RECONNECT_WINDOW_MS = 60_000;
const HANDSHAKE_TIMEOUT_MS = 10_000;
const ROOM_REQUEST_TIMEOUT_MS = 10_000;

interface PendingConnection {
  promise: Promise<void>;
  resolve: () => void;
  reject: (error: Error) => void;
  deadline: number;
  resume: ResumeSession | null;
  recovering: boolean;
  attempts: number;
  timer: ReturnType<typeof setTimeout> | null;
}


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
  private handshake: PendingConnection | null = null;
  private roomRequestTimer: ReturnType<typeof setTimeout> | null = null;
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
  readonly connecting = signal(false);
  readonly pendingText = signal('');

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


  // One cancellable handshake spans multiple transport attempts. A cold Render
  // instance can take longer than a single browser WebSocket opening timeout.
  connect(roomCode?: string): Promise<void> {
    if (this.handshake) return this.handshake.promise;
    if (this.online() && this.ws?.readyState === WebSocket.OPEN) return Promise.resolve();

    if (!this.SERVER_URL) {
      this.state.update(s => ({ ...s, message: 'Сетевой сервер не настроен. Одиночная игра по-прежнему доступна.' }));
      return Promise.reject(new Error('WebSocket endpoint not configured'));
    }

    const session = this.savedSession();
    const resume = session && (!roomCode || session.code === roomCode.toUpperCase()) ? session : null;
    const recovering = !!this.roomCode();
    const deadline = this.retryUntil || Date.now() + (resume || recovering ? RECONNECT_WINDOW_MS : CONNECT_WINDOW_MS);
    this.clearRetryTimer();
    let resolve!: () => void;
    let reject!: (error: Error) => void;
    const promise = new Promise<void>((ok, fail) => { resolve = ok; reject = fail; });
    const operation: PendingConnection = { promise, resolve, reject, deadline, resume, recovering, attempts: 0, timer: null };
    this.handshake = operation;
    this.connecting.set(true);
    this.joining.set(true);
    this.state.update(s => ({ ...s, message: recovering ? 'Связь прервалась. Восстанавливаем соединение…' : '' }));
    this.openAttempt(operation);
    return promise;
  }

  private clearAttemptTimer(operation: PendingConnection): void {
    if (operation.timer !== null) clearTimeout(operation.timer);
    operation.timer = null;
  }

  private openAttempt(operation: PendingConnection): void {
    if (this.handshake !== operation) return;
    if (Date.now() >= operation.deadline) {
      this.failConnection(operation);
      return;
    }

    const attempt = ++operation.attempts;
    this.pendingText.set(operation.recovering
      ? 'Восстановление соединения…'
      : attempt === 1 ? 'Подключение к игре…' : `Подключение к игре… Попытка ${attempt}`);
    let socket: WebSocket;
    try {
      socket = new WebSocket(this.SERVER_URL);
    } catch {
      this.retryConnection(operation);
      return;
    }
    this.ws = socket;
    let resuming = false;
    operation.timer = setTimeout(() => this.zone.run(() => {
      if (this.handshake === operation && this.ws === socket) this.retryConnection(operation);
    }), Math.min(HANDSHAKE_TIMEOUT_MS, operation.deadline - Date.now()));

    socket.onmessage = event => this.zone.run(() => {
      if (this.ws !== socket) return;
      let msg: any;
      try { msg = JSON.parse(event.data); } catch { return; }
      if (!msg || typeof msg.type !== 'string') return;

      if (this.handshake !== operation) {
        this.handleMessage(msg);
        return;
      }

      if (msg.type === 'connected' && !resuming) {
        if (typeof msg.playerId !== 'string' || typeof msg.resumeToken !== 'string') return;
        this.resumeToken = msg.resumeToken;
        this.state.update(s => ({ ...s, playerId: msg.playerId }));
        if (operation.resume) {
          resuming = true;
          if (!this.send('reconnect', { code: operation.resume.code, oldPlayerId: operation.resume.playerId, resumeToken: operation.resume.resumeToken })) {
            this.retryConnection(operation);
          }
        } else {
          this.connectionReady(operation);
        }
      } else if (resuming && msg.type === 'reconnected') {
        this.handleMessage(msg);
        this.connectionReady(operation, true);
      } else if (resuming && msg.type === 'error') {
        // A rejected/expired session must not block a fresh lobby connection.
        this.reset();
        this.state.update(s => ({ ...s, message: msg.message }));
        this.connectionReady(operation, true);
      }
    });

    socket.onerror = () => this.zone.run(() => {
      if (this.handshake === operation && this.ws === socket) this.retryConnection(operation);
    });

    socket.onclose = event => this.zone.run(() => {
      if (this.ws !== socket) return;
      this.ws = null;
      this.online.set(false);
      this.shotPending.set(false);
      if (event.code === 4001) {
        if (this.handshake === operation) this.endHandshake(operation, new Error('Session replaced'));
        this.reset();
        this.state.update(s => ({ ...s, message: 'Игра открыта в другой вкладке' }));
        return;
      }
      if (this.handshake === operation) {
        this.retryConnection(operation);
        return;
      }
      const uncertainRoomRequest = this.roomRequestTimer !== null;
      this.finishRoomRequest();
      this.state.update(s => ({ ...s, message: uncertainRoomRequest
        ? 'Соединение прервано до ответа сервера. Попробуйте снова.'
        : 'Соединение с сервером прервано' }));
      if (this.roomCode() && this.phase() !== 'gameOver') this.scheduleRetry();
    });
  }

  private endHandshake(operation: PendingConnection, error?: Error): void {
    if (this.handshake !== operation) return;
    this.clearAttemptTimer(operation);
    this.handshake = null;
    this.connecting.set(false);
    this.joining.set(false);
    this.pendingText.set('');
    if (error) operation.reject(error);
    else operation.resolve();
  }

  private connectionReady(operation: PendingConnection, preserveMessage = false): void {
    this.online.set(true);
    this.cancelRetry();
    if (!preserveMessage) this.state.update(s => ({ ...s, message: 'Подключено к серверу' }));
    this.endHandshake(operation);
  }

  private retryConnection(operation: PendingConnection): void {
    if (this.handshake !== operation) return;
    this.clearAttemptTimer(operation);
    const socket = this.ws;
    this.ws = null; // Ignore late events from a timed-out transport.
    socket?.close();
    this.online.set(false);
    this.resumeToken = null;
    const remaining = operation.deadline - Date.now();
    if (remaining <= 0) {
      this.failConnection(operation);
      return;
    }
    const delay = Math.min(5000, 1000 * 2 ** Math.min(operation.attempts - 1, 3), remaining);
    this.pendingText.set(operation.recovering
      ? 'Связь прервалась. Восстанавливаем соединение…'
      : 'Сервер пока не отвечает. Повторяем подключение…');
    operation.timer = setTimeout(() => this.zone.run(() => this.openAttempt(operation)), delay);
  }

  private failConnection(operation: PendingConnection): void {
    this.endHandshake(operation, new Error('Connection timed out'));
    if (operation.recovering) {
      this.reset();
      this.state.update(s => ({ ...s, message: 'Не удалось восстановить игру. Создайте новый матч.' }));
    } else {
      this.state.update(s => ({ ...s, message: 'Не удалось подключиться к серверу. Проверьте интернет и попробуйте снова.' }));
    }
    this.cancelRetry();
  }

  private scheduleRetry(): void {
    if (!this.retryUntil) this.retryUntil = Date.now() + RECONNECT_WINDOW_MS;
    if (Date.now() >= this.retryUntil) {
      this.reset();
      this.state.update(s => ({ ...s, message: 'Не удалось восстановить игру. Создайте новый матч.' }));
      return;
    }
    this.state.update(s => ({ ...s, message: 'Связь прервалась. Восстанавливаем соединение…' }));
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      if (this.roomCode()) void this.connect(this.roomCode()!).catch(() => { /* The handshake owns its retry budget. */ });
    }, Math.min(1000, this.retryUntil - Date.now()));
  }

  private clearRetryTimer(): void {
    if (this.retryTimer !== null) clearTimeout(this.retryTimer);
    this.retryTimer = null;
  }

  private cancelRetry(): void {
    this.clearRetryTimer();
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
        this.finishRoomRequest();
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
        this.finishRoomRequest();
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
        this.finishRoomRequest();
        this.state.update(s => ({ ...s, message: msg.message }));
        break;
    }
  }


  createRoom(): void {
    this.requestRoom('create_room', {});
  }

  joinRoom(code: string): void {
    const normalized = code.trim().toUpperCase();
    if (/^[A-Z0-9]{6}$/.test(normalized)) this.requestRoom('join_room', { code: normalized });
  }

  private requestRoom(type: 'create_room' | 'join_room', data: object): void {
    if (this.phase() !== 'idle' || this.joining()) return;
    if (!this.online() || !this.send(type, data)) {
      this.state.update(s => ({ ...s, message: 'Связь с сервером недоступна. Попробуйте снова.' }));
      return;
    }
    this.joining.set(true);
    this.pendingText.set(type === 'create_room' ? 'Создаём комнату…' : 'Входим в комнату…');
    this.state.update(s => ({ ...s, message: '' }));
    this.roomRequestTimer = setTimeout(() => this.zone.run(() => {
      // The server might have accepted the request without delivering its
      // acknowledgement. Leave the uncertain room before closing; never resend.
      this.disconnect();
      this.state.update(s => ({ ...s, message: 'Сервер не подтвердил запрос. Попробуйте снова.' }));
    }), ROOM_REQUEST_TIMEOUT_MS);
  }

  private finishRoomRequest(): void {
    if (this.roomRequestTimer !== null) clearTimeout(this.roomRequestTimer);
    this.roomRequestTimer = null;
    this.pendingText.set('');
    this.joining.set(false);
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
    try {
      this.ws.send(JSON.stringify({ type, ...data }));
      return true;
    } catch {
      return false;
    }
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
    this.finishRoomRequest();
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
    if (this.roomCode() || this.roomRequestTimer !== null) this.send('leave_room', {});
    const socket = this.ws;
    this.ws = null;
    if (this.handshake) this.endHandshake(this.handshake, new Error('Connection closed'));
    socket?.close();
    this.online.set(false);
    this.resumeToken = null;
    this.reset();
    this.state.update(s => ({ ...s, playerId: null }));
  }
}
