import { TestBed } from '@angular/core/testing';
import { MultiplayerService } from './multiplayer.service';

describe('MultiplayerService', () => {
  let service: MultiplayerService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(MultiplayerService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('Initial state', () => {
    it('should start in idle phase', () => {
      expect(service.phase()).toBe('idle');
    });

    it('should have no room code', () => {
      expect(service.roomCode()).toBeNull();
    });

    it('should have no role', () => {
      expect(service.role()).toBeNull();
    });

    it('should have no current turn', () => {
      expect(service.currentTurn()).toBeNull();
    });

    it('should have no winner', () => {
      expect(service.winner()).toBeNull();
    });

    it('should have empty message', () => {
      expect(service.message()).toBe('');
    });

    it('should have empty my board', () => {
      expect(service.myBoard().length).toBe(0);
    });

    it('should have enemy board with 10x10 grid', () => {
      const board = service.enemyBoard();
      expect(board.length).toBe(10);
      for (let r = 0; r < 10; r++) {
        expect(board[r].length).toBe(10);
      }
    });
  });

  describe('Empty board creation', () => {
    it('should create 10x10 empty board', () => {
      const board = service.enemyBoard();
      for (let r = 0; r < 10; r++) {
        for (let c = 0; c < 10; c++) {
          expect(board[r][c].state).toBe('empty');
          expect(board[r][c].row).toBe(r);
          expect(board[r][c].col).toBe(c);
        }
      }
    });
  });

  describe('Reset', () => {
    it('should reset to idle state', () => {
      service.reset();
      expect(service.phase()).toBe('idle');
      expect(service.roomCode()).toBeNull();
      expect(service.role()).toBeNull();
      expect(service.myBoard().length).toBe(0);
    });

    it('should clear localStorage on reset', () => {
      localStorage.setItem('roomCode', 'TEST');
      service.reset();
      expect(localStorage.getItem('roomCode')).toBeNull();
    });
  });

  describe('Joining', () => {
    it('should have joining flag', () => {
      expect(service.joining()).toBe(false);
    });
  });

  describe('Ensure full board', () => {
    it('should handle null board', () => {
      const result = (service as any).ensureFullBoard(null);
      expect(result.length).toBe(10);
      expect(result[0].length).toBe(10);
    });

    it('should handle incomplete board', () => {
      const incomplete = [[{ row: 0, col: 0, state: 'empty' as const }]];
      const result = (service as any).ensureFullBoard(incomplete);
      expect(result.length).toBe(10);
      expect(result[0].length).toBe(10);
      expect(result[0][0].state).toBe('empty');
      expect(result[1][0].state).toBe('empty');
    });

    it('should preserve existing cells', () => {
      const board = (service as any).createEmptyBoard();
      board[0][0] = { row: 0, col: 0, state: 'hit' as const };
      const result = (service as any).ensureFullBoard(board);
      expect(result[0][0].state).toBe('hit');
    });
  });

  describe('Callbacks', () => {
    it('should allow setting callbacks', () => {
      service.onShotResult = () => {};
      service.onTurnChange = () => {};
      service.onGameOver = () => {};
      service.onGameStart = () => {};
      service.onOpponentLeft = () => {};
      service.onOpponentJoined = () => {};
      service.onReconnected = () => {};
      expect(service.onShotResult).toBeTruthy();
      expect(service.onTurnChange).toBeTruthy();
      expect(service.onGameOver).toBeTruthy();
      expect(service.onGameStart).toBeTruthy();
      expect(service.onOpponentLeft).toBeTruthy();
      expect(service.onOpponentJoined).toBeTruthy();
      expect(service.onReconnected).toBeTruthy();
    });
  });
});
