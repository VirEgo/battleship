import { Injectable, OnDestroy, signal, computed } from '@angular/core';
import { Board, BOARD_SIZE } from '../models/board.model';
import { Cell } from '../models/cell.model';
import { Ship, ShipType, SHIP_CONFIGS } from '../models/ship.model';
import { GameState } from '../models/game-state.model';

import { canPlaceShip, rebuildPlacement, completePlacement, createEmptyBoard, createRandomBoard, FLEET_HEALTH, placeShip } from '../models/fleet';

type Position = Pick<Cell, 'row' | 'col'>;
const isTarget = (cell: Cell): boolean => cell.state === 'empty' || cell.state === 'ship';

@Injectable({
  providedIn: 'root',
})
export class GameService implements OnDestroy {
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

  createInitialState(): GameState {
    return {
      phase: 'placement',
      playerBoard: createEmptyBoard(),
      aiBoard: createEmptyBoard(),
      isPlayerTurn: true,
      winner: null,
      playerShots: 0,
      aiShots: 0,
      playerHits: 0,
      aiHits: 0,
      message: 'Расставьте корабли. Нажмите на доску для размещения.',
      difficulty: 'medium',
      playerHealth: FLEET_HEALTH,
      aiHealth: FLEET_HEALTH,
      score: 0,
      level: 1,
    };
  }

  setDifficulty(difficulty: 'easy' | 'medium' | 'hard'): void {
    this.gameState.update((s) => ({ ...s, difficulty }));
  }

  readonly canPlaceShip = canPlaceShip;
  readonly placeShip = placeShip;

  autoPlaceAllShips(board: Board): void {
    Object.assign(board, createRandomBoard());
  }

  setPlacementBoard(draft: Board): boolean {
    if (this.phase() !== 'placement') return false;
    const board = rebuildPlacement(draft.ships);
    if (!board) return false;
    this.gameState.update(state => ({ ...state, playerBoard: board }));
    return true;
  }

  placePlayerShip(row: number, col: number, id: number, isHorizontal: boolean): boolean {
    const state = this.gameState();
    const config = SHIP_CONFIGS[id];
    if (state.phase !== 'placement' || !config) return false;
    const board = this.copyBoard(state.playerBoard);
    if (!placeShip(board, row, col, config.size, config.type, isHorizontal, id)) return false;
    this.gameState.update(s => ({ ...s, playerBoard: board }));
    return true;
  }

  private copyBoard(board: Board): Board {
    return { cells: board.cells.map(row => [...row]), ships: board.ships.map(ship => ({ ...ship })) };
  }

  randomizePlayerBoard(): void {
    if (this.phase() !== 'placement') return;
    this.gameState.update(s => ({ ...s, playerBoard: createRandomBoard() }));
  }

  canStartGame(): boolean {
    return this.phase() === 'placement' && completePlacement(this.playerBoard());
  }

  startGame(): void {
    if (!this.canStartGame()) return;
    this.aiHitsList = [];

    this.gameState.update((s) => ({
      ...s,
      phase: 'playing',
      aiBoard: createRandomBoard(),
      isPlayerTurn: true,
      message: 'Ваш ход! Нажмите на доску противника.',
    }));
  }

  pauseGame(): void {
    const state = this.gameState();
    if (state.phase !== 'playing') return;

    this.cancelAiTurn();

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
      this.scheduleAiTurn(800);
    }
  }

  playerShoot(row: number, col: number): boolean {
    const state = this.gameState();
    if (state.phase !== 'playing' || !state.isPlayerTurn) return false;

    const cell = state.aiBoard.cells[row]?.[col];
    if (!cell || !isTarget(cell)) return false;

    let newMessage = '';
    let scoreGain = 0;
    const newAiBoard = this.copyBoard(state.aiBoard);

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

    this.scheduleAiTurn(800);
    return true;
  }

  private aiTurn(): void {
    const state = this.gameState();
    if (state.phase !== 'playing' || state.isPlayerTurn) return;

    const target = this.getAiTarget(state.playerBoard);
    if (!target) return;
    const { row, col } = target;
    const cell = state.playerBoard.cells[row][col];

    const newPlayerBoard = this.copyBoard(state.playerBoard);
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
      this.scheduleAiTurn(600);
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

  private getAiTarget(board: Board): Position | undefined {
    const difficulty = this.difficulty();
    if (this.aiHitsList.length && (difficulty === 'hard' || (difficulty === 'medium' && Math.random() > 0.4))) {
      for (let i = this.aiHitsList.length - 1; i >= 0; i--) {
        const { row, col } = this.aiHitsList[i];
        for (const [dr, dc] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
          const neighbor = board.cells[row + dr]?.[col + dc];
          if (neighbor && isTarget(neighbor)) return neighbor;
        }
      }
    }

    // Board state includes inferred water around a sunk ship as well as actual shots.
    const available = board.cells.flat().filter(isTarget);
    const checkerboard = difficulty === 'hard' ? available.filter(c => (c.row + c.col) % 2 === 0) : [];
    const pool = checkerboard.length ? checkerboard : available;
    return pool[Math.floor(Math.random() * pool.length)];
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

  private scheduleAiTurn(delay: number): void {
    this.cancelAiTurn();
    this.aiTurnTimeout = setTimeout(() => {
      this.aiTurnTimeout = null;
      this.aiTurn();
    }, delay);
  }

  private cancelAiTurn(): void {
    if (this.aiTurnTimeout !== null) clearTimeout(this.aiTurnTimeout);
    this.aiTurnTimeout = null;
  }

  ngOnDestroy(): void {
    this.cancelAiTurn();
  }

  resetGame(): void {
    this.cancelAiTurn();
    this.aiHitsList = [];
    this.gameState.set(this.createInitialState());
  }

  nextLevel(): void {
    const state = this.gameState();
    if (state.phase !== 'gameOver') return;
    const newLevel = state.level + 1;

    this.cancelAiTurn();
    this.aiHitsList = [];

    this.gameState.update((s) => ({
      ...s,
      phase: 'playing',
      winner: null,
      playerBoard: createRandomBoard(),
      aiBoard: createRandomBoard(),
      isPlayerTurn: true,
      level: newLevel,
      playerHealth: FLEET_HEALTH,
      aiHealth: FLEET_HEALTH,
      playerShots: 0,
      aiShots: 0,
      playerHits: 0,
      aiHits: 0,
      message: `Уровень ${newLevel}! Ваш ход!`,
    }));
  }
}
