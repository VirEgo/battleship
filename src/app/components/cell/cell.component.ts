import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Cell } from '../../models/cell.model';

@Component({
  selector: 'app-cell',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div
      class="cell"
      [class.ship]="cell.state === 'ship'"
      [class.miss]="cell.state === 'miss'"
      [class.hit]="cell.state === 'hit'"
      [class.sunk]="cell.state === 'sunk'"
      [class.clickable]="clickable"
      [class.preview]="preview"
      (click)="onClick()"
      (mouseenter)="onHover()"
      (mouseleave)="onLeave()"
    >
      @if (cell.state === 'miss') {
        <div class="marker miss-marker"></div>
      }
      @if (cell.state === 'hit') {
        <div class="marker hit-marker"></div>
      }
      @if (cell.state === 'sunk') {
        <div class="marker sunk-marker"></div>
      }
    </div>
  `,
  styles: [`
    :host {
      display: block;
    }

    .cell {
      width: clamp(30px, calc((100vw - 320px) / 24), 48px);
      height: clamp(30px, calc((100vw - 320px) / 24), 48px);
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
        width: clamp(28px, calc((100vw - 24px) / 12), 44px);
        height: clamp(28px, calc((100vw - 24px) / 12), 44px);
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
  @Output() cellClick = new EventEmitter<Cell>();
  @Output() cellHover = new EventEmitter<Cell>();
  @Output() cellLeave = new EventEmitter<Cell>();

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
