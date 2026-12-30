import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { vi } from 'vitest';
import { LobbyComponent } from './lobby.component';
import { MultiplayerService, MultiplayerState } from '../../services/multiplayer.service';

describe('LobbyComponent', () => {
  let component: LobbyComponent;
  let fixture: ComponentFixture<LobbyComponent>;
  let mpService: MultiplayerService;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [LobbyComponent, FormsModule],
    });
    fixture = TestBed.createComponent(LobbyComponent);
    component = fixture.componentInstance;
    mpService = TestBed.inject(MultiplayerService);
    mpService['joining'].set(false);
    mpService['state'].update((s: MultiplayerState) => ({ ...s, phase: 'idle' }));
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should show lobby header', () => {
    const header = fixture.nativeElement.querySelector('.lobby-header h2');
    expect(header.textContent.trim()).toBe('Мультиплеер');
  });

  it('should show back button', () => {
    expect(fixture.nativeElement.querySelector('.btn-close')).toBeTruthy();
  });

  it('should emit onBack', () => {
    const spy = vi.spyOn(component.onBack, 'emit');
    fixture.nativeElement.querySelector('.btn-close').click();
    expect(spy).toHaveBeenCalled();
  });

  describe('Idle phase', () => {
    it('should show create room button', () => {
      expect(fixture.nativeElement.querySelector('.btn-primary').textContent.trim()).toContain('Создать');
    });

    it('should show join input', () => {
      expect(fixture.nativeElement.querySelector('input[placeholder="Код комнаты"]')).toBeTruthy();
    });

    it('should show join button', () => {
      expect(fixture.nativeElement.querySelector('.btn-secondary').textContent.trim()).toContain('Войти');
    });
  });

  describe('Joining state', () => {
    beforeEach(() => {
      mpService['joining'].set(true);
      fixture.detectChanges();
    });

    it('should show spinner when joining', () => {
      expect(fixture.nativeElement.querySelector('.spinner')).toBeTruthy();
    });

    it('should show connecting message', () => {
      expect(fixture.nativeElement.querySelector('.waiting-text').textContent.trim()).toContain('Подключение');
    });
  });


  it('renders cold-start progress and a bounded waiting hint without hiding the menu button', () => {
    mpService.joining.set(true);
    mpService.connecting.set(true);
    mpService.pendingText.set('Подключение к игре… Попытка 3');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.waiting-text').textContent).toContain('Попытка 3');
    expect(fixture.nativeElement.querySelector('.connection-hint').textContent).toContain('75 секунд');
    expect(fixture.nativeElement.querySelector('.btn-close')).toBeTruthy();
    mpService.connecting.set(false);
    mpService.joining.set(false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.connection-hint')).toBeNull();
    expect(fixture.nativeElement.querySelector('.btn-primary')).toBeTruthy();
  });

  describe('Waiting phase', () => {
    beforeEach(() => {
      mpService['state'].update((s: MultiplayerState) => ({
        ...s,
        phase: 'waiting',
        roomCode: 'ABC123',
      }));
      fixture.detectChanges();
    });

    it('should show spinner', () => {
      expect(fixture.nativeElement.querySelector('.spinner')).toBeTruthy();
    });

    it('should show waiting message', () => {
      expect(fixture.nativeElement.querySelector('.waiting-text').textContent.trim()).toContain('Ожидание');
    });

    it('should show room code', () => {
      expect(fixture.nativeElement.querySelector('.code-card-value').textContent.trim()).toBe('ABC123');
    });

    it('should show URL input', () => {
      expect(fixture.nativeElement.querySelector('input[readonly]')).toBeTruthy();
    });

    it('should show copy button', () => {
      expect(fixture.nativeElement.querySelector('.share-row button')).toBeTruthy();
    });
  });

  describe('Join code input', () => {
    it('should update joinCode signal', () => {
      component.joinCode.set('TEST');
      expect(component.joinCode()).toBe('TEST');
    });
  });

  it('normalizes pasted room codes and only enables joining for a complete code', () => {
    component.setJoinCode('aBc-1');
    fixture.detectChanges();
    expect(component.joinCode()).toBe('ABC1');
    expect(fixture.nativeElement.querySelector('.join-group button').disabled).toBe(true);
    component.setJoinCode('aBc-123456');
    fixture.detectChanges();
    expect(component.joinCode()).toBe('ABC123');
    expect(fixture.nativeElement.querySelector('.join-group button').disabled).toBe(false);
  });

  it('does not create a room when the connection finishes after leaving the lobby', async () => {
    let finish!: () => void;
    vi.spyOn(mpService, 'connect').mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const createRoom = vi.spyOn(mpService, 'createRoom');
    const pending = component.createRoom();
    fixture.destroy();
    finish();
    await pending;
    expect(createRoom).not.toHaveBeenCalled();
  });

  it('does not join twice when resuming an existing room', async () => {
    vi.spyOn(mpService, 'connect').mockResolvedValue(undefined);
    const joinRoom = vi.spyOn(mpService, 'joinRoom');
    component.setJoinCode('abc123');
    mpService['state'].update(s => ({ ...s, roomCode: 'ABC123', phase: 'waiting' }));
    await component.joinRoom();
    expect(joinRoom).not.toHaveBeenCalled();
  });

  it('offers text selection when clipboard access is unavailable', async () => {
    mpService['state'].update(s => ({ ...s, roomCode: 'ABC123', phase: 'waiting' }));
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('input[readonly]') as HTMLInputElement;
    const select = vi.spyOn(input, 'select');
    const descriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
    try {
      await component.copyCode(input);
      expect(select).toHaveBeenCalled();
      expect(component.copyHint()).toContain('Скопируйте');
    } finally {
      if (descriptor) Object.defineProperty(navigator, 'clipboard', descriptor);
      else Reflect.deleteProperty(navigator, 'clipboard');
    }
  });

  describe('Copy functionality', () => {
    it('should have getShareUrl method', () => {
      mpService['state'].update((s: MultiplayerState) => ({
        ...s,
        roomCode: 'ABC123',
      }));
      const url = component.getShareUrl();
      expect(new URL(url).searchParams.get('room')).toBe('ABC123');
      expect(new URL(url).pathname).toBe(new URL(document.baseURI).pathname);
    });
  });
});
