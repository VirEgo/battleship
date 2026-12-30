import { TestBed } from '@angular/core/testing';
import { GameService } from './game.service';
import { BOARD_SIZE } from '../models/board.model';

describe('GameService', () => {
  let service: GameService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    TestBed.resetTestingModule();
    service = TestBed.inject(GameService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('Initial state', () => {
    it('should start in placement phase', () => {
      expect(service.phase()).toBe('placement');
    });

    it('should have empty player board', () => {
      expect(service.playerBoard().cells.length).toBe(BOARD_SIZE);
      expect(service.playerBoard().ships.length).toBe(0);
    });

    it('should have empty AI board', () => {
      expect(service.aiBoard().cells.length).toBe(BOARD_SIZE);
    });

    it('should have initial score at 0', () => {
      expect(service.score()).toBe(0);
    });

    it('should have level at 1', () => {
      expect(service.level()).toBe(1);
    });
  });

  describe('Board creation', () => {
    it('should create 10x10 board', () => {
      const board = service.playerBoard();
      expect(board.cells.length).toBe(10);
      for (let r = 0; r < 10; r++) {
        expect(board.cells[r].length).toBe(10);
      }
    });

    it('should have all empty cells initially', () => {
      const board = service.playerBoard();
      for (let r = 0; r < 10; r++) {
        for (let c = 0; c < 10; c++) {
          expect(board.cells[r][c].state).toBe('empty');
        }
      }
    });
  });

  describe('Ship placement', () => {
    it('should place ship horizontally', () => {
      const board = service.playerBoard();
      const result = service.placeShip(board, 0, 0, 3, 'cruiser', true, 0);
      expect(result).toBe(true);
      expect(board.cells[0][0].state).toBe('ship');
      expect(board.cells[0][1].state).toBe('ship');
      expect(board.cells[0][2].state).toBe('ship');
      expect(board.ships.length).toBe(1);
    });

    it('should place ship vertically', () => {
      const board = service.playerBoard();
      const result = service.placeShip(board, 0, 0, 3, 'cruiser', false, 0);
      expect(result).toBe(true);
      expect(board.cells[0][0].state).toBe('ship');
      expect(board.cells[1][0].state).toBe('ship');
      expect(board.cells[2][0].state).toBe('ship');
    });

    it('should not place ship outside board', () => {
      const board = service.playerBoard();
      const result = service.placeShip(board, 0, 8, 3, 'cruiser', true, 0);
      expect(result).toBe(false);
    });

    it('should not place overlapping ships', () => {
      const board = service.playerBoard();
      service.placeShip(board, 0, 0, 3, 'cruiser', true, 0);
      const result = service.placeShip(board, 0, 1, 2, 'destroyer', true, 1);
      expect(result).toBe(false);
    });

    it('should auto place all 10 ships', () => {
      const board = service.playerBoard();
      service.autoPlaceAllShips(board);
      expect(board.ships.length).toBe(10);
    });

    it('should calculate total ship cells as 20', () => {
      const board = service.playerBoard();
      service.autoPlaceAllShips(board);
      let count = 0;
      for (let r = 0; r < 10; r++) {
        for (let c = 0; c < 10; c++) {
          if (board.cells[r][c].state === 'ship') count++;
        }
      }
      expect(count).toBe(20);
    });

    it('should randomize player board', () => {
      service.randomizePlayerBoard();
      const board = service.playerBoard();
      expect(board.ships.length).toBe(10);
    });
  });

  describe('canStartGame', () => {
    it('should not allow start without ships', () => {
      expect(service.canStartGame()).toBe(false);
    });

    it('should allow start with all ships placed', () => {
      service.randomizePlayerBoard();
      expect(service.canStartGame()).toBe(true);
    });
  });

  describe('Game start', () => {
    it('should transition to playing phase', () => {
      service.randomizePlayerBoard();
      service.startGame();
      expect(service.phase()).toBe('playing');
    });

    it('should set player turn first', () => {
      service.randomizePlayerBoard();
      service.startGame();
      expect(service.isPlayerTurn()).toBe(true);
    });

    it('should populate AI board', () => {
      service.randomizePlayerBoard();
      service.startGame();
      const aiBoard = service.aiBoard();
      expect(aiBoard.ships.length).toBe(10);
    });
  });

  describe('Player shooting', () => {
    let missRow: number;
    let missCol: number;
    let shipRow: number;
    let shipCol: number;

    beforeEach(() => {
      service.randomizePlayerBoard();
      service.startGame();

      missRow = -1;
      missCol = -1;
      shipRow = -1;
      shipCol = -1;

      const aiBoard = service.aiBoard();
      for (let r = 0; r < 10; r++) {
        for (let c = 0; c < 10; c++) {
          if (aiBoard.cells[r][c].state !== 'ship' && missRow < 0) {
            missRow = r;
            missCol = c;
          }
          if (aiBoard.cells[r][c].state === 'ship' && shipRow < 0) {
            shipRow = r;
            shipCol = c;
          }
        }
      }
    });

    it('should record miss', () => {
      service.playerShoot(missRow, missCol);
      const aiBoard = service.aiBoard();
      expect(aiBoard.cells[missRow][missCol].state).toBe('miss');
      expect(service.playerShots()).toBe(1);
    });

    it('should record hit', () => {
      const aiBoard = service.aiBoard();
      const bigShip = aiBoard.ships.find(s => s.size > 1);
      const row = bigShip!.positions[0].row;
      const col = bigShip!.positions[0].col;
      service.playerShoot(row, col);
      const updatedBoard = service.aiBoard();
      expect(updatedBoard.cells[row][col].state).toBe('hit');
      expect(service.playerHits()).toBe(1);
    });

    it('should not allow shooting same cell twice', () => {
      service.playerShoot(missRow, missCol);
      const shotsBefore = service.playerShots();
      const result = service.playerShoot(missRow, missCol);
      expect(result).toBe(false);
      expect(service.playerShots()).toBe(shotsBefore);
    });

    it('should not allow shooting when not player turn', () => {
      service.playerShoot(missRow, missCol);
      const shotsBefore = service.playerShots();
      const result = service.playerShoot(1, 1);
      expect(result).toBe(false);
      expect(service.playerShots()).toBe(shotsBefore);
    });

    it('should grant extra shot on hit', () => {
      const aiBoard = service.aiBoard();
      const bigShip = aiBoard.ships.find(s => s.size > 1);
      const row = bigShip!.positions[0].row;
      const col = bigShip!.positions[0].col;
      const shotsBefore = service.playerShots();
      const result = service.playerShoot(row, col);
      expect(result).toBe(true);
      expect(service.playerShots()).toBe(shotsBefore + 1);
      expect(service.isPlayerTurn()).toBe(true);

      const secondResult = service.playerShoot(missRow, missCol);
      expect(secondResult).toBe(true);
      expect(service.playerShots()).toBe(shotsBefore + 2);
      expect(service.isPlayerTurn()).toBe(false);
    });
  });

  describe('Pause/Resume', () => {
    it('should pause game', () => {
      service.randomizePlayerBoard();
      service.startGame();
      service.pauseGame();
      expect(service.phase()).toBe('paused');
    });

    it('should resume game', () => {
      service.randomizePlayerBoard();
      service.startGame();
      service.pauseGame();
      service.resumeGame();
      expect(service.phase()).toBe('playing');
    });
  });

  describe('Reset', () => {
    it('should reset to initial state', () => {
      service.randomizePlayerBoard();
      service.startGame();
      service.resetGame();
      expect(service.phase()).toBe('placement');
      expect(service.score()).toBe(0);
    });
  });

  describe('Difficulty', () => {
    it('should set difficulty', () => {
      service.setDifficulty('hard');
      expect(service.difficulty()).toBe('hard');
    });
  });
});
