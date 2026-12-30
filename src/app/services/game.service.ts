import { Injectable, signal, computed } from '@angular/core';
import { Board, BOARD_SIZE } from '../models/board.model';
import { Cell } from '../models/cell.model';
import { Ship, ShipType, SHIP_CONFIGS } from '../models/ship.model';
import { GameState, GamePhase } from '../models/game-state.model';

@Injectable({
  providedIn: 'root',
})
export class GameService {
  private readonly gameState = signal<GameState>(this.createInitialState());
  private aiTurnTimeout: ReturnType<typeof setTimeout> | null = null;

  readonly phase = computed(() => this.gameState().phase);
  readonly playerBoard = computed(() => this.gameState().playerBoard);
  readonly aiBoard = computed(() => this.gameState().aiBoard);
  readonly isPlayerTurn = computed(() => this.gameState().isPlayerTurn);
  readonly winner = computed(() => this.gameState().winner);
  readonly playerShots = computed(() => this.gameState().playerShots);
  readonly aiShots = computed(() => this.gameState().aiShots);
  readonly playerHits = computed(() => this.gameState().playerHits);
  readonly aiHits = computed(() => this.gameState().aiHits);
  readonly message = computed(() => this.gameState().message);
  readonly difficulty = computed(() => this.gameState().difficulty);
  readonly playerHealth = computed(() => this.gameState().playerHealth);
  readonly aiHealth = computed(() => this.gameState().aiHealth);
  readonly score = computed(() => this.gameState().score);
  readonly level = computed(() => this.gameState().level);
  readonly isPaused = computed(() => this.gameState().phase === 'paused');

  private aiHitsList: { row: number; col: number }[] = [];
  private aiShotsList = new Set<string>();

  private readonly TOTAL_PLAYER_HP = 20;
  private readonly TOTAL_AI_HP = 20;

  createInitialState(): GameState {
    return {
      phase: 'placement',
      playerBoard: this.createEmptyBoard(),
      aiBoard: this.createEmptyBoard(),
      isPlayerTurn: true,
      winner: null,
      playerShots: 0,
      aiShots: 0,
      playerHits: 0,
      aiHits: 0,
      message: 'Расставьте корабли. Нажмите на доску для размещения.',
      difficulty: 'medium',
      playerHealth: this.TOTAL_PLAYER_HP,
      aiHealth: this.TOTAL_AI_HP,
      score: 0,
      level: 1,
    };
  }

  private createEmptyBoard(): Board {
    const cells: Cell[][] = [];
    for (let row = 0; row < BOARD_SIZE; row++) {
      cells[row] = [];
      for (let col = 0; col < BOARD_SIZE; col++) {
        cells[row][col] = { row, col, state: 'empty' };
      }
    }
    return { cells, ships: [] };
  }

  setDifficulty(difficulty: 'easy' | 'medium' | 'hard'): void {
    this.gameState.update((s) => ({ ...s, difficulty }));
  }

  canPlaceShip(
    board: Board,
    row: number,
    col: number,
    size: number,
    isHorizontal: boolean
  ): boolean {
    for (let i = 0; i < size; i++) {
      const r = isHorizontal ? row : row + i;
      const c = isHorizontal ? col + i : col;

      if (r < 0 || r >= BOARD_SIZE || c < 0 || c >= BOARD_SIZE) return false;
      if (board.cells[r][c].state === 'ship') return false;

      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = r + dr;
          const nc = c + dc;
          if (
            nr >= 0 &&
            nr < BOARD_SIZE &&
            nc >= 0 &&
            nc < BOARD_SIZE &&
            board.cells[nr][nc].state === 'ship'
          ) {
            return false;
          }
        }
      }
    }
    return true;
  }

  placeShip(
    board: Board,
    row: number,
    col: number,
    size: number,
    type: ShipType,
    isHorizontal: boolean,
    shipId: number
  ): boolean {
    if (!this.canPlaceShip(board, row, col, size, isHorizontal)) return false;

    const positions: { row: number; col: number }[] = [];
    for (let i = 0; i < size; i++) {
      const r = isHorizontal ? row : row + i;
      const c = isHorizontal ? col + i : col;
      board.cells[r][c] = { row: r, col: c, state: 'ship', shipId };
      positions.push({ row: r, col: c });
    }

    board.ships.push({
      id: shipId,
      type,
      size,
      positions,
      hits: 0,
      isSunk: false,
      isHorizontal,
    });
    return true;
  }

  autoPlaceAllShips(board: Board): void {
    board.ships = [];
    for (let row = 0; row < BOARD_SIZE; row++) {
      for (let col = 0; col < BOARD_SIZE; col++) {
        board.cells[row][col] = { row, col, state: 'empty' };
      }
    }

    SHIP_CONFIGS.forEach((config, index) => {
      let placed = false;
      let attempts = 0;
      while (!placed && attempts < 1000) {
        const isHorizontal = Math.random() > 0.5;
        const row = Math.floor(Math.random() * BOARD_SIZE);
        const col = Math.floor(Math.random() * BOARD_SIZE);
        placed = this.placeShip(
          board,
          row,
          col,
          config.size,
          config.type,
          isHorizontal,
          index
        );
        attempts++;
      }
    });
  }

  randomizePlayerBoard(): void {
    const state = this.gameState();
    this.autoPlaceAllShips(state.playerBoard);
    this.gameState.update((s) => ({ ...s, playerBoard: { ...s.playerBoard } }));
  }

  canStartGame(): boolean {
    return this.gameState().playerBoard.ships.length === SHIP_CONFIGS.length;
  }

  startGame(): void {
    const state = this.gameState();
    if (!this.canStartGame()) return;

    this.autoPlaceAllShips(state.aiBoard);
    this.aiHitsList = [];
    this.aiShotsList = new Set();

    this.gameState.update((s) => ({
      ...s,
      phase: 'playing',
      aiBoard: { ...s.aiBoard },
      isPlayerTurn: true,
      message: 'Ваш ход! Нажмите на доску противника.',
    }));
  }

  pauseGame(): void {
    const state = this.gameState();
    if (state.phase !== 'playing') return;

    if (this.aiTurnTimeout) {
      clearTimeout(this.aiTurnTimeout);
      this.aiTurnTimeout = null;
    }

    this.gameState.update((s) => ({
      ...s,
      phase: 'paused',
      message: 'Игра приостановлена',
    }));
  }

  resumeGame(): void {
    const state = this.gameState();
    if (state.phase !== 'paused') return;

    this.gameState.update((s) => ({
      ...s,
      phase: 'playing',
      message: state.isPlayerTurn ? 'Ваш ход!' : 'Ход противника...',
    }));

    if (!state.isPlayerTurn) {
      this.aiTurnTimeout = setTimeout(() => this.aiTurn(), 800);
    }
  }

  playerShoot(row: number, col: number): boolean {
    const state = this.gameState();
    if (state.phase !== 'playing' || !state.isPlayerTurn) return false;

    const cell = state.aiBoard.cells[row][col];
    if (cell.state === 'hit' || cell.state === 'miss' || cell.state === 'sunk')
      return false;

    let newMessage = '';
    let scoreGain = 0;
    const newAiBoard = { ...state.aiBoard, cells: [...state.aiBoard.cells.map(r => [...r])] };

    if (cell.state === 'ship') {
      newAiBoard.cells[row][col] = { ...cell, state: 'hit' };
      scoreGain = 10;

      const ship = newAiBoard.ships.find((s) => s.id === cell.shipId);
      if (ship) {
        ship.hits++;
        if (ship.hits === ship.size) {
          ship.isSunk = true;
          ship.positions.forEach((pos) => {
            newAiBoard.cells[pos.row][pos.col] = {
              ...newAiBoard.cells[pos.row][pos.col],
              state: 'sunk',
            };
          });
          scoreGain = 50;
          newMessage = `Вы потопили ${this.getShipName(ship.type)}! +${scoreGain} очков`;
          this.markAdjacentMisses(newAiBoard, ship);
        } else {
          newMessage = `Попадание! +${scoreGain} очков`;
        }
      }

      const newAiHealth = state.aiHealth - 1;
      const allSunk = newAiBoard.ships.every((s) => s.isSunk);
      if (allSunk) {
        this.gameState.update((s) => ({
          ...s,
          phase: 'gameOver',
          winner: 'player',
          aiBoard: newAiBoard,
          playerShots: s.playerShots + 1,
          playerHits: s.playerHits + 1,
          aiHealth: 0,
          score: s.score + scoreGain + 100,
          message: 'Победа! Вы потопили весь флот противника!',
        }));
        return true;
      }

      this.gameState.update((s) => ({
        ...s,
        aiBoard: newAiBoard,
        playerShots: s.playerShots + 1,
        playerHits: s.playerHits + 1,
        aiHealth: newAiHealth,
        score: s.score + scoreGain,
        message: newMessage,
      }));
      return true;
    } else {
      newAiBoard.cells[row][col] = { ...cell, state: 'miss' };
      this.gameState.update((s) => ({
        ...s,
        aiBoard: newAiBoard,
        isPlayerTurn: false,
        playerShots: s.playerShots + 1,
        message: 'Мимо!',
      }));
    }

    this.aiTurnTimeout = setTimeout(() => this.aiTurn(), 800);
    return true;
  }

  private aiTurn(): void {
    const state = this.gameState();
    if (state.phase !== 'playing' || state.isPlayerTurn) return;

    const { row, col } = this.getAiTarget(state.playerBoard);
    const cell = state.playerBoard.cells[row][col];

    const newPlayerBoard = { ...state.playerBoard, cells: [...state.playerBoard.cells.map(r => [...r])] };
    let newMessage = '';

    if (cell.state === 'ship') {
      newPlayerBoard.cells[row][col] = { ...cell, state: 'hit' };

      const ship = newPlayerBoard.ships.find((s) => s.id === cell.shipId);
      if (ship) {
        ship.hits++;
        if (ship.hits === ship.size) {
          ship.isSunk = true;
          ship.positions.forEach((pos) => {
            newPlayerBoard.cells[pos.row][pos.col] = {
              ...newPlayerBoard.cells[pos.row][pos.col],
              state: 'sunk',
            };
          });
          this.aiHitsList = this.aiHitsList.filter(
            (h) => !ship.positions.some((p) => p.row === h.row && p.col === h.col)
          );
          newMessage = `Противник потопил ваш ${this.getShipName(ship.type)}!`;
          this.markAdjacentMisses(newPlayerBoard, ship);
        } else {
          this.aiHitsList.push({ row, col });
          newMessage = 'Противник попал!';
        }
      }

      const newPlayerHealth = state.playerHealth - 1;
      const allSunk = newPlayerBoard.ships.every((s) => s.isSunk);
      if (allSunk) {
        this.gameState.update((s) => ({
          ...s,
          phase: 'gameOver',
          winner: 'ai',
          playerBoard: newPlayerBoard,
          aiShots: s.aiShots + 1,
          aiHits: s.aiHits + 1,
          playerHealth: 0,
          message: 'Поражение! Противник потопил весь ваш флот!',
        }));
        return;
      }

      this.gameState.update((s) => ({
        ...s,
        playerBoard: newPlayerBoard,
        aiShots: s.aiShots + 1,
        aiHits: s.aiHits + 1,
        playerHealth: newPlayerHealth,
        message: newMessage,
      }));
      this.aiTurnTimeout = setTimeout(() => this.aiTurn(), 600);
    } else {
      newPlayerBoard.cells[row][col] = { ...cell, state: 'miss' };
      this.gameState.update((s) => ({
        ...s,
        playerBoard: newPlayerBoard,
        isPlayerTurn: true,
        aiShots: s.aiShots + 1,
        message: 'Противник промахнулся! Ваш ход!',
      }));
    }
  }

  private getAiTarget(board: Board): { row: number; col: number } {
    const difficulty = this.gameState().difficulty;

    if (difficulty === 'hard' && this.aiHitsList.length > 0) {
      return this.getSmartTarget(board);
    }

    if (difficulty === 'medium' && Math.random() > 0.4 && this.aiHitsList.length > 0) {
      return this.getSmartTarget(board);
    }

    if (difficulty === 'hard') {
      return this.getCheckerboardTarget(board);
    }

    let row: number, col: number;
    do {
      row = Math.floor(Math.random() * BOARD_SIZE);
      col = Math.floor(Math.random() * BOARD_SIZE);
    } while (this.aiShotsList.has(`${row},${col}`));

    this.aiShotsList.add(`${row},${col}`);
    return { row, col };
  }

  private getCheckerboardTarget(board: Board): { row: number; col: number } {
    const targets: { row: number; col: number }[] = [];
    for (let row = 0; row < BOARD_SIZE; row++) {
      for (let col = 0; col < BOARD_SIZE; col++) {
        if ((row + col) % 2 === 0 && !this.aiShotsList.has(`${row},${col}`)) {
          const cell = board.cells[row][col];
          if (cell.state !== 'hit' && cell.state !== 'miss' && cell.state !== 'sunk') {
            targets.push({ row, col });
          }
        }
      }
    }
    if (targets.length > 0) {
      const target = targets[Math.floor(Math.random() * targets.length)];
      this.aiShotsList.add(`${target.row},${target.col}`);
      return target;
    }
    return this.getRandomTarget(board);
  }

  private getSmartTarget(board: Board): { row: number; col: number } {
    const directions = [
      { dr: 0, dc: 1 },
      { dr: 0, dc: -1 },
      { dr: 1, dc: 0 },
      { dr: -1, dc: 0 },
    ];

    const lastHit = this.aiHitsList[this.aiHitsList.length - 1];

    for (const { dr, dc } of directions) {
      const r = lastHit.row + dr;
      const c = lastHit.col + dc;
      if (
        r >= 0 &&
        r < BOARD_SIZE &&
        c >= 0 &&
        c < BOARD_SIZE &&
        !this.aiShotsList.has(`${r},${c}`)
      ) {
        const cell = board.cells[r][c];
        if (cell.state !== 'hit' && cell.state !== 'miss' && cell.state !== 'sunk') {
          this.aiShotsList.add(`${r},${c}`);
          return { row: r, col: c };
        }
      }
    }

    return this.getRandomTarget(board);
  }

  private getRandomTarget(board: Board): { row: number; col: number } {
    const available: { row: number; col: number }[] = [];
    for (let row = 0; row < BOARD_SIZE; row++) {
      for (let col = 0; col < BOARD_SIZE; col++) {
        if (!this.aiShotsList.has(`${row},${col}`)) {
          const cell = board.cells[row][col];
          if (cell.state !== 'hit' && cell.state !== 'miss' && cell.state !== 'sunk') {
            available.push({ row, col });
          }
        }
      }
    }
    const target = available[Math.floor(Math.random() * available.length)];
    this.aiShotsList.add(`${target.row},${target.col}`);
    return target;
  }

  private getShipName(type: ShipType): string {
    const names: Record<ShipType, string> = {
      carrier: 'авианосец',
      battleship: 'линкор',
      cruiser: 'крейсер',
      submarine: 'подлодку',
      destroyer: 'эсминец',
    };
    return names[type];
  }

  private markAdjacentMisses(board: Board, ship: Ship): void {
    const directions = [
      { dr: -1, dc: -1 }, { dr: -1, dc: 0 }, { dr: -1, dc: 1 },
      { dr: 0, dc: -1 },                     { dr: 0, dc: 1 },
      { dr: 1, dc: -1 },  { dr: 1, dc: 0 },  { dr: 1, dc: 1 },
    ];

    ship.positions.forEach(shipPos => {
      directions.forEach(({ dr, dc }) => {
        const r = shipPos.row + dr;
        const c = shipPos.col + dc;

        if (
          r >= 0 && r < BOARD_SIZE &&
          c >= 0 && c < BOARD_SIZE &&
          board.cells[r][c].state === 'empty'
        ) {
          board.cells[r][c] = { ...board.cells[r][c], state: 'miss' };
        }
      });
    });
  }

  resetGame(): void {
    if (this.aiTurnTimeout) {
      clearTimeout(this.aiTurnTimeout);
      this.aiTurnTimeout = null;
    }
    this.aiHitsList = [];
    this.aiShotsList = new Set();
    this.gameState.set(this.createInitialState());
  }

  nextLevel(): void {
    const state = this.gameState();
    const newLevel = state.level + 1;

    if (this.aiTurnTimeout) {
      clearTimeout(this.aiTurnTimeout);
      this.aiTurnTimeout = null;
    }
    this.aiHitsList = [];
    this.aiShotsList = new Set();

    this.autoPlaceAllShips(state.playerBoard);
    this.autoPlaceAllShips(state.aiBoard);

    this.gameState.update((s) => ({
      ...s,
      phase: 'playing',
      playerBoard: { ...s.playerBoard },
      aiBoard: { ...s.aiBoard },
      isPlayerTurn: true,
      level: newLevel,
      playerHealth: this.TOTAL_PLAYER_HP,
      aiHealth: this.TOTAL_AI_HP,
      playerShots: 0,
      aiShots: 0,
      playerHits: 0,
      aiHits: 0,
      message: `Уровень ${newLevel}! Ваш ход!`,
    }));
  }
}
