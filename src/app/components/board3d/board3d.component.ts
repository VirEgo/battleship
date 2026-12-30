import {
  Component,
  Input,
  Output,
  EventEmitter,
  ElementRef,
  ViewChild,
  AfterViewInit,
  OnDestroy,
  NgZone,
  OnChanges,
  SimpleChanges,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Board, BOARD_SIZE } from '../../models/board.model';
import { Cell } from '../../models/cell.model';
import { Ship } from '../../models/ship.model';
import { ShipBuilder } from './ship-builder';

@Component({
  selector: 'app-board3d',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="board3d-container">
      <div class="board-label">{{ label }}</div>
      <div #canvasContainer class="canvas-container"></div>
      @if (!webglSupported()) {
        <div class="overlay-state">
          <span class="state-icon">⚠</span>
          <span>WebGL не поддерживается</span>
        </div>
      } @else if (loading()) {
        <div class="overlay-state">
          <div class="loader-ring"></div>
          <span>Загрузка 3D...</span>
        </div>
      }
    </div>
  `,
  styles: [`
    :host {
      display: block;
      width: 100%;
      height: 100%;
      min-height: 0;
    }

    .board3d-container {
      display: flex;
      flex-direction: column;
      align-items: center;
      width: 100%;
      height: 100%;
      min-height: 0;
      position: relative;
    }

    .board-label {
      font-size: clamp(11px, 1.8vw, 15px);
      font-weight: 600;
      color: rgba(122, 154, 138, 0.8);
      margin-bottom: 4px;
      text-transform: uppercase;
      letter-spacing: 2px;
      flex-shrink: 0;
    }

    .canvas-container {
      flex: 1;
      width: 100%;
      min-height: 0;
      border: 2px solid rgba(74, 90, 80, 0.4);
      border-radius: 10px;
      overflow: hidden;
      cursor: pointer;
      touch-action: none;
    }

    .overlay-state {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 12px;
      background: rgba(42, 34, 24, 0.85);
      border-radius: 10px;
      color: rgba(122, 154, 138, 0.8);
      font-size: 13px;
      letter-spacing: 1px;
      z-index: 2;
    }

    .state-icon {
      font-size: 28px;
      color: rgba(192, 112, 96, 0.7);
    }

    .loader-ring {
      width: 32px;
      height: 32px;
      border: 3px solid rgba(90, 154, 138, 0.15);
      border-top-color: rgba(90, 154, 138, 0.8);
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
    }

    @keyframes spin {
      to { transform: rotate(360deg); }
    }
  `]
})
export class Board3dComponent implements AfterViewInit, OnDestroy, OnChanges {
  @ViewChild('canvasContainer') containerRef!: ElementRef<HTMLDivElement>;
  @Input() board!: Board;
  @Input() label = '';
  @Input() clickable = false;
  @Input() isEnemy = false;
  @Input() placementPreview: { row: number; col: number }[] = [];
  @Output() cellClicked = new EventEmitter<Cell>();
  @Output() cellHovered = new EventEmitter<Cell>();
  @Output() cellLeft = new EventEmitter<void>();

  private scene!: THREE.Scene;
  private camera!: THREE.OrthographicCamera;
  private renderer!: THREE.WebGLRenderer;
  private controls!: OrbitControls;
  private animationId!: number;
  private cellMeshes: THREE.Mesh[][] = [];
  private cellOutlines: THREE.LineSegments[][] = [];
  private waterMesh!: THREE.Mesh;
  private waterLayers: THREE.Mesh[] = [];
  private waterBasePositions: Float32Array[] = [];
  private raycaster = new THREE.Raycaster();
  private mouse = new THREE.Vector2();
  private hoveredCell: { row: number; col: number } | null = null;
  private particleSystems: THREE.Points[] = [];
  private lights: THREE.PointLight[] = [];
  private timer = new THREE.Timer();
  private cellGroup!: THREE.Group;
  private disposed = false;
  private gridHelper!: THREE.Group;
  private labelsGroup!: THREE.Group;
  private shipMeshes: Map<number, THREE.Group> = new Map();
  private cellHitAnimations: Map<string, THREE.Mesh> = new Map();
  private clouds: THREE.Group[] = [];
  private ambientParticles!: THREE.InstancedMesh;
  private ambientVelocities: Float32Array = new Float32Array(0);
  private debrisSystems: THREE.Group[] = [];
  private hitFlashTimers: Map<string, unknown> = new Map();
  private sunkRipples: THREE.Mesh[] = [];
  private missSplashSystems: THREE.Points[] = [];
  private gamePhase: 'playing' | 'paused' | 'gameover' = 'playing';
  private processedCellStates = new Map<string, string>();
  private processedMisses = new Set<string>();
  private activeTweens: {
    type: string;
    startTime: number;
    duration: number;
    update: (elapsed: number, progress: number) => boolean;
  }[] = [];

  private readonly CELL_SIZE = 1.0;
  private readonly GAP = 0.08;
  private flatCellMeshes: THREE.Mesh[] = [];
  private frameCount = 0;
  private lastFogDensity = 0.015;
  readonly loading = signal(true);
  readonly webglSupported = signal(true);
  private readonly isMobile = /iPhone|iPad|Android|webOS|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);

  constructor(private ngZone: NgZone) {}

  ngAfterViewInit(): void {
    if (!this.checkWebGL()) {
      this.webglSupported.set(false);
      this.loading.set(false);
      return;
    }
    this.initScene();
    this.createOcean();
    this.createFoamLayer();
    this.createShoreFoam();
    this.createBoard();
    this.createGrid();
    this.createLabels();
    this.createStars();
    this.createClouds();
    this.createAmbientParticles();
    this.ngZone.runOutsideAngular(() => this.animate());
    this.loading.set(false);
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['board'] && this.scene) {
      this.updateBoard();
    }
    if (changes['placementPreview'] && this.scene) {
      this.updateBoard();
    }
  }

  ngOnDestroy(): void {
    this.disposed = true;
    if (this.animationId) cancelAnimationFrame(this.animationId);
    this.disposeScene();
  }

  private checkWebGL(): boolean {
    try {
      const c = document.createElement('canvas');
      return !!(c.getContext('webgl') || c.getContext('webgl2'));
    } catch {
      return false;
    }
  }

  private initScene(): void {
    const container = this.containerRef.nativeElement;
    const w = container.clientWidth;
    const h = container.clientHeight;

    const bgColor = 0x1e1a16;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(bgColor);
    this.scene.fog = new THREE.FogExp2(bgColor, 0.005);

    const aspect = w / h;
    const frustumSize = 20;
    this.camera = new THREE.OrthographicCamera(
      frustumSize * aspect / -2,
      frustumSize * aspect / 2,
      frustumSize / 2,
      frustumSize / -2,
      0.1,
      200
    );
    this.camera.position.set(15, 15, 15);
    this.camera.lookAt(0, 0, 0);
    this.camera.zoom = 1.5;
    this.camera.updateProjectionMatrix();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isMobile,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isMobile ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.4;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment()).texture;
    pmremGenerator.dispose();

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableRotate = false;
    this.controls.enableZoom = true;
    this.controls.enablePan = true;
    this.controls.mouseButtons = {
      LEFT: THREE.MOUSE.PAN,
      MIDDLE: THREE.MOUSE.DOLLY,
    };
    this.controls.target.set(0, 0, 0);
    this.controls.minZoom = 0.8;
    this.controls.maxZoom = 10;
    this.controls.minPolarAngle = 0.3;
    this.controls.maxPolarAngle = 1.2;
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.update();

    this.scene.add(new THREE.AmbientLight(0xc0b0a0, 0.5));
    this.scene.add(new THREE.HemisphereLight(0x8a7a6a, 0x2a2218, 0.4));

    const keyLight = new THREE.DirectionalLight(0xf0e0d0, 1.8);
    keyLight.position.set(8, 18, 6);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 50;
    const s = 12;
    keyLight.shadow.camera.left = -s;
    keyLight.shadow.camera.right = s;
    keyLight.shadow.camera.top = s;
    keyLight.shadow.camera.bottom = -s;
    keyLight.shadow.radius = 3;
    this.scene.add(keyLight);

    const fill = new THREE.DirectionalLight(0x8a7a6a, 0.4);
    fill.position.set(-10, 8, -6);
    this.scene.add(fill);

    const rim = new THREE.PointLight(0x7a8a7a, 1.5, 35);
    rim.position.set(0, 6, -12);
    this.scene.add(rim);
    this.lights.push(rim);

    const accent = new THREE.PointLight(0x6a9a8a, 0.3, 20);
    accent.position.set(-5, 4, 8);
    this.scene.add(accent);

    this.cellGroup = new THREE.Group();
    this.scene.add(this.cellGroup);

    container.addEventListener('click', this.onClick.bind(this));
    container.addEventListener('pointermove', this.onPointerMove.bind(this));
    container.addEventListener('pointerleave', this.onPointerLeave.bind(this));
    window.addEventListener('resize', this.onResize.bind(this));
  }

  private createOcean(): void {
    const palette = [
      { color: 0x1a4a5a, y: -0.25, size: 55 },
      { color: 0x2a5a6a, y: -0.22, size: 42 },
      { color: 0x3a6a7a, y: -0.19, size: 32 },
    ];

    for (let layerIdx = 0; layerIdx < palette.length; layerIdx++) {
      const layer = palette[layerIdx];
      const segs = 80;
      const geo = new THREE.PlaneGeometry(layer.size, layer.size, segs, segs);
      const pos = geo.attributes['position'] as THREE.BufferAttribute;
      const verts = new Float32Array(pos.array);

      const waveOffset = layerIdx * 1.5;
      for (let i = 0; i < verts.length / 3; i++) {
        const x = verts[i * 3];
        const z = verts[i * 3 + 2];
        verts[i * 3 + 1] = Math.sin(x * 0.08 + waveOffset) * 0.04
          + Math.sin(z * 0.12 + waveOffset * 1.3) * 0.03;
      }
      pos.array.set(verts);
      pos.needsUpdate = true;
      geo.computeVertexNormals();

      const mat = new THREE.MeshStandardMaterial({
        color: layer.color,
        metalness: 0.0,
        roughness: 0.4,
        transparent: true,
        opacity: 0.75 - layerIdx * 0.1,
        side: THREE.DoubleSide,
        envMapIntensity: 0.3,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = layer.y;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
      this.waterLayers.push(mesh);
      this.waterBasePositions.push(new Float32Array(verts));
    }

    this.waterMesh = this.waterLayers[0];
  }

  private createFoamLayer(): void {
  }

  private createShoreFoam(): void {
  }

  private createBoard(): void {
    const totalSize = BOARD_SIZE * (this.CELL_SIZE + this.GAP) - this.GAP;
    const offset = -totalSize / 2;

    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x2a3028,
      metalness: 0.0,
      roughness: 0.7,
    });
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(totalSize + 0.6, 0.2, totalSize + 0.6),
      baseMat
    );
    base.position.y = -0.12;
    base.receiveShadow = true;
    base.castShadow = true;
    this.cellGroup.add(base);

    const edgeGeo = new THREE.EdgesGeometry(base.geometry);
    const edgeMat = new THREE.LineBasicMaterial({ color: 0x4a5a50, transparent: true, opacity: 0.4 });
    const edgeLines = new THREE.LineSegments(edgeGeo, edgeMat);
    edgeLines.position.copy(base.position);
    this.cellGroup.add(edgeLines);

    for (let row = 0; row < BOARD_SIZE; row++) {
      this.cellMeshes[row] = [];
      this.cellOutlines[row] = [];
      for (let col = 0; col < BOARD_SIZE; col++) {
        const x = offset + col * (this.CELL_SIZE + this.GAP);
        const z = offset + row * (this.CELL_SIZE + this.GAP);

        const geo = new THREE.BoxGeometry(this.CELL_SIZE * 0.92, 0.12, this.CELL_SIZE * 0.92);
        const mat = new THREE.MeshStandardMaterial({
          color: 0x3a4a40,
          metalness: 0.0,
          roughness: 0.6,
          transparent: true,
          opacity: 0.95,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(x, 0.02, z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData = { row, col };
        this.cellGroup.add(mesh);
        this.cellMeshes[row][col] = mesh;

        const eGeo = new THREE.EdgesGeometry(geo);
        const eMat = new THREE.LineBasicMaterial({ color: 0x4a5a50, transparent: true, opacity: 0.3 });
        const outline = new THREE.LineSegments(eGeo, eMat);
        outline.position.copy(mesh.position);
        this.cellGroup.add(outline);
        this.cellOutlines[row][col] = outline;
      }
    }

    this.flatCellMeshes = this.cellMeshes.flat();
    this.updateBoard();
  }

  private createGrid(): void {
    this.gridHelper = new THREE.Group();
    const totalSize = BOARD_SIZE * (this.CELL_SIZE + this.GAP) - this.GAP;
    const offset = -totalSize / 2 - 0.5;
    const lineMat = new THREE.LineBasicMaterial({ color: 0x4a5a50, transparent: true, opacity: 0.2 });

    for (let i = 0; i <= BOARD_SIZE; i++) {
      const x = offset + i * (this.CELL_SIZE + this.GAP);
      const pts = [new THREE.Vector3(x, -0.18, offset), new THREE.Vector3(x, -0.18, offset + totalSize + 1)];
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      this.gridHelper.add(new THREE.Line(geo, lineMat));
    }
    for (let i = 0; i <= BOARD_SIZE; i++) {
      const z = offset + i * (this.CELL_SIZE + this.GAP);
      const pts = [new THREE.Vector3(offset, -0.18, z), new THREE.Vector3(offset + totalSize + 1, -0.18, z)];
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      this.gridHelper.add(new THREE.Line(geo, lineMat));
    }
    this.scene.add(this.gridHelper);
  }

  private createLabels(): void {
    this.labelsGroup = new THREE.Group();
    const totalSize = BOARD_SIZE * (this.CELL_SIZE + this.GAP) - this.GAP;
    const offset = -totalSize / 2;
    const labelColor = 0x7a9a8a;

    const makeLabel = (text: string): THREE.Sprite => {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      const cx = c.getContext('2d')!;
      cx.fillStyle = '#' + labelColor.toString(16).padStart(6, '0');
      cx.font = 'bold 40px monospace';
      cx.textAlign = 'center';
      cx.textBaseline = 'middle';
      cx.fillText(text, 32, 32);
      const texture = new THREE.CanvasTexture(c);
      const spriteMat = new THREE.SpriteMaterial({ map: texture, transparent: true, opacity: 0.7 });
      return new THREE.Sprite(spriteMat);
    };

    const columns = ['А', 'Б', 'В', 'Г', 'Д', 'Е', 'Ж', 'З', 'И', 'К'];
    for (let col = 0; col < BOARD_SIZE; col++) {
      const sprite = makeLabel(columns[col]);
      const x = offset + col * (this.CELL_SIZE + this.GAP);
      sprite.position.set(x, 0.3, offset - 1.2);
      sprite.scale.set(0.6, 0.6, 1);
      this.labelsGroup.add(sprite);
    }

    for (let row = 0; row < BOARD_SIZE; row++) {
      const sprite = makeLabel(String(row + 1));
      const z = offset + row * (this.CELL_SIZE + this.GAP);
      sprite.position.set(offset - 1.2, 0.3, z);
      sprite.scale.set(0.6, 0.6, 1);
      this.labelsGroup.add(sprite);
    }

    this.scene.add(this.labelsGroup);
  }

  private createStars(): void {
    const starCount = 600;
    const positions = new Float32Array(starCount * 3);
    const sizes = new Float32Array(starCount);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = 80 + Math.random() * 20;
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = Math.abs(r * Math.cos(phi));
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      sizes[i] = 0.1 + Math.random() * 0.3;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.15,
      color: 0xffffff,
      transparent: true,
      opacity: 0.6,
      sizeAttenuation: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const stars = new THREE.Points(geo, mat);
    stars.position.y = 0;
    this.scene.add(stars);
  }

  private createClouds(): void {
    for (let c = 0; c < 5; c++) {
      const group = new THREE.Group();
      const puffCount = 8 + Math.floor(Math.random() * 8);
      for (let i = 0; i < puffCount; i++) {
        const sizeX = 1.5 + Math.random() * 3;
        const sizeY = 0.3 + Math.random() * 0.5;
        const sizeZ = 1.2 + Math.random() * 2.5;
        const mat = new THREE.MeshStandardMaterial({
          color: 0x4a4038,
          emissive: 0x7a9a8a,
          emissiveIntensity: 0.01,
          transparent: true,
          opacity: 0.12 + Math.random() * 0.12,
          depthWrite: false,
        });
        const puff = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), mat);
        puff.scale.set(sizeX, sizeY, sizeZ);
        puff.position.set(
          (Math.random() - 0.5) * sizeX * 2,
          (Math.random() - 0.5) * sizeY * 0.6,
          (Math.random() - 0.5) * sizeZ * 1.5
        );
        puff.rotation.y = Math.random() * Math.PI;
        group.add(puff);
      }
      group.position.set(
        (Math.random() - 0.5) * 60,
        8 + Math.random() * 8,
        (Math.random() - 0.5) * 60
      );
      group.userData = {
        speed: 0.08 + Math.random() * 0.15,
        phase: Math.random() * Math.PI * 2,
        baseY: 8 + Math.random() * 8,
      };
      group.visible = false;
      this.scene.add(group);
      this.clouds.push(group);
    }
  }

  private createAmbientParticles(): void {
    const count = 40;
    const geo = new THREE.SphereGeometry(1, 4, 4);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x6a9a8a,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    });
    this.ambientParticles = new THREE.InstancedMesh(geo, mat, count);
    this.ambientVelocities = new Float32Array(count * 3);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      dummy.position.set(
        (Math.random() - 0.5) * 25,
        0.5 + Math.random() * 8,
        (Math.random() - 0.5) * 25
      );
      const s = 0.02 + Math.random() * 0.03;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      this.ambientParticles.setMatrixAt(i, dummy.matrix);
      this.ambientVelocities[i * 3] = (Math.random() - 0.5) * 0.01;
      this.ambientVelocities[i * 3 + 1] = (Math.random() - 0.5) * 0.005;
      this.ambientVelocities[i * 3 + 2] = (Math.random() - 0.5) * 0.01;
    }
    this.ambientParticles.instanceMatrix.needsUpdate = true;
    this.scene.add(this.ambientParticles);
  }

  private updateBoard(): void {
    if (!this.board || this.disposed) return;

    this.updateShips();
    const newProcessed = new Map<string, string>();

    for (let row = 0; row < BOARD_SIZE; row++) {
      for (let col = 0; col < BOARD_SIZE; col++) {
        const cell = this.board.cells[row][col];
        const mesh = this.cellMeshes[row]?.[col];
        const outline = this.cellOutlines[row]?.[col];
        if (!mesh) continue;

        const key = `${row}_${col}`;
        const mat = mesh.material as THREE.MeshStandardMaterial;
        const display = this.isEnemy && cell.state === 'ship' ? 'empty' : cell.state;
        const prevDisplay = this.processedCellStates.get(key);
        const isPreview = this.placementPreview.some(p => p.row === row && p.col === col);

        if (isPreview && (display === 'empty' || display === 'ship')) {
          mat.color.setHex(0x5a9a8a);
          mat.emissive.setHex(0x4a8a7a);
          mat.emissiveIntensity = 0.35;
          mat.opacity = 0.85;
          mesh.position.y = 0.04;
          if (outline) {
            const eMat = outline.material as THREE.LineBasicMaterial;
            eMat.opacity = 0.6;
            eMat.color.setHex(0x5a9a8a);
          }
          newProcessed.set(key, display);
          continue;
        }

        switch (display) {
          case 'empty':
            mat.color.setHex(0x3a4a40);
            mat.emissive.setHex(0x2a2a20);
            mat.emissiveIntensity = 0.05;
            mat.opacity = 0.95;
            mesh.position.y = 0.02;
            break;
          case 'ship':
            mat.color.setHex(0x5a9a8a);
            mat.emissive.setHex(0x4a8a7a);
            mat.emissiveIntensity = 0.2;
            mat.opacity = 1.0;
            mesh.position.y = 0.06;
            break;
          case 'miss':
            mat.color.setHex(0x2a3028);
            mat.emissive.setHex(0x1a2018);
            mat.emissiveIntensity = 0.1;
            mat.opacity = 0.6;
            mesh.position.y = -0.01;
            if (prevDisplay !== 'miss') {
              this.spawnMissMarker(mesh.position);
              this.spawnMissSplash(mesh.position);
            }
            break;
          case 'hit':
            mat.color.setHex(0xe63946);
            mat.emissive.setHex(0xd62839);
            mat.emissiveIntensity = 1.2;
            mat.opacity = 1.0;
            mesh.position.y = 0.08;
            if (prevDisplay !== 'hit') {
              this.triggerHitFlash(mesh, row, col);
            }
            break;
          case 'sunk':
            mat.color.setHex(0x3a6a60);
            mat.emissive.setHex(0x2a5a50);
            mat.emissiveIntensity = 0.6;
            mat.opacity = 1.0;
            mesh.position.y = -0.03;
            if (prevDisplay !== 'sunk') {
              this.spawnSunkRipple(mesh.position);
            }
            break;
        }

        if (outline) {
          const eMat = outline.material as THREE.LineBasicMaterial;
          eMat.opacity = display === 'hit' || display === 'sunk' ? 0.8 : 0.3;
          eMat.color.setHex(
            display === 'hit' ? 0xe63946 :
            display === 'sunk' ? 0x3a6a60 :
            display === 'miss' ? 0x2a3028 : 0x4a6a5a
          );
        }

        newProcessed.set(key, display);
      }
    }

    this.processedCellStates = newProcessed;
  }

  private updateShips(): void {
    this.shipMeshes.forEach((mesh) => {
      this.cellGroup.remove(mesh);
      mesh.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const mat = obj.material;
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else mat.dispose();
        }
      });
    });
    this.shipMeshes.clear();

    if (!this.board.ships) return;

    const totalSize = BOARD_SIZE * (this.CELL_SIZE + this.GAP) - this.GAP;
    const offset = -totalSize / 2;

    this.board.ships.forEach((ship) => {
      if (this.isEnemy && !ship.isSunk) return;

      const shipGroup = ShipBuilder.buildShip(ship);

      if (ship.positions.length > 0) {
        const firstPos = ship.positions[0];
        const lastPos = ship.positions[ship.positions.length - 1];

        const centerX = offset + ((firstPos.col + lastPos.col) / 2) * (this.CELL_SIZE + this.GAP);
        const centerZ = offset + ((firstPos.row + lastPos.row) / 2) * (this.CELL_SIZE + this.GAP);

        shipGroup.position.set(centerX, 0.08, centerZ);

        if (!ship.isHorizontal) {
          shipGroup.rotation.y = Math.PI / 2;
        }

        if (ship.isSunk) {
          const tiltAngle = (ship.id % 3 - 1) * 0.12;
          shipGroup.rotation.z = tiltAngle;
          shipGroup.position.y = 0.02;

          shipGroup.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              const mat = obj.material as THREE.MeshStandardMaterial;
              mat.color.multiplyScalar(0.5);
              mat.emissive.setHex(0x4a6a60);
              mat.emissiveIntensity = 0.3;
              mat.metalness = Math.min(mat.metalness + 0.1, 1);
              mat.roughness = Math.min(mat.roughness + 0.2, 1);
            }
          });

          const emberMat = new THREE.MeshStandardMaterial({
            color: 0xc07060, emissive: 0xb06050, emissiveIntensity: 0.8,
            transparent: true, opacity: 0.5, depthWrite: false,
          });
          for (let f = 0; f < 3; f++) {
            const ember = new THREE.Mesh(
              new THREE.SphereGeometry(0.05 + f * 0.02, 8, 6),
              emberMat.clone()
            );
            const fx = (ship.id * 0.3 + f * 0.4) % (ship.size * 0.6) - ship.size * 0.3;
            ember.position.set(fx, 0.10 + f * 0.02, (f % 2 - 0.5) * 0.12);
            ember.scale.set(1, 0.5, 1);
            (ember.material as THREE.MeshStandardMaterial).opacity = 0.4 - f * 0.1;
            shipGroup.add(ember);
          }
        }

        this.cellGroup.add(shipGroup);
        this.shipMeshes.set(ship.id, shipGroup);
      }
    });
  }

  private spawnMissMarker(pos: THREE.Vector3): void {
    const key = `miss_${Math.round(pos.x * 100)}_${Math.round(pos.z * 100)}`;
    if (this.cellGroup.children.some((c) => c.userData['key'] === key)) return;

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.15, 0.25, 20),
      new THREE.MeshStandardMaterial({
        color: 0x4a6a6a,
        emissive: 0x3a5a5a,
        emissiveIntensity: 0.15,
        side: THREE.DoubleSide,
        transparent: true,
      opacity: 0.25,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(pos.x, 0.08, pos.z);
    ring.userData = { key };
    this.cellGroup.add(ring);

    const dot = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0x5a8a7a, emissive: 0x4a7a6a, emissiveIntensity: 0.2 })
    );
    dot.position.set(pos.x, 0.08, pos.z);
    dot.userData = { key: key + '_dot' };
    this.cellGroup.add(dot);
  }

  private clearMissMarkers(): void {
    const toRemove: THREE.Object3D[] = [];
    this.cellGroup.children.forEach(child => {
        if (child.userData && child.userData['key'] && child.userData['key'].startsWith('miss_')) {
            toRemove.push(child);
        }
    });
    toRemove.forEach(obj => {
        this.cellGroup.remove(obj);
        if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
            const mat = obj.material;
            if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
            else mat.dispose();
        }
    });
    this.processedMisses.clear();
  }

  private spawnExplosion(pos: THREE.Vector3): void {
    const fireCount = 120;
    const smokeCount = 80;
    const total = fireCount + smokeCount;
    const positions = new Float32Array(total * 3);
    const velocities = new Float32Array(total * 3);
    const colors = new Float32Array(total * 3);
    const sizes = new Float32Array(total);
    const ages = new Float32Array(total);

    for (let i = 0; i < total; i++) {
      positions[i * 3] = pos.x;
      positions[i * 3 + 1] = 0.1 + Math.random() * 0.1;
      positions[i * 3 + 2] = pos.z;

      const angle = Math.random() * Math.PI * 2;
      const isFire = i < fireCount;
      const speed = isFire ? 0.02 + Math.random() * 0.15 : 0.01 + Math.random() * 0.06;
      const spread = isFire ? 0.4 + Math.random() * 0.8 : 0.5 + Math.random() * 0.5;
      velocities[i * 3] = Math.cos(angle) * speed * spread;
      velocities[i * 3 + 1] = isFire ? 0.06 + Math.random() * 0.2 : 0.03 + Math.random() * 0.08;
      velocities[i * 3 + 2] = Math.sin(angle) * speed * spread;

      sizes[i] = isFire ? 0.08 + Math.random() * 0.18 : 0.15 + Math.random() * 0.25;

      if (isFire) {
        const t = Math.random();
        if (t < 0.15) { colors[i * 3] = 1; colors[i * 3 + 1] = 1; colors[i * 3 + 2] = 0.8; }
        else if (t < 0.4) { colors[i * 3] = 1; colors[i * 3 + 1] = 0.8; colors[i * 3 + 2] = 0.1; }
        else if (t < 0.65) { colors[i * 3] = 1; colors[i * 3 + 1] = 0.4; colors[i * 3 + 2] = 0; }
        else { colors[i * 3] = 0.8; colors[i * 3 + 1] = 0.15; colors[i * 3 + 2] = 0; }
      } else {
        const g = 0.15 + Math.random() * 0.25;
        colors[i * 3] = g + 0.05; colors[i * 3 + 1] = g; colors[i * 3 + 2] = g + 0.05;
      }
    }

    const fireGeo = new THREE.BufferGeometry();
    fireGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    fireGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const fireMat = new THREE.PointsMaterial({
      size: 0.15, vertexColors: true, transparent: true, opacity: 1,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    });
    const firePs = new THREE.Points(fireGeo, fireMat);
    firePs.userData = { type: 'explosion_fire', velocities, ages, maxAge: 0.8, sizes };
    this.scene.add(firePs);
    this.particleSystems.push(firePs);

    const smokeMat = new THREE.PointsMaterial({
      size: 0.25, vertexColors: true, transparent: true, opacity: 0.6,
      blending: THREE.NormalBlending, depthWrite: false, sizeAttenuation: true,
    });
    const smokeGeo = new THREE.BufferGeometry();
    const smokePos = new Float32Array(smokeCount * 3);
    const smokeColors = new Float32Array(smokeCount * 3);
    const smokeVelocities = new Float32Array(smokeCount * 3);
    for (let i = 0; i < smokeCount; i++) {
      const fi = fireCount + i;
      smokePos[i * 3] = positions[fi * 3];
      smokePos[i * 3 + 1] = positions[fi * 3 + 1];
      smokePos[i * 3 + 2] = positions[fi * 3 + 2];
      smokeColors[i * 3] = colors[fi * 3];
      smokeColors[i * 3 + 1] = colors[fi * 3 + 1];
      smokeColors[i * 3 + 2] = colors[fi * 3 + 2];
      smokeVelocities[i * 3] = velocities[fi * 3] * 0.6;
      smokeVelocities[i * 3 + 1] = velocities[fi * 3 + 1] * 0.5 + 0.02;
      smokeVelocities[i * 3 + 2] = velocities[fi * 3 + 2] * 0.6;
    }
    smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3));
    smokeGeo.setAttribute('color', new THREE.BufferAttribute(smokeColors, 3));
    const smokePs = new THREE.Points(smokeGeo, smokeMat);
    smokePs.userData = { type: 'explosion_smoke', velocities: smokeVelocities, ages: new Float32Array(smokeCount), maxAge: 1.2, sizes: new Float32Array(smokeCount) };
    this.scene.add(smokePs);
    this.particleSystems.push(smokePs);

    this.spawnDebris(pos);

    const flash = new THREE.PointLight(0xffffff, 12, 8);
    flash.position.set(pos.x, 1.2, pos.z);
    this.scene.add(flash);
    this.activeTweens.push({
      type: 'explosion_flash',
      startTime: this.timer.getElapsed(),
      duration: 0.2,
      update: (t: number, progress: number) => {
        if (this.disposed) { this.scene.remove(flash); flash.dispose(); return false; }
        flash.intensity = 12 * (1 - progress * progress);
        if (progress >= 1) { this.scene.remove(flash); flash.dispose(); return false; }
        return true;
      },
    });

    const glowRingMat = new THREE.MeshBasicMaterial({
      color: 0xff4400, transparent: true, opacity: 0.9,
      side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const glowRing = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.6, 32), glowRingMat);
    glowRing.rotation.x = -Math.PI / 2;
    glowRing.position.set(pos.x, 0.15, pos.z);
    this.scene.add(glowRing);
    this.activeTweens.push({
      type: 'explosion_ring',
      startTime: this.timer.getElapsed(),
      duration: 0.5,
      update: (t: number, progress: number) => {
        if (this.disposed) { this.scene.remove(glowRing); glowRing.geometry.dispose(); glowRingMat.dispose(); return false; }
        const scale = 1 + t * 10;
        glowRing.scale.set(scale, scale, 1);
        glowRing.rotation.z = t * 3;
        glowRingMat.color.setHSL(0.07 - progress * 0.07, 1, 0.5 - progress * 0.2);
        glowRingMat.opacity = 0.9 * (1 - progress);
        if (progress >= 1) { this.scene.remove(glowRing); glowRing.geometry.dispose(); glowRingMat.dispose(); return false; }
        return true;
      },
    });

    const shockRingMat = new THREE.MeshBasicMaterial({
      color: 0x6a9a8a, transparent: true, opacity: 0.4,
      side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const shockRing = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.3, 32), shockRingMat);
    shockRing.rotation.x = -Math.PI / 2;
    shockRing.position.set(pos.x, 0.2, pos.z);
    this.scene.add(shockRing);
    this.activeTweens.push({
      type: 'explosion_shock',
      startTime: this.timer.getElapsed(),
      duration: 0.35,
      update: (t: number, progress: number) => {
        if (this.disposed) { this.scene.remove(shockRing); shockRing.geometry.dispose(); shockRingMat.dispose(); return false; }
        const scale = 1 + t * 15;
        shockRing.scale.set(scale, scale, 1);
        shockRingMat.opacity = 0.4 * (1 - progress);
        if (progress >= 1) { this.scene.remove(shockRing); shockRing.geometry.dispose(); shockRingMat.dispose(); return false; }
        return true;
      },
    });

    if (!this.isMobile) {
      this.activeTweens.push({
        type: 'camera_shake',
        startTime: this.timer.getElapsed(),
        duration: 0.3,
        update: (t: number, progress: number) => {
          if (this.disposed) return false;
          const intensity = 0.04 * (1 - progress);
          this.camera.position.x += (Math.random() - 0.5) * intensity;
          this.camera.position.y += (Math.random() - 0.5) * intensity;
          if (progress >= 1) return false;
          return true;
        },
      });
    }
  }

  private spawnDebris(pos: THREE.Vector3): void {
    const group = new THREE.Group();
    const count = 14 + Math.floor(Math.random() * 8);
    const boxGeo = new THREE.BoxGeometry(0.06, 0.06, 0.06);
    const fireMat = new THREE.MeshStandardMaterial({ color: 0xff6600, emissive: 0xff4400, emissiveIntensity: 0.5, metalness: 0.1, roughness: 0.8 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x5a5048, metalness: 0.7, roughness: 0.4, emissive: 0x3a2a18, emissiveIntensity: 0.1 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x4a3a30, metalness: 0.1, roughness: 0.9 });
    const velocities: THREE.Vector3[] = [];

    for (let i = 0; i < count; i++) {
      const isFire = i < 4;
      const isMetal = !isFire && i < 8;
      const mat = isFire ? fireMat.clone() : isMetal ? metalMat.clone() : woodMat.clone();
      const box = new THREE.Mesh(boxGeo, mat);
      box.position.set(pos.x, 0.15, pos.z);
      const s = 0.6 + Math.random() * 1.2;
      box.scale.set(s, s, s);
      const angle = Math.random() * Math.PI * 2;
      const speed = isFire ? 0.03 + Math.random() * 0.12 : 0.02 + Math.random() * 0.09;
      const up = isFire ? 0.08 + Math.random() * 0.18 : 0.05 + Math.random() * 0.12;
      velocities.push(new THREE.Vector3(
        Math.cos(angle) * speed,
        up,
        Math.sin(angle) * speed
      ));
      box.userData = { rotSpeed: { x: (Math.random() - 0.5) * 0.15, y: (Math.random() - 0.5) * 0.1, z: (Math.random() - 0.5) * 0.15 } };
      group.add(box);
    }
    group.userData = { velocities, age: 0, maxAge: 1.4 };
    this.scene.add(group);
    this.debrisSystems.push(group);
  }

  private animate(): void {
    if (this.disposed) return;
    this.animationId = requestAnimationFrame(() => this.animate());

    this.timer.update();
    const delta = this.timer.getDelta();
    const elapsed = this.timer.getElapsed();
    this.frameCount++;

    for (let i = 0; i < this.waterLayers.length; i++) {
      const layer = this.waterLayers[i];
      const baseY = -0.25 + i * 0.03;
      layer.position.y = baseY + Math.sin(elapsed * 0.4 + i * 1.2) * 0.015;

      const geo = layer.geometry;
      const pos = geo.attributes['position'] as THREE.BufferAttribute;
      const base = this.waterBasePositions[i];
      const speed = 0.6 + i * 0.2;
      for (let j = 0; j < pos.count; j++) {
        const j3 = j * 3;
        const x = base[j3];
        const z = base[j3 + 2];
        const wave = Math.sin(elapsed * speed + x * 0.12) * 0.03
          + Math.sin(elapsed * speed * 0.7 + z * 0.15 + i) * 0.025
          + Math.sin(elapsed * speed * 1.3 + (x + z) * 0.08) * 0.02;
        pos.setY(j, base[j3 + 1] + wave);
      }
      pos.needsUpdate = true;
      geo.computeVertexNormals();
    }

    const dummy = new THREE.Object3D();
    for (let i = this.particleSystems.length - 1; i >= 0; i--) {
      const ps = this.particleSystems[i];
      const ud = ps.userData;
      ud['age'] += delta;

      if (ud['age'] >= ud['maxAge']) {
        this.scene.remove(ps);
        ps.geometry.dispose();
        (ps.material as THREE.Material).dispose();
        this.particleSystems.splice(i, 1);
        continue;
      }

      const pos = ps.geometry.attributes['position'];
      const vels = ud['velocities'] as Float32Array;
      const ages = ud['ages'] as Float32Array;
      const sizes = ud['sizes'] as Float32Array;
      for (let j = 0; j < pos.count; j++) {
        ages[j] += delta;
        pos.setX(j, pos.getX(j) + vels[j * 3]);
        pos.setY(j, pos.getY(j) + vels[j * 3 + 1]);
        pos.setZ(j, pos.getZ(j) + vels[j * 3 + 2]);
        vels[j * 3 + 1] -= 0.004;
      }
      pos.needsUpdate = true;

      const progress = ud['age'] / ud['maxAge'];
      (ps.material as THREE.PointsMaterial).opacity = Math.max(0, 1.0 - progress * 1.3);
      (ps.material as THREE.PointsMaterial).size = 0.15 * (1 - progress * 0.5);
    }

    for (let i = this.debrisSystems.length - 1; i >= 0; i--) {
      const group = this.debrisSystems[i];
      const ud = group.userData;
      ud['age'] += delta;
      if (ud['age'] >= ud['maxAge']) {
        this.scene.remove(group);
        this.debrisSystems.splice(i, 1);
        continue;
      }
      const vels = ud['velocities'] as THREE.Vector3[];
      for (let j = 0; j < group.children.length; j++) {
        const child = group.children[j] as THREE.Mesh;
        child.position.x += vels[j].x;
        child.position.y += vels[j].y;
        child.position.z += vels[j].z;
        vels[j].y -= 0.005;
        const rs = child.userData['rotSpeed'] || { x: 0.08, y: 0, z: 0.06 };
        child.rotation.x += rs.x;
        child.rotation.y += rs.y;
        child.rotation.z += rs.z;
        const mat = child.material as THREE.MeshStandardMaterial;
        mat.opacity = Math.max(0, 1 - ud['age'] / ud['maxAge']);
        mat.transparent = true;
        if (mat.emissiveIntensity > 0) {
          mat.emissiveIntensity = Math.max(0, 0.5 * (1 - ud['age'] / ud['maxAge']));
        }
      }
    }

    for (let i = this.missSplashSystems.length - 1; i >= 0; i--) {
      const ps = this.missSplashSystems[i];
      const ud = ps.userData;
      ud['age'] += delta;
      if (ud['age'] >= ud['maxAge']) {
        this.scene.remove(ps);
        ps.geometry.dispose();
        (ps.material as THREE.Material).dispose();
        this.missSplashSystems.splice(i, 1);
        continue;
      }
      const pos = ps.geometry.attributes['position'];
      const vels = ud['velocities'] as Float32Array;
      for (let j = 0; j < pos.count; j++) {
        pos.setX(j, pos.getX(j) + vels[j * 3]);
        pos.setY(j, pos.getY(j) + vels[j * 3 + 1]);
        pos.setZ(j, pos.getZ(j) + vels[j * 3 + 2]);
        vels[j * 3 + 1] -= 0.006;
      }
      pos.needsUpdate = true;
      (ps.material as THREE.PointsMaterial).opacity = Math.max(0, 1 - ud['age'] / ud['maxAge']);
    }

    for (let i = this.sunkRipples.length - 1; i >= 0; i--) {
      const ring = this.sunkRipples[i];
      const ud = ring.userData;
      ud['age'] += delta;
      if (ud['age'] >= ud['maxAge']) {
        this.scene.remove(ring);
        ring.geometry.dispose();
        (ring.material as THREE.Material).dispose();
        this.sunkRipples.splice(i, 1);
        continue;
      }
      const t = ud['age'] / ud['maxAge'];
      const s = 1 + t * 10;
      ring.scale.set(s, s, 1);
      (ring.material as THREE.MeshBasicMaterial).opacity = 0.5 * (1 - t);
    }

    if (this.clouds.length > 0) {
      const zoomLevel = this.camera.zoom;
      const cloudThreshold = 1.5;
      const cloudFade = Math.max(0, Math.min(1, (cloudThreshold - zoomLevel) / (cloudThreshold - this.controls.minZoom)));

      for (const cloud of this.clouds) {
        cloud.visible = cloudFade > 0.01;
        if (!cloud.visible) continue;

        const sp = cloud.userData['speed'] as number;
        const ph = cloud.userData['phase'] as number;
        const baseY = cloud.userData['baseY'] as number;
        cloud.position.x += sp * delta;
        cloud.position.y = baseY + Math.sin(elapsed * 0.2 + ph) * 0.3;
        if (cloud.position.x > 35) cloud.position.x = -35;

        cloud.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            const m = obj.material as THREE.MeshStandardMaterial;
            m.opacity = (0.08 + Math.random() * 0.02) * cloudFade;
          }
        });
      }
    }

    if (this.ambientParticles) {
      const apMat = this.ambientParticles.material as THREE.MeshBasicMaterial;
      apMat.opacity = 0.2 + Math.sin(elapsed * 0.5) * 0.1;
      const pos3 = new THREE.Vector3();
      const quat = new THREE.Quaternion();
      const scale3 = new THREE.Vector3();
      const dummy = new THREE.Object3D();
      for (let i = 0; i < this.ambientParticles.count; i++) {
        this.ambientParticles.getMatrixAt(i, dummy.matrix);
        dummy.matrix.decompose(pos3, quat, scale3);
        pos3.x += this.ambientVelocities[i * 3];
        pos3.y += this.ambientVelocities[i * 3 + 1] + Math.sin(elapsed + i) * 0.001;
        pos3.z += this.ambientVelocities[i * 3 + 2];
        if (pos3.x > 15) pos3.x = -15;
        if (pos3.x < -15) pos3.x = 15;
        if (pos3.y > 10) pos3.y = 0.5;
        if (pos3.y < 0.5) pos3.y = 10;
        if (pos3.z > 15) pos3.z = -15;
        if (pos3.z < -15) pos3.z = 15;
        dummy.position.copy(pos3);
        dummy.quaternion.copy(quat);
        dummy.scale.copy(scale3);
        dummy.updateMatrix();
        this.ambientParticles.setMatrixAt(i, dummy.matrix);
      }
      this.ambientParticles.instanceMatrix.needsUpdate = true;
    }

    const fogDensity = this.gamePhase === 'playing' ? 0.015 : this.gamePhase === 'paused' ? 0.03 : 0.05;
    if (fogDensity !== this.lastFogDensity) {
      this.lastFogDensity = fogDensity;
      const bgHex = 0x2a2218;
      this.scene.fog = new THREE.FogExp2(bgHex, fogDensity);
    }

    this.lights[0].intensity = 2 + Math.sin(elapsed * 2) * 0.3;

    for (let i = this.activeTweens.length - 1; i >= 0; i--) {
      const tw = this.activeTweens[i];
      const t = this.timer.getElapsed() - tw.startTime;
      const progress = Math.min(t / tw.duration, 1);
      const keep = tw.update(t, progress);
      if (!keep || progress >= 1) this.activeTweens.splice(i, 1);
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  private onResize(): void {
    if (this.disposed || !this.containerRef) return;
    const c = this.containerRef.nativeElement;
    const aspect = c.clientWidth / c.clientHeight;
    const frustumSize = 20;
    this.camera.left = frustumSize * aspect / -2;
    this.camera.right = frustumSize * aspect / 2;
    this.camera.top = frustumSize / 2;
    this.camera.bottom = frustumSize / -2;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(c.clientWidth, c.clientHeight);
  }

  private onClick(event: MouseEvent): void {
    if (!this.clickable) return;
    const hit = this.raycast(event);
    if (hit) this.cellClicked.emit(this.board.cells[hit.row][hit.col]);
  }

  private onPointerMove(event: PointerEvent): void {
    if (!this.clickable) return;
    const hit = this.raycast(event);

    if (this.hoveredCell) {
      const pm = this.cellMeshes[this.hoveredCell.row][this.hoveredCell.col];
      const pmat = pm.material as THREE.MeshStandardMaterial;
      const pc = this.board.cells[this.hoveredCell.row][this.hoveredCell.col];
      const pd = this.isEnemy && pc.state === 'ship' ? 'empty' : pc.state;
      if (pd === 'empty') {
        pmat.emissive.setHex(0x000000);
        pmat.emissiveIntensity = 0;
      }
      this.hoveredCell = null;
    }

    if (hit) {
      const cell = this.board.cells[hit.row][hit.col];
      const display = this.isEnemy && cell.state === 'ship' ? 'empty' : cell.state;
      if (display === 'empty' || display === 'ship') {
        const m = this.cellMeshes[hit.row][hit.col];
        const mat = m.material as THREE.MeshStandardMaterial;
        const isPreviewCell = this.placementPreview.some(p => p.row === hit.row && p.col === hit.col);
        mat.emissive.setHex(isPreviewCell ? 0x4a8a7a : 0x3a5a50);
        mat.emissiveIntensity = 0.6;
        this.hoveredCell = { row: hit.row, col: hit.col };
      }
      if (!this.isEnemy) {
        this.cellHovered.emit(this.board.cells[hit.row][hit.col]);
      }
    }
  }

  private onPointerLeave(): void {
    if (this.hoveredCell) {
      const pm = this.cellMeshes[this.hoveredCell.row][this.hoveredCell.col];
      const pmat = pm.material as THREE.MeshStandardMaterial;
      pmat.emissive.setHex(0x000000);
      pmat.emissiveIntensity = 0;
      this.hoveredCell = null;
    }
    this.cellLeft.emit();
  }

  private raycast(event: MouseEvent | PointerEvent): { row: number; col: number } | null {
    const c = this.containerRef.nativeElement;
    const rect = c.getBoundingClientRect();
    this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.mouse, this.camera);
    const intersects = this.raycaster.intersectObjects(this.flatCellMeshes);
    if (intersects.length > 0) {
      const ud = (intersects[0].object as THREE.Mesh).userData;
      return { row: ud['row'] as number, col: ud['col'] as number };
    }
    return null;
  }

  private triggerHitFlash(mesh: THREE.Mesh, row: number, col: number): void {
    const key = `${row}_${col}`;
    if (this.hitFlashTimers.has(key)) return;
    const mat = mesh.material as THREE.MeshStandardMaterial;
    const origEmissive = mat.emissive.getHex();
    const origIntensity = mat.emissiveIntensity;

    const glowMat = new THREE.MeshBasicMaterial({
      color: 0xe63946, transparent: true, opacity: 0.5,
      side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const glow = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.55, 24), glowMat);
    glow.rotation.x = -Math.PI / 2;
    glow.position.set(mesh.position.x, 0.15, mesh.position.z);
    this.cellGroup.add(glow);

    this.activeTweens.push({
      type: 'hit_glow',
      startTime: this.timer.getElapsed(),
      duration: 0.5,
      update: (t: number, progress: number) => {
        if (this.disposed) return false;
        mat.emissive.setHex(0xffaa00);
        mat.emissiveIntensity = 2.0 * (1 - progress * 0.5);
        const s = 1 + t * 3;
        glow.scale.set(s, s, 1);
        glowMat.opacity = 0.6 * (1 - progress);
        if (progress >= 1) {
          mat.emissive.setHex(origEmissive);
          mat.emissiveIntensity = origIntensity;
          this.cellGroup.remove(glow);
          glow.geometry.dispose();
          glowMat.dispose();
          this.hitFlashTimers.delete(key);
          return false;
        }
        return true;
      },
    });
    this.hitFlashTimers.set(key, 'tween');
  }

  private spawnSunkRipple(pos: THREE.Vector3): void {
    for (let r = 0; r < 3; r++) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x5a8a7a,
        transparent: true,
        opacity: 0.4 - r * 0.1,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.15 + r * 0.1, 0.25 + r * 0.1, 24), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(pos.x, 0.12 - r * 0.04, pos.z);
      ring.userData = { age: 0, maxAge: 1.2 };
      this.scene.add(ring);
      this.sunkRipples.push(ring);
    }

    const bubbleCount = 12;
    const bPos = new Float32Array(bubbleCount * 3);
    const bVel = new Float32Array(bubbleCount * 3);
    for (let i = 0; i < bubbleCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 0.1 + Math.random() * 0.3;
      bPos[i * 3] = pos.x + Math.cos(angle) * dist;
      bPos[i * 3 + 1] = 0.05;
      bPos[i * 3 + 2] = pos.z + Math.sin(angle) * dist;
      bVel[i * 3] = (Math.random() - 0.5) * 0.005;
      bVel[i * 3 + 1] = 0.01 + Math.random() * 0.02;
      bVel[i * 3 + 2] = (Math.random() - 0.5) * 0.005;
    }
    const bGeo = new THREE.BufferGeometry();
    bGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
    const bMat = new THREE.PointsMaterial({
      size: 0.04, color: 0x6a9a8a, transparent: true, opacity: 0.3,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const bubblePs = new THREE.Points(bGeo, bMat);
    bubblePs.userData = { velocities: bVel, age: 0, maxAge: 1.0 };
    this.scene.add(bubblePs);
    this.missSplashSystems.push(bubblePs);
  }

  private spawnMissSplash(pos: THREE.Vector3): void {
    const key = `miss_${Math.round(pos.x * 100)}_${Math.round(pos.z * 100)}`;
    if (this.processedMisses.has(key)) return;
    this.processedMisses.add(key);
    const count = 30;
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const isOuter = i < count * 0.5;
      const angle = Math.random() * Math.PI * 2;
      const dist = isOuter ? 0.3 + Math.random() * 0.3 : (Math.random() - 0.5) * 0.3;
      positions[i * 3] = pos.x + Math.cos(angle) * dist;
      positions[i * 3 + 1] = 0.05 + Math.random() * 0.05;
      positions[i * 3 + 2] = pos.z + Math.sin(angle) * dist;
      const speed = isOuter ? 0.02 + Math.random() * 0.06 : 0.01 + Math.random() * 0.03;
      const up = isOuter ? 0.04 + Math.random() * 0.1 : 0.02 + Math.random() * 0.06;
      velocities[i * 3] = Math.cos(angle) * speed;
      velocities[i * 3 + 1] = up;
      velocities[i * 3 + 2] = Math.sin(angle) * speed;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.06, color: 0x5a8a7a, transparent: true, opacity: 0.6,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    });
    const ps = new THREE.Points(geo, mat);
    ps.userData = { velocities, age: 0, maxAge: 0.8 };
    this.scene.add(ps);
    this.missSplashSystems.push(ps);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x4a6a6a, transparent: true, opacity: 0.25,
      side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.2, 24), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(pos.x, 0.05, pos.z);
    this.scene.add(ring);
    this.activeTweens.push({
      type: 'miss_ring',
      startTime: this.timer.getElapsed(),
      duration: 0.8,
      update: (t: number, progress: number) => {
        if (this.disposed) { this.scene.remove(ring); ring.geometry.dispose(); ringMat.dispose(); return false; }
        const s = 1 + t * 6;
        ring.scale.set(s, s, 1);
        ringMat.opacity = 0.3 * (1 - progress);
        if (progress >= 1) { this.scene.remove(ring); ring.geometry.dispose(); ringMat.dispose(); return false; }
        return true;
      },
    });
  }

  triggerHitAnimation(row: number, col: number): void {
    const m = this.cellMeshes[row]?.[col];
    if (m) this.spawnExplosion(m.position);
  }

  setGamePhase(phase: 'playing' | 'paused' | 'gameover'): void {
    this.gamePhase = phase;
  }

  refreshShips(): void {
    this.updateBoard();
  }

  animateShipPlacement(ship: Ship): void {
    const shipGroup = this.shipMeshes.get(ship.id);
    if (!shipGroup) return;

    shipGroup.scale.set(0, 0, 0);
    this.activeTweens.push({
      type: 'ship_placement',
      startTime: this.timer.getElapsed(),
      duration: 0.3,
      update: (_t: number, progress: number) => {
        if (this.disposed) return false;
        const eased = 1 - Math.pow(1 - progress, 3);
        shipGroup.scale.set(eased, eased, eased);
        return progress < 1;
      },
    });
  }

  animateShipSinking(ship: Ship): void {
    const shipGroup = this.shipMeshes.get(ship.id);
    if (!shipGroup) return;

    const startY = shipGroup.position.y;
    this.activeTweens.push({
      type: 'ship_sinking',
      startTime: this.timer.getElapsed(),
      duration: 1.0,
      update: (_t: number, progress: number) => {
        if (this.disposed) return false;
        const eased = progress * progress;
        shipGroup.position.y = startY - eased * 0.5;
        shipGroup.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            const mat = obj.material as THREE.MeshStandardMaterial;
            mat.opacity = 1 - progress * 0.7;
            mat.transparent = true;
          }
        });
        return progress < 1;
      },
    });
  }

  animateCellHit(row: number, col: number): void {
    const mesh = this.cellMeshes[row]?.[col];
    if (!mesh) return;

    this.spawnExplosion(mesh.position);

    const originalY = mesh.position.y;
    const mat = mesh.material as THREE.MeshStandardMaterial;
    const originalColor = mat.color.getHex();
    const originalEmissive = mat.emissive.getHex();

    mat.emissive.setHex(0xffffff);
    mat.emissiveIntensity = 2.0;

    this.activeTweens.push({
      type: 'cell_hit',
      startTime: this.timer.getElapsed(),
      duration: 0.4,
      update: (_t: number, progress: number) => {
        if (this.disposed) return false;
        const bounce = Math.sin(progress * Math.PI) * 0.15;
        mesh.position.y = originalY + bounce;
        const flashIntensity = Math.max(0, 1 - progress * 3);
        mat.emissiveIntensity = flashIntensity * 2.0;
        if (progress >= 1) {
          mesh.position.y = originalY;
          mat.emissive.setHex(originalEmissive);
          mat.emissiveIntensity = originalEmissive === 0xff4400 ? 1.0 : 0.5;
          return false;
        }
        return true;
      },
    });
  }

  private disposeScene(): void {
    this.hitFlashTimers.clear();

    this.activeTweens.length = 0;

    for (const ps of this.particleSystems) {
      this.scene.remove(ps);
      ps.geometry.dispose();
      (ps.material as THREE.Material).dispose();
    }
    this.particleSystems = [];

    for (const g of this.debrisSystems) {
      this.scene.remove(g);
    }
    this.debrisSystems = [];

    for (const ps of this.missSplashSystems) {
      this.scene.remove(ps);
      ps.geometry.dispose();
      (ps.material as THREE.Material).dispose();
    }
    this.missSplashSystems = [];
    this.processedMisses.clear();

    for (const r of this.sunkRipples) {
      this.scene.remove(r);
      r.geometry.dispose();
      (r.material as THREE.Material).dispose();
    }
    this.sunkRipples = [];

    for (const c of this.clouds) {
      this.scene.remove(c);
    }
    this.clouds = [];

    if (this.ambientParticles) {
      this.scene.remove(this.ambientParticles);
      this.ambientParticles.dispose();
    }

    for (const layer of this.waterLayers) {
      this.scene.remove(layer);
      layer.geometry.dispose();
      (layer.material as THREE.Material).dispose();
    }
    this.waterLayers = [];

    if (this.controls) this.controls.dispose();

    this.shipMeshes.forEach((mesh) => {
      mesh.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const mat = obj.material;
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else mat.dispose();
        }
      });
    });
    this.shipMeshes.clear();

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const mat = obj.material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else mat.dispose();
      }
    });
    this.renderer.dispose();
  }
}
