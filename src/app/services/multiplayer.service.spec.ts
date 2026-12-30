import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { createEmptyBoard, createRandomBoard } from '../models/fleet';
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

    it('clears only this tab’s saved multiplayer session on reset', () => {
      sessionStorage.setItem('battleship.multiplayer.session', '{}');
      service.reset();
      expect(sessionStorage.getItem('battleship.multiplayer.session')).toBeNull();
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
      const board = createEmptyBoard().cells;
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

class LocalSocket {
  static OPEN = 1;
  static sockets: LocalSocket[] = [];
  readyState = LocalSocket.OPEN;
  onmessage?: (e: {data: string}) => void;
  onclose?: (event: {code: number}) => void;
  sent: Record<string, any>[] = [];
  constructor() { LocalSocket.sockets.push(this); }
  send(data: string) { this.sent.push(JSON.parse(data)); }
  close(code = 1006) { this.readyState = 3; this.onclose?.({code}); }
  receive(type: string, data = {}) { this.onmessage?.({data: JSON.stringify({ type, ...data })}); }
}

describe('multiplayer room lifecycle', () => {
  let service: MultiplayerService;
  const key = 'battleship.multiplayer.session';
  const identity = {playerId: 'original', resumeToken: 'original-token'};
  const room = 'ABC123';
  const newest = () => LocalSocket.sockets.at(-1)!;
  beforeEach(() => {
    vi.useFakeTimers();
    sessionStorage.clear();
    LocalSocket.sockets = [];
    vi.stubGlobal('WebSocket', LocalSocket);
    TestBed.configureTestingModule({});
    service = TestBed.inject(MultiplayerService);
  });
  afterEach(() => {
    service.disconnect();
    sessionStorage.clear();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  async function create() {
    const handshake = service.connect();
    const ws = newest();
    ws.receive('connected', identity);
    await handshake;
    service.createRoom();
    ws.receive('room_created', { code: room });
    return ws;
  }


  it('waits across multiple transport attempts on a cold server and submits the room command once after handshake', async () => {
    const pending = service.connect();
    const first = newest();
    expect(service.connect()).toBe(pending);
    expect(service.connecting()).toBe(true);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(first.readyState).toBe(3);
    expect(service.joining()).toBe(true);
    expect(service.pendingText()).toContain('Повторяем');
    first.receive('connected', identity); // abandoned attempt must not resolve the shared handshake
    await vi.advanceTimersByTimeAsync(1000);
    const second = newest();
    expect(second).not.toBe(first);
    expect(LocalSocket.sockets).toHaveLength(2);
    expect(service.connect()).toBe(pending);
    expect(second.sent).toEqual([]);
    second.receive('connected', identity);
    await pending;
    expect(service.connecting()).toBe(false);
    expect(service.joining()).toBe(false);
    service.createRoom();
    service.createRoom();
    service.joinRoom(room);
    expect(second.sent).toEqual([{type:'create_room'}]);
    second.receive('room_created', {code: room});
    await vi.advanceTimersByTimeAsync(76_000);
    expect(service.roomCode()).toBe(room);
    expect(LocalSocket.sockets).toHaveLength(2);
    expect(second.sent).toEqual([{type:'create_room'}]);
  });

  it('bounds unresponsive first connections to 75 seconds and offers a fresh retry', async () => {
    const result = service.connect().then(() => null, error => error);
    await vi.advanceTimersByTimeAsync(74_999);
    expect(service.joining()).toBe(true);
    await vi.advanceTimersByTimeAsync(1);
    expect(await result).toBeInstanceOf(Error);
    expect(service.joining()).toBe(false);
    expect(service.connecting()).toBe(false);
    expect(service.message()).toContain('Не удалось подключиться');
    expect(LocalSocket.sockets.every(socket => socket.readyState === 3)).toBe(true);
    const count = LocalSocket.sockets.length;
    await vi.advanceTimersByTimeAsync(120_000);
    expect(LocalSocket.sockets).toHaveLength(count);
    const retry = service.connect();
    newest().receive('connected', identity);
    await retry;
    expect(service.joining()).toBe(false);
  });

  it('cancels a first connection during backoff, ignoring all callbacks from the old attempt', async () => {
    const result = service.connect().then(() => null, error => error);
    const abandoned = newest();
    abandoned.close();
    expect(service.joining()).toBe(true);
    service.disconnect();
    expect(await result).toBeInstanceOf(Error);
    await vi.advanceTimersByTimeAsync(76_000);
    abandoned.receive('connected', identity);
    expect(LocalSocket.sockets).toHaveLength(1);
    expect(service.joining()).toBe(false);
    expect(service.playerId()).toBeNull();
    const next = service.connect();
    newest().receive('connected', identity);
    await next;
    expect(service.playerId()).toBe(identity.playerId);
  });

  it('abandons uncertain room creation safely after an acknowledgement timeout without resending', async () => {
    const connection = service.connect();
    const ws = newest();
    ws.receive('connected', identity);
    await connection;
    service.createRoom();
    expect(service.pendingText()).toContain('Создаём');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(ws.sent).toEqual([{type:'create_room'}, {type:'leave_room'}]);
    expect(ws.readyState).toBe(3);
    expect(service.joining()).toBe(false);
    expect(service.phase()).toBe('idle');
    expect(service.message()).toContain('не подтвердил');
    ws.receive('room_created', {code: room});
    await vi.advanceTimersByTimeAsync(80_000);
    expect(service.roomCode()).toBeNull();
    expect(LocalSocket.sockets).toHaveLength(1);
  });

  it('does not automatically resend a join if transport is lost after the command but before acknowledgement', async () => {
    const handshake = service.connect(room);
    const ws = newest();
    ws.receive('connected', identity);
    await handshake;
    service.joinRoom(room);
    ws.close();
    await vi.advanceTimersByTimeAsync(80_000);
    expect(LocalSocket.sockets).toHaveLength(1);
    expect(ws.sent).toEqual([{type:'join_room', code: room}]);
    expect(service.joining()).toBe(false);
    expect(service.message()).toContain('до ответа');
  });

  it('keeps in-game recovery within the 60-second grace window, rather than a new 75-second cold-start budget', async () => {
    const old = await create();
    old.close();
    await vi.advanceTimersByTimeAsync(59_999);
    expect(service.roomCode()).toBe(room);
    await vi.advanceTimersByTimeAsync(1);
    expect(service.roomCode()).toBeNull();
    expect(service.phase()).toBe('idle');
    expect(service.message()).toContain('Не удалось восстановить');
    const count = LocalSocket.sockets.length;
    await vi.advanceTimersByTimeAsync(80_000);
    expect(LocalSocket.sockets).toHaveLength(count);
  });

  it('does not construct a WebSocket if the production endpoint is unconfigured', async () => {
    (service as any).SERVER_URL = '';
    await expect(service.connect()).rejects.toThrow('endpoint not configured');
    expect(LocalSocket.sockets).toHaveLength(0);
    expect(service.joining()).toBe(false);
    expect(service.connecting()).toBe(false);
    expect(service.message()).toContain('Сетевой сервер не настроен');
  });

  it('uses one handshake before create, prevents duplicate creates, and gracefully leaves the waiting room', async () => {
    const a = service.connect(), b = service.connect();
    expect(a).toBe(b);
    const ws = newest();
    expect(ws.sent).toEqual([]);
    ws.receive('connected', identity);
    await a;
    service.createRoom();
    service.createRoom();
    expect(ws.sent).toEqual([{type:'create_room'}]);
    ws.receive('room_created', {code: room});
    expect(JSON.parse(sessionStorage.getItem(key)!)).toEqual({code: room, ...identity});
    service.disconnect();
    expect(ws.sent.at(-1)).toEqual({type:'leave_room'});
    expect(sessionStorage.getItem(key)).toBeNull();
    expect(service.phase()).toBe('idle');
    expect(LocalSocket.sockets).toHaveLength(1);
  });

  it('keeps edits local before confirmation and sends the exact committed draft only once', async () => {
    const ws = await create();
    const draft = createRandomBoard();
    expect(service.setPlacementBoard(draft)).toBe(false); // waiting for an opponent
    ws.receive('opponent_joined');
    const partial = { ...draft, ships: draft.ships.slice(1) };
    expect(service.setPlacementBoard(partial)).toBe(true);
    service.confirmPlacement();
    expect(ws.sent.some(m => m['type'] === 'place_ships')).toBe(false);
    const previous = service.myBoard();
    expect(service.setPlacementBoard({ ...draft, ships: [draft.ships[0], draft.ships[0]] })).toBe(false);
    expect(service.myBoard()).toBe(previous);
    expect(service.setPlacementBoard(draft)).toBe(true);
    service.confirmPlacement();
    expect(service.setPlacementBoard(createEmptyBoard())).toBe(false);
    service.confirmPlacement();
    expect(ws.sent.filter(m => m['type'] === 'place_ships')).toEqual([{type:'place_ships', ships: draft.ships}]);
  });

  it('deduplicates out-of-order manual selection and submits the actual displayed fleet once', async () => {
    const ws = await create();
    ws.receive('opponent_joined');
    service.selectedShipIndex.set(9);
    expect(service.placeShip(9,9)).toBe(true);
    expect(service.selectedShipIndex()).toBe(0);
    service.selectedShipIndex.set(9);
    expect(service.placeShip(0,0)).toBe(false);
    service.randomizeShips();
    const fleet = service.myShips();
    service.confirmPlacement();
    service.confirmPlacement();
    service.randomizeShips();
    expect(service.myShips()).toBe(fleet);
    expect(ws.sent.filter(m => m['type'] === 'place_ships')).toEqual([{type:'place_ships', ships: fleet}]);
  });

  it('retains every ship ID and position when the user manually places all ten ships in reverse order', async () => {
    const ws = await create();
    ws.receive('opponent_joined');
    const arranged = createRandomBoard().ships;
    for (const ship of [...arranged].reverse()) {
      service.selectedShipIndex.set(ship.id);
      service.isHorizontal.set(ship.isHorizontal);
      expect(service.placeShip(ship.positions[0].row, ship.positions[0].col)).toBe(true);
    }
    expect(service.allShipsPlaced()).toBe(true);
    service.confirmPlacement();
    expect(ws.sent.at(-1)).toEqual({type: 'place_ships', ships: [...arranged].reverse()});
  });

  it('gives the returning host a placement grid after a guest joined during the outage', async () => {
    const old = await create();
    old.close();
    await vi.advanceTimersByTimeAsync(1000);
    const ws = newest();
    ws.receive('connected', {playerId: 'fresh', resumeToken: 'fresh-token'});
    ws.receive('reconnected', {code: room, ...identity, phase:'placement', role:'host', myBoard:null,
      myShips:null, enemyBoard:null, currentTurn:null, myShotCount:0, enemyShotCount:0,
      winner:null, opponentConnected:true});
    expect(service.myBoard()).toHaveLength(10);
    expect(service.placeShip(0,0)).toBe(true);
  });

  it('resumes on transport loss with private proof, restores both boards and shot counts, and ignores stale socket callbacks', async () => {
    const old = await create();
    old.receive('opponent_joined');
    old.close();
    await vi.advanceTimersByTimeAsync(1000);
    const ws = newest();
    expect(ws).not.toBe(old);
    ws.receive('connected', {playerId:'new', resumeToken:'temporary-token'});
    expect(ws.sent).toEqual([{type:'reconnect', code:room, oldPlayerId:'original', resumeToken:'original-token'}]);
    const submitted = createEmptyBoard();
    const enemy = createEmptyBoard();
    enemy.cells[2][4].state = 'hit';
    ws.receive('reconnected', {code:room, ...identity, phase:'playing', role:'guest', myBoard:submitted.cells,
      myShips:submitted.ships, enemyBoard:enemy.cells, currentTurn:'original', myShotCount:3, enemyShotCount:2,
      winner:null, opponentConnected:true});
    old.receive('opponent_left');
    old.onclose?.({code:1006});
    expect(service.phase()).toBe('playing');
    expect(service.isMyTurn()).toBe(true);
    expect(service.isPlacementReady()).toBe(true);
    expect(service.enemyBoard()[2][4].state).toBe('hit');
    expect([service.myShotCount(),service.enemyShotCount()]).toEqual([3,2]);
    service.shoot(2,4);
    service.shoot(1,1);
    service.shoot(1,2);
    expect(ws.sent.filter(m => m['type'] === 'shoot')).toEqual([{type:'shoot',row:1,col:1}]);
    ws.receive('shot_result',{shotBy:'original',row:1,col:1,result:{hit:true,sunk:false}});
    ws.receive('turn_change',{currentTurn:'original'});
    ws.receive('opponent_disconnected');
    expect(service.isMyTurn()).toBe(false);
    ws.receive('opponent_reconnected');
    expect(service.isMyTurn()).toBe(true);
    expect(service.myShotCount()).toBe(4);
  });

  it('does not resume a different room when following an invite, and handles a rejected join', async () => {
    sessionStorage.setItem(key,JSON.stringify({code:room,...identity}));
    const handshake = service.connect('NEW123');
    const ws = newest();
    ws.receive('connected',identity);
    await handshake;
    service.joinRoom(' new123 ');
    expect(ws.sent).toEqual([{type:'join_room',code:'NEW123'}]);
    ws.receive('error',{message:'Комната не найдена'});
    expect(service.phase()).toBe('idle');
    expect(service.joining()).toBe(false);
  });

  it('awaits resume before another join and can use the fresh connection when the session expired', async () => {
    sessionStorage.setItem(key,JSON.stringify({code:room,...identity}));
    const handshake = service.connect(room);
    const ws = newest();
    ws.receive('connected', {playerId:'fresh', resumeToken:'fresh-token'});
    expect(service.joining()).toBe(true);
    ws.receive('error',{code:'resume_rejected',message:'Сессия истекла'});
    await handshake;
    expect(service.joining()).toBe(false);
    expect(sessionStorage.getItem(key)).toBeNull();
    service.joinRoom(room);
    expect(ws.sent.at(-1)).toEqual({type:'join_room',code:room});
    ws.receive('room_joined',{code:room});
    expect(JSON.parse(sessionStorage.getItem(key)!).playerId).toBe('fresh');
  });

  it('keeps the final result when the opponent dismisses it first', async () => {
    const ws = await create();
    ws.receive('game_over', {winner:'host'});
    ws.receive('opponent_left');
    expect(service.phase()).toBe('gameOver');
    expect(service.winner()).toBe('host');
    expect(sessionStorage.getItem(key)).toBeNull();
  });

  it('does not rejoin in a loop after a duplicate tab takes over the session', async () => {
    const ws = await create();
    ws.close(4001);
    await vi.advanceTimersByTimeAsync(65000);
    expect(service.phase()).toBe('idle');
    expect(service.message()).toContain('другой вкладке');
    expect(sessionStorage.getItem(key)).toBeNull();
    expect(LocalSocket.sockets).toHaveLength(1);
  });

  it('cancels retries when exiting during a network loss', async () => {
    const ws = await create();
    ws.close();
    service.disconnect();
    await vi.advanceTimersByTimeAsync(65000);
    expect(LocalSocket.sockets).toHaveLength(1);
    expect(sessionStorage.getItem(key)).toBeNull();
  });
});
