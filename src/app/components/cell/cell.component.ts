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
      [class.joins-top]="shipConnections.includes('n')"
      [class.joins-bottom]="shipConnections.includes('s')"
      [class.joins-left]="shipConnections.includes('w')"
      [class.joins-right]="shipConnections.includes('e')"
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
        <span class="marker miss-marker" aria-hidden="true"></span>
      }
      @if (cell.state === 'hit') {
        <span class="marker hit-marker" aria-hidden="true"></span>
      }
      @if (cell.state === 'sunk') {
        <span class="marker sunk-marker" aria-hidden="true"></span>
      }
    </button>
  `,
  styles: [`
    :host {
      display: block;
      flex-shrink: 0;
    }

    .cell {
      appearance: none;
      box-sizing: border-box;
      padding: 0;
      border-radius: 0;
      width: var(--board-unit, var(--board-cell-size, min(48px, calc((100vw - 32px) / 11))));
      height: var(--board-unit, var(--board-cell-size, min(48px, calc((100vw - 32px) / 11))));
      border: 0;
      border-right: 1px solid var(--board-grid-line, #587f74);
      border-bottom: 1px solid var(--board-grid-line, #587f74);
      background-color: var(--sea, #dcece8);
      display: flex;
      align-items: center;
      justify-content: center;
      position: relative;
      transition: background-color .16s ease;
      touch-action: manipulation;
      opacity: 1;
    }

    :host([data-row="0"]) .cell { border-top: 1px solid var(--board-grid-line, #587f74); }
    :host([data-col="0"]) .cell { border-left: 1px solid var(--board-grid-line, #587f74); }
    :host([data-row="0"][data-col="0"]) .cell { border-top-left-radius: 5px; }
    :host([data-row="0"][data-col="9"]) .cell { border-top-right-radius: 5px; }
    :host([data-row="9"][data-col="0"]) .cell { border-bottom-left-radius: 5px; }
    :host([data-row="9"][data-col="9"]) .cell { border-bottom-right-radius: 5px; }

    /* Wooden game pieces: individual squares still receive their own clicks. */
    .cell.ship::before {
      content: '';
      position: absolute;
      inset: 20% 14%;
      background: var(--ship, #739b90);
      border: 1px solid var(--accent, #386c63);
      border-radius: 999px;
      box-shadow: inset 0 1px 0 rgba(255, 253, 246, .48), 0 1px 1px rgba(41, 76, 74, .11);
      pointer-events: none;
    }
    .cell.ship.joins-left::before {
      left: -1px;
      border-left: 0;
      border-top-left-radius: 0;
      border-bottom-left-radius: 0;
    }
    .cell.ship.joins-right::before {
      right: -1px;
      border-right: 0;
      border-top-right-radius: 0;
      border-bottom-right-radius: 0;
    }
    .cell.ship:is(.joins-top, .joins-bottom)::before { inset-inline: 20%; }
    .cell.ship.joins-top::before {
      top: -1px;
      border-top: 0;
      border-top-left-radius: 0;
      border-top-right-radius: 0;
      box-shadow: 0 1px 1px rgba(41, 76, 74, .11);
    }
    .cell.ship.joins-bottom::before {
      bottom: -1px;
      border-bottom: 0;
      border-bottom-left-radius: 0;
      border-bottom-right-radius: 0;
    }

    .cell.hit { background-color: var(--danger-soft, #f5ded3); }
    .cell.sunk {
      background-color: var(--danger, #9c4b38);
      background-image: repeating-linear-gradient(45deg, transparent 0 4px, rgba(255,253,246,.13) 4px 5px);
      pointer-events: none;
    }

    .cell:focus-visible {
      outline: 2px solid var(--text, #294c4a);
      outline-offset: -2px;
      z-index: 2;
    }

    .cell.clickable { cursor: pointer; }
    @media (hover: hover) {
      .cell.clickable:hover:not(.sunk):not(.hit):not(.preview) {
        background-color: #c9dfd9;
      }
    }

    /* A solid outline signals a valid destination; a hatch adds a non-colour error cue. */
    .cell.preview::after {
      content: '';
      position: absolute;
      inset: 0;
      border: 2px solid var(--accent, #386c63);
      border-radius: 3px;
      background: rgba(56,108,99,.13);
      pointer-events: none;
    }
    .cell.blocked-preview::after {
      border-color: var(--danger, #9c4b38);
      background: repeating-linear-gradient(45deg,
        rgba(245,222,211,.62) 0 4px, rgba(156,75,56,.52) 4px 6px);
    }

    .marker {
      display: block;
      position: relative;
      pointer-events: none;
    }
    .miss-marker {
      width: clamp(5px, calc(var(--board-unit, 30px) * .19), 9px);
      aspect-ratio: 1;
      border-radius: 50%;
      background-color: var(--accent, #386c63);
    }
    .hit-marker, .sunk-marker {
      width: 53%;
      height: 53%;
      color: var(--danger, #9c4b38);
    }
    .sunk-marker { color: var(--surface, #fffdf6); }
    .hit-marker::before, .hit-marker::after,
    .sunk-marker::before, .sunk-marker::after {
      content: '';
      position: absolute;
      top: 50%;
      left: 50%;
      width: 100%;
      height: 2px;
      border-radius: 2px;
      background-color: currentColor;
      transform: translate(-50%, -50%) rotate(45deg);
    }
    .hit-marker::after, .sunk-marker::after {
      transform: translate(-50%, -50%) rotate(-45deg);
    }

    @media (forced-colors: active) {
      .cell.ship::before { background: ButtonText; border-color: ButtonText; }
      .cell.miss .marker { background: ButtonText; }
      .cell.hit .marker, .cell.sunk .marker { color: ButtonText; }
      :is(.hit-marker, .sunk-marker)::before,
      :is(.hit-marker, .sunk-marker)::after { background: ButtonText; }
      .cell.sunk { border: 2px dashed ButtonText; }
      .cell.preview::after { border: 2px solid Highlight; }
      .cell.blocked-preview::after { border-style: dashed; }
    }
  `]
})
export class CellComponent {
  @Input() cell!: Cell;
  @Input() clickable = false;
  @Input() preview = false;
  @Input() shipConnections = '';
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
