import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-status',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="status" role="status" aria-live="polite" aria-atomic="true" [class.paused]="phase === 'paused'">
      <div class="status-message">{{ message }}</div>
      @if (phase === 'playing') {
        <div class="turn-badge" [class.player]="isPlayerTurn" [class.ai]="!isPlayerTurn">
          <div class="turn-badge-dot"></div>
          {{ isPlayerTurn ? 'Ваш ход' : 'Ход противника' }}
        </div>
      }
      @if (phase === 'paused') {
        <div class="turn-badge paused-badge">
          <div class="turn-badge-dot"></div>
          Пауза
        </div>
      }
    </div>
  `,
  styles: [`

    :host {
      display:flex;
      align-items:center;
      min-width:0;
      max-width:100%;
    }

    .status {
      display:flex;
      align-items:center;
      flex-wrap:wrap;
      gap:4px 10px;
      min-width:0;
      padding:4px 0;
    }

    .status-message {
      min-width:0;
      max-width:46ch;
      font-size:13px;
      line-height:1.35;
      color:var(--text-secondary);
      font-weight:550;
      overflow-wrap:anywhere;
    }

    .turn-badge {
      flex-shrink:0;
      display:flex;
      align-items:center;
      gap:6px;
      padding:5px 10px;
      border:1px solid var(--border);
      border-radius:999px;
      font-size:12px;
      font-weight:650;
      white-space:nowrap;
      color:var(--text-secondary);
      background:var(--surface-alt);
    }

    .turn-badge.player {
      background:var(--success-soft);
      color:var(--accent);
      border-color:var(--border-strong);
    }

    .turn-badge-dot {
      flex:none;
      width:7px;
      height:7px;
      border-radius:50%;
      background:currentColor;
    }

    .turn-badge.paused-badge {
      background:var(--danger-soft);
      color:var(--danger);
    }

    @media (min-width:1180px) {
      .status-message { max-width:60ch; font-size:15px; }
      .turn-badge { font-size:13px; }
    }

    @media (max-width:650px) {
      .status { width:100%; padding:3px 0; gap:4px 8px; }
      .status-message { flex:1 1 110px; max-width:none; font-size:12px; }
      .turn-badge { font-size:11px; padding:4px 8px; }
    }
  `]
})
export class StatusComponent {
  @Input() message = '';
  @Input() isPlayerTurn = true;
  @Input() phase: 'placement' | 'playing' | 'paused' | 'gameOver' = 'placement';
}
