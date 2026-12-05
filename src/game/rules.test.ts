import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VEHICLE_SPECS,
  MISSIONS,
  SHOP_ITEMS,
  DEFAULT_SAVE_DATA,
  stepVehiclePhysics,
  calculateStarsFromPoints,
  updateHeatState,
  purchaseShopItem,
  getDistrictName,
  isInShallowWater,
  isInsideGarage,
  loadSaveData,
  saveGameData,
} from './rules';

test('vehicle catalog has all 4 required vehicle types with distinct handling', () => {
  assert.ok(VEHICLE_SPECS.compact);
  assert.ok(VEHICLE_SPECS.sports);
  assert.ok(VEHICLE_SPECS.pickup);
  assert.ok(VEHICLE_SPECS.motorbike);
  assert.ok(VEHICLE_SPECS.sports.maxSpeed > VEHICLE_SPECS.compact.maxSpeed);
  assert.ok(VEHICLE_SPECS.motorbike.turnRate > VEHICLE_SPECS.pickup.turnRate);
});

test('missions catalog includes all 6 required mission archetypes', () => {
  assert.equal(MISSIONS.length, 6);
  const types = new Set(MISSIONS.map((m) => m.type));
  assert.ok(types.has('delivery'));
  assert.ok(types.has('race'));
  assert.ok(types.has('timetrial'));
  assert.ok(types.has('taxi'));
  assert.ok(types.has('chase'));
  assert.ok(types.has('collect'));
});

test('stepVehiclePhysics accelerates forward and clamps max speed', () => {
  let state = {
    x: 0,
    z: 0,
    vx: 0,
    vz: 0,
    heading: 0,
    speed: 0,
    drifting: false,
    dentLevel: 0,
  };

  for (let i = 0; i < 40; i++) {
    state = stepVehiclePhysics(
      state,
      VEHICLE_SPECS.sports,
      { throttle: 1, steer: 0, handbrake: false, boost: false },
      0.05,
    );
  }

  assert.ok(state.speed > 20);
  assert.ok(state.speed <= VEHICLE_SPECS.sports.maxSpeed + 0.01);
  assert.ok(state.z < 0); // heading 0 moves toward -Z
});

test('heat system escalates 1-5 stars and clears immediately inside garage', () => {
  assert.equal(calculateStarsFromPoints(0), 0);
  assert.equal(calculateStarsFromPoints(60), 1);
  assert.equal(calculateStarsFromPoints(150), 2);
  assert.equal(calculateStarsFromPoints(260), 3);
  assert.equal(calculateStarsFromPoints(360), 4);
  assert.equal(calculateStarsFromPoints(460), 5);

  let heat = { points: 0, stars: 0, cooldownTimer: 0, bustedProgress: 0 };
  heat = updateHeatState(heat, { addedPoints: 160, patrolInSight: true, dt: 0.1 });
  assert.equal(heat.stars, 2);

  // Decay when out of sight for > 4s
  heat = updateHeatState(heat, { patrolInSight: false, dt: 5.0 });
  assert.ok(heat.points < 160);

  // Garage clears heat completely
  heat = updateHeatState(heat, { inGarage: true, dt: 0.1 });
  assert.equal(heat.stars, 0);
  assert.equal(heat.points, 0);
});

test('economy purchaseShopItem deducts money and unlocks vehicles, paint, and clothing', () => {
  let save = structuredClone(DEFAULT_SAVE_DATA);
  save.money = 1500;

  const paintItem = SHOP_ITEMS.find((i) => i.id === 'paint_magenta')!;
  const res1 = purchaseShopItem(save, paintItem);
  assert.equal(res1.success, true);
  assert.equal(res1.nextSave.money, 1250);
  assert.equal(res1.nextSave.activePaint, '#f43f5e');

  const expensiveCar = SHOP_ITEMS.find((i) => i.id === 'car_sports')!;
  const res2 = purchaseShopItem(res1.nextSave, expensiveCar);
  assert.equal(res2.success, true);
  assert.equal(res2.nextSave.money, 50);
  assert.ok(res2.nextSave.ownedVehicles.includes('sports'));
});

test('world geography helpers detect water, garage, and districts', () => {
  assert.equal(isInShallowWater(92, 0), true);
  assert.equal(isInShallowWater(0, 0), false);
  assert.equal(isInsideGarage(18, 22), true);
  assert.equal(isInsideGarage(-50, -50), false);
  assert.equal(getDistrictName(70, -10), 'Ocean Beach & Boardwalk');
  assert.equal(getDistrictName(0, -45), 'Vice Bay Downtown');
  assert.equal(getDistrictName(-70, 15), 'Gator Bayou Park');
});

test('saveGameData and loadSaveData persist cleanly with mock storage', () => {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };

  const customSave = {
    ...structuredClone(DEFAULT_SAVE_DATA),
    money: 4200,
    completedMissions: ['mission_delivery'],
  };
  assert.equal(saveGameData(customSave, mockStorage), true);

  const loaded = loadSaveData(mockStorage);
  assert.equal(loaded.money, 4200);
  assert.deepEqual(loaded.completedMissions, ['mission_delivery']);
});
