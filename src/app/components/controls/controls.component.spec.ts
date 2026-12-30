import { ComponentFixture, TestBed } from '@angular/core/testing';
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
      expect(fixture.nativeElement.querySelector('.placement-controls')).toBeTruthy();
    });

    it('should show 10 ship size buttons', () => {
      const { fixture } = create('placement');
      expect(fixture.nativeElement.querySelectorAll('.size-btn').length).toBe(10);
    });

    it('should show orientation button', () => {
      const { fixture } = create('placement');
      expect(fixture.nativeElement.querySelector('.orient-btn')).toBeTruthy();
    });

    it('should show difficulty select', () => {
      const { fixture } = create('placement');
      expect(fixture.nativeElement.querySelector('.difficulty-select')).toBeTruthy();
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
    it('should show health bars', () => {
      const { fixture } = create('playing', {
        playerShots: 10, playerHits: 5, aiShots: 8, aiHits: 3,
        playerHealth: 14, aiHealth: 12, score: 100, level: 2,
      });
      expect(fixture.nativeElement.querySelectorAll('.health-bar').length).toBe(2);
    });

    it('should show score', () => {
      const { fixture } = create('playing', { score: 100 });
      expect(fixture.nativeElement.querySelector('.score-value').textContent.trim()).toBe('100');
    });

    it('should show level', () => {
      const { fixture } = create('playing', { level: 2 });
      expect(fixture.nativeElement.querySelector('.level-value').textContent.trim()).toBe('2');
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
      expect(fixture.nativeElement.querySelector('.final h3').textContent.trim()).toBe('Победа!');
    });

    it('should show defeat message', () => {
      const { fixture } = create('gameOver', { winner: 'ai', playerShots: 30, playerHits: 5, score: 100, level: 1 });
      expect(fixture.nativeElement.querySelector('.final h3').textContent.trim()).toBe('Поражение!');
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
