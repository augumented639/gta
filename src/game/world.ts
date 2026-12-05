import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  VehicleType,
  VEHICLE_SPECS,
  MISSIONS,
  WORLD_BOUNDS,
  VehiclePhysicsState,
  HeatState,
  SaveData,
  stepVehiclePhysics,
  updateHeatState,
  getDistrictName,
  isInShallowWater,
  isInsideGarage,
} from './rules';
import {
  createCharacterModel,
  createVehicleModel,
  createBuildingWindowTexture,
  createRoadTexture,
  CharacterRig,
  VehicleModelRig,
} from './models';
import { SoundEngine } from './audio';

// Reusable scratch math objects (Zero-GC inside render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

export interface BuildingBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
}

export interface WorldVehicle {
  id: string;
  type: VehicleType;
  rig: VehicleModelRig;
  physics: VehiclePhysicsState;
  isPlayerOwned: boolean;
}

export interface TrafficCar {
  rig: VehicleModelRig;
  x: number;
  z: number;
  heading: number;
  speed: number;
  maxSpeed: number;
  axis: 'x' | 'z';
  dir: 1 | -1;
  dentTimer: number;
}

export interface PatrolCar {
  rig: VehicleModelRig;
  x: number;
  z: number;
  heading: number;
  speed: number;
  policy: 'interceptor' | 'predictor' | 'flanker';
  active: boolean;
}

export interface PedestrianActor {
  rig: CharacterRig;
  x: number;
  z: number;
  heading: number;
  baseSpeed: number;
  panicTimer: number;
  walkPhase: number;
}

export interface HudSnapshot {
  gameState: 'title' | 'playing' | 'paused' | 'gameover';
  money: number;
  speedMph: number;
  isDriving: boolean;
  activeVehicleName: string;
  activeVehicleType: VehicleType | null;
  nearVehicleName: string | null;
  nearMissionId: string | null;
  nearMissionTitle: string | null;
  inGarage: boolean;
  isSwimming: boolean;
  district: string;
  heatStars: number;
  heatPoints: number;
  bustedProgress: number;
  activeMission: {
    id: string;
    title: string;
    description: string;
    timeLeft: number;
    waypointIndex: number;
    totalWaypoints: number;
    chaseHits: number;
  } | null;
  outcomeModal: {
    type: 'victory' | 'defeat';
    title: string;
    subtitle: string;
    missionTitle: string;
    reward: number;
    clearTime: number;
    completedCount: number;
  } | null;
  playerX: number;
  playerZ: number;
  playerHeading: number;
  targetWaypoint: { x: number; z: number } | null;
  timeOfDay: number; // 0..24
  isRaining: boolean;
  radioStationIdx: number;
  tutorialStep: number;
}

interface PooledParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  colorHex: number;
}

export class NeonCoastWorld {
  public renderer: THREE.WebGLRenderer;
  public scene: THREE.Scene;
  public camera: THREE.PerspectiveCamera;
  public isSoftwareGl: boolean;
  public sound: SoundEngine;

  private mountEl: HTMLElement;
  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private hudSyncTimer = 0;

  // Game state
  public gameState: 'title' | 'playing' | 'paused' | 'gameover' = 'title';
  public saveData: SaveData;
  private onHudUpdate: (snap: HudSnapshot) => void;

  // Lighting & Atmosphere
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private fog!: THREE.FogExp2;
  private timeOfDay = 16.5; // Golden afternoon start
  private isRaining = false;
  private weatherTimer = 0;
  private rainPoints!: THREE.Points;

  // Animated Landmarks
  private ferrisWheelRing!: THREE.Group;
  private lighthouseBeam!: THREE.Group;
  private missionBeacons: Map<string, THREE.Group> = new Map();
  private activeWaypointMesh!: THREE.Group;
  private chaseTargetCar!: {
    rig: VehicleModelRig;
    x: number;
    z: number;
    heading: number;
    wpIdx: number;
    hits: number;
    hitCooldown: number;
  };

  // Player on-foot & vehicles
  private playerRig!: CharacterRig;
  private playerPos = new THREE.Vector3(0, 0, 18);
  private playerVel = new THREE.Vector3(0, 0, 0);
  private playerHeading = 0; // 0 faces -Z (North toward Downtown skyline)
  private playerWalkPhase = 0;
  private playerScaleX = 1;
  private playerScaleY = 1;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private isGrounded = true;

  public vehicles: WorldVehicle[] = [];
  private activeVehicle: WorldVehicle | null = null;
  private nearVehicle: WorldVehicle | null = null;
  private nearMissionId: string | null = null;
  private radioStationIdx = 0;

  // City Collision Boxes, Traffic, Patrols, Pedestrians
  private buildings: BuildingBox[] = [];
  private buildingMeshes: THREE.Object3D[] = [];
  private trafficCars: TrafficCar[] = [];
  private patrolCars: PatrolCar[] = [];
  private pedestrians: PedestrianActor[] = [];
  private trafficLightGreenX = true;
  private trafficLightTimer = 0;
  private intersectionLights: THREE.MeshStandardMaterial[] = [];

  // Heat & Missions
  private heatState: HeatState = {
    points: 0,
    stars: 0,
    cooldownTimer: 0,
    bustedProgress: 0,
  };
  private sirenTimer = 0;
  private activeMission: {
    def: (typeof MISSIONS)[0];
    timeLeft: number;
    elapsed: number;
    waypointIdx: number;
    chaseHits: number;
  } | null = null;
  private outcomeModal: HudSnapshot['outcomeModal'] = null;
  private tutorialStep = 0;

  // Juice: Hitstop, Camera Shake & Pooled Particles
  private hitstopTimer = 0;
  private cameraTrauma = 0;
  private camPos = new THREE.Vector3(0, 8, 28);
  private camLook = new THREE.Vector3(0, 1.5, 0);
  private titleTourAngle = 0;

  private particlePool: PooledParticle[] = [];
  private particleMesh!: THREE.InstancedMesh;
  private readonly PARTICLE_CAPACITY = 160;

  // Unified Input Hub (held + edge-triggered justPressed)
  private keysHeld: Set<string> = new Set();
  private keysJustPressed: Set<string> = new Set();
  private mobileInput = {
    moveX: 0,
    moveY: 0,
    boost: false,
    handbrake: false,
  };

  constructor(
    mountEl: HTMLElement,
    initialSave: SaveData,
    onHudUpdate: (snap: HudSnapshot) => void,
  ) {
    this.mountEl = mountEl;
    this.saveData = initialSave;
    this.onHudUpdate = onHudUpdate;
    this.sound = new SoundEngine();
    this.sound.setMuted(initialSave.settings.muted);
    this.sound.setVolume(initialSave.settings.volume);

    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = mountEl.clientWidth || window.innerWidth;
    const height = mountEl.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height);
    mountEl.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x38bdf8);
    this.fog = new THREE.FogExp2(0x38bdf8, 0.0045);
    this.scene.fog = this.fog;

    // Studio RoomEnvironment reflection map on every device
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(
      new RoomEnvironment(),
      0.04,
    ).texture;
    pmremGenerator.dispose();

    this.camera = new THREE.PerspectiveCamera(60, width / height, 0.2, 320);

    this.initLights();
    this.initCityGeometry();
    this.initPlayerAndVehicles();
    this.initTrafficAndPedestrians();
    this.initMissionMarkers();
    this.initParticlePool();
    this.bindInputEvents();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastTime = performance.now();
    this.tick();
  }

  private initLights() {
    // Cool sky / warm sand HemisphereLight fill
    this.hemiLight = new THREE.HemisphereLight(0x7dd3fc, 0xfde68a, 0.85);
    this.hemiLight.position.set(0, 80, 0);
    this.scene.add(this.hemiLight);

    // Warm directional sun key light
    this.sunLight = new THREE.DirectionalLight(0xfff1cc, 1.85);
    this.sunLight.position.set(65, 95, 45);
    this.sunLight.castShadow = !this.isSoftwareGl;
    if (!this.isSoftwareGl) {
      this.sunLight.shadow.mapSize.width = 1024;
      this.sunLight.shadow.mapSize.height = 1024;
      const d = 85;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.camera.near = 10;
      this.sunLight.shadow.camera.far = 240;
      this.sunLight.shadow.bias = -0.0005;
      this.sunLight.shadow.normalBias = 0.02;
    }
    this.scene.add(this.sunLight);
  }

  private initCityGeometry() {
    // 1. Main Turf Ground Plane (y = 0)
    const groundGeo = new THREE.PlaneGeometry(340, 340);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.92,
      metalness: 0.05,
    });
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.receiveShadow = true;
    this.scene.add(groundMesh);

    // 2. Gator Bayou Park Green Turf (West, y = 0.02)
    const parkGeo = new THREE.PlaneGeometry(95, 260);
    parkGeo.rotateX(-Math.PI / 2);
    const parkMat = new THREE.MeshStandardMaterial({
      color: 0x065f46,
      roughness: 0.88,
    });
    const parkMesh = new THREE.Mesh(parkGeo, parkMat);
    parkMesh.position.set(-88, 0.02, 0);
    parkMesh.receiveShadow = true;
    this.scene.add(parkMesh);

    // Bayou Lagoon Water disc (y = 0.04)
    const lagoonGeo = new THREE.CircleGeometry(WORLD_BOUNDS.bayouCenter.radius, 32);
    lagoonGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      roughness: 0.15,
      metalness: 0.35,
    });
    const lagoonMesh = new THREE.Mesh(lagoonGeo, waterMat);
    lagoonMesh.position.set(
      WORLD_BOUNDS.bayouCenter.x,
      0.04,
      WORLD_BOUNDS.bayouCenter.z,
    );
    this.scene.add(lagoonMesh);

    // 3. East Coast Sandy Beach (x >= 52, y = 0.025) & Turquoise Ocean (x >= 78, y = 0.045)
    const beachGeo = new THREE.PlaneGeometry(45, 320);
    beachGeo.rotateX(-Math.PI / 2);
    const beachMat = new THREE.MeshStandardMaterial({
      color: 0xfde68a,
      roughness: 0.85,
    });
    const beachMesh = new THREE.Mesh(beachGeo, beachMat);
    beachMesh.position.set(66, 0.025, 0);
    beachMesh.receiveShadow = true;
    this.scene.add(beachMesh);

    const oceanGeo = new THREE.PlaneGeometry(140, 340);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanMesh = new THREE.Mesh(oceanGeo, waterMat);
    oceanMesh.position.set(148, 0.045, 0);
    this.scene.add(oceanMesh);

    // Pastel Wooden Boardwalk Strip (x = 49, y = 0.05)
    const boardwalkGeo = new THREE.PlaneGeometry(6.5, 220);
    boardwalkGeo.rotateX(-Math.PI / 2);
    const boardwalkMat = new THREE.MeshStandardMaterial({
      color: 0xb45309,
      roughness: 0.78,
    });
    const boardwalkMesh = new THREE.Mesh(boardwalkGeo, boardwalkMat);
    boardwalkMesh.position.set(50, 0.05, 0);
    this.scene.add(boardwalkMesh);

    // 4. Road Grid Network (y = 0.035 to avoid Z-fighting)
    const roadTex = createRoadTexture(this.renderer);
    const roadXLocations = [-36, 0, 36]; // North-South avenues
    const roadZLocations = [-60, -20, 24, 60]; // East-West boulevards

    for (const rx of roadXLocations) {
      const rTex = roadTex.clone();
      rTex.repeat.set(1, 22);
      rTex.needsUpdate = true;
      const rGeo = new THREE.PlaneGeometry(11, 220);
      rGeo.rotateX(-Math.PI / 2);
      const rMat = new THREE.MeshStandardMaterial({
        map: rTex,
        color: 0xffffff,
        roughness: 0.75,
      });
      const rMesh = new THREE.Mesh(rGeo, rMat);
      rMesh.position.set(rx, 0.035, 0);
      rMesh.receiveShadow = true;
      this.scene.add(rMesh);
    }

    for (const rz of roadZLocations) {
      const rTex = roadTex.clone();
      rTex.repeat.set(1, 16);
      rTex.needsUpdate = true;
      const rGeo = new THREE.PlaneGeometry(11, 160);
      rGeo.rotateX(-Math.PI / 2);
      rGeo.rotateY(Math.PI / 2);
      const rMat = new THREE.MeshStandardMaterial({
        map: rTex,
        color: 0xffffff,
        roughness: 0.75,
      });
      const rMesh = new THREE.Mesh(rGeo, rMat);
      rMesh.position.set(-10, 0.038, rz);
      rMesh.receiveShadow = true;
      this.scene.add(rMesh);
    }

    // 5. Vice Bay Downtown & Beachfront Art-Deco Buildings (3-5 part tiered groups)
    const winTexCyan = createBuildingWindowTexture(this.renderer, '#06b6d4');
    const winTexPink = createBuildingWindowTexture(this.renderer, '#f43f5e');
    const winTexGold = createBuildingWindowTexture(this.renderer, '#f59e0b');

    const buildingSpecs: {
      x: number;
      z: number;
      w: number;
      d: number;
      h: number;
      neonColor: number;
      tex: THREE.CanvasTexture;
    }[] = [
      // Downtown Skyline North of spawn (visible straight ahead down x=0 avenue!)
      { x: -16, z: -38, w: 12, d: 12, h: 34, neonColor: 0x06b6d4, tex: winTexCyan },
      { x: 16, z: -38, w: 12, d: 12, h: 38, neonColor: 0xf43f5e, tex: winTexPink },
      { x: -16, z: -76, w: 14, d: 14, h: 46, neonColor: 0xf59e0b, tex: winTexGold },
      { x: 16, z: -76, w: 14, d: 14, h: 52, neonColor: 0x06b6d4, tex: winTexCyan },
      { x: 0, z: -82, w: 13, d: 12, h: 58, neonColor: 0xf43f5e, tex: winTexPink }, // Central Landmark Spire
      { x: -52, z: -40, w: 12, d: 14, h: 26, neonColor: 0xa855f7, tex: winTexPink },
      { x: -52, z: -75, w: 13, d: 13, h: 30, neonColor: 0x06b6d4, tex: winTexCyan },
      // Ocean Drive Pastel Art-Deco Hotels
      { x: 58, z: -48, w: 10, d: 14, h: 22, neonColor: 0xf43f5e, tex: winTexPink },
      { x: 58, z: -8, w: 10, d: 14, h: 19, neonColor: 0x06b6d4, tex: winTexCyan },
      { x: 58, z: 18, w: 10, d: 12, h: 18, neonColor: 0xf59e0b, tex: winTexGold },
      // Plaza West blocks
      { x: -18, z: 2, w: 11, d: 11, h: 20, neonColor: 0x06b6d4, tex: winTexCyan },
      { x: -18, z: 42, w: 12, d: 11, h: 16, neonColor: 0xf59e0b, tex: winTexGold },
      { x: 18, z: -2, w: 11, d: 11, h: 22, neonColor: 0xf43f5e, tex: winTexPink },
    ];

    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    for (const b of buildingSpecs) {
      const bGroup = new THREE.Group();
      bGroup.position.set(b.x, 0, b.z);

      const facadeMat = new THREE.MeshStandardMaterial({
        map: b.tex,
        color: 0xffffff,
        roughness: 0.35,
        metalness: 0.3,
      });
      const neonMat = new THREE.MeshStandardMaterial({
        color: b.neonColor,
        emissive: b.neonColor,
        emissiveIntensity: 1.8,
        roughness: 0.2,
      });
      const podiumMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.7,
      });

      // Base podium
      const podium = new THREE.Mesh(unitBox, podiumMat);
      podium.scale.set(b.w + 1.2, 3.2, b.d + 1.2);
      podium.position.y = 1.6;
      bGroup.add(podium);

      // Main tower body
      const tower = new THREE.Mesh(unitBox, facadeMat);
      tower.scale.set(b.w, b.h, b.d);
      tower.position.y = b.h / 2;
      tower.castShadow = true;
      tower.receiveShadow = true;
      bGroup.add(tower);

      // Art-Deco step-back crown
      const crown = new THREE.Mesh(unitBox, podiumMat);
      crown.scale.set(b.w * 0.72, 3.5, b.d * 0.72);
      crown.position.y = b.h + 1.75;
      bGroup.add(crown);

      // Glowing Neon Roof Band & Vertical Fin
      const neonBand = new THREE.Mesh(unitBox, neonMat);
      neonBand.scale.set(b.w + 0.3, 0.55, b.d + 0.3);
      neonBand.position.y = b.h - 0.5;
      bGroup.add(neonBand);

      const spire = new THREE.Mesh(unitBox, neonMat);
      spire.scale.set(0.5, 5.5, 0.5);
      spire.position.y = b.h + 5.2;
      bGroup.add(spire);

      this.scene.add(bGroup);
      this.buildingMeshes.push(tower);
      this.buildings.push({
        minX: b.x - (b.w + 1.2) / 2,
        maxX: b.x + (b.w + 1.2) / 2,
        minZ: b.z - (b.d + 1.2) / 2,
        maxZ: b.z + (b.d + 1.2) / 2,
        height: b.h,
      });
    }

    // 6. Neon Customs Garage at (18, 22) - Drive-through bay
    this.buildNeonCustomsGarage();

    // 7. Landmarks: Boardwalk Ferris Wheel, Marina Lighthouse & Bayou Radio Tower
    this.buildLandmarks();

    // 8. Instanced Palm Trees & Cypress Grove (THREE.InstancedMesh > 90 trees)
    this.buildInstancedPalmTrees();
  }

  private buildNeonCustomsGarage() {
    const gGroup = new THREE.Group();
    gGroup.position.set(WORLD_BOUNDS.garagePos.x, 0, WORLD_BOUNDS.garagePos.z);

    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.5,
      metalness: 0.4,
    });
    const neonCyan = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x06b6d4,
      emissiveIntensity: 2.2,
    });
    const neonPink = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xf43f5e,
      emissiveIntensity: 2.2,
    });

    // Left & Right side walls (open front/back for drive-through)
    const wallL = new THREE.Mesh(unitBox, wallMat);
    wallL.scale.set(1.2, 6, 12);
    wallL.position.set(-5.5, 3, 0);
    gGroup.add(wallL);

    const wallR = new THREE.Mesh(unitBox, wallMat);
    wallR.scale.set(1.2, 6, 12);
    wallR.position.set(5.5, 3, 0);
    gGroup.add(wallR);

    // Roof canopy
    const roof = new THREE.Mesh(unitBox, wallMat);
    roof.scale.set(12.5, 1.0, 12.5);
    roof.position.set(0, 6.2, 0);
    gGroup.add(roof);

    // Neon Arch Trim
    const archTop = new THREE.Mesh(unitBox, neonCyan);
    archTop.scale.set(12.8, 0.45, 12.8);
    archTop.position.set(0, 6.8, 0);
    gGroup.add(archTop);

    const signPillar = new THREE.Mesh(unitBox, neonPink);
    signPillar.scale.set(5.5, 1.4, 0.5);
    signPillar.position.set(0, 7.8, -5.8);
    gGroup.add(signPillar);

    // Floor pad inside garage
    const padGeo = new THREE.PlaneGeometry(10, 11);
    padGeo.rotateX(-Math.PI / 2);
    const padMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.35,
      roughness: 0.3,
    });
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.y = 0.04;
    gGroup.add(pad);

    this.scene.add(gGroup);
  }

  private buildLandmarks() {
    const unitBox = new THREE.BoxGeometry(1, 1, 1);

    // 1. Boardwalk Neon Ferris Wheel at (72, -30)
    const fwGroup = new THREE.Group();
    fwGroup.position.set(72, 0, -30);

    const supportMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.75,
      roughness: 0.25,
    });
    const leg1 = new THREE.Mesh(unitBox, supportMat);
    leg1.scale.set(0.8, 17, 0.8);
    leg1.position.set(-1.8, 8, 0);
    fwGroup.add(leg1);

    const leg2 = new THREE.Mesh(unitBox, supportMat);
    leg2.scale.set(0.8, 17, 0.8);
    leg2.position.set(1.8, 8, 0);
    fwGroup.add(leg2);

    this.ferrisWheelRing = new THREE.Group();
    this.ferrisWheelRing.position.set(0, 15.5, 0);
    const torusGeo = new THREE.TorusGeometry(11, 0.45, 12, 28);
    torusGeo.rotateY(Math.PI / 2);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xf43f5e,
      emissiveIntensity: 1.9,
    });
    const ringMesh = new THREE.Mesh(torusGeo, ringMat);
    this.ferrisWheelRing.add(ringMesh);

    const gondolaMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.5,
    });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const spoke = new THREE.Mesh(unitBox, supportMat);
      spoke.scale.set(0.2, 22, 0.2);
      spoke.rotation.x = a;
      this.ferrisWheelRing.add(spoke);

      const gondola = new THREE.Mesh(unitBox, gondolaMat);
      gondola.scale.set(1.4, 1.4, 1.4);
      gondola.position.set(0, Math.sin(a) * 11, Math.cos(a) * 11);
      this.ferrisWheelRing.add(gondola);
    }
    fwGroup.add(this.ferrisWheelRing);
    this.scene.add(fwGroup);

    // 2. Sunset Marina Lighthouse & Pier at (68, 64)
    const lhGroup = new THREE.Group();
    lhGroup.position.set(68, 0, 64);
    const towerGeo = new THREE.CylinderGeometry(1.8, 3.2, 22, 16);
    const towerMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.4,
    });
    const lhTower = new THREE.Mesh(towerGeo, towerMat);
    lhTower.position.y = 11;
    lhGroup.add(lhTower);

    const stripeGeo = new THREE.CylinderGeometry(2.2, 2.6, 5, 16);
    const stripeMat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      roughness: 0.4,
    });
    const stripe = new THREE.Mesh(stripeGeo, stripeMat);
    stripe.position.y = 12;
    lhGroup.add(stripe);

    this.lighthouseBeam = new THREE.Group();
    this.lighthouseBeam.position.set(0, 22.8, 0);
    const lanternMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfef08a,
      emissiveIntensity: 2.5,
    });
    const lantern = new THREE.Mesh(unitBox, lanternMat);
    lantern.scale.set(2.2, 2.2, 2.2);
    this.lighthouseBeam.add(lantern);
    lhGroup.add(this.lighthouseBeam);

    // Wooden Marina Pier & Moored Speedboats
    const pier = new THREE.Mesh(unitBox, new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.8 }));
    pier.scale.set(24, 0.8, 6);
    pier.position.set(12, 0.5, -10);
    lhGroup.add(pier);

    this.scene.add(lhGroup);
  }

  private buildInstancedPalmTrees() {
    const treePositions: [number, number][] = [];
    // Line Ocean Drive & Central Boulevards & Bayou Park
    for (let z = -95; z <= 95; z += 14) {
      treePositions.push([46, z]);
      treePositions.push([-7, z]);
      treePositions.push([7, z]);
    }
    for (let i = 0; i < 42; i++) {
      const angle = (i / 42) * Math.PI * 2;
      const r = 30 + (i % 4) * 7;
      treePositions.push([
        WORLD_BOUNDS.bayouCenter.x + Math.cos(angle) * r,
        WORLD_BOUNDS.bayouCenter.z + Math.sin(angle) * r,
      ]);
    }

    const count = treePositions.length;
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.34, 5.2, 8);
    trunkGeo.translate(0, 2.6, 0);
    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0x92400e,
      roughness: 0.88,
    });

    const lowerFrondGeo = new THREE.ConeGeometry(3.1, 1.05, 7);
    lowerFrondGeo.translate(0, 5.15, 0);
    const upperFrondGeo = new THREE.ConeGeometry(2.1, 1.25, 7);
    upperFrondGeo.translate(0, 5.85, 0);
    const crownMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      roughness: 0.58,
    });

    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
    const lowerCrownInst = new THREE.InstancedMesh(lowerFrondGeo, crownMat, count);
    const upperCrownInst = new THREE.InstancedMesh(upperFrondGeo, crownMat, count);
    trunkInst.castShadow = !this.isSoftwareGl;
    lowerCrownInst.castShadow = !this.isSoftwareGl;
    upperCrownInst.castShadow = !this.isSoftwareGl;

    for (let i = 0; i < count; i++) {
      const [tx, tz] = treePositions[i];
      const scaleVar = 0.85 + ((i * 19) % 30) / 100; // ±15% variation
      _v1.set(tx, 0, tz);
      _euler.set(0, (i * 1.1) % (Math.PI * 2), 0);
      _quat.setFromEuler(_euler);
      _scale.set(scaleVar, scaleVar, scaleVar);
      _mat4.compose(_v1, _quat, _scale);

      trunkInst.setMatrixAt(i, _mat4);
      lowerCrownInst.setMatrixAt(i, _mat4);
      upperCrownInst.setMatrixAt(i, _mat4);

      const hueShift = ((i % 5) - 2) * 0.02;
      _color.setHSL(0.41 + hueShift, 0.78, 0.38);
      lowerCrownInst.setColorAt(i, _color);
      upperCrownInst.setColorAt(i, _color);
    }

    trunkInst.instanceMatrix.needsUpdate = true;
    lowerCrownInst.instanceMatrix.needsUpdate = true;
    upperCrownInst.instanceMatrix.needsUpdate = true;
    if (lowerCrownInst.instanceColor) lowerCrownInst.instanceColor.needsUpdate = true;
    if (upperCrownInst.instanceColor) upperCrownInst.instanceColor.needsUpdate = true;
    trunkInst.computeBoundingSphere();
    lowerCrownInst.computeBoundingSphere();
    upperCrownInst.computeBoundingSphere();

    this.scene.add(trunkInst);
    this.scene.add(lowerCrownInst);
    this.scene.add(upperCrownInst);
  }

  private initPlayerAndVehicles() {
    this.playerRig = createCharacterModel(this.saveData.activeClothing);
    this.playerPos.set(0, 0, 18); // Open 14m-wide boulevard facing North (-Z) toward Downtown skyline
    this.playerRig.group.position.copy(this.playerPos);
    this.scene.add(this.playerRig.group);

    // Spawn all 4 vehicle types near Starlight Plaza so the player can test-drive any immediately!
    const initialSpawns: {
      id: string;
      type: VehicleType;
      x: number;
      z: number;
      heading: number;
      color: string;
    }[] = [
      {
        id: 'veh_compact',
        type: 'compact',
        x: 2.5,
        z: 16.2,
        heading: 0,
        color: this.saveData.activePaint,
      },
      {
        id: 'veh_sports',
        type: 'sports',
        x: -3.2,
        z: 14.5,
        heading: 0,
        color: VEHICLE_SPECS.sports.defaultColor,
      },
      {
        id: 'veh_pickup',
        type: 'pickup',
        x: 4.2,
        z: 24.5,
        heading: 0,
        color: VEHICLE_SPECS.pickup.defaultColor,
      },
      {
        id: 'veh_motorbike',
        type: 'motorbike',
        x: -2.8,
        z: 19.8,
        heading: 0,
        color: VEHICLE_SPECS.motorbike.defaultColor,
      },
    ];

    for (const sp of initialSpawns) {
      const rig = createVehicleModel(sp.type, sp.color);
      rig.group.position.set(sp.x, 0, sp.z);
      rig.group.rotation.y = sp.heading;
      this.scene.add(rig.group);
      this.vehicles.push({
        id: sp.id,
        type: sp.type,
        rig,
        isPlayerOwned: sp.type === 'compact',
        physics: {
          x: sp.x,
          z: sp.z,
          vx: 0,
          vz: 0,
          heading: sp.heading,
          speed: 0,
          drifting: false,
          dentLevel: 0,
        },
      });
    }

    this.updateProximityChecks(this.playerPos.x, this.playerPos.z);
  }

  private initTrafficAndPedestrians() {
    const trafficPalette = ['#38bdf8', '#fb7185', '#fbbf24', '#34d399', '#a78bfa', '#e2e8f0'];
    const types: VehicleType[] = ['compact', 'sports', 'pickup', 'compact'];

    // 10 AI Traffic Cars along main avenues & boulevards
    for (let i = 0; i < 10; i++) {
      const isX = i % 2 === 0;
      const dir: 1 | -1 = i % 4 < 2 ? 1 : -1;
      const type = types[i % types.length];
      const color = trafficPalette[i % trafficPalette.length];
      const rig = createVehicleModel(type, color);

      const x = isX ? -60 + i * 12 : (i % 3 === 0 ? -36 : 36) + dir * 2.4;
      const z = isX ? (i < 5 ? -20 : 24) + dir * 2.4 : -70 + i * 14;
      const heading = isX ? (dir === 1 ? -Math.PI / 2 : Math.PI / 2) : dir === 1 ? Math.PI : 0;

      rig.group.position.set(x, 0, z);
      rig.group.rotation.y = heading;
      this.scene.add(rig.group);

      this.trafficCars.push({
        rig,
        x,
        z,
        heading,
        speed: 11,
        maxSpeed: 11 + (i % 3) * 2,
        axis: isX ? 'x' : 'z',
        dir,
        dentTimer: 0,
      });
    }

    // 3 Patrol Cars with 3 distinct pursuit policies (Interceptor, Predictor, Flanker)
    const policies: PatrolCar['policy'][] = ['interceptor', 'predictor', 'flanker'];
    for (let i = 0; i < 3; i++) {
      const rig = createVehicleModel('patrol', '#0f172a');
      rig.group.visible = false;
      this.scene.add(rig.group);
      this.patrolCars.push({
        rig,
        x: -90,
        z: -90,
        heading: 0,
        speed: 0,
        policy: policies[i],
        active: false,
      });
    }

    // 16 Walking Pedestrians along Boardwalk and Sidewalks
    const shirtColors = ['#f43f5e', '#06b6d4', '#f59e0b', '#10b981', '#a855f7', '#ec4899'];
    for (let i = 0; i < 16; i++) {
      const rig = createCharacterModel(
        shirtColors[i % shirtColors.length],
        i % 2 === 0 ? '#1e293b' : '#334155',
      );
      const onBoardwalk = i < 8;
      const x = onBoardwalk ? 49 + (i % 2) * 1.6 : (i % 2 === 0 ? -6.5 : 6.5);
      const z = -65 + i * 9;
      const heading = i % 2 === 0 ? 0 : Math.PI;
      rig.group.position.set(x, 0, z);
      rig.group.rotation.y = heading;
      this.scene.add(rig.group);

      this.pedestrians.push({
        rig,
        x,
        z,
        heading,
        baseSpeed: 2.2 + (i % 3) * 0.3,
        panicTimer: 0,
        walkPhase: i * 0.8,
      });
    }
  }

  private initMissionMarkers() {
    const ringGeo = new THREE.CylinderGeometry(2.6, 2.6, 0.35, 24, 1, true);
    const pillarGeo = new THREE.CylinderGeometry(2.2, 2.2, 9, 20, 1, true);

    for (const m of MISSIONS) {
      const group = new THREE.Group();
      group.position.set(m.startPos.x, 0.1, m.startPos.z);

      const colorHex =
        m.type === 'race'
          ? 0xf43f5e
          : m.type === 'chase'
            ? 0xf59e0b
            : 0x06b6d4;

      const ringMat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 2.2,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = 0.25;
      group.add(ring);

      const pillarMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const pillar = new THREE.Mesh(pillarGeo, pillarMat);
      pillar.position.y = 4.5;
      group.add(pillar);

      this.scene.add(group);
      this.missionBeacons.set(m.id, group);
    }

    // Active Mission Checkpoint Beacon
    this.activeWaypointMesh = new THREE.Group();
    const wpRingMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 2.5,
      side: THREE.DoubleSide,
    });
    const wpRing = new THREE.Mesh(
      new THREE.CylinderGeometry(3.8, 3.8, 0.6, 24, 1, true),
      wpRingMat,
    );
    wpRing.position.y = 0.4;
    this.activeWaypointMesh.add(wpRing);

    const wpBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 3.2, 18, 20, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    wpBeam.position.y = 9;
    this.activeWaypointMesh.add(wpBeam);
    this.activeWaypointMesh.visible = false;
    this.scene.add(this.activeWaypointMesh);

    // Chase Mission Rogue Gold Coupe
    const chaseRig = createVehicleModel('sports', '#f59e0b');
    chaseRig.group.visible = false;
    this.scene.add(chaseRig.group);
    this.chaseTargetCar = {
      rig: chaseRig,
      x: 0,
      z: -48,
      heading: 0,
      wpIdx: 0,
      hits: 0,
      hitCooldown: 0,
    };
  }

  private initParticlePool() {
    const pGeo = new THREE.BoxGeometry(0.32, 0.32, 0.32);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(
      pGeo,
      pMat,
      this.PARTICLE_CAPACITY,
    );
    this.particleMesh.frustumCulled = false;

    for (let i = 0; i < this.PARTICLE_CAPACITY; i++) {
      this.particlePool.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        size: 1,
        colorHex: 0xffffff,
      });
      _mat4.makeTranslation(0, -50, 0);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, _color.setHex(0xffffff));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }
    this.scene.add(this.particleMesh);

    // Rain particle field
    const rainCount = 650;
    const rainPositions = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      rainPositions[i * 3] = (Math.random() - 0.5) * 90;
      rainPositions[i * 3 + 1] = Math.random() * 35;
      rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(rainPositions, 3),
    );
    const rainMat = new THREE.PointsMaterial({
      color: 0xbae6fd,
      size: 0.22,
      transparent: true,
      opacity: 0.65,
    });
    this.rainPoints = new THREE.Points(rainGeo, rainMat);
    this.rainPoints.visible = false;
    this.scene.add(this.rainPoints);
  }

  private spawnParticles(
    x: number,
    y: number,
    z: number,
    count: number,
    colorHex: number,
    speedScale = 4,
    size = 1,
  ) {
    let spawned = 0;
    for (let i = 0; i < this.PARTICLE_CAPACITY && spawned < count; i++) {
      const p = this.particlePool[i];
      if (!p.active) {
        p.active = true;
        p.x = x + (Math.random() - 0.5) * 0.6;
        p.y = y + Math.random() * 0.4;
        p.z = z + (Math.random() - 0.5) * 0.6;
        p.vx = (Math.random() - 0.5) * speedScale;
        p.vy = (0.4 + Math.random() * 0.8) * speedScale * 0.65;
        p.vz = (Math.random() - 0.5) * speedScale;
        p.life = 0;
        p.maxLife = 0.35 + Math.random() * 0.35;
        p.size = size;
        p.colorHex = colorHex;
        spawned++;
      }
    }
  }

  private bindInputEvents() {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    window.addEventListener('resize', this.handleResize);
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    if (!this.keysHeld.has(code)) {
      this.keysJustPressed.add(code);
    }
    this.keysHeld.add(code);

    if (this.gameState === 'title' && (code === 'Enter' || code === 'Space')) {
      e.preventDefault();
      this.startGame();
    } else if (
      (this.gameState === 'playing' || this.gameState === 'paused') &&
      (code === 'Escape' || code === 'KeyP')
    ) {
      e.preventDefault();
      this.togglePause();
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keysHeld.delete(e.code);
  };

  private handleWindowBlur = () => {
    this.keysHeld.clear();
    this.keysJustPressed.clear();
    this.mobileInput.moveX = 0;
    this.mobileInput.moveY = 0;
    this.mobileInput.boost = false;
    this.mobileInput.handbrake = false;
  };

  private handleVisibilityChange = () => {
    if (document.hidden) {
      this.handleWindowBlur();
    }
  };

  private handleResize = () => {
    if (!this.mountEl) return;
    const w = this.mountEl.clientWidth || window.innerWidth;
    const h = this.mountEl.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  public setMobileInput(input: Partial<typeof this.mobileInput>) {
    Object.assign(this.mobileInput, input);
  }

  public triggerOneShotAction(
    action: 'enterExit' | 'interact' | 'horn' | 'jump' | 'camera' | 'radio',
  ) {
    if (action === 'enterExit') this.keysJustPressed.add('KeyE');
    if (action === 'interact') this.keysJustPressed.add('KeyF');
    if (action === 'horn') this.keysJustPressed.add('KeyH');
    if (action === 'jump') this.keysJustPressed.add('Space');
    if (action === 'camera') this.keysJustPressed.add('KeyC');
    if (action === 'radio') this.keysJustPressed.add('KeyR');
  }

  public startGame() {
    this.gameState = 'playing';
    this.outcomeModal = null;
    document.body.dataset.state = 'playing';
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.keysHeld.clear();
    this.keysJustPressed.clear();
    this.emitHudSnapshot();
  }

  public togglePause() {
    if (this.gameState === 'playing') {
      this.gameState = 'paused';
      document.body.dataset.state = 'paused';
      this.sound.setDriving(false);
    } else if (this.gameState === 'paused') {
      this.gameState = 'playing';
      document.body.dataset.state = 'playing';
      this.sound.setDriving(Boolean(this.activeVehicle));
    }
    this.keysHeld.clear();
    this.keysJustPressed.clear();
    this.emitHudSnapshot();
  }

  public returnToTitle() {
    this.gameState = 'title';
    this.outcomeModal = null;
    this.activeMission = null;
    this.activeWaypointMesh.visible = false;
    this.chaseTargetCar.rig.group.visible = false;
    document.body.dataset.state = 'title';
    this.sound.setDriving(false);
    this.emitHudSnapshot();
  }

  public restartOrDismissOutcome() {
    this.outcomeModal = null;
    this.gameState = 'playing';
    document.body.dataset.state = 'playing';
    this.heatState = {
      points: 0,
      stars: 0,
      cooldownTimer: 0,
      bustedProgress: 0,
    };
    this.emitHudSnapshot();
  }

  public startMissionById(missionId: string) {
    const def = MISSIONS.find((m) => m.id === missionId);
    if (!def) return;
    this.activeMission = {
      def,
      timeLeft: def.timeLimit,
      elapsed: 0,
      waypointIdx: 0,
      chaseHits: 0,
    };
    this.outcomeModal = null;
    this.gameState = 'playing';
    document.body.dataset.state = 'playing';

    if (def.type === 'chase') {
      this.chaseTargetCar.x = def.waypoints[0].x;
      this.chaseTargetCar.z = def.waypoints[0].z;
      this.chaseTargetCar.wpIdx = 1;
      this.chaseTargetCar.hits = 0;
      this.chaseTargetCar.rig.group.visible = true;
      this.chaseTargetCar.rig.group.position.set(
        this.chaseTargetCar.x,
        0,
        this.chaseTargetCar.z,
      );
      this.activeWaypointMesh.visible = false;
    } else {
      this.chaseTargetCar.rig.group.visible = false;
      const wp = def.waypoints[0];
      this.activeWaypointMesh.position.set(wp.x, 0.1, wp.z);
      this.activeWaypointMesh.visible = true;
    }

    this.sound.playCheckpoint();
    if (this.tutorialStep < 3) this.tutorialStep = 3;
    this.emitHudSnapshot();
  }

  public applySaveCustomization(nextSave: SaveData, spawnVehicleType?: VehicleType) {
    this.saveData = nextSave;
    this.sound.setMuted(nextSave.settings.muted);
    this.sound.setVolume(nextSave.settings.volume);

    // Update player shirt color
    (this.playerRig.shirtMesh.material as THREE.MeshStandardMaterial).color.set(
      nextSave.activeClothing,
    );
    (this.playerRig.leftArm.material as THREE.MeshStandardMaterial).color.set(
      nextSave.activeClothing,
    );
    (this.playerRig.rightArm.material as THREE.MeshStandardMaterial).color.set(
      nextSave.activeClothing,
    );

    // Update active or player-owned vehicle paint color & clear heat
    if (this.activeVehicle) {
      this.activeVehicle.rig.paintMat.color.set(nextSave.activePaint);
      this.activeVehicle.physics.dentLevel = 0;
      this.activeVehicle.rig.chassisGroup.scale.set(1, 1, 1);
    } else {
      for (const v of this.vehicles) {
        if (v.isPlayerOwned) {
          v.rig.paintMat.color.set(nextSave.activePaint);
        }
      }
    }

    // If user selected/spawned a vehicle from the Garage Shop, bring it next to the player
    if (spawnVehicleType) {
      const targetVeh = this.vehicles.find((v) => v.type === spawnVehicleType);
      if (targetVeh) {
        targetVeh.isPlayerOwned = true;
        targetVeh.rig.paintMat.color.set(nextSave.activePaint);
        const px = this.activeVehicle ? this.activeVehicle.physics.x : this.playerPos.x;
        const pz = this.activeVehicle ? this.activeVehicle.physics.z : this.playerPos.z;
        targetVeh.physics.x = px + 3.5;
        targetVeh.physics.z = pz;
        targetVeh.physics.vx = 0;
        targetVeh.physics.vz = 0;
        targetVeh.rig.group.position.set(targetVeh.physics.x, 0, targetVeh.physics.z);
      }
    }

    // Customizing / Respraying clears Heat Stars!
    this.heatState = {
      points: 0,
      stars: 0,
      cooldownTimer: 0,
      bustedProgress: 0,
    };
    this.emitHudSnapshot();
  }

  public cycleRadioStation() {
    this.radioStationIdx = (this.radioStationIdx + 1) % 4;
    this.sound.setStation(this.radioStationIdx);
    this.emitHudSnapshot();
  }

  public toggleDayNight() {
    this.timeOfDay = this.timeOfDay > 6 && this.timeOfDay < 19 ? 21.5 : 15.0;
    this.emitHudSnapshot();
  }

  public toggleRain() {
    this.isRaining = !this.isRaining;
    this.rainPoints.visible = this.isRaining;
    this.emitHudSnapshot();
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05); // Clamped dt <= 0.05s

    this.updateFrame(dt);
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private updateFrame(dt: number) {
    // 1. Always rotate landmarks & day/night atmosphere
    this.ferrisWheelRing.rotation.x += dt * 0.28;
    this.lighthouseBeam.rotation.y += dt * 1.4;
    this.updateAtmosphere(dt);

    if (this.gameState === 'title') {
      // Live World Camera Tour overlooking Ocean Drive & Downtown Vice Bay
      this.titleTourAngle += dt * 0.16;
      const tourX = Math.sin(this.titleTourAngle) * 42 + 12;
      const tourZ = Math.cos(this.titleTourAngle * 0.7) * 38 - 10;
      this.camera.position.set(tourX, 24, tourZ);
      this.camera.lookAt(0, 6, -38);
      this.updateTrafficAndPedestrians(dt);
      this.keysJustPressed.clear();
      return;
    }

    if (this.gameState !== 'playing') {
      this.keysJustPressed.clear();
      return;
    }

    // 2. Real-time camera trauma decay & hitstop countdown
    this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 1.8);
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.updateCamera(dt);
      this.keysJustPressed.clear();
      return;
    }

    // 3. Handle One-Shot Input Actions (Enter/Exit Vehicle, Interact, Camera, Radio, Horn)
    if (this.keysJustPressed.has('KeyC')) {
      const modes: SaveData['settings']['cameraMode'][] = ['far', 'close', 'top'];
      const nextIdx = (modes.indexOf(this.saveData.settings.cameraMode) + 1) % modes.length;
      this.saveData.settings.cameraMode = modes[nextIdx];
    }

    if (this.keysJustPressed.has('KeyR') && this.activeVehicle) {
      this.cycleRadioStation();
    }

    if (this.keysJustPressed.has('KeyH') && this.activeVehicle) {
      this.sound.playHorn();
      // Nearby pedestrians panic and run away!
      const vx = this.activeVehicle.physics.x;
      const vz = this.activeVehicle.physics.z;
      for (const ped of this.pedestrians) {
        if (Math.hypot(ped.x - vx, ped.z - vz) < 18) {
          ped.panicTimer = 4.5;
          ped.heading = Math.atan2( vx - ped.x, vz - ped.z );
        }
      }
    }

    if (this.keysJustPressed.has('KeyE')) {
      this.toggleEnterExitVehicle();
    }

    if (this.keysJustPressed.has('KeyF') && this.nearMissionId && !this.activeMission) {
      this.startMissionById(this.nearMissionId);
    }

    // 4. Advance Player or Active Vehicle Physics
    if (this.activeVehicle) {
      this.updateDriving(dt);
    } else {
      this.updateOnFoot(dt);
    }

    // 5. Advance Traffic, Pedestrians, Patrols, Heat, Missions & Particles
    this.updateTrafficAndPedestrians(dt);
    this.updatePatrolsAndHeat(dt);
    this.updateMissions(dt);
    this.updateParticles(dt);
    this.sound.updateRadio(dt);
    this.updateCamera(dt);

    this.keysJustPressed.clear();

    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.1) {
      this.hudSyncTimer = 0;
      this.emitHudSnapshot();
    }
  }

  private updateAtmosphere(dt: number) {
    // 1 game hour every ~25 real seconds
    this.timeOfDay = (this.timeOfDay + dt * 0.04) % 24;
    this.weatherTimer += dt;
    if (this.weatherTimer > 75) {
      this.weatherTimer = 0;
      this.isRaining = Math.random() < 0.3;
      this.rainPoints.visible = this.isRaining;
    }

    // Smooth day/sunset/night color interpolation
    const isNight = this.timeOfDay >= 20 || this.timeOfDay <= 5.5;
    const isSunset =
      (this.timeOfDay > 17.5 && this.timeOfDay < 20) ||
      (this.timeOfDay > 5.5 && this.timeOfDay < 7.5);

    const targetSkyHex = isNight ? 0x090d16 : isSunset ? 0xf97316 : 0x38bdf8;
    _color.setHex(targetSkyHex);
    (this.scene.background as THREE.Color).lerp(_color, dt * 1.5);
    this.fog.color.copy(this.scene.background as THREE.Color);

    this.sunLight.intensity = isNight ? 0.35 : isSunset ? 1.35 : 1.85;
    this.hemiLight.intensity = isNight ? 0.4 : 0.85;

    if (this.isRaining) {
      const px = this.activeVehicle ? this.activeVehicle.physics.x : this.playerPos.x;
      const pz = this.activeVehicle ? this.activeVehicle.physics.z : this.playerPos.z;
      this.rainPoints.position.set(px, 0, pz);
      const posAttr = this.rainPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        let y = posAttr.getY(i) - dt * 28;
        if (y < 0) y = 35;
        posAttr.setY(i, y);
      }
      posAttr.needsUpdate = true;
    }
  }

  private toggleEnterExitVehicle() {
    if (this.activeVehicle) {
      // Exit vehicle to left side
      const veh = this.activeVehicle;
      const exitX = veh.physics.x - Math.cos(veh.physics.heading) * 2.2;
      const exitZ = veh.physics.z + Math.sin(veh.physics.heading) * 2.2;
      this.playerPos.set(exitX, 0, exitZ);
      this.playerHeading = veh.physics.heading;
      this.playerRig.group.position.copy(this.playerPos);
      this.playerRig.group.visible = true;
      this.activeVehicle = null;
      this.sound.setDriving(false);
      this.emitHudSnapshot();
      return;
    }

    if (this.nearVehicle) {
      this.activeVehicle = this.nearVehicle;
      this.playerRig.group.visible = false;
      this.sound.setDriving(true);
      this.sound.setStation(this.radioStationIdx);
      if (this.tutorialStep === 0) this.tutorialStep = 1;
      this.emitHudSnapshot();
    }
  }

  private updateOnFoot(dt: number) {
    let moveForward = 0;
    let moveTurn = 0;
    if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) moveForward += 1;
    if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) moveForward -= 1;
    if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) moveTurn += 1;
    if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) moveTurn -= 1;

    if (Math.abs(this.mobileInput.moveY) > 0.1) moveForward = this.mobileInput.moveY;
    if (Math.abs(this.mobileInput.moveX) > 0.1) moveTurn = -this.mobileInput.moveX;

    const isRunning =
      this.keysHeld.has('ShiftLeft') ||
      this.keysHeld.has('ShiftRight') ||
      this.mobileInput.boost;
    const swimming = isInShallowWater(this.playerPos.x, this.playerPos.z);

    if (moveTurn !== 0) {
      this.playerHeading += moveTurn * 3.2 * dt;
    }

    const speed = swimming ? 4.2 : isRunning ? 8.5 : 5.2;
    const forwardX = -Math.sin(this.playerHeading);
    const forwardZ = -Math.cos(this.playerHeading);

    const targetVx = forwardX * moveForward * speed;
    const targetVz = forwardZ * moveForward * speed;

    this.playerVel.x = THREE.MathUtils.damp(this.playerVel.x, targetVx, 12, dt);
    this.playerVel.z = THREE.MathUtils.damp(this.playerVel.z, targetVz, 12, dt);

    // Jump buffering & coyote time
    if (this.keysJustPressed.has('Space')) {
      this.jumpBufferTimer = 0.12;
    } else {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    if (this.isGrounded) {
      this.coyoteTimer = 0.1;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0 && !swimming) {
      this.playerVel.y = 6.8;
      this.isGrounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.playerScaleX = 0.85;
      this.playerScaleY = 1.18;
      this.sound.playJump();
      this.spawnParticles(this.playerPos.x, 0.1, this.playerPos.z, 5, 0xe2e8f0, 2.5, 0.7);
    }

    // Variable jump height cut
    if (!this.isGrounded && this.playerVel.y > 0 && !this.keysHeld.has('Space')) {
      this.playerVel.y *= 0.88;
    }

    // Gravity
    if (!this.isGrounded) {
      this.playerVel.y -= 18.5 * dt;
    }

    let nextX = this.playerPos.x + this.playerVel.x * dt;
    let nextZ = this.playerPos.z + this.playerVel.z * dt;
    let nextY = this.playerPos.y + this.playerVel.y * dt;

    const resolved = this.resolveBuildingCollisions(nextX, nextZ, 0.55);
    nextX = resolved.x;
    nextZ = resolved.z;

    if (nextY <= 0) {
      if (!this.isGrounded && this.playerVel.y < -2) {
        // Landing squash-and-stretch
        this.playerScaleX = 1.22;
        this.playerScaleY = 0.78;
        this.spawnParticles(nextX, 0.1, nextZ, 4, 0x94a3b8, 2, 0.6);
      }
      nextY = 0;
      this.playerVel.y = 0;
      this.isGrounded = true;
    }

    this.playerPos.set(
      THREE.MathUtils.clamp(nextX, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX),
      swimming ? -0.38 : nextY,
      THREE.MathUtils.clamp(nextZ, WORLD_BOUNDS.minZ, WORLD_BOUNDS.maxZ),
    );

    // Damped squash-and-stretch back to 1.0
    this.playerScaleX = THREE.MathUtils.damp(this.playerScaleX, 1, 14, dt);
    this.playerScaleY = THREE.MathUtils.damp(this.playerScaleY, 1, 14, dt);
    this.playerRig.bodyGroup.scale.set(
      this.playerScaleX,
      this.playerScaleY,
      this.playerScaleX,
    );

    // Distance-synced gait limb animation
    const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    if (horizSpeed > 0.25) {
      this.playerWalkPhase += horizSpeed * dt * 2.4;
      const swing = Math.sin(this.playerWalkPhase) * 0.55;
      this.playerRig.leftLeg.rotation.x = swing;
      this.playerRig.rightLeg.rotation.x = -swing;
      this.playerRig.leftArm.rotation.x = -swing * 0.8;
      this.playerRig.rightArm.rotation.x = swing * 0.8;
      if (swimming && Math.random() < 0.25) {
        this.spawnParticles(this.playerPos.x, 0.1, this.playerPos.z, 2, 0x38bdf8, 2, 0.75);
      }
    } else {
      this.playerRig.leftLeg.rotation.x = THREE.MathUtils.damp(
        this.playerRig.leftLeg.rotation.x,
        0,
        10,
        dt,
      );
      this.playerRig.rightLeg.rotation.x = THREE.MathUtils.damp(
        this.playerRig.rightLeg.rotation.x,
        0,
        10,
        dt,
      );
      this.playerRig.leftArm.rotation.x = 0;
      this.playerRig.rightArm.rotation.x = 0;
    }

    this.playerRig.group.position.copy(this.playerPos);
    this.playerRig.group.rotation.y = this.playerHeading;

    // Detect closest vehicle & mission marker
    this.updateProximityChecks(this.playerPos.x, this.playerPos.z);
  }

  private updateDriving(dt: number) {
    const veh = this.activeVehicle!;
    const spec = VEHICLE_SPECS[veh.type];

    let throttle = 0;
    let steer = 0;
    if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) throttle += 1;
    if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) throttle -= 1;
    if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) steer += 1;
    if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) steer -= 1;

    if (Math.abs(this.mobileInput.moveY) > 0.1) throttle = this.mobileInput.moveY;
    if (Math.abs(this.mobileInput.moveX) > 0.1) steer = -this.mobileInput.moveX;

    const handbrake =
      this.keysHeld.has('Space') || this.mobileInput.handbrake;
    const boost =
      this.keysHeld.has('ShiftLeft') ||
      this.keysHeld.has('ShiftRight') ||
      this.mobileInput.boost;

    veh.physics = stepVehiclePhysics(
      veh.physics,
      spec,
      { throttle, steer, handbrake, boost },
      dt,
    );

    if (this.tutorialStep === 1 && veh.physics.speed > 5) {
      this.tutorialStep = 2;
    }

    // Tire drift smoke particles
    if (veh.physics.drifting) {
      this.spawnParticles(
        veh.physics.x,
        0.2,
        veh.physics.z,
        2,
        0xe2e8f0,
        2.5,
        1.25,
      );
    }

    // Check building collisions
    const resolved = this.resolveBuildingCollisions(
      veh.physics.x,
      veh.physics.z,
      1.6,
    );
    if (resolved.collided) {
      const impactSpeed = veh.physics.speed;
      veh.physics.x = resolved.x;
      veh.physics.z = resolved.z;
      veh.physics.vx *= -0.35;
      veh.physics.vz *= -0.35;
      veh.physics.speed *= 0.35;

      if (impactSpeed > 8) {
        this.triggerCollisionEffects(
          veh.physics.x,
          veh.physics.z,
          impactSpeed > 22,
          veh,
          false,
        );
      }
    }

    // Check AI traffic collisions
    for (const tc of this.trafficCars) {
      const dist = Math.hypot(veh.physics.x - tc.x, veh.physics.z - tc.z);
      if (dist < 2.7) {
        const nx = (veh.physics.x - tc.x) / (dist || 1);
        const nz = (veh.physics.z - tc.z) / (dist || 1);
        veh.physics.x = tc.x + nx * 2.8;
        veh.physics.z = tc.z + nz * 2.8;
        const impact = veh.physics.speed;
        veh.physics.vx = nx * Math.max(impact * 0.4, 4);
        veh.physics.vz = nz * Math.max(impact * 0.4, 4);
        tc.dentTimer = 0.6;
        tc.rig.chassisGroup.scale.set(1.06, 0.88, 0.94);

        this.triggerCollisionEffects(
          (veh.physics.x + tc.x) * 0.5,
          (veh.physics.z + tc.z) * 0.5,
          impact > 16,
          veh,
          true,
        );
      }
    }

    // Syncplayer position to active vehicle
    this.playerPos.set(veh.physics.x, 0, veh.physics.z);
    veh.rig.group.position.set(veh.physics.x, 0, veh.physics.z);
    veh.rig.group.rotation.y = veh.physics.heading;
    // Dynamic body roll during turns
    veh.rig.chassisGroup.rotation.z = THREE.MathUtils.damp(
      veh.rig.chassisGroup.rotation.z,
      -steer * Math.min(veh.physics.speed / 25, 1) * 0.09,
      10,
      dt,
    );

    this.updateProximityChecks(veh.physics.x, veh.physics.z);
  }

  private triggerCollisionEffects(
    x: number,
    z: number,
    heavy: boolean,
    veh: WorldVehicle,
    addHeat: boolean,
  ) {
    this.sound.playCrash(heavy);
    this.cameraTrauma = Math.min(1, this.cameraTrauma + (heavy ? 0.65 : 0.35));
    if (heavy) {
      this.hitstopTimer = 0.045; // 45ms sim hitstop on heavy crash!
    }
    veh.physics.dentLevel = Math.min(1, veh.physics.dentLevel + 0.15);
    const dentSquash = 1 - veh.physics.dentLevel * 0.08;
    veh.rig.chassisGroup.scale.set(1 + veh.physics.dentLevel * 0.05, 1, dentSquash);

    // Sparks & comedic star burst particles
    this.spawnParticles(x, 0.7, z, heavy ? 18 : 10, 0xf59e0b, 6.5, 1.1);
    this.spawnParticles(x, 0.9, z, 6, 0xf43f5e, 5.0, 0.9);

    if (addHeat) {
      this.heatState = updateHeatState(this.heatState, {
        addedPoints: heavy ? 55 : 35,
        patrolInSight: true,
        dt: 0.016,
      });
    }
  }

  private resolveBuildingCollisions(
    x: number,
    z: number,
    radius: number,
  ): { x: number; z: number; collided: boolean } {
    let curX = x;
    let curZ = z;
    let collided = false;

    for (const b of this.buildings) {
      const closestX = Math.max(b.minX, Math.min(curX, b.maxX));
      const closestZ = Math.max(b.minZ, Math.min(curZ, b.maxZ));
      const dx = curX - closestX;
      const dz = curZ - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        collided = true;
        const dist = Math.sqrt(distSq) || 0.001;
        curX = closestX + (dx / dist) * radius;
        curZ = closestZ + (dz / dist) * radius;
      }
    }
    return { x: curX, z: curZ, collided };
  }

  private updateProximityChecks(px: number, pz: number) {
    // Nearest enterable vehicle
    let bestVeh: WorldVehicle | null = null;
    let bestDist = 5.5;
    if (!this.activeVehicle) {
      for (const v of this.vehicles) {
        const d = Math.hypot(v.physics.x - px, v.physics.z - pz);
        if (d < bestDist) {
          bestDist = d;
          bestVeh = v;
        }
      }
    }
    this.nearVehicle = bestVeh;

    // Nearest mission beacon
    let foundMissionId: string | null = null;
    if (!this.activeMission) {
      for (const m of MISSIONS) {
        const d = Math.hypot(m.startPos.x - px, m.startPos.z - pz);
        if (d < 4.5) {
          foundMissionId = m.id;
          break;
        }
      }
    }
    this.nearMissionId = foundMissionId;

    // Auto-repair inside Neon Customs Garage
    if (isInsideGarage(px, pz) && this.activeVehicle && this.activeVehicle.physics.dentLevel > 0) {
      this.activeVehicle.physics.dentLevel = 0;
      this.activeVehicle.rig.chassisGroup.scale.set(1, 1, 1);
    }
  }

  private updateTrafficAndPedestrians(dt: number) {
    this.trafficLightTimer += dt;
    if (this.trafficLightTimer >= 9.0) {
      this.trafficLightTimer = 0;
      this.trafficLightGreenX = !this.trafficLightGreenX;
    }

    const px = this.activeVehicle ? this.activeVehicle.physics.x : this.playerPos.x;
    const pz = this.activeVehicle ? this.activeVehicle.physics.z : this.playerPos.z;

    for (const tc of this.trafficCars) {
      if (tc.dentTimer > 0) {
        tc.dentTimer = Math.max(0, tc.dentTimer - dt);
      }

      // Check if approaching an intersection with a red light
      let shouldStop = false;
      if (tc.axis === 'x' && !this.trafficLightGreenX) {
        for (const ix of [-36, 0, 36]) {
          const distToLine = (ix - tc.x) * tc.dir;
          if (distToLine > 3 && distToLine < 9) shouldStop = true;
        }
      } else if (tc.axis === 'z' && this.trafficLightGreenX) {
        for (const iz of [-60, -20, 24, 60]) {
          const distToLine = (iz - tc.z) * tc.dir;
          if (distToLine > 3 && distToLine < 9) shouldStop = true;
        }
      }

      const targetSpeed = shouldStop ? 0 : tc.maxSpeed;
      tc.speed = THREE.MathUtils.damp(tc.speed, targetSpeed, 6, dt);

      if (tc.axis === 'x') {
        tc.x += tc.dir * tc.speed * dt;
        if (tc.x > 85) tc.x = -85;
        if (tc.x < -85) tc.x = 85;
      } else {
        tc.z += tc.dir * tc.speed * dt;
        if (tc.z > 95) tc.z = -95;
        if (tc.z < -95) tc.z = 95;
      }

      tc.rig.group.position.set(tc.x, 0, tc.z);
    }

    // Pedestrians walk and react by running away if player vehicle speeds close
    const playerSpeed = this.activeVehicle ? this.activeVehicle.physics.speed : 0;
    for (const ped of this.pedestrians) {
      const distToPlayer = Math.hypot(ped.x - px, ped.z - pz);
      if (this.activeVehicle && playerSpeed > 8 && distToPlayer < 9) {
        ped.panicTimer = 3.5;
        ped.heading = Math.atan2(px - ped.x, pz - ped.z); // flee away from car
      }

      const isPanicking = ped.panicTimer > 0;
      if (isPanicking) {
        ped.panicTimer = Math.max(0, ped.panicTimer - dt);
      }

      const moveSpeed = isPanicking ? ped.baseSpeed * 2.3 : ped.baseSpeed;
      ped.x += -Math.sin(ped.heading) * moveSpeed * dt;
      ped.z += -Math.cos(ped.heading) * moveSpeed * dt;

      if (ped.z > 85) ped.heading = 0;
      if (ped.z < -85) ped.heading = Math.PI;
      ped.x = THREE.MathUtils.clamp(ped.x, -75, 72);

      ped.walkPhase += moveSpeed * dt * 2.8;
      const swing = Math.sin(ped.walkPhase) * (isPanicking ? 0.75 : 0.45);
      ped.rig.leftLeg.rotation.x = swing;
      ped.rig.rightLeg.rotation.x = -swing;
      ped.rig.leftArm.rotation.x = isPanicking ? -1.4 : -swing * 0.7;
      ped.rig.rightArm.rotation.x = isPanicking ? -1.4 : swing * 0.7;

      ped.rig.group.position.set(ped.x, 0, ped.z);
      ped.rig.group.rotation.y = ped.heading;
    }
  }

  private updatePatrolsAndHeat(dt: number) {
    const px = this.activeVehicle ? this.activeVehicle.physics.x : this.playerPos.x;
    const pz = this.activeVehicle ? this.activeVehicle.physics.z : this.playerPos.z;
    const inGarage = isInsideGarage(px, pz);

    const activeDesired = Math.min(3, this.heatState.stars);
    let anyInSight = false;
    let anyPinning = false;

    for (let i = 0; i < this.patrolCars.length; i++) {
      const pc = this.patrolCars[i];
      const shouldBeActive = i < activeDesired && !inGarage;

      if (shouldBeActive && !pc.active) {
        pc.active = true;
        pc.rig.group.visible = true;
        const spawnAngle = i * 2.1;
        pc.x = THREE.MathUtils.clamp(px + Math.cos(spawnAngle) * 38, -90, 65);
        pc.z = THREE.MathUtils.clamp(pz + Math.sin(spawnAngle) * 38, -90, 90);
      } else if (!shouldBeActive && pc.active) {
        pc.active = false;
        pc.rig.group.visible = false;
      }

      if (!pc.active) continue;

      // 3 Distinct Patrol Pursuit Policies:
      // 1. Interceptor: seeks player directly
      // 2. Predictor: leads ahead of player velocity vector
      // 3. Flanker: orbits onto player's flank
      let targetX = px;
      let targetZ = pz;
      if (pc.policy === 'predictor' && this.activeVehicle) {
        targetX += this.activeVehicle.physics.vx * 1.1;
        targetZ += this.activeVehicle.physics.vz * 1.1;
      } else if (pc.policy === 'flanker') {
        targetX += Math.cos(this.lastTime * 0.001) * 8;
        targetZ += Math.sin(this.lastTime * 0.001) * 8;
      }

      const dx = targetX - pc.x;
      const dz = targetZ - pc.z;
      const dist = Math.hypot(px - pc.x, pz - pc.z);

      if (dist < 48) anyInSight = true;
      const playerSpeed = this.activeVehicle ? this.activeVehicle.physics.speed : 2;
      if (dist < 4.5 && playerSpeed < 3.5) {
        anyPinning = true;
      }

      const desiredHeading = Math.atan2(-dx, -dz);
      let angleDiff = desiredHeading - pc.heading;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
      pc.heading += THREE.MathUtils.clamp(angleDiff, -2.8 * dt, 2.8 * dt);

      const patrolMaxSpeed = 19 + this.heatState.stars * 2.4;
      pc.speed = THREE.MathUtils.damp(
        pc.speed,
        dist > 3.2 ? patrolMaxSpeed : 2,
        4,
        dt,
      );

      pc.x += -Math.sin(pc.heading) * pc.speed * dt;
      pc.z += -Math.cos(pc.heading) * pc.speed * dt;

      // Alternate flashing siren lights
      const flash = Math.floor(performance.now() / 160) % 2 === 0;
      if (pc.rig.sirenLeft && pc.rig.sirenRight) {
        pc.rig.sirenLeft.scale.y = flash ? 0.24 : 0.12;
        pc.rig.sirenRight.scale.y = flash ? 0.12 : 0.24;
      }

      pc.rig.group.position.set(pc.x, 0, pc.z);
      pc.rig.group.rotation.y = pc.heading;

      // Bump collision with player car
      if (this.activeVehicle && dist < 2.7) {
        const nx = (px - pc.x) / (dist || 1);
        const nz = (pz - pc.z) / (dist || 1);
        this.activeVehicle.physics.x = pc.x + nx * 2.85;
        this.activeVehicle.physics.z = pc.z + nz * 2.85;
        this.triggerCollisionEffects(px, pz, false, this.activeVehicle, false);
      }
    }

    this.heatState = updateHeatState(this.heatState, {
      inGarage,
      patrolInSight: anyInSight,
      pinnedByPatrol: anyPinning,
      dt,
    });

    if (this.heatState.stars > 0) {
      this.sirenTimer += dt;
      if (this.sirenTimer > 1.8) {
        this.sirenTimer = 0;
        this.sound.playSirenBlip();
      }
    }

    // Check if pulled over / busted
    if (this.heatState.bustedProgress >= 1) {
      this.handleBusted();
    }
  }

  private handleBusted() {
    this.sound.playMissionFail();
    const fine = Math.min(this.saveData.money, 150);
    this.saveData.money -= fine;
    this.activeMission = null;
    this.activeWaypointMesh.visible = false;
    this.chaseTargetCar.rig.group.visible = false;

    this.outcomeModal = {
      type: 'defeat',
      title: 'PULLED OVER!',
      subtitle: `Coast Patrol impounded your ride and issued a $${fine} traffic citation.`,
      missionTitle: 'Traffic Attention LevelMaxed',
      reward: 0,
      clearTime: 0,
      completedCount: this.saveData.completedMissions.length,
    };
    this.gameState = 'gameover';
    document.body.dataset.state = 'gameover';
    this.emitHudSnapshot();
  }

  private updateMissions(dt: number) {
    // Animate mission beacon rings
    const pulse = 1 + Math.sin(performance.now() * 0.004) * 0.1;
    this.missionBeacons.forEach((group) => {
      group.visible = !this.activeMission;
      group.scale.set(pulse, 1, pulse);
    });

    if (!this.activeMission) return;

    this.activeMission.timeLeft -= dt;
    this.activeMission.elapsed += dt;

    if (this.activeMission.timeLeft <= 0) {
      // Mission failed: time expired
      const failedDef = this.activeMission.def;
      this.activeMission = null;
      this.activeWaypointMesh.visible = false;
      this.chaseTargetCar.rig.group.visible = false;
      this.sound.playMissionFail();
      this.outcomeModal = {
        type: 'defeat',
        title: 'TIME EXPIRED',
        subtitle: 'You ran out of time before completing the contract.',
        missionTitle: failedDef.title,
        reward: 0,
        clearTime: failedDef.timeLimit,
        completedCount: this.saveData.completedMissions.length,
      };
      this.gameState = 'gameover';
      document.body.dataset.state = 'gameover';
      this.emitHudSnapshot();
      return;
    }

    const px = this.activeVehicle ? this.activeVehicle.physics.x : this.playerPos.x;
    const pz = this.activeVehicle ? this.activeVehicle.physics.z : this.playerPos.z;
    const m = this.activeMission;

    if (m.def.type === 'chase') {
      // Update fleeing rogue coupe along loop
      const ct = this.chaseTargetCar;
      ct.hitCooldown = Math.max(0, ct.hitCooldown - dt);
      const targetWp = m.def.waypoints[ct.wpIdx];
      const dx = targetWp.x - ct.x;
      const dz = targetWp.z - ct.z;
      const distToWp = Math.hypot(dx, dz);
      if (distToWp < 5) {
        ct.wpIdx = (ct.wpIdx + 1) % m.def.waypoints.length;
      }
      ct.heading = Math.atan2(-dx, -dz);
      ct.x += -Math.sin(ct.heading) * 18.5 * dt;
      ct.z += -Math.cos(ct.heading) * 18.5 * dt;
      ct.rig.group.position.set(ct.x, 0, ct.z);
      ct.rig.group.rotation.y = ct.heading;

      const distToPlayer = Math.hypot(px - ct.x, pz - ct.z);
      if (distToPlayer < 3.6 && ct.hitCooldown <= 0) {
        ct.hitCooldown = 1.2;
        m.chaseHits += 1;
        this.sound.playCheckpoint();
        this.cameraTrauma = 0.5;
        this.spawnParticles(ct.x, 1.0, ct.z, 18, 0xf59e0b, 6, 1.2);
        if (m.chaseHits >= 3) {
          this.completeActiveMission();
        }
      }
      return;
    }

    // Standard waypoint-based missions (Delivery, Race, Time Trial, Taxi, Collect)
    const wp = m.def.waypoints[m.waypointIdx];
    this.activeWaypointMesh.position.set(wp.x, 0.1, wp.z);
    this.activeWaypointMesh.rotation.y += dt * 1.5;

    const distToWp = Math.hypot(px - wp.x, pz - wp.z);
    if (distToWp < 4.8) {
      m.waypointIdx += 1;
      this.spawnParticles(wp.x, 1.2, wp.z, 20, 0x10b981, 6, 1.2);
      if (m.waypointIdx >= m.def.waypoints.length) {
        this.completeActiveMission();
      } else {
        this.sound.playCheckpoint();
        const nextWp = m.def.waypoints[m.waypointIdx];
        this.activeWaypointMesh.position.set(nextWp.x, 0.1, nextWp.z);
      }
    }
  }

  private completeActiveMission() {
    if (!this.activeMission) return;
    const { def, elapsed } = this.activeMission;
    this.activeMission = null;
    this.activeWaypointMesh.visible = false;
    this.chaseTargetCar.rig.group.visible = false;

    this.saveData.money += def.reward;
    if (!this.saveData.completedMissions.includes(def.id)) {
      this.saveData.completedMissions.push(def.id);
    }
    this.saveData.tutorialCompleted = true;
    this.tutorialStep = 4;

    this.sound.playMissionSuccess();
    this.outcomeModal = {
      type: 'victory',
      title: 'CONTRACT COMPLETE!',
      subtitle: `${def.title} cleared in ${Math.round(elapsed)}s.`,
      missionTitle: def.title,
      reward: def.reward,
      clearTime: Math.round(elapsed),
      completedCount: this.saveData.completedMissions.length,
    };
    this.gameState = 'gameover';
    document.body.dataset.state = 'gameover';
    this.emitHudSnapshot();
  }

  private updateParticles(dt: number) {
    let dirty = false;
    for (let i = 0; i < this.PARTICLE_CAPACITY; i++) {
      const p = this.particlePool[i];
      if (!p.active) continue;
      dirty = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _mat4.makeTranslation(0, -50, 0);
        this.particleMesh.setMatrixAt(i, _mat4);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy -= 9.8 * dt;

      const t = 1 - p.life / p.maxLife;
      const s = p.size * t;
      _v1.set(p.x, Math.max(0.05, p.y), p.z);
      _quat.identity();
      _scale.set(s, s, s);
      _mat4.compose(_v1, _quat, _scale);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, _color.setHex(p.colorHex));
    }

    if (dirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) {
        this.particleMesh.instanceColor.needsUpdate = true;
      }
    }
  }

  private updateCamera(dt: number) {
    const isDriving = Boolean(this.activeVehicle);
    const targetX = isDriving ? this.activeVehicle!.physics.x : this.playerPos.x;
    const targetZ = isDriving ? this.activeVehicle!.physics.z : this.playerPos.z;
    const heading = isDriving
      ? this.activeVehicle!.physics.heading
      : this.playerHeading;
    const mode = this.saveData.settings.cameraMode;

    let distBack = isDriving ? 9.2 : 6.2;
    let heightUp = isDriving ? 4.2 : 3.1;
    if (mode === 'close') {
      distBack *= 0.68;
      heightUp *= 0.75;
    } else if (mode === 'top') {
      distBack = 4.0;
      heightUp = 22.0;
    }

    let desiredX = targetX + Math.sin(heading) * distBack;
    let desiredY = heightUp;
    let desiredZ = targetZ + Math.cos(heading) * distBack;

    // Camera wall pull-in collision check against building AABBs
    for (const b of this.buildings) {
      if (
        desiredX > b.minX - 0.8 &&
        desiredX < b.maxX + 0.8 &&
        desiredZ > b.minZ - 0.8 &&
        desiredZ < b.maxZ + 0.8
      ) {
        desiredX = THREE.MathUtils.lerp(desiredX, targetX, 0.55);
        desiredZ = THREE.MathUtils.lerp(desiredZ, targetZ, 0.55);
        desiredY += 2.2;
      }
    }

    const dampFactor = 1 - Math.exp(-9.5 * dt);
    this.camPos.x = THREE.MathUtils.lerp(this.camPos.x, desiredX, dampFactor);
    this.camPos.y = THREE.MathUtils.lerp(this.camPos.y, desiredY, dampFactor);
    this.camPos.z = THREE.MathUtils.lerp(this.camPos.z, desiredZ, dampFactor);

    const lookAhead = isDriving ? 3.5 : 1.8;
    const desiredLookX = targetX - Math.sin(heading) * lookAhead;
    const desiredLookY = isDriving ? 1.2 : 1.4;
    const desiredLookZ = targetZ - Math.cos(heading) * lookAhead;

    this.camLook.x = THREE.MathUtils.lerp(this.camLook.x, desiredLookX, dampFactor * 1.2);
    this.camLook.y = THREE.MathUtils.lerp(this.camLook.y, desiredLookY, dampFactor * 1.2);
    this.camLook.z = THREE.MathUtils.lerp(this.camLook.z, desiredLookZ, dampFactor * 1.2);

    // Apply decaying trauma * trauma rotational/positional camera shake
    const shake = this.cameraTrauma * this.cameraTrauma * 0.45;
    const sx = (Math.random() - 0.5) * shake;
    const sy = (Math.random() - 0.5) * shake;

    this.camera.position.set(
      this.camPos.x + sx,
      this.camPos.y + sy,
      this.camPos.z,
    );
    this.camera.lookAt(this.camLook);

    // Subtle speed FOV widening
    const speedRatio = isDriving
      ? Math.min(this.activeVehicle!.physics.speed / 42, 1)
      : 0;
    const targetFov = 60 + speedRatio * 12;
    if (Math.abs(this.camera.fov - targetFov) > 0.2) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, dt * 6);
      this.camera.updateProjectionMatrix();
    }
  }

  public getHudSnapshot(): HudSnapshot {
    const isDriving = Boolean(this.activeVehicle);
    const px = isDriving ? this.activeVehicle!.physics.x : this.playerPos.x;
    const pz = isDriving ? this.activeVehicle!.physics.z : this.playerPos.z;
    const pHeading = isDriving
      ? this.activeVehicle!.physics.heading
      : this.playerHeading;
    const speedMph = isDriving
      ? Math.round(this.activeVehicle!.physics.speed * 2.24)
      : Math.round(Math.hypot(this.playerVel.x, this.playerVel.z) * 2.24);

    let targetWaypoint: { x: number; z: number } | null = null;
    if (this.activeMission) {
      if (this.activeMission.def.type === 'chase') {
        targetWaypoint = {
          x: this.chaseTargetCar.x,
          z: this.chaseTargetCar.z,
        };
      } else {
        targetWaypoint =
          this.activeMission.def.waypoints[this.activeMission.waypointIdx] ?? null;
      }
    }

    const nearMisDef = this.nearMissionId
      ? MISSIONS.find((m) => m.id === this.nearMissionId)
      : null;

    return {
      gameState: this.gameState,
      money: this.saveData.money,
      speedMph,
      isDriving,
      activeVehicleName: isDriving
        ? VEHICLE_SPECS[this.activeVehicle!.type].name
        : 'On Foot',
      activeVehicleType: isDriving ? this.activeVehicle!.type : null,
      nearVehicleName: this.nearVehicle
        ? VEHICLE_SPECS[this.nearVehicle.type].name
        : null,
      nearMissionId: this.nearMissionId,
      nearMissionTitle: nearMisDef ? nearMisDef.title : null,
      inGarage: isInsideGarage(px, pz),
      isSwimming: !isDriving && isInShallowWater(px, pz),
      district: getDistrictName(px, pz),
      heatStars: this.heatState.stars,
      heatPoints: Math.round(this.heatState.points),
      bustedProgress: this.heatState.bustedProgress,
      activeMission: this.activeMission
        ? {
            id: this.activeMission.def.id,
            title: this.activeMission.def.title,
            description: this.activeMission.def.description,
            timeLeft: Math.ceil(this.activeMission.timeLeft),
            waypointIndex: this.activeMission.waypointIdx + 1,
            totalWaypoints: this.activeMission.def.waypoints.length,
            chaseHits: this.activeMission.chaseHits,
          }
        : null,
      outcomeModal: this.outcomeModal,
      playerX: px,
      playerZ: pz,
      playerHeading: pHeading,
      targetWaypoint,
      timeOfDay: this.timeOfDay,
      isRaining: this.isRaining,
      radioStationIdx: this.radioStationIdx,
      tutorialStep: this.saveData.tutorialCompleted ? 4 : this.tutorialStep,
    };
  }

  private emitHudSnapshot() {
    this.onHudUpdate(this.getHudSnapshot());
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.dispose();
  }
}
