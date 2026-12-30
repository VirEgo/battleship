import { ComponentFixture, TestBed } from '@angular/core/testing';
import { StatusComponent } from './status.component';

describe('StatusComponent', () => {
  let component: StatusComponent;
  let fixture: ComponentFixture<StatusComponent>;

  function create(message: string, isPlayerTurn: boolean, phase: StatusComponent['phase']) {
    TestBed.configureTestingModule({ imports: [StatusComponent] });
    fixture = TestBed.createComponent(StatusComponent);
    component = fixture.componentInstance;
    component.message = message;
    component.isPlayerTurn = isPlayerTurn;
    component.phase = phase;
    fixture.detectChanges();
    return fixture;
  }

  it('should create', () => {
    create('', true, 'placement');
    expect(component).toBeTruthy();
  });

  it('should show message', () => {
    create('Test message', true, 'playing');
    const msg = fixture.nativeElement.querySelector('.status-message');
    expect(msg.textContent.trim()).toBe('Test message');
  });

  it('should show player turn indicator', () => {
    create('msg', true, 'playing');
    const indicator = fixture.nativeElement.querySelector('.turn-badge:not(.paused-badge)');
    expect(indicator.textContent.trim()).toBe('Ваш ход');
    expect(indicator.classList.contains('player')).toBe(true);
  });

  it('should show AI turn indicator', () => {
    create('msg', false, 'playing');
    const indicator = fixture.nativeElement.querySelector('.turn-badge:not(.paused-badge)');
    expect(indicator.textContent.trim()).toBe('Ход противника');
    expect(indicator.classList.contains('ai')).toBe(true);
  });

  it('should show pause indicator when paused', () => {
    create('msg', false, 'paused');
    const indicator = fixture.nativeElement.querySelector('.paused-badge');
    expect(indicator).toBeTruthy();
    expect(indicator.textContent.trim()).toContain('Пауза');
  });

  it('should not show turn indicator when paused', () => {
    create('msg', true, 'paused');
    const indicator = fixture.nativeElement.querySelector('.turn-badge:not(.paused-badge)');
    expect(indicator).toBeNull();
  });

  it('should not show turn indicator when game over', () => {
    create('msg', true, 'gameOver');
    const indicator = fixture.nativeElement.querySelector('.turn-badge:not(.paused-badge)');
    expect(indicator).toBeNull();
  });

  it('should have paused class when paused', () => {
    create('msg', true, 'paused');
    const status = fixture.nativeElement.querySelector('.status');
    expect(status.classList.contains('paused')).toBe(true);
  });
});
