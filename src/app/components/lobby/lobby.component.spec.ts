import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { vi } from 'vitest';
import { LobbyComponent } from './lobby.component';
import { MultiplayerService } from '../../services/multiplayer.service';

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
    (mpService as any)['state'].update(s => ({ ...s, phase: 'idle' }));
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
    expect(fixture.nativeElement.querySelector('.btn-back')).toBeTruthy();
  });

  it('should emit onBack', () => {
    const spy = vi.spyOn(component.onBack, 'emit');
    component.onBack.emit();
    expect(spy).toHaveBeenCalled();
  });

  describe('Idle phase', () => {
    it('should show create room button', () => {
      expect(fixture.nativeElement.querySelector('.btn-primary').textContent.trim()).toContain('Создать');
    });

    it('should show join input', () => {
      expect(fixture.nativeElement.querySelector('.code-input')).toBeTruthy();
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

  describe('Waiting phase', () => {
    beforeEach(() => {
      (mpService as any)['state'].update(s => ({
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
      expect(fixture.nativeElement.querySelector('.code-value').textContent.trim()).toBe('ABC123');
    });

    it('should show URL input', () => {
      expect(fixture.nativeElement.querySelector('.url-input')).toBeTruthy();
    });

    it('should show copy button', () => {
      expect(fixture.nativeElement.querySelector('.btn-copy')).toBeTruthy();
    });
  });

  describe('Join code input', () => {
    it('should update joinCode signal', () => {
      component.joinCode.set('TEST');
      expect(component.joinCode()).toBe('TEST');
    });
  });

  describe('Copy functionality', () => {
    it('should have getShareUrl method', () => {
      (mpService as any)['state'].update(s => ({
        ...s,
        roomCode: 'ABC123',
      }));
      const url = component.getShareUrl();
      expect(url).toContain('ABC123');
    });
  });
});
