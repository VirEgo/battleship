import { Component, Input, Output, EventEmitter, signal, computed, OnDestroy } from '@angular/core';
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
            <div class="spinner" aria-hidden="true"></div>
            <p class="waiting-text" role="status" aria-live="polite">{{ mpService.pendingText() || 'Подключение к игре…' }}</p>
            @if (mpService.connecting()) {
              <p class="hint connection-hint">Первый запуск сервера может занять до 75 секунд. Вы можете вернуться в меню в любое время.</p>
            }
          </div>
        } @else {
          <div class="lobby-body">
            <p class="intro">Создайте комнату или введите код друга.</p>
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
          <div class="spinner" aria-hidden="true"></div>
          <p class="waiting-text" role="status">Ожидание противника...</p>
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

      @if (mpService.message() && !(mpService.phase() === 'idle' && mpService.joining())) {
        <div class="message" role="status">{{ mpService.message() }}</div>
      }
    </div>
  `,
  styles: [`
    :host {
      display:block;
      width:100%;
      max-width:440px;
      color:var(--text);
    }

    .lobby {
      display:flex;
      flex-direction:column;
      gap:22px;
      padding:28px;
      background:var(--surface);
      border:1px solid var(--border);
      border-radius:var(--radius-lg);
      box-shadow:var(--shadow);
    }

    .lobby-header, .lobby-brand {
      display:flex;
      align-items:center;
      gap:10px;
      min-width:0;
    }
    .lobby-header { justify-content:space-between; }
    .lobby-icon {
      width:38px; height:38px;
      padding:8px;
      background:var(--success-soft);
      border-radius:12px;
      color:var(--accent);
      flex-shrink:0;
    }
    .lobby-title {
      font-family:var(--font-display);
      font-size:clamp(20px,4.5vw,25px);
      font-weight:700;
      letter-spacing:-.025em;
      color:var(--text);
      margin:0;
    }

    .btn-close {
      display:flex; align-items:center; justify-content:center;
      width:44px; height:44px; flex-shrink:0;
      border:1px solid var(--border-strong);
      background:var(--surface); color:var(--accent);
      border-radius:var(--radius-sm);
      cursor:pointer; transition:background .18s ease;
    }
    .btn-close:hover { background:var(--surface-alt); }

    .lobby-body { display:flex; flex-direction:column; gap:16px; }
    .intro { font-size:14px; color:var(--text-secondary); }
    .btn-primary, .btn-secondary {
      display:flex; align-items:center; justify-content:center;
      gap:8px; min-height:46px; padding:10px 20px;
      border-radius:var(--radius-sm); font-size:14px; font-weight:700;
      cursor:pointer; transition:background .18s ease, border-color .18s ease;
    }
    .btn-primary { background:var(--accent); color:var(--on-accent); border:1px solid var(--accent); }
    .btn-primary:hover { background:var(--accent-hover); }
    .btn-secondary {
      border:1px solid var(--border-strong); background:var(--surface-alt); color:var(--text);
      white-space:nowrap; flex-shrink:0;
    }
    .btn-secondary:hover:not(:disabled) { background:var(--success-soft); border-color:var(--accent); }
    .btn-secondary:disabled { background:#eeeae0; color:var(--text-tertiary); opacity:1; cursor:not-allowed; }
    .btn-secondary.small { min-height:44px; padding:8px 14px; font-size:13px; }

    .divider {
      display:flex; align-items:center; gap:12px;
      color:var(--text-secondary); font-size:13px;
    }
    .divider::before,.divider::after { content:''; flex:1; height:1px; background:var(--border); }
    .join-group, .share-row { display:flex; gap:8px; width:100%; min-width:0; }
    .input {
      min-width:0; width:100%; flex:1;
      min-height:46px; padding:10px 13px;
      user-select:text; -webkit-user-select:text;
      border:1px solid var(--border-strong); border-radius:var(--radius-sm);
      background:var(--surface); color:var(--text);
      font-size:16px; transition:border-color .18s ease;
    }
    .input:focus { outline:2px solid var(--focus); outline-offset:1px; }
    .input::placeholder { color:var(--text-tertiary); }
    .input.mono { font-variant-numeric:tabular-nums; letter-spacing:.02em; }
    .waiting-screen {
      display:flex; flex-direction:column; align-items:center;
      gap:18px; padding:8px 0; min-width:0;
    }
    .spinner {
      width:32px; height:32px;
      border:3px solid var(--border); border-top-color:var(--accent);
      border-radius:50%; animation:spin 1.2s linear infinite;
    }
    @keyframes spin { to { transform:rotate(360deg); } }
    .waiting-text { font-size:15px; color:var(--text-secondary); text-align:center; }
    .code-card {
      display:flex; flex-direction:column; align-items:center; gap:8px;
      width:100%; padding:16px;
      background:var(--success-soft); border:1px solid var(--border);
      border-radius:var(--radius-md);
    }
    .code-card-label { font-size:13px; color:var(--text-secondary); }
    .code-card-value {
      font-size:clamp(24px,6vw,32px); font-weight:750;
      letter-spacing:.18em; color:var(--text); font-variant-numeric:tabular-nums;
    }
    .hint { color:var(--text-secondary); font-size:13px; line-height:1.45; text-align:center; }
    .message {
      padding:12px 14px; border:1px solid var(--border);
      background:var(--surface-alt); border-radius:var(--radius-sm);
      color:var(--text-secondary); font-size:14px;
      text-align:center; overflow-wrap:anywhere;
    }
    .invite-share { width:100%; }

    @media (max-width:420px) {
      .lobby { padding:18px; gap:16px; }
      .join-group,.share-row { flex-direction:column; }
      .waiting-screen { padding-block:4px; gap:12px; }
      .code-card { padding:14px; }
    }
    @media (max-height:540px) and (orientation:landscape) {
      .lobby { gap:14px; padding:20px; }
      .waiting-screen { gap:10px; padding-block:0; }
    }
  `]
})
export class LobbyComponent implements OnDestroy {
  @Output() onBack = new EventEmitter<void>();

  joinCode = signal('');
  @Input() set initialCode(value: string) { this.setJoinCode(value); }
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
