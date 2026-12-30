import * as THREE from 'three';
import { Ship, ShipType } from '../../models/ship.model';

export type ShipDetail = 'compact' | 'detailed';
type Section = readonly [x: number, halfBeam: number];
type Style = { width: number; height: number; hull: number; cabinX: number; cabinLength: number };

const STYLES: Record<ShipType, Style> = {
  carrier:    { width: .80, height: .16, hull: 0x30475b, cabinX: -.14, cabinLength: .29 },
  battleship: { width: .72, height: .19, hull: 0x305565, cabinX:  .045, cabinLength: .36 },
  cruiser:    { width: .62, height: .16, hull: 0x276267, cabinX: -.005, cabinLength: .35 },
  destroyer:  { width: .56, height: .14, hull: 0x42596d, cabinX: -.075, cabinLength: .29 },
  submarine:  { width: .42, height: .13, hull: 0x355761, cabinX: -.10, cabinLength: .27 },
};

// Normalized plan silhouettes. The bow points along +X; the board owns orientation and visibility.
const SHIP_PLAN: readonly Section[] = [
  [-.50,.26],[-.47,.40],[-.33,.49],[.06,.50],[.22,.46],[.36,.34],[.46,.17],[.50,0],
];
const ROUND_PLAN: readonly Section[] = [
  [-.50,0],[-.46,.22],[-.32,.42],[-.15,.49],[.12,.50],[.32,.42],[.46,.23],[.50,0],
];
const CABIN_PLAN: readonly Section[] = [
  [-.50,.35],[-.43,.50],[.32,.49],[.45,.38],[.50,.20],
];
const PAINT = {
  deck: 0xcdc6a9, cream: 0xf0e3c3, roof: 0xd7d8c7, trim: 0xe9deb9,
  waterline: 0xa1513e, glass: 0x245768, metal: 0x566e72, dark: 0x233d48,
  orange: 0xe39755, tender: 0xd59d65,
};
const LIVERIES = [0xc36d51, 0x568b89, 0xd3a653, 0x8e829b];

/** One indexed buffer per finish, rather than a draw call for every window or deck marking. */
class Parts {
  readonly position: number[] = [];
  readonly normal: number[] = [];
  readonly color: number[] = [];
  readonly indices: number[] = [];

  add(g: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0): void {
    const pos = g.getAttribute('position'), norm = g.getAttribute('normal');
    const start = this.position.length / 3, rgb = new THREE.Color(color);
    for (let i = 0; i < pos.count; i++) {
      this.position.push(pos.getX(i) + x, pos.getY(i) + y, pos.getZ(i) + z);
      this.normal.push(norm.getX(i), norm.getY(i), norm.getZ(i));
      this.color.push(rgb.r, rgb.g, rgb.b);
    }
    const idx = g.getIndex();
    for (let i = 0; i < (idx?.count ?? pos.count); i++) this.indices.push(start + (idx ? idx.getX(i) : i));
    g.dispose();
  }

  finish(name: string, roughness: number, metalness: number): THREE.Mesh {
    const geometry = new THREE.BufferGeometry();
    for (const [field, values] of Object.entries({ position: this.position, normal: this.normal, color: this.color })) {
      geometry.setAttribute(field, new THREE.Float32BufferAttribute(values, 3));
    }
    geometry.setIndex(this.indices);
    geometry.computeBoundingSphere();
    const material = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness, metalness });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
}

/** Build smooth flared sides from waterline contours; top/bottom caps have separate flat normals. */
function loft(length: number, width: number, plan: readonly Section[],
              layers: readonly (readonly [y: number, lengthScale: number, widthScale: number])[]): THREE.BufferGeometry {
  const rim: Section[] = [...plan, ...plan.filter(([, z]) => z > 0).slice().reverse().map(([x, z]) => [x, -z] as const)];
  const xyz: number[] = [], idx: number[] = [], n = rim.length;
  const ring = ([y, sx, sz]: readonly [number, number, number]) => {
    for (const [x, z] of rim) xyz.push(x * length * sx, y, z * width * sz);
  };
  layers.forEach(ring);
  for (let j = 0; j + 1 < layers.length; j++) {
    for (let i = 0; i < n; i++) {
      const a = j * n + i, b = j * n + (i + 1) % n;
      idx.push(a, b, b + n, a, b + n, a + n);
    }
  }
  for (const side of [0, layers.length - 1]) {
    const layer = layers[side], start = xyz.length / 3;
    ring(layer);
    const center = xyz.length / 3;
    xyz.push(0, layer[0], 0);
    for (let i = 0; i < n; i++) {
      const a = start + i, b = start + (i + 1) % n;
      if (side === 0) idx.push(center, b, a); else idx.push(center, a, b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  geometry.setIndex(idx);
  geometry.computeVertexNormals();
  return geometry;
}

export class ShipBuilder {
  static buildShip(ship: Ship, detail: ShipDetail = 'detailed'): THREE.Group {
    const shape = STYLES[ship.type], length = ship.size - .12, width = shape.width, y = shape.height;
    const paint = new Parts(), bright = new Parts(), fine = detail === 'detailed', sub = ship.type === 'submarine';
    const livery = LIVERIES[ship.id % LIVERIES.length];
    const plan = sub ? ROUND_PLAN : SHIP_PLAN;
    const box = (p: Parts, color: number, x: number, h: number, z: number, a: number, b: number, c: number) =>
      p.add(new THREE.BoxGeometry(a, b, c), color, x, h, z);
    const cylinder = (p: Parts, color: number, x: number, h: number, z: number, r: number, height: number) =>
      p.add(new THREE.CylinderGeometry(r, r, height, fine ? 12 : 8), color, x, h, z);

    paint.add(loft(length, width, plan, [[-.065,.88,.68],[.018,.98,.93]]), PAINT.waterline);
    paint.add(loft(length, width, plan, [[.018,.98,.93],[y * .54,1,1],[y,sub ? .84 : .995,sub ? .71 : 1]]), shape.hull);
    if (!sub) {
      paint.add(loft(length, width, plan, [[y,.995,1],[y + .012,.987,.975]]), PAINT.trim);
      paint.add(loft(length, width, plan, [[y + .012,.987,.975],[y + .017,.964,.922]]), PAINT.deck);
    }

    if (sub) {
      // Carry the curvature over the crown, so the one-square piece reads as a small capsule.
      paint.add(loft(length, width, plan, [[y,.84,.71],[y+.033,.72,.52],[y+.057,.48,.21]]), shape.hull);
    }
    const base = y + (sub ? .051 : .017);
    const cx = shape.cabinX * length, cz = ship.type === 'carrier' ? width * .23 : 0;
    const cl = length * shape.cabinLength, cw = width * (ship.type === 'carrier' ? .31 : .58);
    const cabinHeight = sub ? .095 : .112;
    // A continuous tinted window band remains legible from a phone-sized board.
    paint.add(loft(cl, cw, CABIN_PLAN, [[0,1,1],[cabinHeight,.92,.89]]), sub ? shape.hull : PAINT.cream, cx, base, cz);
    bright.add(loft(cl, cw, CABIN_PLAN, [[0,.92,.89],[.044,.89,.86]]), PAINT.glass, cx, base + cabinHeight, cz);
    paint.add(loft(cl, cw, CABIN_PLAN, [[0,.96,.96],[.021,.89,.88]]), sub ? livery : PAINT.roof, cx, base + cabinHeight + .044, cz);
    if (sub) {
      cylinder(bright, PAINT.metal, cx, base + .212, 0, .018, .095);
      box(paint,livery,cx + .016,base + .261,0,.065,.028,.044);
    } else {
      const highBridge = ship.type === 'battleship' || ship.type === 'cruiser';
      const roofY = base + cabinHeight + .065;
      if (highBridge) {
        const bridgeX = cx + cl * .16, upperLength = cl * (ship.type === 'battleship' ? .46 : .62);
        paint.add(loft(upperLength,cw*.83,CABIN_PLAN,[[0,1,1],[.051,.91,.93]]), PAINT.cream, bridgeX,roofY,cz);
        bright.add(loft(upperLength,cw*.83,CABIN_PLAN,[[0,.91,.93],[.037,.89,.88]]), PAINT.glass, bridgeX,roofY+.051,cz);
        paint.add(loft(upperLength,cw*.83,CABIN_PLAN,[[0,.98,1],[.018,.90,.91]]), PAINT.roof, bridgeX,roofY+.088,cz);
        if (fine) {
          cylinder(bright,PAINT.metal,bridgeX-.10,roofY+.163,cz,.012,.118);
          box(paint,livery,bridgeX-.049,roofY+.20,cz,.103,.042,.011);
        }
      } else if (ship.type === 'destroyer') {
        // A low wheelhouse and clearly open forward deck distinguish the two-square cutter.
        paint.add(loft(cl*.56,cw*.6,ROUND_PLAN,[[0,1,1],[.035,.74,.74]]), livery, cx,roofY,cz);
      }
      const count = ship.type === 'battleship' ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const fx = length * ((ship.type === 'destroyer' ? -.32 : -.23) - i * .11);
        const r = width * .105;
        cylinder(paint, PAINT.cream, fx, base + .063, 0, r, .126);
        cylinder(paint, livery, fx, base + .138, 0, r, .024);
        cylinder(bright, PAINT.dark, fx, base + .151, 0, r * 1.03, .025);
      }
      // The broad colored hatch and deck slats identify the bow even at low detail.
      const hx = length * .31;
      paint.add(loft(length * .14, width * .42, CABIN_PLAN, [[0,1,1],[.032,.94,.92]]),livery,hx,base,0);
      if (fine) {
        for (const sign of [-1,1]) {
          const zx = sign * width * .34;
          box(bright,PAINT.metal,-length * .24,base + .051,zx,length * .22,.012,.014);
          for (const t of [-.32,-.24,-.16]) {
            box(bright,PAINT.metal,length*t,base+.025,zx,.012,.05,.012);
          }
          // Painted vertical dividers prevent the continuous glass band reading as another deck.
          for (const t of [-.25, 0, .23]) {
            box(paint,PAINT.cream,cx + cl*t,base+cabinHeight+.022,cz+sign*cw*.224,.021,.044,.019);
          }
        }
        for (let i = 0; i < 3; i++)
          box(paint,PAINT.trim,hx + length * .033 * (i - 1),base + .035,0,.015,.006,width * .28);
        paint.add(loft(length * .108, width * .26, ROUND_PLAN, [[0,.84,.82],[.032,1,1]]),
          PAINT.tender, -length * .38, base, width * .15);
      }
      if (ship.type === 'carrier') {
        box(paint,PAINT.cream,0,base + .003,-width * .20,length * .73,.005,.024);
      }
    }

    const model = new THREE.Group();
    model.name = ship.type;
    model.add(paint.finish('Satin enamel and decking', .53, .16), bright.finish('Glazing and trim', .25, .48));
    return model;
  }
}
