import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameService } from './game.service';
import { SHIP_CONFIGS } from '../models/ship.model';

function start() {
  const game = new GameService();
  game.randomizePlayerBoard();
  game.startGame();
  return game;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('Single-player match invariants', () => {
  it('initializes both fleets at 20 HP and decreases HP on the very first hit', () => {
    const game = start();
    expect([game.playerHealth(), game.aiHealth()]).toEqual([20, 20]);
    const before = game.aiBoard();
    const { row, col } = before.ships[0].positions[0];
    expect(game.playerShoot(row, col)).toBe(true);
    expect(game.aiHealth()).toBe(19);
    expect(before.cells[row][col].state).toBe('ship');
    expect(before.ships[0].hits).toBe(0);
    expect(game.playerShoot(row, col)).toBe(false);
    expect(game.playerShots()).toBe(1);
  });

  it('supports out-of-order manual placements without duplicates, touching, overhang or silent mutation', () => {
    const game = new GameService();
    const original = game.playerBoard();
    expect(game.placePlayerShip(0, 0, 8, true)).toBe(true);
    expect(original.ships).toHaveLength(0);
    const first = game.playerBoard();
    expect(game.placePlayerShip(5, 5, 8, true)).toBe(false);
    expect(game.placePlayerShip(1, 1, 0, true)).toBe(false);
    expect(game.placePlayerShip(9, 9, 0, false)).toBe(false);
    expect(game.placePlayerShip(0.5, 3, 0, true)).toBe(false);
    expect(game.placePlayerShip(0, 3, 10, true)).toBe(false);
    expect(game.playerBoard()).toBe(first);
    expect(game.placePlayerShip(2, 0, 0, true)).toBe(true);
    expect(game.playerBoard().ships.map(s => s.size)).toEqual([1, 4]);
  });

  it('completes a legal fleet even when every RNG call returns the same value', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const game = start();
    for (const board of [game.playerBoard(), game.aiBoard()]) {
      expect(board.ships.map(s => s.size)).toEqual(SHIP_CONFIGS.map(s => s.size));
      expect(board.cells.flat().filter(c => c.state === 'ship')).toHaveLength(20);
      for (const ship of board.ships) {
        for (const pos of ship.positions) {
          expect(board.cells[pos.row][pos.col].shipId).toBe(ship.id);
          for (const dr of [-1, 0, 1]) for (const dc of [-1, 0, 1]) {
            const neighbor = board.cells[pos.row + dr]?.[pos.col + dc];
            if (neighbor?.state === 'ship') expect(neighbor.shipId).toBe(ship.id);
          }
        }
      }
    }
  });

  it('rejects off-board shots and ignores placement/start/next-level commands during play', () => {
    const game = start();
    const player = game.playerBoard(), ai = game.aiBoard();
    expect(game.playerShoot(-1, 0)).toBe(false);
    expect(game.playerShoot(Number.NaN, 0)).toBe(false);
    expect(game.playerShoot(0, 10)).toBe(false);
    expect(game.placePlayerShip(0, 0, 0, false)).toBe(false);
    game.startGame(); game.randomizePlayerBoard(); game.nextLevel();
    expect(game.playerBoard()).toBe(player);
    expect(game.aiBoard()).toBe(ai);
    expect(game.playerShots()).toBe(0);
    expect(game.level()).toBe(1);
  });

  it('retains the winning score on the next level but clears winner, damage and shot counts', () => {
    const game = start();
    for (const ship of game.aiBoard().ships) {
      for (const { row, col } of ship.positions) expect(game.playerShoot(row, col)).toBe(true);
    }
    expect(game.phase()).toBe('gameOver');
    expect(game.winner()).toBe('player');
    expect([game.playerShots(), game.playerHits(), game.aiHealth(), game.score()]).toEqual([20, 20, 0, 700]);
    expect(game.playerShoot(0, 0)).toBe(false);
    game.nextLevel();
    expect([game.phase(), game.winner(), game.level(), game.score()]).toEqual(['playing', null, 2, 700]);
    expect([game.playerShots(), game.playerHits(), game.playerHealth(), game.aiHealth()]).toEqual([0, 0, 20, 20]);
  });

  it('suspends a pending AI shot, resumes it exactly once and cancels outstanding timers on reset', () => {
    vi.useFakeTimers();
    const game = start();
    const miss = game.aiBoard().cells.flat().find(c => c.state === 'empty')!;
    game.playerShoot(miss.row, miss.col);
    game.pauseGame();
    vi.advanceTimersByTime(1500);
    expect(game.aiShots()).toBe(0);
    game.resumeGame(); game.resumeGame();
    vi.advanceTimersByTime(800);
    expect(game.aiShots()).toBe(1);
    if (game.isPlayerTurn()) {
      const next = game.aiBoard().cells.flat().find(c => c.state === 'empty')!;
      game.playerShoot(next.row, next.col);
    }
    game.resetGame();
    vi.runAllTimers();
    expect([game.phase(), game.aiShots(), game.playerHealth()]).toEqual(['placement', 0, 20]);
  });

  it.each(['easy', 'medium', 'hard'] as const)('AI finishes on %s without shooting marked water or repeating a shot', difficulty => {
    vi.useFakeTimers();
    let seed = 1337;
    vi.spyOn(Math, 'random').mockImplementation(() => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32));
    const game = start();
    game.setDifficulty(difficulty);
    for (let turn = 0; turn < 100 && game.phase() === 'playing'; turn++) {
      if (game.isPlayerTurn()) {
        const miss = game.aiBoard().cells.flat().find(c => c.state === 'empty')!;
        expect(game.playerShoot(miss.row, miss.col)).toBe(true);
      }
      const before = game.playerBoard(), shots = game.aiShots(), hits = game.aiHits();
      vi.advanceTimersToNextTimer();
      expect(game.aiShots()).toBe(shots + 1);
      const after = game.playerBoard();
      if (game.aiHits() === hits) {
        expect(after.cells.flat().filter(c => before.cells[c.row][c.col].state === 'empty' && c.state === 'miss')).toHaveLength(1);
      } else {
        expect(after.cells.flat().filter(c => before.cells[c.row][c.col].state === 'ship' && (c.state === 'hit' || c.state === 'sunk'))).toHaveLength(1);
      }
    }
    expect([game.phase(), game.winner(), game.playerHealth(), game.aiHits()]).toEqual(['gameOver', 'ai', 0, 20]);
  });
});
