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
import { Board, BOARD_COLUMNS, BOARD_SIZE } from '../../models/board.model';
import { Cell } from '../../models/cell.model';
import { GamePhase } from '../../models/game-state.model';
import { ShipBuilder } from './ship-builder';
import { chartCameraPosition, chartFrustum, createChartOcean, sceneBudget } from './harbor-scene';
import { disposeObjectTree } from './dispose-object-tree';

@Component({
  selector: 'app-board3d',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="board3d-container">
      <div class="chart-toolbar">
        <span class="board-label">{{ label }}</span>
        <div class="chart-tools" aria-label="Управление камерой">
          @if (cameraMode()) { <button type="button" class="view-button" (click)="resetView()">Сброс ракурса</button> }
          <button type="button" class="view-button" [attr.aria-pressed]="cameraMode()"
            (click)="toggleCameraMode()">{{ cameraMode() ? 'К игре' : 'Обзор 3D' }}</button>
        </div>
      </div>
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

    .chart-toolbar { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:0 6px; width:100%; min-width:0; }
    .chart-tools { display:flex; align-items:center; }
    .view-button { border:0; min-height:44px; padding:0 10px; font:inherit; font-size:12px; color:#bcd8d0; background:transparent; cursor:pointer; }
    .view-button[aria-pressed=true] { color:#f3c798; font-weight:700; }
    .view-button:focus-visible { outline:2px solid #dcb987; outline-offset:-3px; border-radius:8px; }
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
      touch-action: pan-y pinch-zoom;
      background: #103744;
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
  @Input() placementValid = true;
  @Input() gamePhase: GamePhase = 'playing';
  @Output() renderingUnavailable = new EventEmitter<void>(true);
  @Output() cellClicked = new EventEmitter<Cell>();
  @Output() cellHovered = new EventEmitter<Cell>();
  @Output() cellLeft = new EventEmitter<void>();

  private scene!: THREE.Scene;
  private camera!: THREE.OrthographicCamera;
  private renderer!: THREE.WebGLRenderer;
  private controls!: OrbitControls;
  private animationId?: number;
  private environmentTarget?: THREE.WebGLRenderTarget;
  private readonly removeListeners: (() => void)[] = [];
  private resizeObserver?: ResizeObserver;
  private readonly effectGroup = new THREE.Group();
  private pointerStart: { x: number; y: number } | null = null;
  private ignoreClick = false;
  private cellMeshes: THREE.Mesh[][] = [];
  private cellOutlines: THREE.LineSegments[][] = [];
  private ocean?: ReturnType<typeof createChartOcean>;
  private raycaster = new THREE.Raycaster();
  private mouse = new THREE.Vector2();
  private hoveredCell: { row: number; col: number } | null = null;
  private particleSystems: THREE.Points[] = [];
  private timer = new THREE.Timer();
  private cellGroup!: THREE.Group;
  private disposed = false;
  private labelsGroup!: THREE.Group;
  private shipMeshes: Map<number, THREE.Group> = new Map();
  private debrisSystems: THREE.Group[] = [];
  private hitFlashTimers: Map<string, unknown> = new Map();
  private sunkRipples: THREE.Mesh[] = [];
  private missSplashSystems: THREE.Points[] = [];
  private processedCellStates = new Map<string, string>();
  private activeTweens: {
    type: string;
    startTime: number;
    duration: number;
    update: (elapsed: number, progress: number) => boolean;
  }[] = [];

  private readonly CELL_SIZE = 1.0;
  private readonly GAP = 0.08;
  private flatCellMeshes: THREE.Mesh[] = [];
  private lastFogDensity = 0.005;
  readonly loading = signal(true);
  readonly webglSupported = signal(true);
  private presentation = sceneBudget(window.innerWidth, !!window.matchMedia?.('(pointer: coarse)').matches, navigator.hardwareConcurrency, window.devicePixelRatio);
  private reducedMotion = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  private drawDirty = true;
  private visible = true;
  private lastDraw = -Infinity;
  private intersectionObserver?: IntersectionObserver;
  readonly cameraMode = signal(false);

  constructor(private ngZone: NgZone) {}

  ngAfterViewInit(): void {
    try {
      // The WebGL2 renderer itself is the capability check; a probe would consume a second context.
      this.initScene();
      this.createOcean();
      this.createBoard();
      this.createLabels();
      this.timer.connect(document);
      this.ngZone.runOutsideAngular(() => this.animate());
      this.loading.set(false);
    } catch (error) {
      console.warn('3D board unavailable; using 2D.', error);
      this.fallBack();
    }
  }

  private fallBack(): void {
    if (this.disposed) return;
    this.webglSupported.set(false);
    this.loading.set(false);
    this.disposeScene();
    this.renderingUnavailable.emit();
  }

  ngOnChanges(changes: SimpleChanges): void {
    this.drawDirty = true;
    if (changes['isEnemy'] && !changes['isEnemy'].isFirstChange() && this.cellGroup) {
      this.hoveredCell = null;
      this.clearRoundEffects();
    }
    if ((changes['board'] || changes['isEnemy'] || changes['placementPreview'] || changes['placementValid']) && this.cellGroup) {
      this.updateBoard();
    }
  }

  ngOnDestroy(): void {
    this.disposeScene();
  }

  private initScene(): void {
    const container = this.containerRef.nativeElement;
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);

    const bgColor = 0x193e49;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(bgColor);
    this.scene.fog = new THREE.FogExp2(bgColor, 0.005);

    const f = chartFrustum(w, h, this.presentation.compact);
    this.camera = new THREE.OrthographicCamera(-f.width/2, f.width/2, f.height/2, -f.height/2, .1, 200);
    this.camera.position.set(...chartCameraPosition(this.presentation.compact));
    this.camera.lookAt(0, 0, 0);
    this.camera.zoom = 1;
    this.camera.updateProjectionMatrix();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.presentation.compact,
      powerPreference: this.presentation.compact ? 'low-power' : 'high-performance',
    });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.presentation.pixelRatio);
    this.renderer.shadowMap.enabled = !this.presentation.compact;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    try {
      this.environmentTarget = pmremGenerator.fromScene(room);
      this.scene.environment = this.environmentTarget.texture;
    } finally {
      room.dispose();
      pmremGenerator.dispose();
    }

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableRotate = true;
    this.controls.enabled = false;
    this.renderer.domElement.style.touchAction = 'pan-y pinch-zoom';
    this.controls.enableZoom = true;
    this.controls.enablePan = true;
    this.controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      RIGHT: THREE.MOUSE.PAN,
      MIDDLE: THREE.MOUSE.DOLLY,
    };
    this.controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    this.controls.target.set(0, 0, 0);
    this.controls.minZoom = 0.8;
    this.controls.maxZoom = 3;
    this.controls.minPolarAngle = 0.09;
    this.controls.maxPolarAngle = 1.2;
    this.controls.enableDamping = !this.reducedMotion;
    this.controls.dampingFactor = 0.05;
    this.controls.update();

    this.controls.saveState();
    this.scene.add(new THREE.HemisphereLight(0xcbe5f4, 0x344c47, 1.38));

    const keyLight = new THREE.DirectionalLight(0xffdfac, 2.25);
    keyLight.position.set(-7, 12, -6);
    keyLight.castShadow = !this.presentation.compact;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.normalBias = 0.025;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 50;
    const s = 12;
    keyLight.shadow.camera.left = -s;
    keyLight.shadow.camera.right = s;
    keyLight.shadow.camera.top = s;
    keyLight.shadow.camera.bottom = -s;
    keyLight.shadow.radius = 3;
    this.scene.add(keyLight);

    const fill = new THREE.DirectionalLight(0xa6d7f0, 1.4);
    fill.position.set(6, 8, 6);
    this.scene.add(fill);
    this.cellGroup = new THREE.Group();
    this.scene.add(this.cellGroup);

    this.scene.add(this.effectGroup);
    this.bindInput(container);
  }

  private bindInput(container: HTMLDivElement): void {
    const listen = <K extends keyof GlobalEventHandlersEventMap | 'webglcontextlost'>(
      target: EventTarget, name: K, handler: (event: K extends keyof GlobalEventHandlersEventMap ? GlobalEventHandlersEventMap[K] : Event) => void
    ) => {
      const listener = handler as EventListener;
      target.addEventListener(name, listener);
      this.removeListeners.push(() => target.removeEventListener(name, listener));
    };
    // OrbitControls handles panning and pinching on the same canvas. A drag is not a shot.
    listen(container, 'pointerdown', e => {
      if (!e.isPrimary || e.button !== 0) { this.ignoreClick = true; return; }
      this.pointerStart = { x: e.clientX, y: e.clientY };
      this.ignoreClick = false;
    });
    listen(container, 'pointermove', e => {
      this.checkDrag(e);
      if (!this.ignoreClick) this.onPointerMove(e);
    });
    listen(container, 'pointerup', e => { this.checkDrag(e); this.pointerStart = null; });
    listen(container, 'pointercancel', () => { this.ignoreClick = true; this.pointerStart = null; });
    listen(container, 'click', e => this.onClick(e));
    listen(container, 'pointerleave', () => this.onPointerLeave());
    listen(this.renderer.domElement, 'webglcontextlost', () => this.fallBack());
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.onResize());
      this.resizeObserver.observe(container);
    } else {
      listen(window, 'resize', () => this.onResize());
    }
    if (typeof IntersectionObserver !== 'undefined') {
      this.intersectionObserver = new IntersectionObserver(entries => {
        this.visible = entries.some(entry => entry.isIntersecting);
        if (this.visible) this.drawDirty = true;
      });
      this.intersectionObserver.observe(container);
    }
    const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (motion) {
      const changed = () => {
        this.reducedMotion = motion.matches;
        this.controls.enableDamping = !this.reducedMotion;
        this.drawDirty = true;
        if (this.reducedMotion && this.cellGroup) { this.clearRoundEffects(); this.updateBoard(); }
      };
      motion.addEventListener('change', changed);
      this.removeListeners.push(() => motion.removeEventListener('change', changed));
    }
  }

  private checkDrag(event: PointerEvent): void {
    if (this.pointerStart && Math.hypot(event.clientX - this.pointerStart.x, event.clientY - this.pointerStart.y) > 5) {
      this.ignoreClick = true;
    }
  }

  toggleCameraMode(): void {
    if (!this.controls) return;
    this.cameraMode.update(v => !v);
    this.controls.enabled = this.cameraMode();
    this.renderer.domElement.style.touchAction = this.cameraMode() ? 'none' : 'pan-y pinch-zoom';
    this.ignoreClick = true;
    this.onPointerLeave();
    this.drawDirty = true;
  }

  resetView(): void {
    this.controls?.reset();
    this.drawDirty = true;
  }

  private createOcean(): void {
    this.ocean = createChartOcean(this.CELL_SIZE + this.GAP, BOARD_SIZE);
    this.scene.add(this.ocean);
  }

  private createBoard(): void {
    const offset = -(BOARD_SIZE - 1) * (this.CELL_SIZE + this.GAP) / 2;

    // The sea shader draws empty squares in one pass. Transparent markers and ships are the only raised pieces.
    const geo = new THREE.BoxGeometry(this.CELL_SIZE + this.GAP, .08, this.CELL_SIZE + this.GAP);
    const eGeo = new THREE.EdgesGeometry(geo);
    for (let row = 0; row < BOARD_SIZE; row++) {
      this.cellMeshes[row] = [];
      this.cellOutlines[row] = [];
      for (let col = 0; col < BOARD_SIZE; col++) {
        const x = offset + col * (this.CELL_SIZE + this.GAP);
        const z = offset + row * (this.CELL_SIZE + this.GAP);

        const mat = new THREE.MeshStandardMaterial({
          color: 0x3a4a40,
          metalness: 0.0,
          roughness: 0.6,
          transparent: true,
          opacity: 0.95,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(x, 0.02, z);
        mesh.castShadow = false;
        mesh.receiveShadow = true;
        mesh.userData = { row, col };
        this.cellGroup.add(mesh);
        this.cellMeshes[row][col] = mesh;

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

  private createLabels(): void {
    this.labelsGroup = new THREE.Group();
    const offset = -(BOARD_SIZE - 1) * (this.CELL_SIZE + this.GAP) / 2;
    const labelColor = 0xd9eee5;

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
      const spriteMat = new THREE.SpriteMaterial({ map: texture, transparent: true, opacity: 1, depthWrite: false });
      return new THREE.Sprite(spriteMat);
    };

    const columns = BOARD_COLUMNS;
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

  private updateBoard(): void {
    this.drawDirty = true;
    if (!this.board || !this.cellGroup || this.disposed) return;

    // Ordinary shots only advance from a fresh cell to a resolved one. Rewinding
    // a shot means a new round/snapshot: old markers and active tweens no longer belong here.
    if (this.board.cells.some((line, r) => line.some((cell, c) => {
      const was = this.processedCellStates.get(`${r}_${c}`);
      return (was === 'hit' || was === 'miss' || was === 'sunk') &&
        (cell.state === 'ship' || cell.state === 'empty');
    }))) this.clearRoundEffects();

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

        mesh.visible = display !== 'empty' || isPreview || (this.hoveredCell?.row === row && this.hoveredCell.col === col);
        if (outline) outline.visible = false;
        if (isPreview && (display === 'empty' || display === 'ship')) {
          mat.color.setHex(this.placementValid ? 0x68d5ac : 0xe07768);
          mat.emissive.setHex(this.placementValid ? 0x268e77 : 0xb73d31);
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
            mat.opacity = 0.33;
            mesh.position.y = 0.02;
            break;
          case 'ship':
            mat.color.setHex(0x5a9a8a);
            mat.emissive.setHex(0x4a8a7a);
            mat.emissiveIntensity = 0.2;
            mat.opacity = 0.30;
            mesh.position.y = -.018;
            break;
          case 'miss':
            mat.color.setHex(0x2a3028);
            mat.emissive.setHex(0x1a2018);
            mat.emissiveIntensity = 0.1;
            mat.opacity = 0.30;
            mesh.position.y = -0.01;
            if (prevDisplay !== 'miss') {
              this.spawnMissMarker(mesh.position);
              if (prevDisplay !== undefined) this.spawnMissSplash(mesh.position);
            }
            break;
          case 'hit':
            mat.color.setHex(0xe63946);
            mat.emissive.setHex(0xd62839);
            mat.emissiveIntensity = 1.2;
            mat.opacity = 1.0;
            mesh.position.y = 0.08;
            if (prevDisplay !== undefined && prevDisplay !== 'hit') {
              this.spawnExplosion(mesh.position);
              this.triggerHitFlash(mesh, row, col);
            }
            break;
          case 'sunk':
            mat.color.setHex(0x3a6a60);
            mat.emissive.setHex(0x2a5a50);
            mat.emissiveIntensity = 0.6;
            mat.opacity = 1.0;
            mesh.position.y = -0.03;
            if (prevDisplay !== undefined && prevDisplay !== 'sunk') {
              if (prevDisplay !== 'hit') this.spawnExplosion(mesh.position);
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
    const visible = new Set<number>();
    const offset = -(BOARD_SIZE - 1) * (this.CELL_SIZE + this.GAP) / 2;

    this.board.ships.forEach((ship) => {
      if (!ship.positions.length || (this.isEnemy && !ship.isSunk)) return;
      visible.add(ship.id);
      const first = ship.positions[0];
      // Legal ships are straight; hits do not change a model until it sinks.
      const key = [ship.type, ship.size, first.row, first.col, ship.isHorizontal, ship.isSunk].join(':');
      const current = this.shipMeshes.get(ship.id);
      if (current?.userData['placement'] === key) return;
      if (current) { current.removeFromParent(); disposeObjectTree(current); }
      const shipGroup = ShipBuilder.buildShip(ship, this.presentation.compact ? 'compact' : 'detailed');

      shipGroup.userData['placement'] = key;
      const lastPos = ship.positions[ship.positions.length - 1];

      const centerX = offset + ((first.col + lastPos.col) / 2) * (this.CELL_SIZE + this.GAP);
      const centerZ = offset + ((first.row + lastPos.row) / 2) * (this.CELL_SIZE + this.GAP);

      shipGroup.position.set(centerX, 0.08, centerZ);

      if (!ship.isHorizontal) {
        shipGroup.rotation.y = Math.PI / 2;
      }

      if (ship.isSunk) {
        const tiltAngle = (ship.id % 3 - 1) * 0.12;
        shipGroup.rotation.z = tiltAngle;
        shipGroup.position.y = 0.02;

        const tinted = new Set<THREE.Material>();
        shipGroup.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            const mat = obj.material as THREE.MeshStandardMaterial;
            if (tinted.has(mat)) return;
            tinted.add(mat);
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
    });
    for (const [id, mesh] of this.shipMeshes) {
      if (!visible.has(id)) {
        mesh.removeFromParent();
        disposeObjectTree(mesh);
        this.shipMeshes.delete(id);
      }
    }
  }

  private spawnMissMarker(pos: THREE.Vector3): void {
    const key = `miss_${Math.round(pos.x * 100)}_${Math.round(pos.z * 100)}`;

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
    this.effectGroup.add(ring);

    const dot = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0x5a8a7a, emissive: 0x4a7a6a, emissiveIntensity: 0.2 })
    );
    dot.position.set(pos.x, 0.08, pos.z);
    dot.userData = { key: key + '_dot' };
    this.effectGroup.add(dot);
  }

  private clearRoundEffects(): void {
    this.activeTweens.length = 0;
    this.hitFlashTimers.clear();
    this.processedCellStates.clear();
    this.particleSystems.length = 0;
    this.debrisSystems.length = 0;
    this.sunkRipples.length = 0;
    this.missSplashSystems.length = 0;
    disposeObjectTree(this.effectGroup);
    this.effectGroup.clear();
  }

  private spawnExplosion(pos: THREE.Vector3): void {
    if (this.reducedMotion) return;
    const fireCount = this.presentation.compact ? 24 : 70;
    const smokeCount = this.presentation.compact ? 10 : 30;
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
    firePs.userData = { type: 'explosion_fire', age: 0, velocities, ages, maxAge: 0.8, sizes };
    this.effectGroup.add(firePs);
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
    smokePs.userData = { type: 'explosion_smoke', age: 0, velocities: smokeVelocities, ages: new Float32Array(smokeCount), maxAge: 1.2, sizes: new Float32Array(smokeCount) };
    this.effectGroup.add(smokePs);
    this.particleSystems.push(smokePs);

    if (!this.presentation.compact) this.spawnDebris(pos);

    const flash = new THREE.PointLight(0xffffff, 12, 8);
    flash.position.set(pos.x, 1.2, pos.z);
    this.effectGroup.add(flash);
    this.activeTweens.push({
      type: 'explosion_flash',
      startTime: this.timer.getElapsed(),
      duration: 0.2,
      update: (t: number, progress: number) => {
        if (this.disposed) { this.effectGroup.remove(flash); flash.dispose(); return false; }
        flash.intensity = 12 * (1 - progress * progress);
        if (progress >= 1) { this.effectGroup.remove(flash); flash.dispose(); return false; }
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
    this.effectGroup.add(glowRing);
    this.activeTweens.push({
      type: 'explosion_ring',
      startTime: this.timer.getElapsed(),
      duration: 0.5,
      update: (t: number, progress: number) => {
        if (this.disposed) { this.effectGroup.remove(glowRing); glowRing.geometry.dispose(); glowRingMat.dispose(); return false; }
        const scale = 1 + t * 10;
        glowRing.scale.set(scale, scale, 1);
        glowRing.rotation.z = t * 3;
        glowRingMat.color.setHSL(0.07 - progress * 0.07, 1, 0.5 - progress * 0.2);
        glowRingMat.opacity = 0.9 * (1 - progress);
        if (progress >= 1) { this.effectGroup.remove(glowRing); glowRing.geometry.dispose(); glowRingMat.dispose(); return false; }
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
    this.effectGroup.add(shockRing);
    this.activeTweens.push({
      type: 'explosion_shock',
      startTime: this.timer.getElapsed(),
      duration: 0.35,
      update: (t: number, progress: number) => {
        if (this.disposed) { this.effectGroup.remove(shockRing); shockRing.geometry.dispose(); shockRingMat.dispose(); return false; }
        const scale = 1 + t * 15;
        shockRing.scale.set(scale, scale, 1);
        shockRingMat.opacity = 0.4 * (1 - progress);
        if (progress >= 1) { this.effectGroup.remove(shockRing); shockRing.geometry.dispose(); shockRingMat.dispose(); return false; }
        return true;
      },
    });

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
    this.effectGroup.add(group);
    this.debrisSystems.push(group);
  }

  private animate(now = performance.now()): void {
    if (this.disposed) return;
    this.animationId = requestAnimationFrame(t => this.animate(t));
    if (document.hidden || !this.visible) { this.lastDraw = -Infinity; return; }
    if (this.reducedMotion && !this.drawDirty && !this.cameraMode()) return;
    if (now - this.lastDraw + .75 < 1000 / this.presentation.fps && !this.drawDirty) return;
    this.drawDirty = false;
    this.lastDraw = now;

    this.timer.update();
    const delta = this.timer.getDelta();
    const elapsed = this.timer.getElapsed();
    if (this.ocean) this.ocean.material.uniforms['uTime'].value = this.reducedMotion ? 0 : elapsed;

    for (let i = this.particleSystems.length - 1; i >= 0; i--) {
      const ps = this.particleSystems[i];
      const ud = ps.userData;
      ud['age'] += delta;

      if (ud['age'] >= ud['maxAge']) {
        this.effectGroup.remove(ps);
        ps.geometry.dispose();
        (ps.material as THREE.Material).dispose();
        this.particleSystems.splice(i, 1);
        continue;
      }

      const pos = ps.geometry.attributes['position'];
      const vels = ud['velocities'] as Float32Array;
      const ages = ud['ages'] as Float32Array;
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
        this.effectGroup.remove(group);
        disposeObjectTree(group);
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
        this.effectGroup.remove(ps);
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
        this.effectGroup.remove(ring);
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

    const fogDensity = this.gamePhase === 'gameOver' ? 0.05 : this.gamePhase === 'paused' ? 0.03 : 0.015;
    if (fogDensity !== this.lastFogDensity) {
      this.lastFogDensity = fogDensity;
      const bgHex = 0x193e49;
      this.scene.fog = new THREE.FogExp2(bgHex, fogDensity);
    }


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
    if (!c.clientWidth || !c.clientHeight) return;
    this.drawDirty = true;
    const f = chartFrustum(c.clientWidth, c.clientHeight, this.presentation.compact);
    this.camera.left = -f.width / 2;
    this.camera.right = f.width / 2;
    this.camera.top = f.height / 2;
    this.camera.bottom = -f.height / 2;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(c.clientWidth, c.clientHeight);
  }

  private onClick(event: MouseEvent): void {
    if (!this.clickable || this.cameraMode() || this.ignoreClick) return;
    const hit = this.raycast(event);
    if (hit) this.cellClicked.emit(this.board.cells[hit.row][hit.col]);
  }

  private onPointerMove(event: PointerEvent): void {
    if (!this.clickable || this.cameraMode()) return;
    this.drawDirty = true;
    const hit = this.raycast(event);

    if (this.hoveredCell && hit?.row === this.hoveredCell.row && hit.col === this.hoveredCell.col) return;
    if (this.hoveredCell) {
      this.restoreHover();
      if (!hit && !this.isEnemy) this.cellLeft.emit();
    }

    if (hit) {
      const cell = this.board.cells[hit.row][hit.col];
      const display = this.isEnemy && cell.state === 'ship' ? 'empty' : cell.state;
      if (display === 'empty' || display === 'ship') {
        this.cellMeshes[hit.row][hit.col].visible = true;
        const mat = this.cellMeshes[hit.row][hit.col].material as THREE.MeshStandardMaterial;
        const isPreviewCell = this.placementPreview.some(p => p.row === hit.row && p.col === hit.col);
        mat.emissive.setHex(isPreviewCell ? 0x4a8a7a : 0x3a5a50);
        mat.emissiveIntensity = 0.6;
        this.hoveredCell = hit;
      }
      if (!this.isEnemy) this.cellHovered.emit(cell);
    }
  }

  private restoreHover(): void {
    if (this.hoveredCell) {
      const pm = this.cellMeshes[this.hoveredCell.row][this.hoveredCell.col];
      const pmat = pm.material as THREE.MeshStandardMaterial;
      const pc = this.board.cells[this.hoveredCell.row][this.hoveredCell.col];
      const pd = this.isEnemy && pc.state === 'ship' ? 'empty' : pc.state;
      if (pd === 'ship' || pd === 'empty') {
        const preview = this.placementPreview.some(p => p.row === pc.row && p.col === pc.col);
        pm.visible = pd !== 'empty' || preview;
        this.drawDirty = true;
        pmat.emissive.setHex(pd === 'ship' || preview ? 0x4a8a7a : 0x2a2a20);
        pmat.emissiveIntensity = preview ? 0.35 : pd === 'ship' ? 0.2 : 0.05;
      }
      this.hoveredCell = null;
    }
  }

  private onPointerLeave(): void {
    this.restoreHover();
    this.cellLeft.emit();
  }

  private raycast(event: MouseEvent | PointerEvent): { row: number; col: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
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
    if (this.reducedMotion) return;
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
    this.effectGroup.add(glow);

    this.activeTweens.push({
      type: 'hit_glow',
      startTime: this.timer.getElapsed(),
      duration: 0.5,
      update: (t: number, progress: number) => {
        if (this.disposed) return false;
        if (this.board.cells[row][col].state !== 'hit') {
          glow.removeFromParent();
          disposeObjectTree(glow);
          this.hitFlashTimers.delete(key);
          return false;
        }
        mat.emissive.setHex(0xffaa00);
        mat.emissiveIntensity = 2.0 * (1 - progress * 0.5);
        const s = 1 + t * 3;
        glow.scale.set(s, s, 1);
        glowMat.opacity = 0.6 * (1 - progress);
        if (progress >= 1) {
          mat.emissive.setHex(origEmissive);
          mat.emissiveIntensity = origIntensity;
          this.effectGroup.remove(glow);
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
    if (this.reducedMotion) return;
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
      this.effectGroup.add(ring);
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
    this.effectGroup.add(bubblePs);
    this.missSplashSystems.push(bubblePs);
  }

  private spawnMissSplash(pos: THREE.Vector3): void {
    if (this.reducedMotion) return;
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
    this.effectGroup.add(ps);
    this.missSplashSystems.push(ps);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x4a6a6a, transparent: true, opacity: 0.25,
      side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.2, 24), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(pos.x, 0.05, pos.z);
    this.effectGroup.add(ring);
    this.activeTweens.push({
      type: 'miss_ring',
      startTime: this.timer.getElapsed(),
      duration: 0.8,
      update: (t: number, progress: number) => {
        if (this.disposed) { this.effectGroup.remove(ring); ring.geometry.dispose(); ringMat.dispose(); return false; }
        const s = 1 + t * 6;
        ring.scale.set(s, s, 1);
        ringMat.opacity = 0.3 * (1 - progress);
        if (progress >= 1) { this.effectGroup.remove(ring); ring.geometry.dispose(); ringMat.dispose(); return false; }
        return true;
      },
    });
  }

  refreshShips(): void {
    this.updateBoard();
  }

  private disposeScene(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const remove of this.removeListeners.splice(0)) remove();
    this.resizeObserver?.disconnect();
    this.intersectionObserver?.disconnect();
    if (this.animationId !== undefined) cancelAnimationFrame(this.animationId);
    this.timer.dispose();
    this.controls?.dispose();
    if (this.scene) {
      disposeObjectTree(this.scene);
      this.scene.clear();
    }
    this.environmentTarget?.dispose();
    this.activeTweens.length = 0;
    this.shipMeshes.clear();
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.forceContextLoss();
      this.renderer.domElement.remove();
    }
  }
}
