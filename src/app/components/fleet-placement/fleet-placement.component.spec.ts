import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { FleetPlacementComponent } from './fleet-placement.component';
import { Board } from '../../models/board.model';
import { completePlacement, createEmptyBoard, createRandomBoard, editPlacement, rebuildPlacement } from '../../models/fleet';
import { GameService } from '../../services/game.service';

describe('Fleet placement / shared draft editor', () => {
  let fixture: ComponentFixture<FleetPlacementComponent>;
  let editor: FleetPlacementComponent;
  let board: Board;
  const btn = (selector: string) => fixture.nativeElement.querySelector(selector) as HTMLButtonElement;
  const action = (name: string) => btn('[data-action="' + name + '"]');
  const cell = (r: number, c: number) => btn('app-cell[data-row="' + r + '"][data-col="' + c + '"] button');
  const click = (node: HTMLButtonElement) => { node.click(); fixture.detectChanges(); };
  const id = (n: number) => btn('[data-ship-id="' + n + '"]');
  const setBoard = (b: Board) => { board = b; fixture.componentRef.setInput('board', b); fixture.detectChanges(); };
  beforeEach(() => {
    TestBed.configureTestingModule({imports: [FleetPlacementComponent]});
    fixture = TestBed.createComponent(FleetPlacementComponent);
    editor = fixture.componentInstance;
    editor.boardChange.subscribe(b => { board = b; fixture.componentRef.setInput('board', b); });
    setBoard(createEmptyBoard());
  });

  it('only publishes a valid committed preview; changing orientation leaves the initial board untouched', () => {
    const changed = vi.fn(); editor.boardChange.subscribe(changed);
    click(id(1)); click(cell(8,9));
    expect(changed).not.toHaveBeenCalled(); expect(action('apply').disabled).toBe(true);
    expect(cell(8,9).classList.contains('blocked-preview')).toBe(true);
    click(action('rotate')); click(cell(6,9));
    expect(action('apply').disabled).toBe(false); click(action('apply'));
    expect(changed).toHaveBeenCalledTimes(1);
    expect(board.ships[0].positions).toEqual([{row:6,col:9},{row:7,col:9},{row:8,col:9}]);
  });

  it('moves and removes an existing ship atomically without allowing diagonal contact', () => {
    click(id(6)); click(cell(0,0)); click(cell(0,0));
    click(id(7)); click(cell(2,2)); click(action('apply'));
    const previous = board;
    click(cell(0,0)); click(cell(1,1));
    expect(action('apply').disabled).toBe(true);
    expect(board).toBe(previous); expect(board.cells[0][0].shipId).toBe(6);
    click(cell(8,8)); click(action('apply')); expect(board.cells[8][8].shipId).toBe(6);
    expect(board.cells[0][0].state).toBe('empty');
    click(cell(8,8)); click(action('remove')); expect(board.ships.map(s=>s.id)).toEqual([7]);
    click(action('undo')); expect(board.cells[8][8].shipId).toBe(6);
    click(action('undo')); expect(board.cells[0][0].shipId).toBe(6);
  });

  it('can undo shuffle and clear exactly; cannot confirm while a move is pending', () => {
    click(action('shuffle')); const original = board; expect(completePlacement(board)).toBe(true);
    click(action('shuffle')); click(action('undo')); expect(board).toEqual(original);
    click(action('clear')); expect(board.ships).toHaveLength(0); expect(action('confirm').disabled).toBe(true);
    click(action('undo')); expect(board).toEqual(original);
    const confirmed = vi.fn(); editor.confirm.subscribe(confirmed);
    click(id(0)); const empty=board.cells.flat().find(c=>c.state==='empty')!;
    click(cell(empty.row,empty.col)); expect(action('confirm').disabled).toBe(true);
    click(action('cancel')); click(action('confirm')); expect(confirmed).toHaveBeenCalledOnce();
  });

  it('restores a committed fleet, clears local history and locks editing including direct handler calls', () => {
    click(action('shuffle'));
    const authoritative = createEmptyBoard(); setBoard(authoritative);
    expect(editor.history()).toHaveLength(0); expect(editor.selected()).toBe(0);
    setBoard(createRandomBoard()); editor.select(0);
    fixture.componentRef.setInput('locked',true); fixture.detectChanges();
    const previous=board; editor.tap({row:5,col:5}); editor.apply(); editor.shuffle(); editor.remove(); editor.undo(); editor.clear();
    expect(board).toBe(previous); expect(editor.preview()).toEqual([]);
    expect(action('confirm').disabled).toBe(true);
    expect(fixture.nativeElement.querySelector('[data-action="shuffle"]')).toBeNull();
  });

  it('keeps the existing board intact on an illegal rotation; permits rotating within its own area', () => {
    const before = editPlacement(createEmptyBoard(),0,8,2,true)!;
    expect(editPlacement(before,0,8,2,false)).toBeNull();
    expect(before.cells[8][5].shipId).toBe(0);
    const rotated = editPlacement(before,0,3,2,false)!;
    expect(rotated.cells[6][2].shipId).toBe(0); expect(rotated.cells[8][5].state).toBe('empty');
  });

  it('rejects duplicate IDs, size/type mismatch and bent or overlapping ships in a submitted draft', () => {
    const full = createRandomBoard(), ship = full.ships[0];
    expect(rebuildPlacement([ship,ship])).toBeNull();
    expect(rebuildPlacement([{...ship,type:'submarine'}])).toBeNull();
    expect(rebuildPlacement([{...ship,positions:ship.positions.map((p,i)=> i===2 ? {row:p.row+1,col:p.col+1} : p)}])).toBeNull();
    expect(completePlacement({...full,ships:[...full.ships.slice(1),full.ships[1]]})).toBe(false);
  });

  it('refuses to mutate a confirmed game through setPlacementBoard', () => {
    const service=TestBed.inject(GameService);
    expect(service.setPlacementBoard(createRandomBoard())).toBe(true);
    service.startGame(); const confirmed = service.playerBoard();
    expect(service.setPlacementBoard(createEmptyBoard())).toBe(false);
    expect(service.playerBoard()).toBe(confirmed);
  });

  it('offers one tab stop per board and navigates to another cell with the arrow keys', () => {
    const start=cell(0,0), right=cell(0,1);
    expect(start.tabIndex).toBe(0); expect(right.tabIndex).toBe(-1);
    start.focus(); start.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true})); fixture.detectChanges();
    expect(document.activeElement).toBe(right); expect(right.tabIndex).toBe(0); expect(start.tabIndex).toBe(-1);
    click(right); expect(action('apply').disabled).toBe(false);
  });
});
