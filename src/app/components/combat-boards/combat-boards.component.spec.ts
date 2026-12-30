import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { createEmptyBoard } from '../../models/fleet';
import { CombatBoardsComponent } from './combat-boards.component';

describe('adaptive combat workspace', () => {
  let fixture: ComponentFixture<CombatBoardsComponent>;
  let media: EventTarget & { matches: boolean };
  let screen: HTMLElement;

  beforeEach(() => {
    media = Object.assign(new EventTarget(), { matches: true });
    vi.stubGlobal('matchMedia', () => media);
    TestBed.configureTestingModule({ imports: [CombatBoardsComponent] });
    fixture = TestBed.createComponent(CombatBoardsComponent);
    fixture.componentRef.setInput('ownBoard', createEmptyBoard());
    fixture.componentRef.setInput('enemyBoard', createEmptyBoard());
    fixture.componentRef.setInput('canShoot', true);
    screen = fixture.nativeElement;
    fixture.detectChanges();
  });
  afterEach(() => { fixture.destroy(); vi.unstubAllGlobals(); });
  const panels = () => [...screen.querySelectorAll<HTMLElement>('[data-board-side]')].map(e => e.dataset['boardSide']);
  const tab = (side: string) => screen.querySelector<HTMLButtonElement>('[data-board-tab="' + side + '"]')!;

  it('mounts one actionable board, permits own fleet inspection without firing and follows real turn changes', () => {
    const shot = vi.fn();
    fixture.componentInstance.shot.subscribe(shot);
    expect(panels()).toEqual(['enemy']);
    expect(tab('enemy').getAttribute('aria-pressed')).toBe('true');
    const renderer = screen.querySelector('app-board');
    screen.querySelector<HTMLButtonElement>('button.cell')!.click();
    expect(shot).toHaveBeenCalledTimes(1);
    tab('own').click();
    fixture.detectChanges();
    expect(panels()).toEqual(['own']);
    expect(screen.querySelector('app-board')).toBe(renderer);
    screen.querySelector<HTMLButtonElement>('button.cell')!.click();
    expect(shot).toHaveBeenCalledTimes(1);
    fixture.componentRef.setInput('shots', 1);
    fixture.componentRef.setInput('canShoot', false);
    fixture.detectChanges();
    expect(panels()).toEqual(['own']);
    fixture.componentRef.setInput('myTurn', false);
    fixture.detectChanges();
    expect(tab('own').getAttribute('aria-pressed')).toBe('true');
    fixture.componentRef.setInput('myTurn', true);
    fixture.detectChanges();
    expect(panels()).toEqual(['enemy']);
  });

  it('shows two boards on wide pointers, returning to one without resetting the inspected side', () => {
    tab('own').click();
    fixture.detectChanges();
    media.matches = false;
    media.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(panels()).toEqual(['own', 'enemy']);
    expect(screen.querySelectorAll('app-board').length).toBe(2);
    expect(tab('own')).toBeNull();
    media.matches = true;
    media.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(panels()).toEqual(['own']);
  });
});
