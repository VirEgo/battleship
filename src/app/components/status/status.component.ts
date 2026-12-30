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
      display: flex;
      align-items: center;
    }

    .status {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 4px 0;
    }

    .status-message {
      font-size: 13px;
      color: rgba(160, 144, 128, 0.9);
      font-weight: 500;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 320px;
    }

    .turn-badge {
      flex-shrink: 0;
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 4px 12px;
      border-radius: 20px;
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
    }

    .turn-badge.player {
      background: rgba(90, 154, 138, 0.15);
      color: #5a9a8a;
    }

    .turn-badge.player .turn-badge-dot {
      background: #5a9a8a;
      box-shadow: 0 0 6px rgba(90, 154, 138, 0.5);
    }

    .turn-badge.ai {
      background: rgba(160, 144, 128, 0.1);
      color: rgba(160, 144, 128, 0.8);
    }

    .turn-badge.ai .turn-badge-dot {
      background: rgba(160, 144, 128, 0.5);
    }

    .turn-badge.paused-badge {
      background: rgba(208, 144, 80, 0.15);
      color: #d09050;
    }

    .turn-badge.paused-badge .turn-badge-dot {
      background: #d09050;
      box-shadow: 0 0 6px rgba(208, 144, 80, 0.5);
    }

    .turn-badge-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      transition: all 0.3s;
    }

    .turn-badge.player .turn-badge-dot {
      animation: dotPulse 1.5s ease-in-out infinite;
    }

    @keyframes dotPulse {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.4; }
    }

    @media (max-width: 600px) {
      .status-message {
        min-width: 0; max-width: none; white-space: normal; line-height: 1.25;
        font-size: 12px;
      }

      .turn-badge {
        font-size: 11px;
        padding: 3px 10px;
      }
    }
  `]
})
export class StatusComponent {
  @Input() message = '';
  @Input() isPlayerTurn = true;
  @Input() phase: 'placement' | 'playing' | 'paused' | 'gameOver' = 'placement';
}
