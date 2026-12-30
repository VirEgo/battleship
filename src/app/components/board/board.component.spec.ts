import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { BoardComponent } from './board.component';
import { Board, BOARD_SIZE } from '../../models/board.model';

describe('BoardComponent', () => {
  let component: BoardComponent;
  let fixture: ComponentFixture<BoardComponent>;

  function createBoard(): Board {
    const cells: Board['cells'] = [];
    for (let r = 0; r < BOARD_SIZE; r++) {
      cells[r] = [];
      for (let c = 0; c < BOARD_SIZE; c++) {
        cells[r][c] = { row: r, col: c, state: 'empty' };
      }
    }
    return { cells, ships: [] };
  }

  function create(board: Board, label = '', clickable = false, isEnemy = false) {
    TestBed.configureTestingModule({ imports: [BoardComponent] });
    fixture = TestBed.createComponent(BoardComponent);
    component = fixture.componentInstance;
    component.board = board;
    component.label = label;
    component.clickable = clickable;
    component.isEnemy = isEnemy;
    fixture.detectChanges();
    return fixture;
  }

  it('should create', () => {
    create(createBoard());
    expect(component).toBeTruthy();
  });

  it('should render 10 rows', () => {
    create(createBoard());
    const rows = fixture.nativeElement.querySelectorAll('.row');
    expect(rows.length).toBe(10);
  });

  it('should render 100 cells', () => {
    create(createBoard());
    const cells = fixture.nativeElement.querySelectorAll('.cell');
    expect(cells.length).toBe(100);
  });

  it('should render row headers 1-10', () => {
    create(createBoard());
    const headers = fixture.nativeElement.querySelectorAll('.row-header');
    expect(headers.length).toBe(10);
    expect(headers[0].textContent.trim()).toBe('1');
    expect(headers[9].textContent.trim()).toBe('10');
  });

  it('should render column headers А-К', () => {
    create(createBoard());
    const headers = fixture.nativeElement.querySelectorAll('.header-cell');
    expect(headers.length).toBe(10);
    expect(headers[0].textContent.trim()).toBe('А');
    expect(headers[9].textContent.trim()).toBe('К');
  });

  it('should show label', () => {
    create(createBoard(), 'Test Board');
    const label = fixture.nativeElement.querySelector('.board-label');
    expect(label.textContent.trim()).toBe('Test Board');
  });

  it('should return cell from board', () => {
    const board = createBoard();
    board.cells[2][3] = { row: 2, col: 3, state: 'ship' };
    create(board);
    const cell = component.getCell(2, 3);
    expect(cell.state).toBe('ship');
  });

  it('should hide ship for enemy board', () => {
    const board = createBoard();
    board.cells[2][3] = { row: 2, col: 3, state: 'ship' };
    board.cells[2][3].shipId = 2;
    create(board, '', true, true);
    const cell = component.getCell(2, 3);
    expect(cell).toEqual({ row: 2, col: 3, state: 'empty' });
    const enemyButtons = fixture.nativeElement.querySelectorAll('button.cell');
    expect(enemyButtons[23].getAttribute('aria-label')).toBe('Г3: без отметки');
  });

  it('should show hit for enemy board', () => {
    const board = createBoard();
    board.cells[2][3] = { row: 2, col: 3, state: 'hit' };
    create(board, '', false, true);
    const cell = component.getCell(2, 3);
    expect(cell.state).toBe('hit');
  });

  it('should return empty cell for missing data', () => {
    create({ cells: [], ships: [] });
    const cell = component.getCell(0, 0);
    expect(cell.state).toBe('empty');
  });

  it('should show preview cells', () => {
    create(createBoard());
    component.setPreviewCells([{ row: 0, col: 0 }, { row: 0, col: 1 }]);
    expect(component.getPreview(0, 0)).toBe(true);
    expect(component.getPreview(0, 1)).toBe(true);
    expect(component.getPreview(0, 2)).toBe(false);
  });

  it('should clear preview', () => {
    create(createBoard());
    component.setPreviewCells([{ row: 0, col: 0 }]);
    component.clearPreview();
    expect(component.getPreview(0, 0)).toBe(false);
  });

  it('should emit cellClicked', () => {
    create(createBoard());
    const spy = vi.spyOn(component.cellClicked, 'emit');
    component.onCellClick({ row: 0, col: 0, state: 'empty' });
    expect(spy).toHaveBeenCalled();
  });

  it('should emit cellHovered', () => {
    create(createBoard());
    const spy = vi.spyOn(component.cellHovered, 'emit');
    component.onCellHover({ row: 0, col: 0, state: 'empty' });
    expect(spy).toHaveBeenCalled();
  });

  it('should emit cellLeft', () => {
    create(createBoard());
    const spy = vi.spyOn(component.cellLeft, 'emit');
    component.onCellLeave({ row: 0, col: 0, state: 'empty' });
    expect(spy).toHaveBeenCalled();
  });
});
