import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { CellComponent } from './cell.component';
import { Cell } from '../../models/cell.model';

describe('CellComponent', () => {
  let component: CellComponent;
  let fixture: ComponentFixture<CellComponent>;

  function create(state: Cell['state'], clickable = false, preview = false) {
    TestBed.configureTestingModule({ imports: [CellComponent] });
    fixture = TestBed.createComponent(CellComponent);
    component = fixture.componentInstance;
    component.cell = { row: 0, col: 0, state };
    component.clickable = clickable;
    component.preview = preview;
    fixture.detectChanges();
    return fixture;
  }

  it('should create', () => {
    create('empty');
    expect(component).toBeTruthy();
  });

  it('should render empty cell', () => {
    create('empty');
    const cell = fixture.nativeElement.querySelector('.cell');
    expect(cell.classList.contains('ship')).toBe(false);
    expect(cell.classList.contains('miss')).toBe(false);
    expect(cell.classList.contains('hit')).toBe(false);
    expect(cell.classList.contains('sunk')).toBe(false);
  });

  it('should render ship cell', () => {
    create('ship');
    const cell = fixture.nativeElement.querySelector('.cell');
    expect(cell.classList.contains('ship')).toBe(true);
  });

  it('should render miss cell with marker', () => {
    create('miss');
    const cell = fixture.nativeElement.querySelector('.cell');
    expect(cell.classList.contains('miss')).toBe(true);
    expect(fixture.nativeElement.querySelector('.miss-marker')).toBeTruthy();
  });

  it('should render hit cell with marker', () => {
    create('hit');
    const cell = fixture.nativeElement.querySelector('.cell');
    expect(cell.classList.contains('hit')).toBe(true);
    expect(fixture.nativeElement.querySelector('.hit-marker')).toBeTruthy();
  });

  it('should render sunk cell with marker', () => {
    create('sunk');
    const cell = fixture.nativeElement.querySelector('.cell');
    expect(cell.classList.contains('sunk')).toBe(true);
    expect(fixture.nativeElement.querySelector('.sunk-marker')).toBeTruthy();
  });

  it('keeps state markers decorative and accessible names on native buttons', () => {
    create('miss', true);
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button.cell');
    for (const state of ['miss', 'hit', 'sunk'] as const) {
      fixture.componentRef.setInput('cell', { row: 0, col: 0, state });
      fixture.detectChanges();
      expect(button.querySelector('.' + state + '-marker')?.getAttribute('aria-hidden')).toBe('true');
      expect(button.getAttribute('aria-label')).toBe(component.accessibleLabel);
    }
  });

  it('adds a separate blocked marker only when the cell is previewed', () => {
    create('empty', true, true);
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button.cell');
    expect(button.classList.contains('preview')).toBe(true);
    expect(button.classList.contains('blocked-preview')).toBe(false);
    fixture.componentRef.setInput('invalidPreview', true);
    fixture.detectChanges();
    expect(button.classList.contains('blocked-preview')).toBe(true);
    fixture.componentRef.setInput('preview', false);
    fixture.detectChanges();
    expect(button.classList.contains('blocked-preview')).toBe(false);
  });

  it('should emit cellClick when clickable', () => {
    create('empty', true);
    const spy = vi.spyOn(component.cellClick, 'emit');
    component.onClick();
    expect(spy).toHaveBeenCalledWith(component.cell);
  });

  it('should not emit cellClick when not clickable', () => {
    create('empty', false);
    const spy = vi.spyOn(component.cellClick, 'emit');
    component.onClick();
    expect(spy).not.toHaveBeenCalled();
  });

  it('should emit cellHover on hover', () => {
    create('empty');
    const spy = vi.spyOn(component.cellHover, 'emit');
    component.onHover();
    expect(spy).toHaveBeenCalledWith(component.cell);
  });

  it('should emit cellLeave on leave', () => {
    create('empty');
    const spy = vi.spyOn(component.cellLeave, 'emit');
    component.onLeave();
    expect(spy).toHaveBeenCalledWith(component.cell);
  });

  it('exposes an enabled, named native button for keyboard play', () => {
    create('ship', true);
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button.cell');
    expect(button.type).toBe('button');
    expect(button.disabled).toBe(false);
    expect(button.getAttribute('aria-label')).toBe('А1: корабль');
    const clicked = vi.spyOn(component.cellClick, 'emit');
    button.click();
    expect(clicked).toHaveBeenCalledWith(component.cell);
  });

  it('disables the native button on an inactive board', () => {
    create('empty', false);
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button.cell');
    expect(button.disabled).toBe(true);
    const clicked = vi.spyOn(component.cellClick, 'emit');
    button.click();
    expect(clicked).not.toHaveBeenCalled();
  });

  it('should have clickable class when clickable', () => {
    create('empty', true);
    const cell = fixture.nativeElement.querySelector('.cell');
    expect(cell.classList.contains('clickable')).toBe(true);
  });

  it('should have preview class when preview', () => {
    create('empty', false, true);
    const cell = fixture.nativeElement.querySelector('.cell');
    expect(cell.classList.contains('preview')).toBe(true);
  });
});
