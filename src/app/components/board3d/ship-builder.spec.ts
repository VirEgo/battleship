import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { SHIP_CONFIGS, Ship } from '../../models/ship.model';
import { ShipBuilder } from './ship-builder';
import { disposeObjectTree } from './dispose-object-tree';

const models: Ship[] = [...SHIP_CONFIGS, {type: 'carrier' as const, size: 5}].map((s, id) => ({
  ...s, id, positions: [], hits: 0, isHorizontal: true, isSunk: false,
}));
const meshes = (g: THREE.Group) => g.children as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[];
const triangles = (g: THREE.Group) => meshes(g).reduce((sum, m) => sum + m.geometry.index!.count / 3, 0);

describe('ShipBuilder: bounded board pieces', () => {
  it('keeps every silhouette (including compact pieces) inside its board footprint in both orientations', () => {
    for (const ship of models) for (const quality of ['compact', 'detailed'] as const) {
      const g = ShipBuilder.buildShip(ship, quality);
      const b = new THREE.Box3().setFromObject(g);
      expect(b.min.x).toBeGreaterThan(-ship.size / 2);
      expect(b.max.x).toBeLessThan(ship.size / 2);
      expect(b.max.x - b.min.x).toBeGreaterThan(ship.size - .24);
      expect(b.max.z - b.min.z).toBeLessThan(1);
      expect(b.max.y).toBeLessThan(.65);
      g.rotation.y = Math.PI / 2;
      expect(new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3()).z).toBeCloseTo(b.max.x - b.min.x);
      disposeObjectTree(g);
    }
  });

  it('batches all colored surfaces into two physically lit meshes and fits a mobile triangle budget', () => {
    let fullFaces = 0, compactFaces = 0;
    for (const ship of models) {
      const full = ShipBuilder.buildShip(ship), compact = ShipBuilder.buildShip(ship, 'compact');
      for (const g of [full, compact]) {
        expect(meshes(g)).toHaveLength(2);
        for (const m of meshes(g)) {
          expect(m.material.isMeshStandardMaterial).toBe(true);
          expect(m.material.vertexColors).toBe(true);
          expect(m.geometry.groups).toHaveLength(0);
          for (const field of ['position','normal','color'])
            expect(Array.from(m.geometry.getAttribute(field).array).every(Number.isFinite)).toBe(true);
          expect(Math.max(...m.geometry.getIndex()!.array)).toBeLessThan(m.geometry.getAttribute('position').count);
        }
      }
      expect(triangles(compact)).toBeLessThan(triangles(full));
      fullFaces += triangles(full);
      compactFaces += triangles(compact);
      disposeObjectTree(full); disposeObjectTree(compact);
    }
    expect(fullFaces).toBeLessThan(14_000);
    expect(compactFaces).toBeLessThan(fullFaces * .85);
  });

  it('front-face raycasts hit the deck, underside and outward-facing hull normals (no DoubleSide)', () => {
    for (const ship of models) {
      const group = ShipBuilder.buildShip(ship, 'compact');
      group.updateMatrixWorld(true);
      expect(meshes(group).every(m => m.material.side === THREE.FrontSide)).toBe(true);
      const surfaces = [
        [new THREE.Vector3(-.39 * (ship.size-.12), 2, 0), new THREE.Vector3(0,-1,0)],
        [new THREE.Vector3(-.39 * (ship.size-.12),-2, 0), new THREE.Vector3(0, 1,0)],
        [new THREE.Vector3(0,.07, 2), new THREE.Vector3(0,0,-1)],
        [new THREE.Vector3(0,.07,-2), new THREE.Vector3(0,0, 1)],
      ] as const;
      for (const [origin, direction] of surfaces) {
        const first = new THREE.Raycaster(origin,direction).intersectObject(group,true)[0];
        expect(first, ship.type).toBeDefined();
        expect(first.face!.normal.dot(direction)).toBeLessThan(-.25);
        if (direction.z !== 0) expect(first.point.z * origin.z).toBeGreaterThan(0);
        else expect(first.point.y * origin.y).toBeGreaterThan(0);
      }
      disposeObjectTree(group);
    }
  });

  it('allows independent sunk tint and complete disposal without affecting another ship', () => {
    const a = ShipBuilder.buildShip(models[0]), b = ShipBuilder.buildShip(models[0]);
    const listeners = meshes(a).flatMap(m => [m.material, m.geometry]).map(r => vi.spyOn(r, 'dispose'));
    const intact = meshes(b).map(m => vi.spyOn(m.geometry, 'dispose'));
    meshes(a)[0].material.color.multiplyScalar(.5);
    expect(meshes(b)[0].material.color.getHex()).toBe(0xffffff);
    disposeObjectTree(a);
    for (const listener of listeners) expect(listener).toHaveBeenCalledOnce();
    for (const listener of intact) expect(listener).not.toHaveBeenCalled();
    disposeObjectTree(b);
  });
});
