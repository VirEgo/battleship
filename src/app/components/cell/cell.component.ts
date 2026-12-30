import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Cell } from '../../models/cell.model';

import { BOARD_COLUMNS } from '../../models/board.model';

const STATE_LABELS: Record<Cell['state'], string> = {
  empty: 'без отметки', ship: 'корабль', miss: 'промах', hit: 'попадание', sunk: 'корабль потоплен',
};

@Component({
  selector: 'app-cell',
  standalone: true,
  imports: [CommonModule],
  template: `
    <button
      type="button"
      class="cell"
      [disabled]="!clickable"
      [attr.tabindex]="clickable ? gridTabIndex : -1"
      [attr.aria-label]="accessibleLabel"
      [class.ship]="cell.state === 'ship'"
      [class.miss]="cell.state === 'miss'"
      [class.hit]="cell.state === 'hit'"
      [class.sunk]="cell.state === 'sunk'"
      [class.clickable]="clickable"
      [class.preview]="preview"
      [class.blocked-preview]="preview && invalidPreview"
      (click)="onClick()"
      (mouseenter)="onHover()"
      (mouseleave)="onLeave()"
      (focus)="onHover()"
      (blur)="onLeave()"
    >
      @if (cell.state === 'miss') {
        <span class="marker miss-marker"></span>
      }
      @if (cell.state === 'hit') {
        <span class="marker hit-marker"></span>
      }
      @if (cell.state === 'sunk') {
        <span class="marker sunk-marker"></span>
      }
    </button>
  `,
  styles: [`
    :host {
      display: block;
    }

    .cell {
      appearance: none;
      padding: 0;
      border-radius: 0;
      width: var(--board-cell-size, clamp(30px, calc((100vw - 320px) / 24), 48px));
      height: var(--board-cell-size, clamp(30px, calc((100vw - 320px) / 24), 48px));
      border: 1px solid rgba(212, 196, 168, 0.3);
      display: flex;
      align-items: center;
      justify-content: center;
      transition: background 0.2s, border-color 0.2s, transform 0.15s;
      position: relative;
      touch-action: manipulation;
    }

    .cell:not(.ship):not(.hit):not(.sunk) {
      background: rgba(245, 235, 224, 0.6);
    }

    .cell.ship {
      background: rgba(224, 122, 95, 0.25);
      border-color: rgba(224, 122, 95, 0.4);
    }

    .cell.miss {
      background: rgba(245, 235, 224, 0.4);
    }

    .cell.hit {
      background: rgba(230, 57, 70, 0.3);
      border-color: rgba(230, 57, 70, 0.45);
      animation: hitFlash 0.4s ease-out;
    }

    .cell.sunk {
      background: rgba(42, 157, 143, 0.3);
      border-color: rgba(42, 157, 143, 0.45);
      animation: burnEffect 2s ease-in-out infinite;
      pointer-events: none;
    }

    .cell:focus-visible {
      outline: 3px solid #164873;
      outline-offset: -3px;
      z-index: 1;
    }

    .cell.clickable {
      cursor: pointer;
    }

    .cell.clickable:hover:not(.sunk) {
      background: rgba(224, 122, 95, 0.12);
      border-color: rgba(224, 122, 95, 0.35);
    }

    .cell.preview {
      background: rgba(42, 157, 143, 0.2);
      border-color: rgba(42, 157, 143, 0.5);
    }

    .cell.preview { box-shadow: inset 0 0 0 2px #56c5a5; }
    .cell.blocked-preview { box-shadow: inset 0 0 0 2px #ed846b; background-image: repeating-linear-gradient(45deg, transparent 0 5px, #b3493b80 5px 8px); }
    .marker {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      transition: transform 0.2s;
    }

    .miss-marker {
      width: 6px;
      height: 6px;
      background: darkslategrey;
    }

    .hit-marker {
      width: 12px;
      height: 12px;
      background: #e63946;
      box-shadow: 0 0 8px rgba(230, 57, 70, 0.5);
    }

    .sunk-marker {
      width: 14px;
      height: 14px;
      background: #2a9d8f;
      box-shadow: 0 0 12px rgba(42, 157, 143, 0.6);
      opacity: 0.8;
    }

    @keyframes hitFlash {
      0% { transform: scale(1.2); }
      100% { transform: scale(1); }
    }

    @keyframes burnEffect {
      0%, 100% {
        background: rgba(42, 157, 143, 0.25);
        box-shadow: inset 0 0 8px rgba(42, 157, 143, 0.15);
      }
      50% {
        background: rgba(42, 157, 143, 0.4);
        box-shadow: inset 0 0 14px rgba(42, 157, 143, 0.3);
      }
    }

    @media (max-width: 800px) {
      .cell {
        width: var(--board-cell-size, clamp(28px, calc((100vw - 24px) / 12), 44px));
        height: var(--board-cell-size, clamp(28px, calc((100vw - 24px) / 12), 44px));
      }

      .hit-marker { width: 10px; height: 10px; }
      .sunk-marker { width: 12px; height: 12px; }
    }
  `]
})
export class CellComponent {
  @Input() cell!: Cell;
  @Input() clickable = false;
  @Input() preview = false;
  @Input() gridTabIndex = 0;
  @Input() invalidPreview = false;
  @Output() cellClick = new EventEmitter<Cell>();
  @Output() cellHover = new EventEmitter<Cell>();
  @Output() cellLeave = new EventEmitter<Cell>();

  get accessibleLabel(): string {
    return `${BOARD_COLUMNS[this.cell.col]}${this.cell.row + 1}: ${STATE_LABELS[this.cell.state]}`;
  }

  onClick(): void {
    if (this.clickable) {
      this.cellClick.emit(this.cell);
    }
  }

  onHover(): void {
    this.cellHover.emit(this.cell);
  }

  onLeave(): void {
    this.cellLeave.emit(this.cell);
  }
}
