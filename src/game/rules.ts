export type VehicleType = 'compact' | 'sports' | 'pickup' | 'motorbike';

export type MissionType =
  | 'delivery'
  | 'race'
  | 'timetrial'
  | 'taxi'
  | 'chase'
  | 'collect';

export interface Vec2 {
  x: number;
  z: number;
}

export interface VehicleSpec {
  id: VehicleType;
  name: string;
  tagline: string;
  maxSpeed: number; // m/s (displayed as MPH * 2.2)
  reverseSpeed: number;
  acceleration: number;
  braking: number;
  turnRate: number;
  driftGrip: number;
  normalGrip: number;
  price: number;
  defaultColor: string;
}

export interface MissionDefinition {
  id: string;
  title: string;
  type: MissionType;
  district: string;
  description: string;
  startPos: Vec2;
  timeLimit: number;
  reward: number;
  waypoints: Vec2[];
  requiresVehicle?: boolean;
}

export interface ShopItem {
  id: string;
  category: 'car' | 'paint' | 'clothing';
  name: string;
  description: string;
  price: number;
  value: string;
}

export interface GameSettings {
  graphicsQuality: 'low' | 'medium' | 'high';
  volume: number;
  muted: boolean;
  cameraMode: 'far' | 'close' | 'top';
}

export interface SaveData {
  money: number;
  completedMissions: string[];
  ownedVehicles: VehicleType[];
  ownedPaints: string[];
  ownedClothing: string[];
  activePaint: string;
  activeClothing: string;
  settings: GameSettings;
  tutorialCompleted: boolean;
}

export interface VehiclePhysicsState {
  x: number;
  z: number;
  vx: number;
  vz: number;
  heading: number;
  speed: number;
  drifting: boolean;
  dentLevel: number;
}

export interface HeatState {
  points: number; // 0..500
  stars: number; // 0..5
  cooldownTimer: number; // seconds out of sight
  bustedProgress: number; // 0..1
}

export const WORLD_BOUNDS = {
  minX: -135,
  maxX: 135,
  minZ: -135,
  maxZ: 135,
  waterLineX: 78, // X >= 78 is shallow beach water along the East coast
  bayouCenter: { x: -78, z: 22, radius: 26 },
  garagePos: { x: 18, z: 22, radius: 7.5 },
};

export const VEHICLE_SPECS: Record<VehicleType, VehicleSpec> = {
  compact: {
    id: 'compact',
    name: 'Breeze Coupe',
    tagline: 'Nimble coastal cruiser with balanced grip',
    maxSpeed: 29,
    reverseSpeed: 11,
    acceleration: 20,
    braking: 26,
    turnRate: 2.65,
    driftGrip: 0.9,
    normalGrip: 0.78,
    price: 0,
    defaultColor: '#06b6d4',
  },
  sports: {
    id: 'sports',
    name: 'Vice GT',
    tagline: 'Twin-turbo wedge built for Ocean Drive drifts',
    maxSpeed: 42,
    reverseSpeed: 14,
    acceleration: 29,
    braking: 32,
    turnRate: 2.95,
    driftGrip: 0.94,
    normalGrip: 0.8,
    price: 1200,
    defaultColor: '#f43f5e',
  },
  pickup: {
    id: 'pickup',
    name: 'Gator Hauler',
    tagline: 'Heavy-duty bayou 4x4 that shrugs off bumps',
    maxSpeed: 26,
    reverseSpeed: 10,
    acceleration: 18,
    braking: 24,
    turnRate: 2.2,
    driftGrip: 0.86,
    normalGrip: 0.75,
    price: 800,
    defaultColor: '#f59e0b',
  },
  motorbike: {
    id: 'motorbike',
    name: 'Neon Pulse 900',
    tagline: 'Ultra-agile street bike with instant launch',
    maxSpeed: 39,
    reverseSpeed: 9,
    acceleration: 34,
    braking: 30,
    turnRate: 3.45,
    driftGrip: 0.91,
    normalGrip: 0.82,
    price: 1000,
    defaultColor: '#a855f7',
  },
};

export const MISSIONS: MissionDefinition[] = [
  {
    id: 'mission_delivery',
    title: 'Flamingo Express',
    type: 'delivery',
    district: 'Starlight Plaza',
    description: 'Deliver 3 chilled neon-berry crates along the Boardwalk before the ice melts.',
    startPos: { x: -12, z: 16 },
    timeLimit: 75,
    reward: 650,
    waypoints: [
      { x: 42, z: 12 },
      { x: 52, z: -22 },
      { x: 42, z: -56 },
    ],
  },
  {
    id: 'mission_race',
    title: 'Ocean Drive Sprint',
    type: 'race',
    district: 'Ocean Beach',
    description: 'Blaze through 5 coastal & downtown neon gates to set the course record.',
    startPos: { x: 42, z: 28 },
    timeLimit: 85,
    reward: 1100,
    waypoints: [
      { x: 42, z: -12 },
      { x: 42, z: -60 },
      { x: 0, z: -60 },
      { x: -36, z: -20 },
      { x: 0, z: 28 },
    ],
  },
  {
    id: 'mission_timetrial',
    title: 'Marina Causeway Blitz',
    type: 'timetrial',
    district: 'Sunset Marina',
    description: 'Beat the sunset clock from the Marina Pier all the way to Gator Bayou Outlook.',
    startPos: { x: 46, z: 58 },
    timeLimit: 65,
    reward: 900,
    waypoints: [
      { x: 12, z: 60 },
      { x: -36, z: 45 },
      { x: -66, z: 16 },
    ],
  },
  {
    id: 'mission_taxi',
    title: 'Boardwalk VIP Fare',
    type: 'taxi',
    district: 'Ocean Boardwalk',
    description: 'Pick up DJ Solaris by the Ferris Wheel and drop him off at the Neon Spire Hotel.',
    startPos: { x: 24, z: -18 },
    timeLimit: 80,
    reward: 800,
    waypoints: [
      { x: 54, z: -28 }, // Pickup VIP
      { x: 0, z: -54 },  // Dropoff Downtown Penthouse
    ],
  },
  {
    id: 'mission_chase',
    title: 'Intercept the Courier',
    type: 'chase',
    district: 'Vice Bay Downtown',
    description: 'Track down the rogue gold coupe and tag it 3 times to recover the synth master tape.',
    startPos: { x: -16, z: -24 },
    timeLimit: 90,
    reward: 1350,
    waypoints: [
      { x: 0, z: -48 },
      { x: 36, z: -36 },
      { x: 36, z: 24 },
      { x: -36, z: 24 },
    ],
  },
  {
    id: 'mission_collect',
    title: 'Lost Neon Stashes',
    type: 'collect',
    district: 'Gator Bayou Park',
    description: 'Collect all 4 glowing synth-caches scattered around the Bayou and Central Plaza.',
    startPos: { x: -42, z: 14 },
    timeLimit: 95,
    reward: 950,
    waypoints: [
      { x: -64, z: 26 },
      { x: -58, z: -8 },
      { x: -24, z: -14 },
      { x: 6, z: 4 },
    ],
  },
];

export const SHOP_ITEMS: ShopItem[] = [
  // Cars
  {
    id: 'car_compact',
    category: 'car',
    name: 'Breeze Coupe',
    description: 'Balanced starter coupe',
    price: 0,
    value: 'compact',
  },
  {
    id: 'car_pickup',
    category: 'car',
    name: 'Gator Hauler',
    description: 'Heavy-duty bayou pickup truck',
    price: 800,
    value: 'pickup',
  },
  {
    id: 'car_motorbike',
    category: 'car',
    name: 'Neon Pulse 900',
    description: 'High-acceleration street motorbike',
    price: 1000,
    value: 'motorbike',
  },
  {
    id: 'car_sports',
    category: 'car',
    name: 'Vice GT',
    description: 'Top-tier twin-turbo supercar',
    price: 1200,
    value: 'sports',
  },
  // Paint Colors
  {
    id: 'paint_cyan',
    category: 'paint',
    name: 'Miami Electric Cyan',
    description: 'Signature coastal turquoise finish',
    price: 0,
    value: '#06b6d4',
  },
  {
    id: 'paint_magenta',
    category: 'paint',
    name: 'Flamingo Neon Pink',
    description: 'High-gloss hot magenta metallic coat',
    price: 250,
    value: '#f43f5e',
  },
  {
    id: 'paint_gold',
    category: 'paint',
    name: 'Solaris Sunset Gold',
    description: '24k metallic amber pearl respray',
    price: 350,
    value: '#f59e0b',
  },
  {
    id: 'paint_lime',
    category: 'paint',
    name: 'Key Lime Surge',
    description: 'Vibrant tropical green flake',
    price: 300,
    value: '#10b981',
  },
  {
    id: 'paint_violet',
    category: 'paint',
    name: 'Synthwave Violet',
    description: 'Midnight ultraviolet mirror finish',
    price: 400,
    value: '#a855f7',
  },
  // Clothing Outfits
  {
    id: 'cloth_tropics',
    category: 'clothing',
    name: 'Sunset Tropics Shirt',
    description: 'Turquoise palm-breeze casual wear',
    price: 0,
    value: '#06b6d4',
  },
  {
    id: 'cloth_vice',
    category: 'clothing',
    name: 'Vice Pastel Blazer',
    description: 'Crisp flamingo pink boulevard suit',
    price: 300,
    value: '#f43f5e',
  },
  {
    id: 'cloth_racer',
    category: 'clothing',
    name: 'Apex Gold Jacket',
    description: 'Reflective street-racer jacket',
    price: 450,
    value: '#f59e0b',
  },
  {
    id: 'cloth_night',
    category: 'clothing',
    name: 'Outrun Cyber Vest',
    description: 'Neon purple synth-runner outfit',
    price: 500,
    value: '#a855f7',
  },
];

export const DEFAULT_SAVE_DATA: SaveData = {
  money: 500,
  completedMissions: [],
  ownedVehicles: ['compact'],
  ownedPaints: ['#06b6d4'],
  ownedClothing: ['#06b6d4'],
  activePaint: '#06b6d4',
  activeClothing: '#06b6d4',
  settings: {
    graphicsQuality: 'high',
    volume: 0.75,
    muted: false,
    cameraMode: 'far',
  },
  tutorialCompleted: false,
};

export const STORAGE_KEY = 'neon_coast_save_v1';

export function loadSaveData(storage?: Pick<Storage, 'getItem'>): SaveData {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return structuredClone(DEFAULT_SAVE_DATA);
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_SAVE_DATA);
    const parsed = JSON.parse(raw);
    return {
      ...structuredClone(DEFAULT_SAVE_DATA),
      ...parsed,
      settings: {
        ...DEFAULT_SAVE_DATA.settings,
        ...(parsed.settings || {}),
      },
    };
  } catch {
    return structuredClone(DEFAULT_SAVE_DATA);
  }
}

export function saveGameData(
  data: SaveData,
  storage?: Pick<Storage, 'setItem'>,
): boolean {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return false;
    store.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function getDistrictName(x: number, z: number): string {
  if (x >= 55 && z <= 30) return 'Ocean Beach & Boardwalk';
  if (x >= 35 && z > 30) return 'Sunset Marina';
  if (x <= -45) return 'Gator Bayou Park';
  if (z <= -15 && x > -45 && x < 55) return 'Vice Bay Downtown';
  if (Math.abs(x) > 95 || Math.abs(z) > 95) return 'Palm Causeway Highway';
  return 'Starlight Customs Plaza';
}

export function isInShallowWater(x: number, z: number): boolean {
  if (x >= WORLD_BOUNDS.waterLineX) return true;
  const dx = x - WORLD_BOUNDS.bayouCenter.x;
  const dz = z - WORLD_BOUNDS.bayouCenter.z;
  return dx * dx + dz * dz < WORLD_BOUNDS.bayouCenter.radius * WORLD_BOUNDS.bayouCenter.radius;
}

export function isInsideGarage(x: number, z: number): boolean {
  const dx = x - WORLD_BOUNDS.garagePos.x;
  const dz = z - WORLD_BOUNDS.garagePos.z;
  return dx * dx + dz * dz <= WORLD_BOUNDS.garagePos.radius * WORLD_BOUNDS.garagePos.radius;
}

export function stepVehiclePhysics(
  state: VehiclePhysicsState,
  spec: VehicleSpec,
  input: {
    throttle: number; // -1..1
    steer: number; // -1..1
    handbrake: boolean;
    boost: boolean;
  },
  dt: number,
): VehiclePhysicsState {
  const clampedDt = Math.min(Math.max(dt, 0), 0.05);
  let { x, z, vx, vz, heading, dentLevel } = state;

  const forwardX = -Math.sin(heading);
  const forwardZ = -Math.cos(heading);
  const rightX = Math.cos(heading);
  const rightZ = -Math.sin(heading);

  const forwardSpeed = vx * forwardX + vz * forwardZ;
  const lateralSpeed = vx * rightX + vz * rightZ;

  const boostMult = input.boost && input.throttle > 0 ? 1.25 : 1.0;
  const effectiveMaxSpeed = spec.maxSpeed * boostMult;

  let nextForward = forwardSpeed;
  if (input.throttle > 0) {
    nextForward += spec.acceleration * boostMult * input.throttle * clampedDt;
    nextForward = Math.min(nextForward, effectiveMaxSpeed);
  } else if (input.throttle < 0) {
    if (forwardSpeed > 1.5) {
      nextForward += spec.braking * input.throttle * clampedDt;
    } else {
      nextForward += spec.acceleration * 0.65 * input.throttle * clampedDt;
      nextForward = Math.max(nextForward, -spec.reverseSpeed);
    }
  } else {
    // Natural rolling resistance
    const drag = Math.exp(-2.2 * clampedDt);
    nextForward *= drag;
    if (Math.abs(nextForward) < 0.05) nextForward = 0;
  }

  if (input.handbrake) {
    nextForward *= Math.exp(-3.2 * clampedDt);
  }

  // Steering scales with movement so car doesn't spin in place
  const speedFactor = Math.min(Math.abs(nextForward) / 4.5, 1.0);
  const reverseSign = nextForward >= -0.2 ? 1 : -1;
  const driftTurnBoost = input.handbrake ? 1.32 : 1.0;
  if (speedFactor > 0.02) {
    heading +=
      input.steer *
      spec.turnRate *
      driftTurnBoost *
      speedFactor *
      reverseSign *
      clampedDt;
  }

  const newForwardX = -Math.sin(heading);
  const newForwardZ = -Math.cos(heading);
  const newRightX = Math.cos(heading);
  const newRightZ = -Math.sin(heading);

  // Lateral grip: handbrake allows wider drift slip
  const grip = input.handbrake ? spec.driftGrip : spec.normalGrip;
  const nextLateral = lateralSpeed * Math.pow(grip, clampedDt * 60);

  vx = newForwardX * nextForward + newRightX * nextLateral;
  vz = newForwardZ * nextForward + newRightZ * nextLateral;

  x = Math.max(WORLD_BOUNDS.minX, Math.min(WORLD_BOUNDS.maxX, x + vx * clampedDt));
  z = Math.max(WORLD_BOUNDS.minZ, Math.min(WORLD_BOUNDS.maxZ, z + vz * clampedDt));

  const speed = Math.hypot(vx, vz);
  const drifting =
    (input.handbrake && speed > 6) || (Math.abs(nextLateral) > 3.2 && speed > 10);

  return {
    x,
    z,
    vx,
    vz,
    heading,
    speed,
    drifting,
    dentLevel,
  };
}

export function calculateStarsFromPoints(points: number): number {
  const clamped = Math.max(0, Math.min(500, points));
  if (clamped < 40) return 0;
  if (clamped < 120) return 1;
  if (clamped < 220) return 2;
  if (clamped < 330) return 3;
  if (clamped < 430) return 4;
  return 5;
}

export function updateHeatState(
  state: HeatState,
  params: {
    addedPoints?: number;
    inGarage?: boolean;
    patrolInSight?: boolean;
    pinnedByPatrol?: boolean;
    dt: number;
  },
): HeatState {
  if (params.inGarage) {
    return {
      points: 0,
      stars: 0,
      cooldownTimer: 0,
      bustedProgress: 0,
    };
  }

  let points = Math.max(0, Math.min(500, state.points + (params.addedPoints ?? 0)));
  let cooldownTimer = state.cooldownTimer;
  let bustedProgress = state.bustedProgress;

  if (points > 0) {
    if (params.patrolInSight) {
      cooldownTimer = 0;
    } else {
      cooldownTimer += params.dt;
      if (cooldownTimer >= 4.0) {
        points = Math.max(0, points - 28 * params.dt);
      }
    }
  } else {
    cooldownTimer = 0;
  }

  const stars = calculateStarsFromPoints(points);
  if (stars === 0) {
    points = 0;
    bustedProgress = 0;
  } else if (params.pinnedByPatrol) {
    bustedProgress = Math.min(1, bustedProgress + params.dt / 3.5);
  } else {
    bustedProgress = Math.max(0, bustedProgress - params.dt * 0.5);
  }

  return {
    points,
    stars,
    cooldownTimer,
    bustedProgress,
  };
}

export function purchaseShopItem(
  save: SaveData,
  item: ShopItem,
): { success: boolean; reason?: string; nextSave: SaveData } {
  const isOwned =
    (item.category === 'car' && save.ownedVehicles.includes(item.value as VehicleType)) ||
    (item.category === 'paint' && save.ownedPaints.includes(item.value)) ||
    (item.category === 'clothing' && save.ownedClothing.includes(item.value));

  if (isOwned) {
    const nextSave = structuredClone(save);
    if (item.category === 'paint') nextSave.activePaint = item.value;
    if (item.category === 'clothing') nextSave.activeClothing = item.value;
    return { success: true, nextSave };
  }

  if (save.money < item.price) {
    return {
      success: false,
      reason: 'Insufficient cash',
      nextSave: save,
    };
  }

  const nextSave = structuredClone(save);
  nextSave.money -= item.price;

  if (item.category === 'car') {
    nextSave.ownedVehicles.push(item.value as VehicleType);
  } else if (item.category === 'paint') {
    nextSave.ownedPaints.push(item.value);
    nextSave.activePaint = item.value;
  } else if (item.category === 'clothing') {
    nextSave.ownedClothing.push(item.value);
    nextSave.activeClothing = item.value;
  }

  return { success: true, nextSave };
}
