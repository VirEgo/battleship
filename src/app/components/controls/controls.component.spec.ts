import { TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { vi } from 'vitest';
import { ControlsComponent } from './controls.component';

describe('ControlsComponent', () => {
  function create(phase: ControlsComponent['phase'] = 'placement', opts: Partial<ControlsComponent> = {}) {
    TestBed.configureTestingModule({ imports: [ControlsComponent, FormsModule] });
    const fixture = TestBed.createComponent(ControlsComponent);
    const component = fixture.componentInstance;
    component.phase = phase;
    Object.assign(component, opts);
    fixture.detectChanges();
    return { fixture, component };
  }

  it('should create', () => {
    const { component } = create();
    expect(component).toBeTruthy();
  });

  describe('Placement phase', () => {
    it('should show placement controls', () => {
      const { fixture } = create('placement');
      expect(fixture.nativeElement.querySelector('.ship-grid')).toBeTruthy();
    });

    it('should show 10 ship size buttons', () => {
      const { fixture } = create('placement');
      expect(fixture.nativeElement.querySelectorAll('.ship-block').length).toBe(10);
    });

    it('should mark the actual fleet slot for out-of-order placement', () => {
      const { fixture } = create('placement', { shipsCount: 1, placedShipIds: [6] });
      const buttons = fixture.nativeElement.querySelectorAll('.ship-block');
      expect(buttons[6].disabled).toBe(true);
      expect(buttons[0].disabled).toBe(false);
    });

    it('should show orientation button', () => {
      const { fixture } = create('placement');
      expect(fixture.nativeElement.querySelector('button[title="Повернуть корабль"]')).toBeTruthy();
    });

    it('should show difficulty select', () => {
      const { fixture } = create('placement');
      expect(fixture.nativeElement.querySelector('select')).toBeTruthy();
    });

    it('should disable start button when canStart is false', () => {
      const { fixture } = create('placement', { canStart: false });
      expect(fixture.nativeElement.querySelector('.btn-primary').disabled).toBe(true);
    });

    it('should enable start button when canStart is true', () => {
      const { fixture } = create('placement', { canStart: true });
      expect(fixture.nativeElement.querySelector('.btn-primary').disabled).toBe(false);
    });

    it('should emit sizeSelect', () => {
      const { component } = create('placement');
      const spy = vi.spyOn(component.sizeSelect, 'emit');
      component.onSizeSelect(3);
      expect(spy).toHaveBeenCalledWith(3);
    });

    it('should emit orientationToggle', () => {
      const { component } = create('placement');
      const spy = vi.spyOn(component.orientationToggle, 'emit');
      component.onOrientationToggle();
      expect(spy).toHaveBeenCalled();
    });

    it('should emit difficultyChange', () => {
      const { component } = create('placement');
      const spy = vi.spyOn(component.difficultyChange, 'emit');
      component.onDifficultyChange('hard');
      expect(spy).toHaveBeenCalledWith('hard');
    });

    it('should emit randomize', () => {
      const { component } = create('placement');
      const spy = vi.spyOn(component.randomize, 'emit');
      component.onRandomize();
      expect(spy).toHaveBeenCalled();
    });

    it('should emit startGame', () => {
      const { component } = create('placement');
      const spy = vi.spyOn(component.startGame, 'emit');
      component.onStartGame();
      expect(spy).toHaveBeenCalled();
    });
  });

  describe('Playing phase', () => {
    it('should indicate the actual opponent turn', () => {
      const { fixture } = create('playing', {
        playerShots: 10, playerHits: 5, aiShots: 8, aiHits: 3,
        playerHealth: 14, aiHealth: 12, score: 100, level: 2, isPlayerTurn: false,
      });
      const banner = fixture.nativeElement.querySelector('.turn-banner');
      expect(banner.textContent.trim()).toBe('Ход противника');
      expect(banner.classList.contains('your-turn')).toBe(false);
    });

    it('should show score', () => {
      const { fixture } = create('playing', { score: 100 });
      expect(fixture.nativeElement.querySelector('.combat-section .stat-value').textContent.trim()).toBe('100');
    });

    it('should show level', () => {
      const { fixture } = create('gameOver', { level: 2 });
      expect(fixture.nativeElement.querySelector('.stat-row:nth-child(2) .stat-value').textContent.trim()).toBe('2');
    });

    it('should show pause button', () => {
      const { fixture } = create('playing');
      expect(fixture.nativeElement.querySelector('.btn-secondary').textContent.trim()).toContain('Пауза');
    });

    it('should emit pause', () => {
      const { component } = create('playing');
      const spy = vi.spyOn(component.pause, 'emit');
      component.onPause();
      expect(spy).toHaveBeenCalled();
    });

    it('should emit restart', () => {
      const { component } = create('playing');
      const spy = vi.spyOn(component.restart, 'emit');
      component.onRestart();
      expect(spy).toHaveBeenCalled();
    });
  });

  describe('Game over phase', () => {
    it('should show victory message', () => {
      const { fixture } = create('gameOver', { winner: 'player', playerShots: 30, playerHits: 17, score: 500, level: 1 });
      expect(fixture.nativeElement.querySelector('.result-banner').textContent.trim()).toBe('Победа!');
    });

    it('should show defeat message', () => {
      const { fixture } = create('gameOver', { winner: 'ai', playerShots: 30, playerHits: 5, score: 100, level: 1 });
      expect(fixture.nativeElement.querySelector('.result-banner').textContent.trim()).toBe('Поражение');
    });

    it('should emit nextLevel', () => {
      const { component } = create('gameOver', { winner: 'player', playerShots: 30, playerHits: 17, score: 500, level: 1 });
      const spy = vi.spyOn(component.nextLevel, 'emit');
      component.onNextLevel();
      expect(spy).toHaveBeenCalled();
    });
  });

  describe('Paused phase', () => {
    it('should emit resume', () => {
      const { component } = create('paused');
      const spy = vi.spyOn(component.resume, 'emit');
      component.onResume();
      expect(spy).toHaveBeenCalled();
    });
  });
});
