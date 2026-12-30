import * as THREE from 'three';
import { Ship } from '../../models/ship.model';

export class ShipBuilder {
  static buildShip(ship: Ship): THREE.Group {
    switch (ship.type) {
      case 'carrier':
        return this.buildCarrier(ship);
      case 'battleship':
        return this.buildBattleship(ship);
      case 'cruiser':
        return this.buildCruiser(ship);
      case 'submarine':
        return this.buildSubmarine(ship);
      case 'destroyer':
        return this.buildDestroyer(ship);
      default:
        return this.buildDestroyer(ship);
    }
  }

  private static buildCarrier(ship: Ship): THREE.Group {
    const group = new THREE.Group();
    const variant = ship.id % 5;

    const hullMat = new THREE.MeshStandardMaterial({
      color: 0xb07068, metalness: 0, roughness: 0.65,
    });
    const deckMat = new THREE.MeshStandardMaterial({
      color: 0x5a9098, metalness: 0, roughness: 0.6,
    });
    const islandMat = new THREE.MeshStandardMaterial({
      color: 0x3a6068, metalness: 0, roughness: 0.7,
    });
    const stripeMat = new THREE.MeshStandardMaterial({
      color: 0xb09070, metalness: 0, roughness: 0.6,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0x7a6e88, metalness: 0, roughness: 0.65,
    });
    const mintMat = new THREE.MeshStandardMaterial({
      color: 0x5a8878, metalness: 0, roughness: 0.6,
    });
    const windowMat = new THREE.MeshStandardMaterial({
      color: 0xb09070, metalness: 0, roughness: 0.65,
    });

    const hullLength = ship.size * 0.85;
    const hullWidth = 0.8;
    const hullHeight = 0.12;
    const hl = hullLength / 2;
    const hw = hullWidth / 2;

    const hull = new THREE.Mesh(
      new THREE.BoxGeometry(hullLength, hullHeight, hullWidth),
      hullMat
    );
    hull.position.y = hullHeight / 2;
    group.add(hull);

    const bowCone = new THREE.Mesh(
      new THREE.ConeGeometry(hw * 0.8, 0.4, 4),
      hullMat
    );
    bowCone.rotation.z = -Math.PI / 2;
    bowCone.position.set(hl + 0.18, hullHeight * 0.4, 0);
    group.add(bowCone);

    const bowFiller = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, hullHeight * 0.85, hullWidth * 0.7),
      hullMat
    );
    bowFiller.position.set(hl - 0.08, hullHeight * 0.42, 0);
    group.add(bowFiller);

    const waterline = new THREE.Mesh(
      new THREE.BoxGeometry(hullLength + 0.1, 0.02, hullWidth + 0.04),
      accentMat
    );
    waterline.position.y = 0.01;
    group.add(waterline);

    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(hullLength - 0.15, 0.02, hullWidth - 0.06),
      deckMat
    );
    deck.position.y = hullHeight + 0.01;
    group.add(deck);

    const deckEdge = new THREE.Mesh(
      new THREE.BoxGeometry(hullLength - 0.15, 0.03, 0.025),
      mintMat
    );
    deckEdge.position.set(0, hullHeight + 0.02, hw - 0.04);
    group.add(deckEdge);

    const deckEdge2 = deckEdge.clone();
    deckEdge2.position.z = -(hw - 0.04);
    group.add(deckEdge2);

    const stripeCount = 6;
    const stripeStart = -hl + 0.5;
    const stripeEnd = hl - 0.5;
    const stripeLen = stripeEnd - stripeStart;
    for (let i = 0; i < stripeCount; i++) {
      const t = i / stripeCount;
      const x = stripeStart + t * stripeLen;
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(stripeLen / stripeCount * 0.45, 0.004, 0.018),
        stripeMat
      );
      stripe.position.set(x + stripeLen / stripeCount * 0.22, hullHeight + 0.022, 0);
      group.add(stripe);
    }

    const centerLine = new THREE.Mesh(
      new THREE.BoxGeometry(stripeLen * 0.8, 0.004, 0.012),
      stripeMat
    );
    centerLine.position.set(0, hullHeight + 0.022, hw * 0.4);
    group.add(centerLine);

    const landingPad = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.004, hullWidth * 0.35),
      mintMat
    );
    landingPad.position.set(-hl + 0.5, hullHeight + 0.022, 0);
    group.add(landingPad);

    const landingBorder = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.004, 0.01),
      accentMat
    );
    landingBorder.position.set(-hl + 0.5, hullHeight + 0.024, hullWidth * 0.17);
    group.add(landingBorder);

    const landingBorder2 = landingBorder.clone();
    landingBorder2.position.z = -hullWidth * 0.17;
    group.add(landingBorder2);

    const islandX = variant === 0 ? -0.3 : variant === 1 ? 0.25 : variant === 2 ? -0.1 : variant === 3 ? -0.35 : 0.2;
    const islandZ = variant >= 2 ? 0.05 : 0;

    const islandBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.04, 0.18),
      islandMat
    );
    islandBase.position.set(islandX, hullHeight + 0.04, islandZ);
    group.add(islandBase);

    const islandTier = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.035, 0.14),
      islandMat
    );
    islandTier.position.set(islandX, hullHeight + 0.078, islandZ);
    group.add(islandTier);

    const bridgeBlock = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.03, 0.1),
      islandMat
    );
    bridgeBlock.position.set(islandX, hullHeight + 0.11, islandZ);
    group.add(bridgeBlock);

    for (let i = -1; i <= 1; i++) {
      const win = new THREE.Mesh(
        new THREE.BoxGeometry(0.025, 0.015, 0.003),
        windowMat
      );
      win.position.set(islandX + i * 0.035, hullHeight + 0.1, islandZ + 0.052);
      group.add(win);
    }

    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.012, 0.08, 6),
      islandMat
    );
    mast.position.set(islandX, hullHeight + 0.16, islandZ);
    group.add(mast);

    const radarArm = new THREE.Mesh(
      new THREE.BoxGeometry(0.006, 0.006, 0.06),
      accentMat
    );
    radarArm.position.set(islandX, hullHeight + 0.2, islandZ);
    group.add(radarArm);

    const radarDish = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 0.006, 8),
      accentMat
    );
    radarDish.position.set(islandX, hullHeight + 0.2, islandZ + 0.03);
    group.add(radarDish);

    const antenna1 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.004, 0.003, 0.06, 4),
      mintMat
    );
    antenna1.position.set(islandX + 0.03, hullHeight + 0.22, islandZ);
    group.add(antenna1);

    const antenna1Tip = new THREE.Mesh(
      new THREE.SphereGeometry(0.005, 6, 6),
      mintMat
    );
    antenna1Tip.position.set(islandX + 0.03, hullHeight + 0.255, islandZ);
    group.add(antenna1Tip);

    const antenna2 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.003, 0.002, 0.045, 4),
      stripeMat
    );
    antenna2.position.set(islandX - 0.025, hullHeight + 0.21, islandZ);
    group.add(antenna2);

    const antenna2Tip = new THREE.Mesh(
      new THREE.SphereGeometry(0.004, 6, 6),
      stripeMat
    );
    antenna2Tip.position.set(islandX - 0.025, hullHeight + 0.24, islandZ);
    group.add(antenna2Tip);

    const gunX = variant === 0 ? 0.35 : variant === 1 ? -0.3 : variant === 2 ? 0.28 : variant === 3 ? -0.38 : 0.32;

    const gunBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.035, 0.02, 8),
      islandMat
    );
    gunBase.position.set(gunX, hullHeight + 0.03, 0);
    group.add(gunBase);

    const gunTurret = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.03, 0.04),
      islandMat
    );
    gunTurret.position.set(gunX, hullHeight + 0.05, 0);
    group.add(gunTurret);

    const gunBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.005, 0.005, 0.04, 6),
      accentMat
    );
    gunBarrel.rotation.z = Math.PI / 2;
    gunBarrel.position.set(gunX + 0.04, hullHeight + 0.055, 0);
    group.add(gunBarrel);

    const funnelX = islandX + (variant >= 2 ? -0.14 : 0.14);
    const funnel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.035, 0.06, 8),
      islandMat
    );
    funnel.position.set(funnelX, hullHeight + 0.06, islandZ);
    group.add(funnel);

    const funnelTop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.025, 0.01, 8),
      accentMat
    );
    funnelTop.position.set(funnelX, hullHeight + 0.095, islandZ);
    group.add(funnelTop);

    group.scale.set(0.95, 0.95, 0.95);
    return group;
  }

  private static buildBattleship(ship: Ship): THREE.Group {
    const group = new THREE.Group();
    const variant = ship.id % 5;

    const hullMat = new THREE.MeshStandardMaterial({
      color: 0x3a6068, metalness: 0, roughness: 0.65,
    });
    const deckMat = new THREE.MeshStandardMaterial({
      color: 0x5a9098, metalness: 0, roughness: 0.6,
    });
    const turretMat = new THREE.MeshStandardMaterial({
      color: 0xb07068, metalness: 0, roughness: 0.6,
    });
    const barrelMat = new THREE.MeshStandardMaterial({
      color: 0xb09070, metalness: 0, roughness: 0.65,
    });
    const bridgeMat = new THREE.MeshStandardMaterial({
      color: 0x7a6e88, metalness: 0, roughness: 0.6,
    });
    const funnelMat = new THREE.MeshStandardMaterial({
      color: 0x5a8878, metalness: 0, roughness: 0.65,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0xb09070, metalness: 0, roughness: 0.7,
    });
    const windowMat = new THREE.MeshStandardMaterial({
      color: 0xd4eaf5, metalness: 0, roughness: 0.3,
      emissive: 0xd4eaf5, emissiveIntensity: 0.15,
    });

    const hullLength = ship.size * 0.9;
    const hullWidth = 0.85;
    const hullHeight = 0.15;
    const deckY = hullHeight;

    const mainHull = new THREE.Mesh(
      new THREE.BoxGeometry(hullLength * 0.75, hullHeight, hullWidth),
      hullMat
    );
    mainHull.position.y = hullHeight / 2;
    group.add(mainHull);

    const bowBlock = new THREE.Mesh(
      new THREE.BoxGeometry(hullLength * 0.18, hullHeight * 0.9, hullWidth * 0.7),
      hullMat
    );
    bowBlock.position.set(hullLength * 0.4, hullHeight / 2, 0);
    group.add(bowBlock);

    const bowTip = new THREE.Mesh(
      new THREE.ConeGeometry(hullWidth * 0.15, hullLength * 0.12, 4),
      hullMat
    );
    bowTip.rotation.z = -Math.PI / 2;
    bowTip.position.set(hullLength * 0.53, hullHeight * 0.45, 0);
    group.add(bowTip);

    const sternBlock = new THREE.Mesh(
      new THREE.BoxGeometry(hullLength * 0.1, hullHeight * 0.7, hullWidth * 0.5),
      hullMat
    );
    sternBlock.position.set(-hullLength * 0.38, hullHeight * 0.35, 0);
    group.add(sternBlock);

    const waterline = new THREE.Mesh(
      new THREE.BoxGeometry(hullLength * 0.78, 0.022, hullWidth + 0.005),
      accentMat
    );
    waterline.position.y = 0.02;
    group.add(waterline);

    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(hullLength - 0.06, 0.018, hullWidth - 0.03),
      deckMat
    );
    deck.position.y = deckY + 0.009;
    group.add(deck);

    const turretConfigs = [
      { x: hullLength * 0.25, y: 0 },
      { x: hullLength * 0.06, y: 0.035 },
      { x: -hullLength * 0.22, y: 0 },
    ];
    if (variant === 2) {
      turretConfigs.length = 2;
      turretConfigs[0] = { x: 0.15, y: 0 };
      turretConfigs[1] = { x: -0.18, y: 0 };
    }

    for (const tc of turretConfigs) {
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07, 0.075, 0.025, 8),
        turretMat
      );
      base.position.set(tc.x, tc.y + deckY + 0.012, 0);
      group.add(base);

      const house = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.05, 0.1),
        turretMat
      );
      house.position.set(tc.x, tc.y + deckY + 0.05, 0);
      group.add(house);

      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.012, 0.012, 0.14, 6),
        barrelMat
      );
      barrel.rotation.z = Math.PI / 2;
      barrel.position.set(tc.x + 0.1, tc.y + deckY + 0.05, 0);
      group.add(barrel);

      const muzzle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.016, 0.012, 0.02, 6),
        barrelMat
      );
      muzzle.rotation.z = Math.PI / 2;
      muzzle.position.set(tc.x + 0.18, tc.y + deckY + 0.05, 0);
      group.add(muzzle);
    }

    const bridgeX = variant === 0 ? -0.06 : variant === 1 ? 0.12 : variant === 2 ? 0.04 : variant === 3 ? -0.12 : 0;

    const bridge1 = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.06, hullWidth * 0.4),
      bridgeMat
    );
    bridge1.position.set(bridgeX, deckY + 0.048, 0);
    group.add(bridge1);

    const bridge2 = new THREE.Mesh(
      new THREE.BoxGeometry(0.13, 0.05, hullWidth * 0.3),
      bridgeMat
    );
    bridge2.position.set(bridgeX, deckY + 0.108, 0);
    group.add(bridge2);

    const bridge3 = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.04, hullWidth * 0.2),
      bridgeMat
    );
    bridge3.position.set(bridgeX, deckY + 0.153, 0);
    group.add(bridge3);

    for (const zSide of [1, -1]) {
      const win = new THREE.Mesh(
        new THREE.BoxGeometry(0.1, 0.014, 0.004),
        windowMat
      );
      win.position.set(bridgeX, deckY + 0.11, zSide * hullWidth * 0.155);
      group.add(win);
    }

    const funnel1X = bridgeX - 0.2;
    const funnel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.045, 0.09, 8),
      funnelMat
    );
    funnel.position.set(funnel1X, deckY + 0.08, 0);
    group.add(funnel);

    const funnelTop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.037, 0.035, 0.016, 8),
      accentMat
    );
    funnelTop.position.set(funnel1X, deckY + 0.128, 0);
    group.add(funnelTop);

    if (variant !== 2) {
      const funnel2 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.038, 0.075, 8),
        funnelMat
      );
      funnel2.position.set(funnel1X - 0.14, deckY + 0.072, 0);
      group.add(funnel2);
    }

    const mastX = bridgeX;
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.012, 0.14, 6),
      deckMat
    );
    mast.position.set(mastX, deckY + 0.26, 0);
    group.add(mast);

    const radarBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.065, 0.008, 0.035),
      turretMat
    );
    radarBox.position.set(mastX, deckY + 0.335, 0);
    group.add(radarBox);

    if (variant === 0 || variant === 3) {
      const radarTop = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.024, 0.01, 6),
        turretMat
      );
      radarTop.position.set(mastX, deckY + 0.35, 0);
      group.add(radarTop);
    }

    return group;
  }

  private static buildCruiser(ship: Ship): THREE.Group {
    const group = new THREE.Group();
    const variant = ship.id % 5;

    const hullMat = new THREE.MeshStandardMaterial({
      color: 0x7a6e88, metalness: 0, roughness: 0.7,
      emissive: 0x5a5078, emissiveIntensity: 0.05,
    });
    const hullDarkMat = new THREE.MeshStandardMaterial({
      color: 0x7a6fa0, metalness: 0, roughness: 0.7,
      emissive: 0x3a3058, emissiveIntensity: 0.05,
    });
    const superMat = new THREE.MeshStandardMaterial({
      color: 0x5a9098, metalness: 0, roughness: 0.6,
      emissive: 0x4a9aaa, emissiveIntensity: 0.08,
    });
    const superDarkMat = new THREE.MeshStandardMaterial({
      color: 0x3a6068, metalness: 0, roughness: 0.7,
      emissive: 0x2a4a58, emissiveIntensity: 0.05,
    });
    const gunMat = new THREE.MeshStandardMaterial({
      color: 0xb07068, metalness: 0, roughness: 0.7,
      emissive: 0x8a5048, emissiveIntensity: 0.05,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0xb09070, metalness: 0, roughness: 0.6,
      emissive: 0xa08060, emissiveIntensity: 0.05,
    });
    const windowMat = new THREE.MeshStandardMaterial({
      color: 0xdceef4, metalness: 0, roughness: 0.5,
      emissive: 0x8ac0d4, emissiveIntensity: 0.15,
    });
    const mintMat = new THREE.MeshStandardMaterial({
      color: 0x5a8878, metalness: 0, roughness: 0.6,
      emissive: 0x4a8a70, emissiveIntensity: 0.08,
    });

    const hullLength = ship.size * 0.9;
    const hullWidth = 0.52;
    const hl = hullLength / 2;
    const hw = hullWidth / 2;

    const hull = new THREE.Mesh(
      new THREE.BoxGeometry(hullLength * 0.75, 0.1, hullWidth),
      hullMat
    );
    hull.position.y = 0.05;
    group.add(hull);

    const bowLen = 0.32;
    const bow1 = new THREE.Mesh(
      new THREE.BoxGeometry(bowLen * 0.6, 0.09, hullWidth * 0.75),
      hullMat
    );
    bow1.position.set(hl - bowLen * 0.15, 0.05, 0);
    group.add(bow1);

    const bowTip = new THREE.Mesh(
      new THREE.ConeGeometry(hullWidth * 0.13, bowLen * 0.6, 4),
      hullMat
    );
    bowTip.rotation.z = -Math.PI / 2;
    bowTip.position.set(hl + bowLen * 0.22, 0.05, 0);
    group.add(bowTip);

    const stern = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.06, hullWidth * 0.6),
      hullDarkMat
    );
    stern.position.set(-hl + 0.04, 0.04, 0);
    group.add(stern);

    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(hullLength * 0.78, 0.015, hullWidth - 0.04),
      superDarkMat
    );
    deck.position.y = 0.108;
    group.add(deck);

    const gunX = variant === 0 ? 0.28 : variant === 1 ? 0.32 : variant === 2 ? 0.24 : variant === 3 ? 0.30 : 0.26;

    const gunBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.045, 0.025, 8),
      gunMat
    );
    gunBase.position.set(gunX, 0.135, 0);
    group.add(gunBase);

    const gunTurret = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.035, 0.05),
      gunMat
    );
    gunTurret.position.set(gunX + 0.01, 0.16, 0);
    group.add(gunTurret);

    const gunBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.006, 0.005, 0.14, 6),
      accentMat
    );
    gunBarrel.rotation.z = Math.PI / 2;
    gunBarrel.position.set(gunX + 0.11, 0.165, 0);
    group.add(gunBarrel);

    const gunMuzzle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.006, 0.018, 6),
      accentMat
    );
    gunMuzzle.rotation.z = Math.PI / 2;
    gunMuzzle.position.set(gunX + 0.185, 0.165, 0);
    group.add(gunMuzzle);

    const superX = variant === 0 ? -0.06 : variant === 1 ? 0.02 : variant === 2 ? -0.1 : variant === 3 ? -0.14 : 0.08;

    const superBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.04, 0.18),
      superMat
    );
    superBase.position.set(superX, 0.14, 0);
    group.add(superBase);

    const superMid = new THREE.Mesh(
      new THREE.BoxGeometry(0.13, 0.04, 0.14),
      superMat
    );
    superMid.position.set(superX, 0.19, 0);
    superMid.rotation.z = variant % 2 === 0 ? -0.12 : 0.12;
    group.add(superMid);

    const superTop = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.035, 0.1),
      superDarkMat
    );
    superTop.position.set(superX, 0.235, 0);
    group.add(superTop);

    for (let i = -1; i <= 1; i++) {
      const win = new THREE.Mesh(
        new THREE.BoxGeometry(0.018, 0.012, 0.003),
        windowMat
      );
      win.position.set(superX + i * 0.032, 0.24, 0.053);
      group.add(win);
    }

    const winSide1 = new THREE.Mesh(
      new THREE.BoxGeometry(0.003, 0.012, 0.018),
      windowMat
    );
    winSide1.position.set(superX + 0.068, 0.24, 0);
    group.add(winSide1);

    const winSide2 = winSide1.clone();
    winSide2.position.x = superX - 0.068;
    group.add(winSide2);

    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.005, 0.007, 0.12, 6),
      accentMat
    );
    mast.position.set(superX, 0.315, 0);
    group.add(mast);

    const antenna = new THREE.Mesh(
      new THREE.SphereGeometry(0.008, 8, 6),
      gunMat
    );
    antenna.position.set(superX, 0.382, 0);
    group.add(antenna);

    const heloPadX = -hl + 0.3;
    const heloPadRadius = 0.16;

    const heloPad = new THREE.Mesh(
      new THREE.CylinderGeometry(heloPadRadius, heloPadRadius, 0.005, 16),
      mintMat
    );
    heloPad.position.set(heloPadX, 0.115, 0);
    group.add(heloPad);

    const heloCross1 = new THREE.Mesh(
      new THREE.BoxGeometry(0.005, 0.002, heloPadRadius * 1.3),
      accentMat
    );
    heloCross1.position.set(heloPadX, 0.12, 0);
    group.add(heloCross1);

    const heloCross2 = new THREE.Mesh(
      new THREE.BoxGeometry(heloPadRadius * 1.3, 0.002, 0.005),
      accentMat
    );
    heloCross2.position.set(heloPadX, 0.12, 0);
    group.add(heloCross2);

    if (variant === 0 || variant === 2) {
      const funnel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.025, 0.045, 6),
        superDarkMat
      );
      funnel.position.set(superX - 0.15, 0.142, 0);
      group.add(funnel);
    }

    if (variant === 1 || variant === 3) {
      const ciws = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.025, 0.02, 8),
        superMat
      );
      ciws.position.set(superX + 0.17, 0.13, 0);
      group.add(ciws);

      const ciwsDome = new THREE.Mesh(
        new THREE.SphereGeometry(0.018, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2),
        superMat
      );
      ciwsDome.position.set(superX + 0.17, 0.142, 0);
      group.add(ciwsDome);
    }

    return group;
  }

  private static buildSubmarine(ship: Ship): THREE.Group {
    const group = new THREE.Group();
    const variant = ship.id % 5;

    const hullMat = new THREE.MeshStandardMaterial({
      color: 0x1a1f2e, metalness: 0.92, roughness: 0.15,
      emissive: 0x060a14, emissiveIntensity: 0.06,
    });
    const waterlineMat = new THREE.MeshStandardMaterial({
      color: 0x8b1a1a, metalness: 0.45, roughness: 0.55,
      emissive: 0x3a0808, emissiveIntensity: 0.08,
    });
    const sailMat = new THREE.MeshStandardMaterial({
      color: 0x222838, metalness: 0.85, roughness: 0.2,
      emissive: 0x0a0e1a, emissiveIntensity: 0.07,
    });
    const panelMat = new THREE.MeshStandardMaterial({
      color: 0x1c2232, metalness: 0.9, roughness: 0.18,
      emissive: 0x2a3448, emissiveIntensity: 0.15,
    });
    const sonarMat = new THREE.MeshStandardMaterial({
      color: 0xd4c8a0, metalness: 0.3, roughness: 0.6,
      emissive: 0x6a5a30, emissiveIntensity: 0.1,
    });
    const propMat = new THREE.MeshStandardMaterial({
      color: 0x888a90, metalness: 0.95, roughness: 0.1,
      emissive: 0x222428, emissiveIntensity: 0.05,
    });

    if (ship.size === 1) {
      const hullMat = new THREE.MeshStandardMaterial({
        color: 0xb07068, metalness: 0.0, roughness: 0.7,
        emissive: 0x8a5048, emissiveIntensity: 0.05,
      });
      const accentMat = new THREE.MeshStandardMaterial({
        color: 0x5a9098, metalness: 0.0, roughness: 0.6,
        emissive: 0x4a9aaa, emissiveIntensity: 0.08,
      });
      const darkMat = new THREE.MeshStandardMaterial({
        color: 0x3a6068, metalness: 0.0, roughness: 0.7,
        emissive: 0x2a4a58, emissiveIntensity: 0.05,
      });
      const warmMat = new THREE.MeshStandardMaterial({
        color: 0xb09070, metalness: 0.0, roughness: 0.7,
        emissive: 0xa08060, emissiveIntensity: 0.05,
      });

      const hullLength = 0.9;
      const hullRadius = 0.13;

      const hull = new THREE.Mesh(
        new THREE.CapsuleGeometry(hullRadius, hullLength * 0.5, 8, 16),
        hullMat
      );
      hull.rotation.z = Math.PI / 2;
      hull.position.y = 0.13;
      group.add(hull);

      const stripe = new THREE.Mesh(
        new THREE.CylinderGeometry(hullRadius + 0.004, hullRadius + 0.004, hullLength * 0.6, 16),
        accentMat
      );
      stripe.rotation.z = Math.PI / 2;
      stripe.position.set(-0.02, 0.13, 0);
      group.add(stripe);

      const towerX = variant === 0 ? 0.0 : variant === 1 ? 0.08 : variant === 2 ? -0.06 : variant === 3 ? 0.04 : -0.04;
      const tower = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.08, 0.1),
        darkMat
      );
      tower.position.set(towerX, 0.21, 0);
      group.add(tower);

      const towerRoof = new THREE.Mesh(
        new THREE.BoxGeometry(0.1, 0.02, 0.08),
        accentMat
      );
      towerRoof.position.set(towerX, 0.26, 0);
      group.add(towerRoof);

      const periscope = new THREE.Mesh(
        new THREE.CylinderGeometry(0.006, 0.006, 0.08, 6),
        warmMat
      );
      periscope.position.set(towerX + 0.02, 0.31, 0);
      group.add(periscope);

      const periHead = new THREE.Mesh(
        new THREE.BoxGeometry(0.015, 0.015, 0.015),
        warmMat
      );
      periHead.position.set(towerX + 0.02, 0.36, 0);
      group.add(periHead);

      const window1 = new THREE.Mesh(
        new THREE.SphereGeometry(0.018, 8, 8),
        accentMat
      );
      window1.position.set(towerX + 0.065, 0.22, 0);
      group.add(window1);

      const window2 = window1.clone();
      window2.position.set(towerX - 0.065, 0.22, 0);
      group.add(window2);

      const propHub = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.02, 0.02, 8),
        darkMat
      );
      propHub.rotation.z = Math.PI / 2;
      propHub.position.set(-hullLength / 2 - 0.01, 0.13, 0);
      group.add(propHub);

      for (let b = 0; b < 4; b++) {
        const blade = new THREE.Mesh(
          new THREE.BoxGeometry(0.004, 0.03, 0.008),
          accentMat
        );
        blade.rotation.z = (Math.PI / 2) * b;
        blade.position.set(-hullLength / 2 - 0.02, 0.13, 0);
        group.add(blade);
      }

      const guardRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.035, 0.004, 4, 12),
        darkMat
      );
      guardRing.rotation.y = Math.PI / 2;
      guardRing.position.set(-hullLength / 2 - 0.01, 0.13, 0);
      group.add(guardRing);

      const finLeft = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.004, 0.04),
        darkMat
      );
      finLeft.position.set(-0.1, 0.13, 0.14);
      group.add(finLeft);

      const finRight = finLeft.clone();
      finRight.position.z = -0.14;
      group.add(finRight);

      const rudder = new THREE.Mesh(
        new THREE.BoxGeometry(0.015, 0.05, 0.04),
        darkMat
      );
      rudder.position.set(-hullLength / 2 + 0.02, 0.11, 0);
      group.add(rudder);

      group.scale.set(0.95, 0.95, 0.95);
      return group;
    }

    const hullLength = ship.size * 0.9;
    const maxRadius = 0.22;
    const bowRadius = 0.08;
    const segments = 20;

    const hullProfile = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(bowRadius, 0.12),
      new THREE.Vector2(maxRadius * 0.5, 0.25),
      new THREE.Vector2(maxRadius * 0.85, 0.35),
      new THREE.Vector2(maxRadius, 0.45),
      new THREE.Vector2(maxRadius, 0.55),
      new THREE.Vector2(maxRadius * 0.98, 0.7),
      new THREE.Vector2(maxRadius * 0.9, 0.82),
      new THREE.Vector2(maxRadius * 0.65, 0.92),
      new THREE.Vector2(maxRadius * 0.3, 0.97),
      new THREE.Vector2(0, 1),
    ];
    const hullGeo = new THREE.LatheGeometry(hullProfile, segments);
    const hull = new THREE.Mesh(hullGeo, hullMat);
    hull.rotation.x = -Math.PI / 2;
    hull.rotation.z = -Math.PI / 2;
    hull.position.set(0, 0.18, 0);
    group.add(hull);

    const waterlineGeo = new THREE.CylinderGeometry(
      maxRadius + 0.004, maxRadius + 0.004,
      hullLength * 0.6, segments,
    );
    const waterline = new THREE.Mesh(waterlineGeo, waterlineMat);
    waterline.rotation.z = Math.PI / 2;
    waterline.position.set(-0.05, 0.18, 0);
    group.add(waterline);

    const panelCount = Math.min(Math.floor(ship.size * 2) + 2, 8);
    for (let i = 0; i < panelCount; i++) {
      const xPos = -hullLength * 0.3 + (hullLength * 0.6 / panelCount) * i;
      const ringRadius = maxRadius * 0.98 + 0.002;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(ringRadius, 0.004, 4, segments),
        panelMat,
      );
      ring.rotation.y = Math.PI / 2;
      ring.position.set(xPos, 0.18, 0);
      group.add(ring);
    }

    for (let s = 0; s < 4; s++) {
      const angle = (Math.PI / 4) + (Math.PI / 2) * s;
      const longStrip = new THREE.Mesh(
        new THREE.BoxGeometry(hullLength * 0.55, 0.003, 0.003),
        panelMat,
      );
      longStrip.position.set(
        -0.02,
        0.18 + Math.sin(angle) * (maxRadius + 0.002),
        Math.cos(angle) * (maxRadius + 0.002),
      );
      group.add(longStrip);
    }

    const sonarDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 10, 10),
      sonarMat,
    );
    sonarDome.position.set(hullLength / 2 - 0.08, 0.10, 0);
    sonarDome.scale.set(1.2, 0.7, 0.8);
    group.add(sonarDome);

    const sonarRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.045, 0.006, 6, 12),
      sailMat,
    );
    sonarRing.position.set(hullLength / 2 - 0.12, 0.10, 0);
    sonarRing.rotation.y = Math.PI / 2;
    group.add(sonarRing);

    const towerX = variant === 0 ? -0.08 : variant === 1 ? 0.18 : variant === 2 ? -0.18 : variant === 3 ? 0.02 : 0.25;
    const sailGroup = new THREE.Group();

    const sailBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.08, 0.18),
      sailMat,
    );
    sailBase.position.y = 0.04;
    sailGroup.add(sailBase);

    const sailMid = new THREE.Mesh(
      new THREE.BoxGeometry(0.13, 0.05, 0.15),
      sailMat,
    );
    sailMid.position.y = 0.105;
    sailGroup.add(sailMid);

    const sailUpper = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.04, 0.11),
      sailMat,
    );
    sailUpper.position.y = 0.15;
    sailGroup.add(sailUpper);

    const sailCap = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.02, 0.07),
      sailMat,
    );
    sailCap.position.y = 0.18;
    sailGroup.add(sailCap);

    const fairwaterFront = new THREE.Mesh(
      new THREE.ConeGeometry(0.06, 0.05, 4),
      sailMat,
    );
    fairwaterFront.rotation.z = -Math.PI / 2;
    fairwaterFront.position.set(0.1, 0.03, 0);
    sailGroup.add(fairwaterFront);

    const fairwaterRear = new THREE.Mesh(
      new THREE.ConeGeometry(0.05, 0.04, 4),
      sailMat,
    );
    fairwaterRear.rotation.z = Math.PI / 2;
    fairwaterRear.position.set(-0.09, 0.03, 0);
    sailGroup.add(fairwaterRear);

    const sailPanelFront = new THREE.Mesh(
      new THREE.BoxGeometry(0.003, 0.07, 0.12),
      panelMat,
    );
    sailPanelFront.position.set(0.05, 0.04, 0);
    sailGroup.add(sailPanelFront);

    const sailPanelRear = new THREE.Mesh(
      new THREE.BoxGeometry(0.003, 0.07, 0.12),
      panelMat,
    );
    sailPanelRear.position.set(-0.05, 0.04, 0);
    sailGroup.add(sailPanelRear);

    for (let w = 0; w < 3; w++) {
      const windowStrip = new THREE.Mesh(
        new THREE.BoxGeometry(0.15, 0.008, 0.008),
        panelMat,
      );
      windowStrip.position.set(0, 0.14 + w * 0.02, 0.085);
      sailGroup.add(windowStrip);
      const windowStrip2 = windowStrip.clone();
      windowStrip2.position.z = -0.085;
      sailGroup.add(windowStrip2);
    }

    sailGroup.position.set(towerX, 0.18, 0);
    group.add(sailGroup);

    if (variant === 0 || variant === 3) {
      const periMast1 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.006, 0.008, 0.1, 6),
        sailMat,
      );
      periMast1.position.set(towerX, 0.38, 0.03);
      group.add(periMast1);
      const periHead1 = new THREE.Mesh(
        new THREE.SphereGeometry(0.014, 8, 8),
        propMat,
      );
      periHead1.position.set(towerX, 0.44, 0.03);
      group.add(periHead1);
      const periArm1 = new THREE.Mesh(
        new THREE.BoxGeometry(0.03, 0.006, 0.006),
        sailMat,
      );
      periArm1.position.set(towerX, 0.36, 0.04);
      group.add(periArm1);

      const periMast2 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.005, 0.006, 0.08, 6),
        sailMat,
      );
      periMast2.position.set(towerX + 0.03, 0.35, -0.02);
      group.add(periMast2);
      const periHead2 = new THREE.Mesh(
        new THREE.BoxGeometry(0.015, 0.01, 0.015),
        propMat,
      );
      periHead2.position.set(towerX + 0.03, 0.4, -0.02);
      group.add(periHead2);
    }

    if (variant === 1 || variant === 4) {
      const comMast1 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.005, 0.005, 0.12, 6),
        propMat,
      );
      comMast1.position.set(towerX + 0.04, 0.4, 0.02);
      group.add(comMast1);
      const comTop1 = new THREE.Mesh(
        new THREE.ConeGeometry(0.012, 0.025, 6),
        propMat,
      );
      comTop1.position.set(towerX + 0.04, 0.47, 0.02);
      group.add(comTop1);
      const comArm = new THREE.Mesh(
        new THREE.BoxGeometry(0.04, 0.005, 0.005),
        sailMat,
      );
      comArm.position.set(towerX + 0.04, 0.42, 0.04);
      group.add(comArm);

      const comMast2 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.004, 0.004, 0.08, 6),
        sailMat,
      );
      comMast2.position.set(towerX - 0.02, 0.34, -0.03);
      group.add(comMast2);
      const comTop2 = new THREE.Mesh(
        new THREE.SphereGeometry(0.01, 6, 6),
        propMat,
      );
      comTop2.position.set(towerX - 0.02, 0.39, -0.03);
      group.add(comTop2);
    }

    if (variant === 2) {
      const snorkelMast = new THREE.Mesh(
        new THREE.CylinderGeometry(0.008, 0.008, 0.09, 6),
        sailMat,
      );
      snorkelMast.position.set(towerX + 0.02, 0.36, 0.04);
      group.add(snorkelMast);
      const snorkelCap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.012, 0.008, 0.02, 6),
        propMat,
      );
      snorkelCap.position.set(towerX + 0.02, 0.41, 0.04);
      group.add(snorkelCap);
    }

    if (variant === 4) {
      const towArray = new THREE.Mesh(
        new THREE.CylinderGeometry(0.01, 0.01, 0.06, 6),
        sailMat,
      );
      towArray.rotation.z = Math.PI / 2;
      towArray.position.set(towerX + 0.12, 0.2, 0.12);
      group.add(towArray);
      const towArray2 = towArray.clone();
      towArray2.position.z = -0.12;
      group.add(towArray2);
    }

    const sternX = -hullLength / 2 + 0.03;

    const propHub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 0.035, 8),
      propMat,
    );
    propHub.rotation.z = Math.PI / 2;
    propHub.position.set(sternX - 0.03, 0.18, 0);
    group.add(propHub);

    const guardOuter = new THREE.Mesh(
      new THREE.TorusGeometry(0.055, 0.006, 6, 16),
      propMat,
    );
    guardOuter.rotation.y = Math.PI / 2;
    guardOuter.position.set(sternX - 0.03, 0.18, 0);
    group.add(guardOuter);

    const guardInner = new THREE.Mesh(
      new THREE.TorusGeometry(0.03, 0.004, 4, 12),
      propMat,
    );
    guardInner.rotation.y = Math.PI / 2;
    guardInner.position.set(sternX - 0.03, 0.18, 0);
    group.add(guardInner);

    const spokeCount = 6;
    for (let s = 0; s < spokeCount; s++) {
      const angle = (Math.PI * 2 / spokeCount) * s;
      const spoke = new THREE.Mesh(
        new THREE.CylinderGeometry(0.003, 0.003, 0.025, 4),
        propMat,
      );
      spoke.rotation.z = Math.PI / 2;
      spoke.rotation.x = angle;
      spoke.position.set(
        sternX - 0.03,
        0.18 + Math.sin(angle) * 0.04,
        Math.cos(angle) * 0.04,
      );
      group.add(spoke);
    }

    for (let b = 0; b < 5; b++) {
      const bladeAngle = (Math.PI * 2 / 5) * b;
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.004, 0.04, 0.012),
        propMat,
      );
      blade.rotation.z = bladeAngle;
      blade.position.set(sternX - 0.03, 0.18, 0);
      group.add(blade);
    }

    const rudderVertical = new THREE.Mesh(
      new THREE.BoxGeometry(0.02, 0.08, 0.05),
      sailMat,
    );
    rudderVertical.position.set(sternX - 0.06, 0.18, 0);
    group.add(rudderVertical);

    const rudderLeading = new THREE.Mesh(
      new THREE.ConeGeometry(0.025, 0.025, 4),
      sailMat,
    );
    rudderLeading.rotation.z = Math.PI / 2;
    rudderLeading.position.set(sternX - 0.055, 0.18, 0);
    group.add(rudderLeading);

    const planeX = towerX + (variant === 0 ? -0.15 : variant === 1 ? -0.1 : variant === 2 ? -0.18 : variant === 3 ? -0.12 : -0.08);
    const depthPlane = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.005, 0.05),
      sailMat,
    );
    depthPlane.position.set(planeX, 0.18, maxRadius + 0.01);
    group.add(depthPlane);
    const depthPlane2 = depthPlane.clone();
    depthPlane2.position.z = -(maxRadius + 0.01);
    group.add(depthPlane2);

    const sternPlane = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.004, 0.03),
      sailMat,
    );
    sternPlane.position.set(sternX - 0.04, 0.18, maxRadius * 0.7 + 0.01);
    group.add(sternPlane);
    const sternPlane2 = sternPlane.clone();
    sternPlane2.position.z = -(maxRadius * 0.7 + 0.01);
    group.add(sternPlane2);

    const ventCount = Math.floor(ship.size * 1.5) + 1;
    for (let v = 0; v < ventCount; v++) {
      const vent = new THREE.Mesh(
        new THREE.CylinderGeometry(0.008, 0.008, 0.004, 6),
        panelMat,
      );
      vent.rotation.x = Math.PI / 2;
      vent.position.set(
        -hullLength * 0.2 + (hullLength * 0.4 / ventCount) * v,
        0.18 + maxRadius - 0.01,
        0,
      );
      group.add(vent);
    }

    if (variant === 0 || variant === 3) {
      const hullLight = new THREE.Mesh(
        new THREE.SphereGeometry(0.012, 6, 6),
        new THREE.MeshStandardMaterial({
          color: 0x44ff44, emissive: 0x22aa22,
          emissiveIntensity: 0.8, metalness: 0.3, roughness: 0.4,
        }),
      );
      hullLight.position.set(hullLength / 2 - 0.02, 0.18 + maxRadius + 0.005, 0);
      group.add(hullLight);
    }

    return group;
  }

  private static buildDestroyer(ship: Ship): THREE.Group {
    const group = new THREE.Group();
    const variant = ship.id % 5;

    const hullMat = new THREE.MeshStandardMaterial({
      color: 0x5a8878, metalness: 0, roughness: 0.65,
    });
    const superMat = new THREE.MeshStandardMaterial({
      color: 0x3a6068, metalness: 0, roughness: 0.6,
    });
    const gunMat = new THREE.MeshStandardMaterial({
      color: 0xb07068, metalness: 0, roughness: 0.7,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0xb09070, metalness: 0, roughness: 0.65,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x3a6068, metalness: 0, roughness: 0.7,
    });
    const mastMat = new THREE.MeshStandardMaterial({
      color: 0x7a6e88, metalness: 0, roughness: 0.6,
    });

    const hullLength = ship.size * 0.88;
    const hullWidth = 0.34;
    const hullHeight = 0.1;
    const hw = hullWidth / 2;
    const hl = hullLength / 2;

    const hull = new THREE.Mesh(
      new THREE.BoxGeometry(hullLength, hullHeight, hullWidth),
      hullMat
    );
    hull.position.y = hullHeight / 2;
    group.add(hull);

    const bowTip = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, hullHeight * 0.7, hullWidth * 0.5),
      hullMat
    );
    bowTip.position.set(hl + 0.02, hullHeight / 2 + 0.005, 0);
    group.add(bowTip);

    const sternChamfer = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, hullHeight * 0.5, hullWidth * 0.7),
      hullMat
    );
    sternChamfer.position.set(-hl - 0.01, hullHeight / 2 + 0.01, 0);
    group.add(sternChamfer);

    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(hullLength * 0.92, 0.012, hullWidth * 0.92),
      accentMat
    );
    deck.position.y = hullHeight + 0.005;
    group.add(deck);

    const superW = 0.14;
    const superH = 0.07;
    const superL = 0.16;
    const superX = -hl * 0.1;

    const superBlock = new THREE.Mesh(
      new THREE.BoxGeometry(superL, superH, superW),
      superMat
    );
    superBlock.position.set(superX, hullHeight + 0.01 + superH / 2, 0);
    group.add(superBlock);

    const superTop = new THREE.Mesh(
      new THREE.BoxGeometry(superL * 0.7, 0.025, superW * 0.7),
      superMat
    );
    superTop.position.set(superX, hullHeight + 0.01 + superH + 0.012, 0);
    group.add(superTop);

    const windowCount = variant >= 2 ? 4 : 3;
    const windowMat = new THREE.MeshStandardMaterial({
      color: 0x5a9098, metalness: 0, roughness: 0.5,
    });
    for (let i = 0; i < windowCount; i++) {
      const win = new THREE.Mesh(
        new THREE.BoxGeometry(0.015, 0.012, 0.003),
        windowMat
      );
      const wx = superX + (i - (windowCount - 1) / 2) * 0.022;
      win.position.set(wx, hullHeight + 0.04, superW / 2 + 0.002);
      group.add(win);

      const winBack = new THREE.Mesh(
        new THREE.BoxGeometry(0.015, 0.012, 0.003),
        windowMat
      );
      winBack.position.set(wx, hullHeight + 0.04, -superW / 2 - 0.002);
      group.add(winBack);
    }

    const gunX = hl - 0.18;
    const gunBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.03, 0.025, 6),
      gunMat
    );
    gunBase.position.set(gunX, hullHeight + 0.015, 0);
    group.add(gunBase);

    const gunTurret = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.02, 0.03),
      gunMat
    );
    gunTurret.position.set(gunX, hullHeight + 0.035, 0);
    group.add(gunTurret);

    const gunBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.004, 0.005, 0.09, 6),
      gunMat
    );
    gunBarrel.rotation.z = Math.PI / 2;
    gunBarrel.position.set(gunX + 0.06, hullHeight + 0.038, 0);
    group.add(gunBarrel);

    const mastX = superX + superL * 0.35;
    const mastH = 0.12;
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.004, 0.005, mastH, 6),
      mastMat
    );
    mast.position.set(mastX, hullHeight + 0.01 + superH + 0.025 + mastH / 2, 0);
    group.add(mast);

    const mastBall = new THREE.Mesh(
      new THREE.SphereGeometry(0.012, 6, 5),
      accentMat
    );
    mastBall.position.set(mastX, hullHeight + 0.01 + superH + 0.025 + mastH + 0.01, 0);
    group.add(mastBall);

    const missileBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.015, 0.025),
      accentMat
    );
    missileBox.position.set(superX + superL * 0.6, hullHeight + 0.018, 0);
    group.add(missileBox);

    const sternFin = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.04, 0.004),
      mastMat
    );
    sternFin.position.set(-hl + 0.06, hullHeight + 0.03, 0);
    group.add(sternFin);

    if (variant === 1 || variant === 3) {
      const radarBar = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 0.003, 0.004),
        darkMat
      );
      radarBar.position.set(mastX, hullHeight + 0.01 + superH + 0.025 + mastH - 0.01, 0);
      group.add(radarBar);
    }

    if (variant === 2) {
      const sideLight = new THREE.Mesh(
        new THREE.SphereGeometry(0.006, 5, 4),
        windowMat
      );
      sideLight.position.set(gunX - 0.05, hullHeight + 0.04, hw + 0.003);
      group.add(sideLight);
    }

    return group;
  }


}
