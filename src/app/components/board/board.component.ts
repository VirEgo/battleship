import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { CellComponent } from '../cell/cell.component';
import { Cell } from '../../models/cell.model';
import { Board, BOARD_COLUMNS, BOARD_SIZE } from '../../models/board.model';

@Component({
  selector: 'app-board',
  standalone: true,
  imports: [CommonModule, CellComponent],
  template: `
    <div class="board-container">
      <div class="board-label">{{ label }}</div>
      <div class="board" (keydown)="onBoardKey($event)" (focusin)="onFocusCell($event)">
        <div class="header-row">
          <div class="corner"></div>
          @for (col of columns; track col; let ci = $index) {
            <div class="header-cell">{{ col }}</div>
          }
        </div>
        @for (row of rows; track row; let ri = $index) {
          <div class="row">
            <div class="row-header">{{ row }}</div>
            @for (col of columns; track col; let ci = $index) {
              <app-cell
                [attr.data-row]="ri" [attr.data-col]="ci"
                [gridTabIndex]="ri === activeRow && ci === activeCol ? 0 : -1"
                [cell]="getCell(ri, ci)"
                [shipConnections]="getShipConnections(ri, ci)"
                [clickable]="clickable"
                [preview]="getPreview(ri, ci)"
                [invalidPreview]="invalidPreview"
                (cellClick)="onCellClick($event)"
                (cellHover)="onCellHover($event)"
                (cellLeave)="onCellLeave($event)"
              />
            }
          </div>
        }
      </div>
    </div>
  `,
  styles: [`
    :host {
      display: block;
      width: 100%;
      height: 100%;
      min-width: 0;
      min-height: 0;
      /* Parent layouts may size the board against their content container. */
      --board-unit: var(--board-cell-size, min(48px, calc((100vw - 32px) / 11)));
      --board-grid-line: #587f74;
    }

    .board-container {
      display: flex;
      flex-direction: column;
      align-items: center;
      width: 100%;
      height: 100%;
      min-height: 0;
    }

    .board-label {
      font-size: clamp(13px, 1.65vw, 16px);
      font-weight: 700;
      color: var(--text, #294c4a);
      margin-bottom: 5px;
      letter-spacing: .025em;
      flex-shrink: 0;
      text-align: center;
    }

    .board {
      display: flex;
      flex-direction: column;
      width: fit-content;
      font-variant-numeric: tabular-nums;
    }

    .header-row, .row {
      display: flex;
    }

    .corner, .header-cell, .row-header {
      flex: 0 0 var(--board-unit);
      width: var(--board-unit);
      height: var(--board-unit);
      display: flex;
      align-items: center;
      justify-content: center;
      color: var(--text, #294c4a);
      font-weight: 600;
      font-size: clamp(11px, calc(var(--board-unit) * .42), 20px);
    }
  `]
})
export class BoardComponent {
  @Input() board!: Board;
  @Input() label = '';
  @Input() clickable = false;
  @Input() isEnemy = false;
  @Output() cellClicked = new EventEmitter<Cell>();
  @Output() cellHovered = new EventEmitter<Cell>();
  @Output() cellLeft = new EventEmitter<Cell>();

  @Input() invalidPreview = false;
  @Input() set highlightedCells(cells: {row: number; col: number}[]) { this.setPreviewCells(cells); }
  previewCells: Set<string> = new Set();

  activeRow = 0;
  activeCol = 0;

  onFocusCell(event: FocusEvent): void {
    const cell = event.target instanceof Element && event.target.closest<HTMLElement>('app-cell');
    if (!cell) return;
    this.activeRow = Number(cell.dataset['row']);
    this.activeCol = Number(cell.dataset['col']);
  }

  onBoardKey(event: KeyboardEvent): void {
    if (!this.clickable || event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey) return;
    const steps: Record<string, readonly [number, number]> = {
      ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1],
    };
    const delta = steps[event.key];
    if (!delta && event.key !== 'Home' && event.key !== 'End') return;
    event.preventDefault();
    let row = this.activeRow, col = this.activeCol;
    if (delta) { row += delta[0]; col += delta[1]; }
    else col = event.key === 'Home' ? 0 : BOARD_SIZE - 1;
    row = Math.max(0, Math.min(BOARD_SIZE - 1, row));
    col = Math.max(0, Math.min(BOARD_SIZE - 1, col));
    const host = event.currentTarget as HTMLElement;
    host.querySelector<HTMLButtonElement>('app-cell[data-row="' + row + '"][data-col="' + col + '"] button')?.focus();
  }

  readonly rows = Array.from({ length: BOARD_SIZE }, (_, i) => i + 1);
  readonly columns = BOARD_COLUMNS;

  getPreview(row: number, col: number): boolean {
    return this.previewCells.has(`${row},${col}`);
  }

  getCell(row: number, col: number): Cell {
    if (!this.board?.cells?.[row]?.[col]) {
      return { row, col, state: 'empty' };
    }
    const cell = this.board.cells[row][col];
    if (this.isEnemy && cell.state === 'ship') {
      return { row, col, state: 'empty' };
    }
    return cell;
  }

  /** Join adjacent, publicly visible own ship tiles into a single tabletop piece.
   * Enemy geometry is never considered, including the neighbours of a hit. */
  getShipConnections(row: number, col: number): string {
    if (this.isEnemy) return '';
    const cell = this.board?.cells?.[row]?.[col];
    if (cell?.state !== 'ship' || cell.shipId === undefined) return '';
    const connected = (r: number, c: number) => {
      const other = this.board.cells[r]?.[c];
      return other?.state === 'ship' && other.shipId === cell.shipId;
    };
    return (connected(row - 1, col) ? 'n' : '') +
           (connected(row + 1, col) ? 's' : '') +
           (connected(row, col - 1) ? 'w' : '') +
           (connected(row, col + 1) ? 'e' : '');
  }

  setPreviewCells(cells: { row: number; col: number }[]): void {
    this.previewCells.clear();
    cells.forEach((c) => this.previewCells.add(`${c.row},${c.col}`));
  }

  clearPreview(): void {
    this.previewCells.clear();
  }

  onCellClick(cell: Cell): void {
    this.cellClicked.emit(cell);
  }

  onCellHover(cell: Cell): void {
    this.cellHovered.emit(cell);
  }

  onCellLeave(cell: Cell): void {
    this.cellLeft.emit(cell);
  }
}
