import { ElementRef, NgZone, SimpleChange } from '@angular/core';
import * as THREE from 'three';
import { vi } from 'vitest';
import { Board, BOARD_SIZE } from '../../models/board.model';
import { Ship } from '../../models/ship.model';
import { Board3dComponent } from './board3d.component';
import { chartCameraPosition, chartFrustum, sceneBudget } from './harbor-scene';
import { disposeObjectTree } from './dispose-object-tree';
import { ShipBuilder } from './ship-builder';

function emptyBoard(): Board {
  return {
    cells: Array.from({ length: BOARD_SIZE }, (_, row) =>
      Array.from({ length: BOARD_SIZE }, (_, col) => ({ row, col, state: 'empty' }))),
    ships: [],
  };
}

function newView() {
  const view = new Board3dComponent(new NgZone({ enableLongStackTrace: false }));
  view.board = emptyBoard();
  view.containerRef = new ElementRef(document.createElement('div'));
  return view;
}

function headlessView() {
  const view = newView();
  view['scene'] = new THREE.Scene();
  view['cellGroup'] = new THREE.Group();
  view['scene'].add(view['cellGroup'], view['effectGroup']);
  view['createBoard']();
  return view;
}

const ship: Ship = {
  id: 2, type: 'destroyer', size: 2, isHorizontal: true, isSunk: false, hits: 0,
  positions: [{ row: 2, col: 3 }, { row: 2, col: 4 }],
};

describe('3D board lifecycle and shot rendering', () => {
  afterEach(() => vi.restoreAllMocks());

  it('notifies its parent when the renderer cannot start and safely tears down a partial scene', async () => {
    const view = newView();
    const unavailable = vi.fn();
    view.renderingUnavailable.subscribe(unavailable);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    view.ngAfterViewInit();
    expect(view.webglSupported()).toBe(false);
    expect(view.loading()).toBe(false);
    expect(() => view.ngOnDestroy()).not.toThrow();
    await new Promise(resolve => setTimeout(resolve, 10));
    expect(unavailable).toHaveBeenCalledTimes(1);
  });

  it('reuses unchanged models on hover, replaces moved ships, and conceals an unsunk enemy', () => {
    const view = headlessView();
    const build = vi.spyOn(ShipBuilder, 'buildShip');
    view.board.ships = [{ ...ship }];
    view.refreshShips();
    const original = view['shipMeshes'].get(ship.id)!;
    view.placementPreview = [{ row: 0, col: 2 }];
    view.refreshShips();
    expect(build).toHaveBeenCalledTimes(1);
    expect(view['shipMeshes'].get(ship.id)).toBe(original);
    view.board.ships = [{ ...ship, positions: [{ row: 1, col: 0 }, { row: 1, col: 1 }] }];
    view.refreshShips();
    expect(view['shipMeshes'].get(ship.id)).not.toBe(original);
    expect(original.parent).toBeNull();
    view.isEnemy = true;
    view.refreshShips();
    expect(view['shipMeshes'].size).toBe(0);
    view.board.ships[0].isSunk = true;
    view.refreshShips();
    expect(view['shipMeshes'].size).toBe(1);
    view.ngOnDestroy();
  });

  it('marks existing misses silently and removes both permanent and transient effects on a new round', () => {
    const view = newView();
    view['scene'] = new THREE.Scene();
    view['cellGroup'] = new THREE.Group();
    view['scene'].add(view['cellGroup'], view['effectGroup']);
    view.board.cells[0][1].state = 'miss';
    view['createBoard']();
    expect(view['effectGroup'].children.length).toBe(2);
    expect(view['missSplashSystems'].length).toBe(0);
    view.board.cells[2][4].state = 'hit';
    view.refreshShips();
    expect(view['particleSystems'].map(p => p.userData['age'])).toEqual([0, 0]);
    view.board = emptyBoard();
    view.refreshShips();
    expect(view['activeTweens']).toHaveLength(0);
    expect(view['effectGroup'].children).toHaveLength(0);
    expect(view['particleSystems']).toHaveLength(0);
    view.board.cells[0][1].state = 'miss';
    view.refreshShips();
    expect(view['missSplashSystems']).toHaveLength(1);
    view.ngOnDestroy();
  });

  it('animates the newly hit cell on either board and only the last unhit cell when a ship sinks', () => {
    for (const isEnemy of [true, false]) {
      const view = headlessView();
      view.isEnemy = isEnemy;
      const explode = vi.spyOn(view as unknown as { spawnExplosion(p: THREE.Vector3): void }, 'spawnExplosion').mockImplementation(() => {});
      view.board.cells[2][3].state = 'hit';
      view.refreshShips();
      view.board.cells[2][3].state = 'sunk';
      view.board.cells[2][4].state = 'sunk';
      view.refreshShips();
      view.refreshShips();
      expect(explode.mock.calls).toEqual([
        [view['cellMeshes'][2][3].position], [view['cellMeshes'][2][4].position],
      ]);
      view.ngOnDestroy();
    }
  });

  it('maps all 100 projected cell centers to the correct rows and columns on an offset canvas', () => {
    const view = headlessView();
    const camera = new THREE.OrthographicCamera(-12, 12, 10, -10, 0.1, 200);
    camera.position.set(15, 15, 15);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    view['scene'].updateMatrixWorld();
    view['camera'] = camera;
    const canvas = document.createElement('canvas');
    const rect = new DOMRect(80, 120, 600, 500);
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(rect);
    view['renderer'] = { domElement: canvas, dispose() {}, forceContextLoss() {} } as unknown as THREE.WebGLRenderer;
    for (const row of view['cellMeshes']) for (const cell of row) {
      const p = cell.position.clone().project(camera);
      const event = new MouseEvent('click', {
        clientX: rect.left + (p.x + 1) * rect.width / 2,
        clientY: rect.top + (1 - p.y) * rect.height / 2,
      });
      expect(view['raycast'](event)).toEqual(cell.userData);
    }
    view.ngOnDestroy();
  });

  it('does not turn a pan into a shot, accepts the next tap and removes input handlers on teardown', () => {
    const view = headlessView();
    const canvas = document.createElement('canvas');
    view.containerRef.nativeElement.appendChild(canvas);
    view['renderer'] = { domElement: canvas, dispose() {}, forceContextLoss() {} } as unknown as THREE.WebGLRenderer;
    vi.spyOn(view as unknown as { raycast(e: MouseEvent): { row: number; col: number } }, 'raycast').mockReturnValue({ row: 0, col: 0 });
    view.clickable = true;
    const fired = vi.fn();
    view.cellClicked.subscribe(fired);
    view['bindInput'](view.containerRef.nativeElement);
    const pointer = (kind: string, x: number) => {
      const e = new MouseEvent(kind, { clientX: x, button: 0, bubbles: true });
      Object.defineProperty(e, 'isPrimary', { value: true });
      view.containerRef.nativeElement.dispatchEvent(e);
    };
    pointer('pointerdown', 5); pointer('pointermove', 25); pointer('pointerup', 25); pointer('click', 25);
    expect(fired).not.toHaveBeenCalled();
    pointer('pointerdown', 7); pointer('pointerup', 8); pointer('click', 8);
    expect(fired).toHaveBeenCalledTimes(1);
    view.ngOnDestroy();
    pointer('pointerdown', 7); pointer('click', 7);
    expect(fired).toHaveBeenCalledTimes(1);
  });

  it('clears direction-specific markers and never replays shots when reusing one canvas for the opposing board', () => {
    const view = headlessView();
    view.board.ships = [{...ship}];
    view.board.cells[0][0].state = 'miss';
    view.refreshShips();
    const oldMarker = view['effectGroup'].children[0];
    const explode = vi.spyOn(view as unknown as { spawnExplosion(p: THREE.Vector3): void }, 'spawnExplosion');
    view.board = emptyBoard();
    view.board.ships = [{...ship}];
    view.board.cells[0][0].state = 'hit';
    view.board.cells[1][1].state = 'miss';
    view.isEnemy = true;
    view.ngOnChanges({isEnemy: new SimpleChange(false, true, false), board: new SimpleChange(null, view.board, false)});
    expect(explode).not.toHaveBeenCalled();
    expect(view['shipMeshes'].size).toBe(0);
    expect(oldMarker.parent).toBeNull();
    expect(view['effectGroup'].children).toHaveLength(2);
    expect(view['missSplashSystems']).toHaveLength(0);
    view.ngOnDestroy();
  });

  it('preserves visible board results without particle effects for reduced motion', () => {
    const view = headlessView();
    view['reducedMotion'] = true;
    view.board.cells[0][0].state='hit';
    view.board.cells[0][1].state='miss';
    view.refreshShips();
    expect(view['cellMeshes'][0][0].visible).toBe(true);
    expect(view['effectGroup'].children).toHaveLength(2);
    expect(view['particleSystems']).toHaveLength(0);
    expect(view['missSplashSystems']).toHaveLength(0);
    view.ngOnDestroy();
  });

  it('keeps the entire board and its coordinates in view on portrait, tablet and landscape canvases', () => {
    for (const [width, height, coarse] of [[288,300,true],[348,350,true],[700,510,true],[820,450,true],[844,265,true],[560,460,false]] as const) {
      const budget=sceneBudget(coarse?width:1280,coarse,8,3);
      expect(budget.pixelRatio).toBe(coarse ? 1.35 : 1.75);
      expect(budget.fps).toBe(coarse ? 30 : 60);
      const f=chartFrustum(width,height,budget.compact);
      const camera=new THREE.OrthographicCamera(-f.width/2,f.width/2,f.height/2,-f.height/2,.1,200);
      camera.position.set(...chartCameraPosition(budget.compact));
      camera.lookAt(0,0,0);camera.updateMatrixWorld();
      const bounds=[[-5.4,-5.4],[-5.4,5.4],[5.4,-5.4],[5.4,5.4],[-6.06,-4.86],[-6.06,4.86],[-4.86,-6.06],[4.86,-6.06]];
      for (const [x,z] of bounds) {
        const p=new THREE.Vector3(x,.3,z).project(camera);
        expect(Math.abs(p.x)+.3/(f.width/2)).toBeLessThan(1);
        expect(Math.abs(p.y)+.3/(f.height/2)).toBeLessThan(1);
      }
    }
  });

  it('disposes shared mesh and line geometry, materials and label textures just once', () => {
    const group = new THREE.Group();
    const geometry = new THREE.BoxGeometry();
    const material = new THREE.MeshBasicMaterial();
    const texture = new THREE.Texture();
    const label = new THREE.SpriteMaterial({ map: texture });
    const lineMaterial = new THREE.LineBasicMaterial();
    const disposed = [geometry, material, texture, label, lineMaterial].map(resource => vi.spyOn(resource, 'dispose'));
    group.add(new THREE.Mesh(geometry, material), new THREE.Mesh(geometry, material),
      new THREE.LineSegments(geometry, lineMaterial), new THREE.Sprite(label));
    disposeObjectTree(group);
    for (const spy of disposed) expect(spy).toHaveBeenCalledTimes(1);
  });
});
