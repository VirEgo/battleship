import { Component, Output, EventEmitter, signal, computed, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MultiplayerService } from '../../services/multiplayer.service';

@Component({
  selector: 'app-lobby',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="lobby">
      <div class="lobby-header">
        <div class="lobby-brand">
          <svg class="lobby-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>
          </svg>
          <h2 class="lobby-title">Мультиплеер</h2>
        </div>
        <button class="btn-close" aria-label="В меню" (click)="onBack.emit()">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="18" y1="6" x2="6" y2="18"/>
            <line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      </div>

      @if (mpService.phase() === 'idle') {
        @if (mpService.joining()) {
          <div class="waiting-screen">
            <div class="spinner"></div>
            <p class="waiting-text">Подключение к игре...</p>
          </div>
        } @else {
          <div class="lobby-body">
            <button class="btn-primary" (click)="createRoom()">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="3" y="3" width="7" height="7"/>
                <rect x="14" y="3" width="7" height="7"/>
                <rect x="14" y="14" width="7" height="7"/>
                <rect x="3" y="14" width="7" height="7"/>
              </svg>
              Создать комнату
            </button>

            <div class="divider"><span>или</span></div>

            <div class="join-group">
              <input
                class="input"
                type="text"
                placeholder="Код комнаты"
                aria-label="Код комнаты"
                autocapitalize="characters"
                autocomplete="off"
                spellcheck="false"
                [ngModel]="joinCode()"
                (ngModelChange)="setJoinCode($event)"
                maxlength="6"
                (keyup.enter)="joinRoom()"
              />
              <button
                class="btn-secondary"
                [disabled]="!validCode()"
                (click)="joinRoom()"
              >
                Войти
              </button>
            </div>
          </div>
        }
      }

      @if (mpService.phase() === 'waiting') {
        <div class="waiting-screen">
          <div class="spinner"></div>
          <p class="waiting-text">Ожидание противника...</p>
          <div class="code-card">
            <span class="code-card-label">Код комнаты</span>
            <span class="code-card-value">{{ mpService.roomCode() }}</span>
          </div>
          <div class="share-row">
            <input #invite class="input mono" aria-label="Ссылка на комнату" [value]="getShareUrl()" readonly (click)="invite.select()" />
            <button class="btn-secondary small" (click)="copyCode(invite)">
              {{ copied() ? 'Скопировано' : 'Копировать' }}
            </button>
          </div>
          @if (canShare) {
            <button type="button" class="btn-primary invite-share" (click)="shareInvite()">Поделиться ссылкой</button>
          }
          <p class="hint" aria-live="polite">{{ copyHint() || 'Отправьте ссылку другу для подключения' }}</p>
        </div>
      }

      @if (mpService.phase() === 'placement' || mpService.phase() === 'playing' || mpService.phase() === 'gameOver') {
        <ng-content></ng-content>
      }

      @if (mpService.message()) {
        <div class="message" role="status">{{ mpService.message() }}</div>
      }
    </div>
  `,
  styles: [`
    :host {
      --bg: #2a2218;
      --surface: #3a3228;
      --surface-alt: #2e2820;
      --border: rgba(100, 85, 65, 0.4);
      --border-strong: rgba(100, 85, 65, 0.6);
      --accent: #c07060;
      --accent-hover: #b06050;
      --gold: #d09050;
      --danger: #c05050;
      --success: #5a9a8a;
      --text: #e8ddd0;
      --text-secondary: #a09080;
      --text-tertiary: #807060;
      --radius-sm: 6px;
      --radius-md: 10px;
      --radius-lg: 16px;
      display: block;
      width: 100%;
      max-width: 420px;
    }

    .lobby {
      display: flex;
      flex-direction: column;
      gap: 20px;
      padding: 24px;
      background: var(--bg);
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      backdrop-filter: blur(8px);
    }

    .lobby-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .lobby-brand {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .lobby-icon {
      width: 22px;
      height: 22px;
      color: var(--accent);
      flex-shrink: 0;
    }

    .lobby-title {
      font-size: 18px;
      font-weight: 700;
      color: var(--text);
      margin: 0;
    }

    .btn-close {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 44px;
      height: 44px;
      flex-shrink: 0;
      border: 1px solid var(--border);
      background: transparent;
      color: var(--text-secondary);
      border-radius: var(--radius-sm);
      cursor: pointer;
      transition: all 0.2s;
    }

    .btn-close:hover {
      color: var(--text);
      border-color: rgba(100, 85, 65, 0.4);
    }

    .lobby-body {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .btn-primary {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 12px 24px;
      border: none;
      border-radius: var(--radius-sm);
      background: var(--accent);
      color: #e8ddd0;
      font-size: 15px;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.2s;
      min-height: 46px;
    }

    .btn-primary:hover {
      background: var(--accent-hover);
      transform: translateY(-1px);
      box-shadow: 0 4px 16px rgba(192, 112, 96, 0.25);
    }

    .btn-secondary {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      padding: 10px 20px;
      border: 1px solid var(--border);
      background: transparent;
      color: var(--text-secondary);
      border-radius: var(--radius-sm);
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.2s;
      white-space: nowrap;
      min-height: 46px;
    }

    .btn-secondary:hover:not(:disabled) {
      border-color: rgba(192, 112, 96, 0.3);
      color: var(--text);
      background: var(--surface);
    }

    .btn-secondary:disabled {
      opacity: 0.35;
      cursor: not-allowed;
    }

    .btn-secondary.small {
      min-height: 44px;
      padding: 6px 14px;
      font-size: 12px;
    }

    .divider {
      display: flex;
      align-items: center;
      gap: 12px;
      color: var(--text-tertiary);
      font-size: 12px;
    }

    .divider::before, .divider::after {
      content: '';
      flex: 1;
      height: 1px;
      background: var(--border);
    }

    .join-group {
      display: flex;
      gap: 8px;
    }

    .input {
      min-width: 0;
      width: 100%;
      user-select: text;
      flex: 1;
      padding: 10px 14px;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--text);
      border-radius: var(--radius-sm);
      font-size: 16px;
      min-height: 46px;
      transition: border-color 0.2s;
    }

    .input::placeholder {
      color: var(--text-tertiary);
    }

    .input:focus {
      outline: none;
      border-color: var(--accent);
    }

    .input.mono {
      font-family: 'Inter', monospace;
      letter-spacing: 1px;
      font-size: 16px;
    }

    .waiting-screen {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 16px;
      padding: 16px 0;
    }

    .spinner {
      width: 36px;
      height: 36px;
      border: 3px solid rgba(100, 85, 65, 0.4);
      border-top-color: var(--accent);
      border-radius: 50%;
      animation: spin 1s linear infinite;
    }

    @keyframes spin {
      to { transform: rotate(360deg); }
    }

    .waiting-text {
      color: var(--text-secondary);
      font-size: 14px;
      margin: 0;
    }

    .code-card {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      padding: 16px 24px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius-md);
    }

    .code-card-label {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 1.5px;
      color: var(--text-tertiary);
    }

    .code-card-value {
      font-size: 28px;
      font-weight: 800;
      letter-spacing: 6px;
      color: var(--accent);
      font-family: 'Inter', monospace;
    }

    .share-row {
      display: flex;
      gap: 8px;
      width: 100%;
    }

    .hint {
      color: var(--text-tertiary);
      font-size: 12px;
      margin: 0;
      text-align: center;
    }

    .message {
      padding: 10px 14px;
      background: var(--surface);
      border-radius: var(--radius-sm);
      color: var(--text-secondary);
      font-size: 13px;
      text-align: center;
      overflow-wrap: anywhere;
    }

    .invite-share {
      width: 100%;
    }

    @media (max-width: 420px) {
      .lobby { padding: 16px; gap: 14px; }
      .join-group, .share-row { flex-direction: column; }
      .waiting-screen { padding-block: 4px; gap: 12px; }
      .code-card { width: 100%; padding: 12px; }
    }

    @media (max-height: 540px) and (orientation: landscape) {
      .lobby { gap: 12px; padding: 14px; }
      .waiting-screen { gap: 8px; padding-block: 0; }
    }
  `]
})
export class LobbyComponent implements OnDestroy {
  @Output() onBack = new EventEmitter<void>();

  joinCode = signal('');
  copied = signal(false);
  readonly copyHint = signal('');
  readonly validCode = computed(() => /^[A-Z0-9]{6}$/.test(this.joinCode().trim().toUpperCase()));
  readonly canShare = typeof navigator.share === 'function';
  private copyTimer?: ReturnType<typeof setTimeout>;
  private destroyed = false;

  constructor(public mpService: MultiplayerService) {}

  setJoinCode(value: string): void {
    this.joinCode.set(value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6));
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    if (this.copyTimer !== undefined) clearTimeout(this.copyTimer);
  }

  async createRoom(): Promise<void> {
    try {
      await this.mpService.connect();
      if (!this.destroyed) this.mpService.createRoom();
    } catch { /* The service displays connection errors. */ }
  }

  async joinRoom(): Promise<void> {
    const code = this.joinCode().trim().toUpperCase();
    if (!this.validCode()) return;
    try {
      await this.mpService.connect(code);
      if (!this.destroyed && !this.mpService.roomCode()) this.mpService.joinRoom(code);
    } catch { /* The service displays connection errors. */ }
  }

  async copyCode(input?: HTMLInputElement): Promise<void> {
    const url = this.getShareUrl();
    if (!url) return;
    if (this.copyTimer !== undefined) clearTimeout(this.copyTimer);
    this.copied.set(false);
    this.copyHint.set('');
    try {
      if (!navigator.clipboard) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(url);
      if (this.destroyed) return;
      this.copied.set(true);
      this.copyTimer = setTimeout(() => this.copied.set(false), 2000);
    } catch {
      if (this.destroyed) return;
      input?.focus();
      input?.select();
      this.copyHint.set('Ссылка выделена. Скопируйте её вручную.');
    }
  }

  async shareInvite(): Promise<void> {
    try {
      await navigator.share({ title: 'Морской бой', url: this.getShareUrl() });
    } catch (error) {
      if (!this.destroyed && (error as Error)?.name !== 'AbortError') {
        this.copyHint.set('Не удалось открыть меню. Используйте кнопку «Копировать».');
      }
    }
  }

  getShareUrl(): string {
    const code = this.mpService.roomCode();
    if (!code) return '';
    const url = new URL(document.baseURI);
    url.search = '';
    url.hash = '';
    url.searchParams.set('room', code);
    return url.href;
  }
}
