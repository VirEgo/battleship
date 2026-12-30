import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { CellComponent } from '../cell/cell.component';
import { Cell } from '../../models/cell.model';
import { Board, BOARD_SIZE } from '../../models/board.model';

@Component({
  selector: 'app-board',
  standalone: true,
  imports: [CommonModule, CellComponent],
  template: `
    <div class="board-container">
      <div class="board-label">{{ label }}</div>
      <div class="board">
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
                [cell]="getCell(ri, ci)"
                [clickable]="clickable"
                [preview]="getPreview(ri, ci)"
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
      min-height: 0;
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
      font-size: clamp(10px, 1.5vw, 13px);
      font-weight: 600;
      color: rgba(107, 120, 140, 0.8);
      margin-bottom: 4px;
      text-transform: uppercase;
      letter-spacing: 2px;
      flex-shrink: 0;
    }

    .board {
      display: flex;
      flex-direction: column;
      gap: 0;
      width: fit-content;
    }

    .header-row, .row {
      display: flex;
      gap: 0;
    }

    .corner, .header-cell, .row-header {
      width: clamp(30px, calc((100vw - 320px) / 24), 48px);
      height: clamp(30px, calc((100vw - 320px) / 24), 48px);
      display: flex;
      align-items: center;
      justify-content: center;
      color: rgba(100, 116, 139, 0.6);
      font-weight: 600;
      font-size: clamp(9px, 1.2vw, 12px);
    }

    @media (max-width: 800px) {
      .corner, .header-cell, .row-header {
        width: clamp(28px, calc((100vw - 24px) / 12), 44px);
        height: clamp(28px, calc((100vw - 24px) / 12), 44px);
      }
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

  previewCells: Set<string> = new Set();

  get rows(): number[] {
    return Array.from({ length: BOARD_SIZE }, (_, i) => i + 1);
  }

  get columns(): string[] {
    return ['А', 'Б', 'В', 'Г', 'Д', 'Е', 'Ж', 'З', 'И', 'К'];
  }

  getPreview(row: number, col: number): boolean {
    return this.previewCells.has(`${row},${col}`);
  }

  getCell(row: number, col: number): Cell {
    if (!this.board?.cells?.[row]?.[col]) {
      return { row, col, state: 'empty' };
    }
    const cell = this.board.cells[row][col];
    if (this.isEnemy && cell.state === 'ship') {
      return { ...cell, state: 'empty' };
    }
    return cell;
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
