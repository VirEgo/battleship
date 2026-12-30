import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { MultiplayerGameComponent } from './multiplayer-game.component';
import { MultiplayerService } from '../../services/multiplayer.service';
import { createEmptyBoard, createRandomBoard } from '../../models/fleet';

describe('multiplayer game screen', () => {
  let fixture: ComponentFixture<MultiplayerGameComponent>;
  let service: MultiplayerService;
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [MultiplayerGameComponent] });
    fixture = TestBed.createComponent(MultiplayerGameComponent);
    service = TestBed.inject(MultiplayerService);
    service['handleMessage']({ type: 'room_joined', code: 'ABC123' });
    fixture.detectChanges();
  });

  it('places the selected ship from the visible 2D board and locks controls after submission', () => {
    const screen = fixture.nativeElement as HTMLElement;
    const button = (selector: string) => screen.querySelector<HTMLButtonElement>(selector)!;
    expect(screen.querySelector('app-board')).not.toBeNull();
    expect(screen.querySelector('app-board3d, canvas, .mode-btn')).toBeNull();
    button('[data-ship-id="9"]').click();
    fixture.detectChanges();
    button('app-board app-cell .cell').click();
    fixture.detectChanges();
    expect(service.myShips()).toHaveLength(0);
    button('[data-action="apply"]').click();
    fixture.detectChanges();
    expect(service.myShips().map(ship => [ship.id, ship.positions])).toEqual([[9, [{row: 0, col: 0}]]]);
    expect(button('[data-ship-id="9"]').matches(':enabled')).toBe(true);
    button('[data-action="shuffle"]').click();
    fixture.detectChanges();
    expect(service.allShipsPlaced()).toBe(true);
    const submit = vi.spyOn(service, 'confirmPlacement');
    button('[data-action="confirm"]').click();
    expect(submit).toHaveBeenCalledOnce();
    service['handleMessage']({ type: 'ships_placed', board: service.myBoard(), ships: service.myShips() });
    fixture.detectChanges();
    expect(screen.querySelector('[data-action="shuffle"]')).toBeNull();
    expect(button('[data-ship-id="9"]').matches(':disabled')).toBe(true);
  });

  it('recomputes HP, score and counters from the resumed game rather than component defaults', () => {
    const placementScroll = fixture.nativeElement.querySelector('.game-scroll') as HTMLElement;
    expect(placementScroll).not.toBeNull();
    placementScroll.scrollTop = 320;
    const mine = createRandomBoard(), enemy = createEmptyBoard();
    const pos = mine.ships[0].positions[0];
    mine.cells[pos.row][pos.col].state = 'hit';
    enemy.cells[4][3].state = 'sunk';
    enemy.cells[4][4].state = 'sunk';
    enemy.cells[3][3].state = 'miss'; // automatic adjacent miss is not an actual shot
    service['handleMessage']({ type:'reconnected', phase:'playing', code:'ABC123', role:'guest', playerId:'G',
      myBoard:mine.cells, myShips:mine.ships, enemyBoard:enemy.cells, myShotCount:4, enemyShotCount:2,
      winner:null, currentTurn:'G', opponentConnected:true });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-board')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('app-board3d, canvas, .mode-btn')).toBeNull();
    const battleScroll = fixture.nativeElement.querySelector('.game-scroll') as HTMLElement;
    expect(battleScroll).not.toBe(placementScroll);
    expect(battleScroll.scrollTop).toBe(0);
    expect(fixture.componentInstance.score()).toBe(70);
    expect([fixture.componentInstance.playerShots(), fixture.componentInstance.aiShots()]).toEqual([4,2]);
    const stats = fixture.nativeElement.querySelectorAll('.stat-value');
    expect(stats[0].textContent.trim()).toBe('19 / 20');
    expect(stats[1].textContent.trim()).toBe('18 / 20');
  });
});
