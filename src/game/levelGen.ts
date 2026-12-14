import {
  ASCENT_START_FLOOR,
  ChapterTheme,
  ClassCoinInstance,
  FINAL_FLOOR,
  FoodMutation,
  FuelCanInstance,
  getFloorQuota,
  HOTEL_FINAL_FLOOR,
  LOOT_DEFS,
  LootInstance,
  LootType,
  MINE_START_FLOOR,
  MUTATION_DEFS,
  SIZE_VARIANTS,
} from './types';

export const CELL_SIZE = 5.0;

export interface AABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface DoorInstance {
  id: number;
  x: number;
  z: number;
  rotY: number;
  swingDir: number;
  zoneId: number;
  doorNumber?: number;
  isCoinRoom?: boolean;
  isGreenDoor?: boolean;
  isOpen: boolean;
  locked: boolean;
  isHidden: boolean;
  collider: AABB;
}

export interface DrawerInstance {
  id: number;
  x: number;
  z: number;
  rotY: number;
  zoneId: number;
  opened: boolean;
  hasKey: boolean;
  keyTaken: boolean;
  containedLootId: number | null;
  containedCoins: number;
  containedFuel?: number;
}

export interface HideCabinetInstance {
  id: number;
  x: number;
  z: number;
  rotY: number;
  zoneId: number;
}

export interface HotelLamp {
  x: number;
  z: number;
  warmColor: number;
  baseIntensity: number;
}

export interface BreakerLeverInstance {
  id: number;
  x: number;
  z: number;
  rotY: number;
  pulled: boolean;
  zoneName: string;
}

export interface GeneratedFloor {
  floor: number;
  theme: ChapterTheme;
  quota: number;
  cells: Array<{
    gx: number;
    gz: number;
    cx: number;
    cz: number;
    isRoomCenter: boolean;
    isHallway: boolean;
  }>;
  cellSet: Set<string>;
  colliders: AABB[];
  /** O(1) spatial buckets keyed by `${gx},${gz}` */
  colliderBuckets: Map<string, AABB[]>;
  wallSegments: Array<{ x: number; z: number; w: number; d: number }>;
  pillars: Array<{ x: number; z: number }>;
  tables: Array<{ x: number; z: number; rotY: number }>;
  grates: Array<{ x: number; z: number }>;
  pipes: Array<{ x: number; z: number; rotY: number }>;
  lamps: HotelLamp[];
  doors: DoorInstance[];
  drawers: DrawerInstance[];
  hideCabinets?: HideCabinetInstance[];
  mineWaypoints?: Array<{ x: number; z: number }>;
  loot: LootInstance[];
  coins: ClassCoinInstance[];
  fuelCans?: FuelCanInstance[];
  fuelQuota?: number;
  gearPos?: { x: number; z: number } | null;
  ladderPos?: { x: number; z: number; rotY: number } | null;
  doorCheckpoints?: Map<number, { x: number; z: number; yaw: number }>;
  breakers?: BreakerLeverInstance[];
  banquetPos?: { x: number; z: number } | null;
}

function key(gx: number, gz: number): string {
  return `${gx},${gz}`;
}

function edgeKey(ax: number, az: number, bx: number, bz: number): string {
  if (ax < bx || (ax === bx && az < bz)) {
    return `${ax},${az}|${bx},${bz}`;
  }
  return `${bx},${bz}|${ax},${az}`;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function deriveMultiplayerFloorSeed(
  roomSeed: number,
  chapter: number,
  floor: number,
): number {
  const effectiveFloor = chapter === 2 ? 0 : floor;
  let h = (Math.imul(roomSeed | 0, 0x9e3779b1) ^ Math.imul(chapter | 0, 0x85ebca6b) ^ Math.imul(effectiveFloor | 0, 0xc2b2ae35)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0 || 1337;
}

function createMulberry32(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function withSeededRandom<T>(seed: number | undefined, fn: () => T): T {
  if (seed === undefined || !Number.isFinite(seed)) {
    return fn();
  }
  const prevRandom = Math.random;
  Math.random = createMulberry32(seed);
  try {
    return fn();
  } finally {
    Math.random = prevRandom;
  }
}

function rollSizeVariant(floor: number, boosted: boolean, luckBoost = 1) {
  if (luckBoost >= 100) return SIZE_VARIANTS[3]; // 100x 신화: 100% 거대
  const luckOffset = luckBoost >= 20 ? 0.85 : luckBoost >= 5 ? 0.45 : 0;
  const r = Math.random() + (boosted ? 0.25 : 0) + luckOffset + Math.min(0.18, (floor - 1) * 0.045);
  if (r < 0.16) return SIZE_VARIANTS[0]; // 미니
  if (r < 0.66) return SIZE_VARIANTS[1]; // 보통
  if (r < 0.94) return SIZE_VARIANTS[2]; // 특대
  return SIZE_VARIANTS[3]; // 거대
}

function rollMutation(floor: number, boosted: boolean, luckBoost = 1): FoodMutation {
  if (luckBoost >= 100) return 'cosmic'; // 100x 신화: 100% 코스믹 변이
  const mutChance =
    luckBoost >= 20
      ? 1.0
      : luckBoost >= 5
        ? 0.92
        : Math.min(0.68, (boosted ? 0.56 : 0.24) + (floor - 1) * 0.08);
  if (Math.random() > mutChance) return 'normal';
  const r = Math.random() + (luckBoost >= 20 ? 0.55 : luckBoost >= 5 ? 0.28 : 0);
  if (r < 0.36) return 'crimson';
  if (r < 0.66) return 'emerald';
  if (r < 0.88) return 'golden';
  return 'cosmic';
}

function buildFoodItem(
  id: number,
  type: LootType,
  floor: number,
  x: number,
  y: number,
  z: number,
  revealed: boolean,
  boosted: boolean,
  luckBoost = 1,
): LootInstance {
  const def = LOOT_DEFS[type];
  const size = rollSizeVariant(floor, boosted, luckBoost);
  const mutId = rollMutation(floor, boosted, luckBoost);
  const mut = MUTATION_DEFS[mutId];

  const parts = [size.label, mut.label ? `${mut.label} 변이` : '', def.name].filter(Boolean);
  const mineBonus = floor >= MINE_START_FLOOR ? 1.55 : 1.0;
  const value = Math.max(15, Math.round(def.value * size.multiplier * mut.multiplier * mineBonus));
  const weight = Number((def.weight * Math.min(1.5, 0.8 + size.scale * 0.2)).toFixed(3));

  return {
    id,
    type: def.type,
    mutation: mutId,
    sizeScale: size.scale,
    sizeLabel: size.label,
    name: parts.join(' '),
    value,
    weight,
    x,
    y,
    z,
    collected: false,
    deposited: false,
    revealed,
  };
}

export function generateFloorLayout(floor: number, luckBoost = 1, seed?: number): GeneratedFloor {
  return withSeededRandom(seed, () => {
  const theme: ChapterTheme = floor >= MINE_START_FLOOR ? 'mine' : 'hotel';
  const quota = getFloorQuota(floor);
  const zoneMap = new Map<string, number>(); // 0 = hallway/elevator, >= 1 = distinct hotel rooms
  const doorEdges = new Map<
    string,
    { roomGx: number; roomGz: number; hallGx: number; hallGz: number; zoneId: number }
  >();
  const roomCellsList: Array<{ gx: number; gz: number; zoneId: number }> = [];

  const inBounds = (gx: number, gz: number) =>
    gx >= -7 && gx <= 7 && gz >= 1 && gz <= 13;

  // 1. Elevator (0,0) & Hotel Corridor Spine + Cross Wings (zoneId = 0)
  zoneMap.set(key(0, 0), 0);
  const mainLen = Math.min(12, 8 + floor);
  for (let gz = 1; gz <= mainLen; gz++) {
    zoneMap.set(key(0, gz), 0);
  }

  const wingRows = [3, 7];
  if (mainLen >= 11) wingRows.push(11);

  const maxWing = Math.min(6, 3 + Math.floor((floor + 1) / 2));
  for (const wr of wingRows) {
    const westReach = Math.max(2, maxWing - (Math.random() < 0.35 ? 1 : 0));
    const eastReach = Math.max(2, maxWing - (Math.random() < 0.35 ? 1 : 0));
    for (let gx = -westReach; gx <= eastReach; gx++) {
      zoneMap.set(key(gx, wr), 0);
    }
  }

  // 2. Carve Many Enclosed Hotel Guest Rooms & Suites along every hallway
  const dirs: Array<[number, number]> = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  const candidates: Array<{ gx: number; gz: number; hallX: number; hallZ: number }> = [];
  for (let gx = -7; gx <= 7; gx++) {
    for (let gz = 1; gz <= 13; gz++) {
      if (zoneMap.has(key(gx, gz))) continue;
      for (const [dx, dz] of dirs) {
        const hx = gx + dx;
        const hz = gz + dz;
        if (hx === 0 && hz === 0) continue;
        if (zoneMap.get(key(hx, hz)) === 0) {
          candidates.push({ gx, gz, hallX: hx, hallZ: hz });
          break;
        }
      }
    }
  }

  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = candidates[i];
    candidates[i] = candidates[j];
    candidates[j] = tmp;
  }

  let nextZoneId = 1;
  const roomCenters = new Set<string>();
  const zoneDoorCounts = new Map<number, number>();
  const zoneCellsByZone = new Map<number, Array<{ gx: number; gz: number }>>();

  for (const cand of candidates) {
    const ck = key(cand.gx, cand.gz);
    if (zoneMap.has(ck)) continue;

    const zid = nextZoneId++;
    const assigned: Array<{ gx: number; gz: number }> = [{ gx: cand.gx, gz: cand.gz }];
    zoneMap.set(ck, zid);
    doorEdges.set(edgeKey(cand.gx, cand.gz, cand.hallX, cand.hallZ), {
      roomGx: cand.gx,
      roomGz: cand.gz,
      hallGx: cand.hallX,
      hallGz: cand.hallZ,
      zoneId: zid,
    });
    zoneDoorCounts.set(zid, 1);

    const shapeRoll = Math.random();
    if (shapeRoll < 0.22) {
      const stepX = cand.gx >= 0 ? 1 : -1;
      const stepZ = cand.gz > cand.hallZ ? 1 : -1;
      const bCells = [
        { gx: cand.gx + stepX, gz: cand.gz },
        { gx: cand.gx, gz: cand.gz + stepZ },
        { gx: cand.gx + stepX, gz: cand.gz + stepZ },
      ];
      if (bCells.every((b) => inBounds(b.gx, b.gz) && !zoneMap.has(key(b.gx, b.gz)))) {
        for (const b of bCells) {
          zoneMap.set(key(b.gx, b.gz), zid);
          assigned.push(b);
        }
        roomCenters.add(ck);
      }
    }

    if (assigned.length === 1 && shapeRoll < 0.56) {
      const awayX = cand.gx - cand.hallX;
      const awayZ = cand.gz - cand.hallZ;
      const tryList =
        awayX !== 0 || awayZ !== 0
          ? [
              { gx: cand.gx + awayX, gz: cand.gz + awayZ },
              { gx: cand.gx + (awayZ !== 0 ? 1 : 0), gz: cand.gz + (awayX !== 0 ? 1 : 0) },
              { gx: cand.gx - (awayZ !== 0 ? 1 : 0), gz: cand.gz - (awayX !== 0 ? 1 : 0) },
            ]
          : [];
      for (const ext of tryList) {
        if (inBounds(ext.gx, ext.gz) && !zoneMap.has(key(ext.gx, ext.gz))) {
          zoneMap.set(key(ext.gx, ext.gz), zid);
          assigned.push(ext);
          break;
        }
      }
    }

    if (assigned.length >= 2) {
      for (let i = 1; i < assigned.length; i++) {
        const ac = assigned[i];
        let addedDoor = false;
        for (const [dx, dz] of dirs) {
          const hx = ac.gx + dx;
          const hz = ac.gz + dz;
          if (hx === 0 && hz === 0) continue;
          if (zoneMap.get(key(hx, hz)) === 0 && Math.random() < 0.5) {
            doorEdges.set(edgeKey(ac.gx, ac.gz, hx, hz), {
              roomGx: ac.gx,
              roomGz: ac.gz,
              hallGx: hx,
              hallGz: hz,
              zoneId: zid,
            });
            zoneDoorCounts.set(zid, (zoneDoorCounts.get(zid) ?? 1) + 1);
            addedDoor = true;
            break;
          }
        }
        if (addedDoor) break;
      }
    }

    zoneCellsByZone.set(zid, assigned);
    for (const ac of assigned) {
      roomCellsList.push({ gx: ac.gx, gz: ac.gz, zoneId: zid });
    }
  }

  // Pick 1 single-door room away from the elevator lobby to be the Locked Hidden Room
  let hiddenZoneId = -1;
  let bestHiddenDist = -1;
  for (const [zid, dCount] of zoneDoorCounts.entries()) {
    if (dCount !== 1) continue;
    const zCells = zoneCellsByZone.get(zid);
    if (!zCells || zCells.length === 0) continue;
    const dist = Math.hypot(zCells[0].gx * CELL_SIZE, zCells[0].gz * CELL_SIZE);
    if (dist > bestHiddenDist && (dist >= 14 || hiddenZoneId === -1)) {
      bestHiddenDist = dist;
      hiddenZoneId = zid;
    }
  }
  if (hiddenZoneId === -1) {
    for (const [zid] of zoneDoorCounts.entries()) {
      const zCells = zoneCellsByZone.get(zid);
      if (!zCells || zCells.length === 0) continue;
      hiddenZoneId = zid;
      break;
    }
  }

  const cellSet = new Set<string>(zoneMap.keys());
  const cells: GeneratedFloor['cells'] = [];
  for (const k of cellSet) {
    const [gx, gz] = k.split(',').map(Number);
    const zid = zoneMap.get(k) ?? 0;
    cells.push({
      gx,
      gz,
      cx: gx * CELL_SIZE,
      cz: gz * CELL_SIZE,
      isRoomCenter: roomCenters.has(k),
      isHallway: zid === 0 && !(gx === 0 && gz === 0),
    });
  }

  // 3. Perimeter, Room Dividing Walls, and Hinged Hotel Doors
  const wallThickness = 0.56;
  const half = CELL_SIZE / 2;
  const jambOffset = 1.765;
  const jambLen = 2.03;
  const wallSegments: GeneratedFloor['wallSegments'] = [];
  const colliders: AABB[] = [];
  const addedWalls = new Set<string>();
  const doors: DoorInstance[] = [];
  const addedDoorEdges = new Set<string>();
  let nextDoorId = 1;

  const pushWall = (x: number, z: number, w: number, d: number) => {
    const wKey = `${x.toFixed(2)},${z.toFixed(2)},${w.toFixed(2)},${d.toFixed(2)}`;
    if (addedWalls.has(wKey)) return;
    addedWalls.add(wKey);
    wallSegments.push({ x, z, w, d });
    colliders.push({
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
    });
  };

  const pushDoorway = (
    ax: number,
    az: number,
    bx: number,
    bz: number,
    horizontalWall: boolean,
    wx: number,
    wz: number,
  ) => {
    const ek = edgeKey(ax, az, bx, bz);
    if (addedDoorEdges.has(ek)) return;
    addedDoorEdges.add(ek);
    const info = doorEdges.get(ek);
    if (!info) return;

    const isHidden = info.zoneId === hiddenZoneId;
    let swingDir = 1;
    if (horizontalWall) {
      // Room is either South (roomGz > hallGz -> swing +Z) or North (roomGz < hallGz -> swing -Z)
      swingDir = info.roomGz > info.hallGz ? -1 : 1;
    } else {
      // Vertical wall rotY = PI/2: local +Z points West (-X)
      swingDir = info.roomGx > info.hallGx ? -1 : 1;
    }

    doors.push({
      id: nextDoorId++,
      x: wx,
      z: wz,
      rotY: horizontalWall ? 0 : Math.PI / 2,
      swingDir,
      zoneId: info.zoneId,
      isOpen: false,
      locked: isHidden,
      isHidden,
      collider: horizontalWall
        ? { minX: wx - 0.8, maxX: wx + 0.8, minZ: wz - 0.25, maxZ: wz + 0.25 }
        : { minX: wx - 0.25, maxX: wx + 0.25, minZ: wz - 0.8, maxZ: wz + 0.8 },
    });
  };

  for (const c of cells) {
    const myZone = zoneMap.get(key(c.gx, c.gz)) ?? 0;

    // North edge (gz - 1)
    {
      const nk = key(c.gx, c.gz - 1);
      const nZone = zoneMap.get(nk);
      const edgeZ = c.cz - half;
      if (nZone === undefined) {
        pushWall(c.cx, edgeZ, CELL_SIZE + wallThickness, wallThickness);
      } else if (myZone !== nZone) {
        if (doorEdges.has(edgeKey(c.gx, c.gz, c.gx, c.gz - 1))) {
          pushWall(c.cx - jambOffset, edgeZ, jambLen, wallThickness);
          pushWall(c.cx + jambOffset, edgeZ, jambLen, wallThickness);
          pushDoorway(c.gx, c.gz, c.gx, c.gz - 1, true, c.cx, edgeZ);
        } else {
          pushWall(c.cx, edgeZ, CELL_SIZE + wallThickness, wallThickness);
        }
      }
    }

    // South edge (gz + 1)
    {
      const nk = key(c.gx, c.gz + 1);
      const nZone = zoneMap.get(nk);
      const edgeZ = c.cz + half;
      if (nZone === undefined) {
        pushWall(c.cx, edgeZ, CELL_SIZE + wallThickness, wallThickness);
      } else if (myZone !== nZone) {
        if (doorEdges.has(edgeKey(c.gx, c.gz, c.gx, c.gz + 1))) {
          pushWall(c.cx - jambOffset, edgeZ, jambLen, wallThickness);
          pushWall(c.cx + jambOffset, edgeZ, jambLen, wallThickness);
          pushDoorway(c.gx, c.gz, c.gx, c.gz + 1, true, c.cx, edgeZ);
        } else {
          pushWall(c.cx, edgeZ, CELL_SIZE + wallThickness, wallThickness);
        }
      }
    }

    // West edge (gx - 1)
    {
      const nk = key(c.gx - 1, c.gz);
      const nZone = zoneMap.get(nk);
      const edgeX = c.cx - half;
      if (nZone === undefined) {
        pushWall(edgeX, c.cz, wallThickness, CELL_SIZE + wallThickness);
      } else if (myZone !== nZone) {
        if (doorEdges.has(edgeKey(c.gx, c.gz, c.gx - 1, c.gz))) {
          pushWall(edgeX, c.cz - jambOffset, wallThickness, jambLen);
          pushWall(edgeX, c.cz + jambOffset, wallThickness, jambLen);
          pushDoorway(c.gx, c.gz, c.gx - 1, c.gz, false, edgeX, c.cz);
        } else {
          pushWall(edgeX, c.cz, wallThickness, CELL_SIZE + wallThickness);
        }
      }
    }

    // East edge (gx + 1)
    {
      const nk = key(c.gx + 1, c.gz);
      const nZone = zoneMap.get(nk);
      const edgeX = c.cx + half;
      if (nZone === undefined) {
        pushWall(edgeX, c.cz, wallThickness, CELL_SIZE + wallThickness);
      } else if (myZone !== nZone) {
        if (doorEdges.has(edgeKey(c.gx, c.gz, c.gx + 1, c.gz))) {
          pushWall(edgeX, c.cz - jambOffset, wallThickness, jambLen);
          pushWall(edgeX, c.cz + jambOffset, wallThickness, jambLen);
          pushDoorway(c.gx, c.gz, c.gx + 1, c.gz, false, edgeX, c.cz);
        } else {
          pushWall(edgeX, c.cz, wallThickness, CELL_SIZE + wallThickness);
        }
      }
    }
  }

  // 4. Hotel Furniture & Interactive Drawers
  const pillars: GeneratedFloor['pillars'] = [];
  const tables: GeneratedFloor['tables'] = [];
  const drawers: DrawerInstance[] = [];
  const grates: GeneratedFloor['grates'] = [];
  const pipes: GeneratedFloor['pipes'] = [];
  const tableCells = new Map<string, { x: number; z: number; rotY: number }>();
  let nextDrawerId = 1;

  const addPropCollider = (cx: number, cz: number, hw: number, hd: number) => {
    colliders.push({
      minX: cx - hw,
      maxX: cx + hw,
      minZ: cz - hd,
      maxZ: cz + hd,
    });
  };

  pillars.push({ x: -2.05, z: 2.75 }, { x: 2.05, z: 2.75 });
  addPropCollider(-2.05, 2.75, 0.28, 0.28);
  addPropCollider(2.05, 2.75, 0.28, 0.28);

  for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    if (c.gx === 0 && c.gz === 0) continue;

    const myZone = zoneMap.get(key(c.gx, c.gz)) ?? 0;
    const isSolidSide = (nx: number, nz: number) => {
      const nzId = zoneMap.get(key(nx, nz));
      if (nzId === undefined) return true;
      if (nzId === myZone) return false;
      return !doorEdges.has(edgeKey(c.gx, c.gz, nx, nz));
    };

    const solidN = isSolidSide(c.gx, c.gz - 1);
    const solidS = isSolidSide(c.gx, c.gz + 1);
    const solidW = isSolidSide(c.gx - 1, c.gz);
    const solidE = isSolidSide(c.gx + 1, c.gz);

    const openN = zoneMap.get(key(c.gx, c.gz - 1)) === myZone;
    const openS = zoneMap.get(key(c.gx, c.gz + 1)) === myZone;
    const openW = zoneMap.get(key(c.gx - 1, c.gz)) === myZone;
    const openE = zoneMap.get(key(c.gx + 1, c.gz)) === myZone;

    if (i % 2 === 0) {
      pipes.push({
        x: c.cx,
        z: c.cz,
        rotY: openE || openW ? Math.PI / 2 : 0,
      });
    }

    const hallJunction =
      c.isHallway &&
      (Number(openN) + Number(openS) + Number(openW) + Number(openE) >= 3 ||
        (c.gx === 0 && c.gz === 1));
    if (hallJunction) {
      grates.push({ x: c.cx, z: c.cz });
    }

    if (myZone >= 1) {
      const drawerChance = 0.52;
      if (solidN && Math.random() < drawerChance) {
        const sx = c.cx;
        const sz = c.cz - half + 0.6;
        drawers.push({
          id: nextDrawerId++,
          x: sx,
          z: sz,
          rotY: 0,
          zoneId: myZone,
          opened: false,
          hasKey: false,
          keyTaken: false,
          containedLootId: null,
          containedCoins: 0,
        });
        addPropCollider(sx, sz, 0.8, 0.31);
      } else if (solidS && Math.random() < drawerChance) {
        const sx = c.cx;
        const sz = c.cz + half - 0.6;
        drawers.push({
          id: nextDrawerId++,
          x: sx,
          z: sz,
          rotY: Math.PI,
          zoneId: myZone,
          opened: false,
          hasKey: false,
          keyTaken: false,
          containedLootId: null,
          containedCoins: 0,
        });
        addPropCollider(sx, sz, 0.8, 0.31);
      } else if (solidW && Math.random() < drawerChance) {
        const sx = c.cx - half + 0.6;
        const sz = c.cz;
        drawers.push({
          id: nextDrawerId++,
          x: sx,
          z: sz,
          rotY: Math.PI / 2,
          zoneId: myZone,
          opened: false,
          hasKey: false,
          keyTaken: false,
          containedLootId: null,
          containedCoins: 0,
        });
        addPropCollider(sx, sz, 0.31, 0.8);
      } else if (solidE && Math.random() < drawerChance) {
        const sx = c.cx + half - 0.6;
        const sz = c.cz;
        drawers.push({
          id: nextDrawerId++,
          x: sx,
          z: sz,
          rotY: -Math.PI / 2,
          zoneId: myZone,
          opened: false,
          hasKey: false,
          keyTaken: false,
          containedLootId: null,
          containedCoins: 0,
        });
        addPropCollider(sx, sz, 0.31, 0.8);
      }

      if (openN && openE && zoneMap.get(key(c.gx + 1, c.gz - 1)) === myZone) {
        const px = c.cx + half;
        const pz = c.cz - half;
        pillars.push({ x: px, z: pz });
        addPropCollider(px, pz, 0.28, 0.28);
      }

      if (Math.random() < 0.62) {
        const rotY = Math.random() < 0.5 ? 0 : Math.PI / 2;
        const tx = c.cx + (Math.random() - 0.5) * 0.36;
        const tz = c.cz + (Math.random() - 0.5) * 0.36;
        tables.push({ x: tx, z: tz, rotY });
        tableCells.set(key(c.gx, c.gz), { x: tx, z: tz, rotY });
        if (rotY === 0) {
          addPropCollider(tx, tz, 0.74, 0.49);
        } else {
          addPropCollider(tx, tz, 0.49, 0.74);
        }
      }
    }
  }

  // Ensure at least one drawer exists outside the hidden room for the Hidden Room Key
  let nonHiddenDrawers = drawers.filter((d) => d.zoneId !== hiddenZoneId);
  if (nonHiddenDrawers.length === 0) {
    // Fallback drawer inside elevator lobby vestibule
    const fx = -1.65;
    const fz = 5.0;
    const fallbackDrawer: DrawerInstance = {
      id: nextDrawerId++,
      x: fx,
      z: fz,
      rotY: Math.PI / 2,
      zoneId: 0,
      opened: false,
      hasKey: false,
      keyTaken: false,
      containedLootId: null,
      containedCoins: 0,
    };
    drawers.push(fallbackDrawer);
    addPropCollider(fx, fz, 0.31, 0.8);
    nonHiddenDrawers = [fallbackDrawer];
  }

  const keyDrawer = nonHiddenDrawers[Math.floor(Math.random() * nonHiddenDrawers.length)];
  keyDrawer.hasKey = true;

  // 5. Build O(1) spatial hash grid for wall + prop collision
  const colliderBuckets = new Map<string, AABB[]>();
  for (const col of colliders) {
    const gxMin = Math.floor((col.minX + half) / CELL_SIZE) - 1;
    const gxMax = Math.floor((col.maxX + half) / CELL_SIZE) + 1;
    const gzMin = Math.floor((col.minZ + half) / CELL_SIZE) - 1;
    const gzMax = Math.floor((col.maxZ + half) / CELL_SIZE) + 1;
    for (let gx = gxMin; gx <= gxMax; gx++) {
      for (let gz = gzMin; gz <= gzMax; gz++) {
        const bk = key(gx, gz);
        let arr = colliderBuckets.get(bk);
        if (!arr) {
          arr = [];
          colliderBuckets.set(bk, arr);
        }
        arr.push(col);
      }
    }
  }

  // 6. Spawn Food Hidden Inside Rooms, Drawers & Locked Hidden Room
  const normalRoomCells = roomCellsList
    .filter((r) => r.zoneId !== hiddenZoneId)
    .map((r) => ({
      gx: r.gx,
      gz: r.gz,
      cx: r.gx * CELL_SIZE,
      cz: r.gz * CELL_SIZE,
      zoneId: r.zoneId,
    }));

  const targetRoomCells =
    normalRoomCells.length > 0
      ? normalRoomCells
      : cells
          .filter((c) => !(c.gx === 0 && c.gz === 0))
          .map((c) => ({ gx: c.gx, gz: c.gz, cx: c.cx, cz: c.cz, zoneId: 0 }));

  for (let i = targetRoomCells.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = targetRoomCells[i];
    targetRoomCells[i] = targetRoomCells[j];
    targetRoomCells[j] = tmp;
  }

  const eligibleTypes = (Object.keys(LOOT_DEFS) as LootType[])
    .filter((t) => LOOT_DEFS[t].minFloor <= floor)
    .sort((a, b) => LOOT_DEFS[a].value - LOOT_DEFS[b].value);

  const loot: LootInstance[] = [];
  let totalValue = 0;
  let nextLootId = 1;
  const tableOccupancy = new Map<string, number>();

  // Floor 1: ~34-46 items; Floor 2+: scales generously up to 210+ items across rooms!
  const minItems = floor === 1 ? 34 : Math.min(200, 48 + (floor - 1) * 44);
  const maxItems = floor === 1 ? 46 : Math.min(220, 62 + (floor - 1) * 46);
  const targetPoolValue =
    floor === 1 ? Math.max(quota * 3.2, quota + 320) : quota * (4.0 + floor * 1.25);

  const tableOffsets = [-0.44, 0, 0.44];

  const pickFoodType = (distRatio: number, boosted: boolean): LootType => {
    const count = eligibleTypes.length;
    if (count === 0) return 'apple';
    const bias = Math.min(
      0.55,
      distRatio * 0.28 + (boosted ? 0.25 : 0) + Math.min(0.24, (floor - 1) * 0.04),
    );
    const weightedRoll = Math.min(0.9999, Math.max(0, Math.random() * (1 - bias * 0.35) + bias * 0.55));
    const idxPick = Math.min(count - 1, Math.floor(weightedRoll * count));
    return eligibleTypes[idxPick];
  };

  let idx = 0;
  while ((loot.length < minItems || totalValue < targetPoolValue) && idx < maxItems) {
    const cell = targetRoomCells[idx % targetRoomCells.length];
    const distRatio = Math.min(1, Math.hypot(cell.cx, cell.cz) / (CELL_SIZE * 10));
    const chosen = pickFoodType(distRatio, false);

    const cellKey = key(cell.gx, cell.gz);
    const tbl = tableCells.get(cellKey);
    const usedSlots = tableOccupancy.get(cellKey) ?? 0;

    let lx: number;
    let ly: number;
    let lz: number;

    if (tbl && usedSlots < 3) {
      const slotOffset = tableOffsets[usedSlots];
      const lateralJitter = (Math.random() - 0.5) * 0.24;
      if (tbl.rotY === 0) {
        lx = tbl.x + slotOffset;
        lz = tbl.z + lateralJitter;
      } else {
        lx = tbl.x + lateralJitter;
        lz = tbl.z + slotOffset;
      }
      ly = 0.76;
      tableOccupancy.set(cellKey, usedSlots + 1);
    } else if (tbl) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 1.05 + Math.random() * 0.55;
      lx = clamp(tbl.x + Math.cos(angle) * dist, cell.cx - 1.65, cell.cx + 1.65);
      lz = clamp(tbl.z + Math.sin(angle) * dist, cell.cz - 1.65, cell.cz + 1.65);
      ly = 0.04;
    } else {
      lx = cell.cx + (Math.random() - 0.5) * 2.8;
      lz = cell.cz + (Math.random() - 0.5) * 2.8;
      ly = 0.04;
    }

    const item = buildFoodItem(nextLootId++, chosen, floor, lx, ly, lz, true, theme === 'mine', luckBoost);
    loot.push(item);
    totalValue += item.value;
    idx++;
  }

  // 7. Put Class Coins & Hidden Food Inside Hotel Drawers (frequently drops Class Coins!)
  const coins: ClassCoinInstance[] = [];
  let nextCoinId = 1;
  for (const dr of drawers) {
    if (dr.hasKey) continue;
    const roll = Math.random();
    const coinThresh = luckBoost >= 100 ? 0.96 : luckBoost >= 20 ? 0.88 : luckBoost >= 5 ? 0.66 : 0.44;
    if (roll < coinThresh) {
      dr.containedCoins =
        luckBoost >= 100
          ? 12 + Math.floor(Math.random() * 14)
          : luckBoost >= 20
            ? 5 + Math.floor(Math.random() * 6)
            : luckBoost >= 5
              ? 3 + Math.floor(Math.random() * 4)
              : Math.random() < 0.32
                ? 2
                : 1;
    } else if (roll < 0.85) {
      const chosen = pickFoodType(0.6, true);
      const openX = dr.x + Math.sin(dr.rotY) * 0.46;
      const openZ = dr.z + Math.cos(dr.rotY) * 0.46;
      const item = buildFoodItem(nextLootId++, chosen, floor, openX, 0.66, openZ, false, true, luckBoost);
      loot.push(item);
      dr.containedLootId = item.id;
    }
  }

  // 8. Pack the Locked Hidden Room with High-Value Bonus Foods & Class Coins!
  if (hiddenZoneId !== -1) {
    const hCells = zoneCellsByZone.get(hiddenZoneId) ?? [];
    const bonusCount = Math.min(10, 4 + floor);
    for (let i = 0; i < bonusCount && hCells.length > 0; i++) {
      const hc = hCells[i % hCells.length];
      const cx = hc.gx * CELL_SIZE;
      const cz = hc.gz * CELL_SIZE;
      const tbl = tableCells.get(key(hc.gx, hc.gz));
      const lx = tbl ? tbl.x + (Math.random() - 0.5) * 0.7 : cx + (Math.random() - 0.5) * 2.2;
      const lz = tbl ? tbl.z + (Math.random() - 0.5) * 0.5 : cz + (Math.random() - 0.5) * 2.2;
      const ly = tbl ? 0.76 : 0.04;
      const chosen = pickFoodType(1.0, true);
      loot.push(buildFoodItem(nextLootId++, chosen, floor, lx, ly, lz, true, true, luckBoost));
    }
    if (hCells.length > 0) {
      const hc = hCells[0];
      coins.push({
        id: nextCoinId++,
        value: luckBoost >= 100 ? 40 : luckBoost >= 20 ? 15 : luckBoost >= 5 ? 6 : 3,
        x: hc.gx * CELL_SIZE,
        y: 0.95,
        z: hc.gz * CELL_SIZE,
        collected: false,
        revealed: true,
      });
    }
  }

  // 9. Floor ceiling lighting disabled (dark horror atmosphere — flashlight only)
  const lamps: HotelLamp[] = [];

  return {
    floor,
    theme,
    quota,
    cells,
    cellSet,
    colliders,
    colliderBuckets,
    wallSegments,
    pillars,
    tables,
    grates,
    pipes,
    lamps,
    doors,
    drawers,
    loot,
    coins,
    ladderPos: null,
  };
  });
}

type MineDir = 'F' | 'E' | 'W';

function dirVec(d: MineDir): [number, number] {
  if (d === 'E') return [1, 0];
  if (d === 'W') return [-1, 0];
  return [0, 1];
}

/**
 * Generates Chapter 2: THE MINE continuous corridor run (Doors 31 -> 80)
 * composed of straight (일자) and L-shaped (ㄱ자) mine tunnels,
 * PLUS side farming rooms, locked Class Coin Vault rooms, and Mine Drawers!
 */
export function generateMineCorridorRun(luckBoost = 1, seed?: number): GeneratedFloor {
  return withSeededRandom(seed, () => {
  const zoneMap = new Map<string, number>();
  const cellOrder: Array<{ gx: number; gz: number; zoneId: number; dir: MineDir }> = [];
  const doorEdges = new Map<
    string,
    {
      prevGx: number;
      prevGz: number;
      nextGx: number;
      nextGz: number;
      doorNumber?: number;
      zoneId: number;
      isHidden?: boolean;
      isCoinRoom?: boolean;
    }
  >();
  const doorCheckpoints = new Map<number, { x: number; z: number; yaw: number }>();

  const addCell = (gx: number, gz: number, zoneId: number, dir: MineDir) => {
    const k = key(gx, gz);
    if (!zoneMap.has(k)) {
      zoneMap.set(k, zoneId);
      cellOrder.push({ gx, gz, zoneId, dir });
    }
  };

  // Pass 1: Main progression corridor Doors 31 -> 80 + Escape Chamber
  addCell(0, 0, HOTEL_FINAL_FLOOR, 'F');
  addCell(0, 1, HOTEL_FINAL_FLOOR, 'F');

  let curGx = 0;
  let curGz = 1;
  let curDir: MineDir = 'F';

  const pushMainDoorEdge = (pgx: number, pgz: number, ngx: number, ngz: number, doorNum: number, zid: number) => {
    doorEdges.set(edgeKey(pgx, pgz, ngx, ngz), {
      prevGx: pgx,
      prevGz: pgz,
      nextGx: ngx,
      nextGz: ngz,
      doorNumber: doorNum,
      zoneId: zid,
    });
    doorCheckpoints.set(doorNum, {
      x: pgx * CELL_SIZE,
      z: pgz * CELL_SIZE,
      yaw: Math.atan2(ngx - pgx, ngz - pgz),
    });
  };

  pushMainDoorEdge(0, 1, 0, 2, MINE_START_FLOOR, MINE_START_FLOOR);
  curGx = 0;
  curGz = 2;
  curDir = 'F';
  addCell(curGx, curGz, MINE_START_FLOOR, curDir);

  for (let doorNum = MINE_START_FLOOR + 1; doorNum <= FINAL_FLOOR; doorNum++) {
    const roomZone = doorNum - 1;

    if (curDir === 'E' || curDir === 'W') {
      const canContinueSide =
        (curDir === 'E' && curGx < 4) || (curDir === 'W' && curGx > -4);
      if (canContinueSide && Math.random() < 0.45) {
        const [sx, sz] = dirVec(curDir);
        curGx += sx;
        curGz += sz;
        addCell(curGx, curGz, roomZone, curDir);
      }
      curDir = 'F';
      const fwdSteps = Math.random() < 0.55 ? 2 : 1;
      for (let s = 0; s < fwdSteps; s++) {
        curGz += 1;
        addCell(curGx, curGz, roomZone, 'F');
      }
    } else {
      if (Math.random() < 0.44) {
        const straightLen = Math.random() < 0.6 ? 2 : 1;
        for (let s = 0; s < straightLen; s++) {
          curGz += 1;
          addCell(curGx, curGz, roomZone, 'F');
        }
      } else {
        curGz += 1;
        addCell(curGx, curGz, roomZone, 'F');

        const turnDir: MineDir =
          curGx <= -3 ? 'E' : curGx >= 3 ? 'W' : Math.random() < 0.5 ? 'E' : 'W';
        const [tx] = dirVec(turnDir);
        const legLen = Math.random() < 0.55 ? 2 : 1;
        for (let s = 0; s < legLen; s++) {
          if (Math.abs(curGx + tx) > 5) break;
          curGx += tx;
          curDir = turnDir;
          addCell(curGx, curGz, roomZone, turnDir);
        }
      }
    }

    const [ex, ez] = dirVec(curDir);
    const nextGx = curGx + ex;
    const nextGz = curGz + ez;
    pushMainDoorEdge(curGx, curGz, nextGx, nextGz, doorNum, doorNum);

    curGx = nextGx;
    curGz = nextGz;
    addCell(curGx, curGz, doorNum, curDir);
  }

  // Final Escape Shaft Chamber after Door 80
  const [fx, fz] = dirVec(curDir);
  curGx += fx;
  curGz += fz;
  addCell(curGx, curGz, FINAL_FLOOR, curDir);

  const ladderPos = {
    x: curGx * CELL_SIZE + fx * 1.45,
    z: curGz * CELL_SIZE + fz * 1.45,
    rotY: Math.atan2(-fx, -fz),
  };

  // Pass 2: Attach collision-free Side Farming Rooms & Locked Class Coin Vault Rooms
  interface SideRoomInfo {
    zoneId: number;
    anchorMainZone: number;
    isCoinVault: boolean;
    cells: Array<{ gx: number; gz: number }>;
  }
  const sideRooms: SideRoomInfo[] = [];
  const mainCellsSnapshot = cellOrder.slice();
  let nextSideZoneId = 200;
  let lastSideMainIdx = -5;
  let lastVaultMainIdx = -10;
  let vaultCount = 0;

  const sideOffsets: Array<[number, number, MineDir]> = [
    [1, 0, 'E'],
    [-1, 0, 'W'],
    [0, 1, 'F'],
  ];

  for (let i = 3; i < mainCellsSnapshot.length - 3; i++) {
    const mc = mainCellsSnapshot[i];
    if (mc.zoneId >= FINAL_FLOOR) continue;
    if (i - lastSideMainIdx < 4) continue;

    const freeDirs = sideOffsets.filter(([dx, dz]) => !zoneMap.has(key(mc.gx + dx, mc.gz + dz)));
    if (freeDirs.length === 0) continue;

    const wantVault = i - lastVaultMainIdx >= 16 && vaultCount < 5;
    const wantSide = wantVault || Math.random() < 0.42;
    if (!wantSide) continue;

    const [dx, dz, sdir] = freeDirs[Math.floor(Math.random() * freeDirs.length)];
    const rx = mc.gx + dx;
    const rz = mc.gz + dz;
    const sideZone = nextSideZoneId++;
    const roomCells: Array<{ gx: number; gz: number }> = [{ gx: rx, gz: rz }];
    addCell(rx, rz, sideZone, sdir);

    // Optionally extend 1 more cell deeper if free
    const rx2 = rx + dx;
    const rz2 = rz + dz;
    if ((wantVault || Math.random() < 0.45) && !zoneMap.has(key(rx2, rz2))) {
      addCell(rx2, rz2, sideZone, sdir);
      roomCells.push({ gx: rx2, gz: rz2 });
    }

    doorEdges.set(edgeKey(mc.gx, mc.gz, rx, rz), {
      prevGx: mc.gx,
      prevGz: mc.gz,
      nextGx: rx,
      nextGz: rz,
      zoneId: sideZone,
      isHidden: wantVault,
      isCoinRoom: wantVault,
    });

    sideRooms.push({
      zoneId: sideZone,
      anchorMainZone: mc.zoneId,
      isCoinVault: wantVault,
      cells: roomCells,
    });

    lastSideMainIdx = i;
    if (wantVault) {
      lastVaultMainIdx = i;
      vaultCount++;
    }
  }

  const cellSet = new Set<string>(zoneMap.keys());
  const cells: GeneratedFloor['cells'] = cellOrder.map((c) => ({
    gx: c.gx,
    gz: c.gz,
    cx: c.gx * CELL_SIZE,
    cz: c.gz * CELL_SIZE,
    isRoomCenter: c.zoneId >= 200,
    isHallway: c.zoneId < 200,
  }));

  const wallThickness = 0.56;
  const half = CELL_SIZE / 2;
  const jambOffset = 1.765;
  const jambLen = 2.03;
  const wallSegments: GeneratedFloor['wallSegments'] = [];
  const colliders: AABB[] = [];
  const addedWalls = new Set<string>();
  const doors: DoorInstance[] = [];
  const addedDoorEdges = new Set<string>();
  let nextDoorId = 1;

  const pushWall = (x: number, z: number, w: number, d: number) => {
    const wKey = `${x.toFixed(2)},${z.toFixed(2)},${w.toFixed(2)},${d.toFixed(2)}`;
    if (addedWalls.has(wKey)) return;
    addedWalls.add(wKey);
    wallSegments.push({ x, z, w, d });
    colliders.push({
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
    });
  };

  const pushDoorway = (
    ax: number,
    az: number,
    bx: number,
    bz: number,
    horizontalWall: boolean,
    wx: number,
    wz: number,
  ) => {
    const ek = edgeKey(ax, az, bx, bz);
    if (addedDoorEdges.has(ek)) return;
    addedDoorEdges.add(ek);
    const info = doorEdges.get(ek);
    if (!info) return;

    let swingDir = 1;
    if (horizontalWall) {
      swingDir = info.nextGz > info.prevGz ? -1 : 1;
    } else {
      swingDir = info.nextGx > info.prevGx ? -1 : 1;
    }

    const isHidden = Boolean(info.isHidden);
    doors.push({
      id: nextDoorId++,
      x: wx,
      z: wz,
      rotY: horizontalWall ? 0 : Math.PI / 2,
      swingDir,
      zoneId: info.zoneId,
      doorNumber: info.doorNumber,
      isCoinRoom: Boolean(info.isCoinRoom),
      isOpen: false,
      locked: isHidden,
      isHidden,
      collider: horizontalWall
        ? { minX: wx - 0.8, maxX: wx + 0.8, minZ: wz - 0.25, maxZ: wz + 0.25 }
        : { minX: wx - 0.25, maxX: wx + 0.25, minZ: wz - 0.8, maxZ: wz + 0.8 },
    });
  };

  for (const c of cells) {
    const myZone = zoneMap.get(key(c.gx, c.gz)) ?? 0;

    // North edge (gz - 1)
    {
      const nZone = zoneMap.get(key(c.gx, c.gz - 1));
      const edgeZ = c.cz - half;
      if (nZone === undefined) {
        pushWall(c.cx, edgeZ, CELL_SIZE + wallThickness, wallThickness);
      } else if (myZone !== nZone) {
        if (doorEdges.has(edgeKey(c.gx, c.gz, c.gx, c.gz - 1))) {
          pushWall(c.cx - jambOffset, edgeZ, jambLen, wallThickness);
          pushWall(c.cx + jambOffset, edgeZ, jambLen, wallThickness);
          pushDoorway(c.gx, c.gz, c.gx, c.gz - 1, true, c.cx, edgeZ);
        } else {
          pushWall(c.cx, edgeZ, CELL_SIZE + wallThickness, wallThickness);
        }
      }
    }

    // South edge (gz + 1)
    {
      const nZone = zoneMap.get(key(c.gx, c.gz + 1));
      const edgeZ = c.cz + half;
      if (nZone === undefined) {
        pushWall(c.cx, edgeZ, CELL_SIZE + wallThickness, wallThickness);
      } else if (myZone !== nZone) {
        if (doorEdges.has(edgeKey(c.gx, c.gz, c.gx, c.gz + 1))) {
          pushWall(c.cx - jambOffset, edgeZ, jambLen, wallThickness);
          pushWall(c.cx + jambOffset, edgeZ, jambLen, wallThickness);
          pushDoorway(c.gx, c.gz, c.gx, c.gz + 1, true, c.cx, edgeZ);
        } else {
          pushWall(c.cx, edgeZ, CELL_SIZE + wallThickness, wallThickness);
        }
      }
    }

    // West edge (gx - 1)
    {
      const nZone = zoneMap.get(key(c.gx - 1, c.gz));
      const edgeX = c.cx - half;
      if (nZone === undefined) {
        pushWall(edgeX, c.cz, wallThickness, CELL_SIZE + wallThickness);
      } else if (myZone !== nZone) {
        if (doorEdges.has(edgeKey(c.gx, c.gz, c.gx - 1, c.gz))) {
          pushWall(edgeX, c.cz - jambOffset, wallThickness, jambLen);
          pushWall(edgeX, c.cz + jambOffset, wallThickness, jambLen);
          pushDoorway(c.gx, c.gz, c.gx - 1, c.gz, false, edgeX, c.cz);
        } else {
          pushWall(edgeX, c.cz, wallThickness, CELL_SIZE + wallThickness);
        }
      }
    }

    // East edge (gx + 1)
    {
      const nZone = zoneMap.get(key(c.gx + 1, c.gz));
      const edgeX = c.cx + half;
      if (nZone === undefined) {
        pushWall(edgeX, c.cz, wallThickness, CELL_SIZE + wallThickness);
      } else if (myZone !== nZone) {
        if (doorEdges.has(edgeKey(c.gx, c.gz, c.gx + 1, c.gz))) {
          pushWall(edgeX, c.cz - jambOffset, wallThickness, jambLen);
          pushWall(edgeX, c.cz + jambOffset, wallThickness, jambLen);
          pushDoorway(c.gx, c.gz, c.gx + 1, c.gz, false, edgeX, c.cz);
        } else {
          pushWall(edgeX, c.cz, wallThickness, CELL_SIZE + wallThickness);
        }
      }
    }
  }

  // Timber ceiling beams, floor grates, supply tables, Mine Drawers, Hiding Cabinets & Class Coins
  const pillars: GeneratedFloor['pillars'] = [];
  const tables: GeneratedFloor['tables'] = [];
  const drawers: DrawerInstance[] = [];
  const hideCabinets: HideCabinetInstance[] = [];
  const grates: GeneratedFloor['grates'] = [];
  const pipes: GeneratedFloor['pipes'] = [];
  const coins: ClassCoinInstance[] = [];
  let nextDrawerId = 1;
  let nextHideCabId = 1;
  let nextCoinId = 1;

  const mineWaypoints: Array<{ x: number; z: number }> = mainCellsSnapshot.map((c) => ({
    x: c.gx * CELL_SIZE,
    z: c.gz * CELL_SIZE,
  }));

  const addPropCollider = (cx: number, cz: number, hw: number, hd: number) => {
    colliders.push({
      minX: cx - hw,
      maxX: cx + hw,
      minZ: cz - hd,
      maxZ: cz + hd,
    });
  };

  const occupiedWallSlots = new Set<string>();
  const placedFurnitureBoxes: AABB[] = [];

  const boxesOverlap = (a: AABB, b: AABB, pad: number): boolean =>
    a.minX - pad < b.maxX &&
    a.maxX + pad > b.minX &&
    a.minZ - pad < b.maxZ &&
    a.maxZ + pad > b.minZ;

  const conflictsWithPlaced = (cx: number, cz: number, hw: number, hd: number): boolean => {
    const candidate: AABB = {
      minX: cx - hw,
      maxX: cx + hw,
      minZ: cz - hd,
      maxZ: cz + hd,
    };
    for (const box of placedFurnitureBoxes) {
      if (boxesOverlap(candidate, box, 0.24)) return true;
    }
    for (const d of doors) {
      if (boxesOverlap(candidate, d.collider, 0.92)) return true;
    }
    const ladderBox: AABB = {
      minX: ladderPos.x - 0.85,
      maxX: ladderPos.x + 0.85,
      minZ: ladderPos.z - 0.75,
      maxZ: ladderPos.z + 0.75,
    };
    if (boxesOverlap(candidate, ladderBox, 0.35)) return true;
    return false;
  };

  const registerFurnitureBox = (cx: number, cz: number, hw: number, hd: number) => {
    placedFurnitureBoxes.push({
      minX: cx - hw,
      maxX: cx + hw,
      minZ: cz - hd,
      maxZ: cz + hd,
    });
  };

  const getWallSides = (
    gx: number,
    gz: number,
    zoneId: number,
    inset: number,
    hwBase: number,
    hdBase: number,
    footprintHw: number,
    footprintHd: number,
  ) => {
    const cx = gx * CELL_SIZE;
    const cz = gz * CELL_SIZE;
    const isSolid = (nx: number, nz: number) => {
      const nzId = zoneMap.get(key(nx, nz));
      if (nzId === undefined) return true;
      if (nzId === zoneId) return false;
      return !doorEdges.has(edgeKey(gx, gz, nx, nz));
    };

    return [
      { dir: 'N', ok: isSolid(gx, gz - 1), x: cx, z: cz - half + inset, rotY: 0, hw: hwBase, hd: hdBase, fhw: footprintHw, fhd: footprintHd },
      { dir: 'S', ok: isSolid(gx, gz + 1), x: cx, z: cz + half - inset, rotY: Math.PI, hw: hwBase, hd: hdBase, fhw: footprintHw, fhd: footprintHd },
      { dir: 'W', ok: isSolid(gx - 1, gz), x: cx - half + inset, z: cz, rotY: Math.PI / 2, hw: hdBase, hd: hwBase, fhw: footprintHd, fhd: footprintHw },
      { dir: 'E', ok: isSolid(gx + 1, gz), x: cx + half - inset, z: cz, rotY: -Math.PI / 2, hw: hdBase, hd: hwBase, fhw: footprintHd, fhd: footprintHw },
    ].filter(
      (s) =>
        s.ok &&
        !occupiedWallSlots.has(`${gx},${gz}:${s.dir}`) &&
        !conflictsWithPlaced(s.x, s.z, s.fhw, s.fhd),
    );
  };

  const tryAddWallDrawer = (
    gx: number,
    gz: number,
    zoneId: number,
    chance: number,
    minCoins: number,
    maxCoins: number,
  ): boolean => {
    if (Math.random() > chance) return false;
    const sides = getWallSides(gx, gz, zoneId, 0.6, 0.8, 0.31, 0.84, 0.44);
    if (sides.length === 0) return false;
    const pick = sides[Math.floor(Math.random() * sides.length)];
    const coinRoll =
      maxCoins > 0 && Math.random() < 0.68
        ? minCoins + Math.floor(Math.random() * (maxCoins - minCoins + 1))
        : 0;
    occupiedWallSlots.add(`${gx},${gz}:${pick.dir}`);
    registerFurnitureBox(pick.x, pick.z, pick.fhw, pick.fhd);
    drawers.push({
      id: nextDrawerId++,
      x: pick.x,
      z: pick.z,
      rotY: pick.rotY,
      zoneId,
      opened: false,
      hasKey: false,
      keyTaken: false,
      containedLootId: null,
      containedCoins: coinRoll,
    });
    addPropCollider(pick.x, pick.z, pick.hw, pick.hd);
    return true;
  };

  const tryAddHideCabinet = (gx: number, gz: number, zoneId: number): boolean => {
    const sides = getWallSides(gx, gz, zoneId, 0.68, 0.68, 0.38, 0.74, 0.52);
    if (sides.length === 0) return false;
    const pick = sides[Math.floor(Math.random() * sides.length)];
    occupiedWallSlots.add(`${gx},${gz}:${pick.dir}`);
    registerFurnitureBox(pick.x, pick.z, pick.fhw, pick.fhd);
    hideCabinets.push({
      id: nextHideCabId++,
      x: pick.x,
      z: pick.z,
      rotY: pick.rotY,
      zoneId,
    });
    addPropCollider(pick.x, pick.z, pick.hw, pick.hd);
    return true;
  };

  let lastHideCabIdx = -1;
  for (let i = 1; i < cellOrder.length; i++) {
    const c = cellOrder[i];
    const cx = c.gx * CELL_SIZE;
    const cz = c.gz * CELL_SIZE;
    if (i % 2 === 0) {
      pipes.push({
        x: cx,
        z: cz,
        rotY: c.dir === 'E' || c.dir === 'W' ? Math.PI / 2 : 0,
      });
    }
    if (i % 4 === 0 || c.zoneId >= 200) {
      grates.push({ x: cx, z: cz });
    }
    // Frequently place tall hiding cabinets along main Mine corridor (~every 2-3 cells)
    if (c.zoneId >= MINE_START_FLOOR && c.zoneId < FINAL_FLOOR && i >= 2) {
      const wantCabinet =
        i === 3 ||
        (i - lastHideCabIdx >= 2 && (i - lastHideCabIdx >= 3 || Math.random() < 0.72));
      if (wantCabinet && tryAddHideCabinet(c.gx, c.gz, c.zoneId)) {
        lastHideCabIdx = i;
      } else {
        tryAddWallDrawer(c.gx, c.gz, c.zoneId, 0.42, 1, 2);
      }
    }
  }

  // Populate Side Farming Rooms & Locked Class Coin Vault Rooms
  for (const sr of sideRooms) {
    const c0 = sr.cells[0];
    const tx = c0.gx * CELL_SIZE;
    const tz = c0.gz * CELL_SIZE;
    tables.push({ x: tx, z: tz, rotY: 0 });
    registerFurnitureBox(tx, tz, 0.78, 0.54);
    addPropCollider(tx, tz, 0.74, 0.49);

    if (sr.isCoinVault) {
      // High-yield Class Coin Vault Room!
      const offsets: Array<[number, number, number, number]> = [
        [-0.38, 0.96, 0, 3],
        [0.38, 0.96, 0, 3],
        [0, 0.96, -0.22, 1],
        [-1.3, 0.45, 0.9, 1],
        [1.3, 0.45, -0.9, 1],
      ];
      for (const [ox, oy, oz, val] of offsets) {
        coins.push({
          id: nextCoinId++,
          value: val * (luckBoost >= 100 ? 12 : luckBoost >= 20 ? 4 : luckBoost >= 5 ? 2 : 1),
          x: tx + ox,
          y: oy,
          z: tz + oz,
          collected: false,
          revealed: true,
        });
      }
      for (const sc of sr.cells) {
        tryAddWallDrawer(sc.gx, sc.gz, sr.zoneId, 1.0, 2, 3);
      }
    } else {
      // Unlocked Mining Supply / Farming Room (+ hiding cabinet shelter)
      tryAddHideCabinet(c0.gx, c0.gz, sr.zoneId);
      coins.push({
        id: nextCoinId++,
        value: luckBoost >= 100 ? 25 : luckBoost >= 20 ? 10 : luckBoost >= 5 ? 5 : Math.random() < 0.3 ? 3 : 1,
        x: tx,
        y: 0.96,
        z: tz,
        collected: false,
        revealed: true,
      });
      if (sr.cells.length > 1) {
        const c1 = sr.cells[1];
        coins.push({
          id: nextCoinId++,
          value: 1,
          x: c1.gx * CELL_SIZE,
          y: 0.55,
          z: c1.gz * CELL_SIZE,
          collected: false,
          revealed: true,
        });
      }
      for (const sc of sr.cells) {
        tryAddWallDrawer(sc.gx, sc.gz, sr.zoneId, 0.9, 1, 2);
      }
    }
  }

  // Place Vault Keys inside non-vault Mine drawers so players can unlock every Class Coin Vault!
  const vaultRooms = sideRooms.filter((sr) => sr.isCoinVault);
  const keyCandidateDrawers = drawers.filter(
    (d) => d.zoneId >= MINE_START_FLOOR && d.zoneId < FINAL_FLOOR,
  );
  for (let v = 0; v < vaultRooms.length; v++) {
    const vault = vaultRooms[v];
    const earlier = keyCandidateDrawers.filter(
      (d) => !d.hasKey && d.zoneId <= vault.anchorMainZone,
    );
    const pool = earlier.length > 0 ? earlier : keyCandidateDrawers.filter((d) => !d.hasKey);
    if (pool.length > 0) {
      const picked = pool[Math.floor(Math.random() * pool.length)];
      picked.hasKey = true;
      picked.containedCoins = 0;
    }
  }

  // Small collider for the Escape Ladder pedestal
  colliders.push({
    minX: ladderPos.x - 0.5,
    maxX: ladderPos.x + 0.5,
    minZ: ladderPos.z - 0.4,
    maxZ: ladderPos.z + 0.4,
  });

  // O(1) spatial hash grid for wall + furniture + ladder colliders
  const colliderBuckets = new Map<string, AABB[]>();
  for (const col of colliders) {
    const gxMin = Math.floor((col.minX + half) / CELL_SIZE) - 1;
    const gxMax = Math.floor((col.maxX + half) / CELL_SIZE) + 1;
    const gzMin = Math.floor((col.minZ + half) / CELL_SIZE) - 1;
    const gzMax = Math.floor((col.maxZ + half) / CELL_SIZE) + 1;
    for (let gx = gxMin; gx <= gxMax; gx++) {
      for (let gz = gzMin; gz <= gzMax; gz++) {
        const bk = key(gx, gz);
        let arr = colliderBuckets.get(bk);
        if (!arr) {
          arr = [];
          colliderBuckets.set(bk, arr);
        }
        arr.push(col);
      }
    }
  }

  return {
    floor: MINE_START_FLOOR,
    theme: 'mine',
    quota: 0,
    cells,
    cellSet,
    colliders,
    colliderBuckets,
    wallSegments,
    pillars,
    tables,
    grates,
    pipes,
    lamps: [],
    doors,
    drawers,
    hideCabinets,
    mineWaypoints,
    loot: [],
    coins,
    ladderPos,
    doorCheckpoints,
  };
  });
}

export function generateBlackoutHotel(seed?: number): GeneratedFloor {
  return withSeededRandom(seed, () => {
  const half = CELL_SIZE * 0.5;
  const wallT = 0.34;
  const zoneMap = new Map<string, number>(); // 0 = hallway/grand hall, 1..3 = breaker rooms, 4..12 = side suites
  const doorEdges = new Map<
    string,
    {
      roomGx: number;
      roomGz: number;
      hallGx: number;
      hallGz: number;
      zoneId: number;
      locked?: boolean;
      isHidden?: boolean;
    }
  >();

  // Entry & Main Corridor
  [
    [0, 0],
    [0, 1],
    [0, 2],
  ].forEach(([gx, gz]) => zoneMap.set(key(gx, gz), 0));

  // Empty Central Grand Hall (gx = -1..1, gz = 3..5) + Recessed Elevator Bay (0, 6)
  for (let gx = -1; gx <= 1; gx++) {
    for (let gz = 3; gz <= 5; gz++) {
      zoneMap.set(key(gx, gz), 0);
    }
  }
  zoneMap.set(key(0, 6), 0);

  // West Wing Labyrinth -> West Boiler Breaker Room (zone 1 at -3,1, unlocked)
  [
    [-2, 4],
    [-3, 4],
    [-4, 4],
    [-4, 3],
    [-5, 3],
    [-5, 2],
    [-5, 1],
    [-4, 1],
  ].forEach(([gx, gz]) => zoneMap.set(key(gx, gz), 0));
  zoneMap.set(key(-3, 1), 1);
  doorEdges.set(edgeKey(-3, 1, -4, 1), {
    roomGx: -3,
    roomGz: 1,
    hallGx: -4,
    hallGz: 1,
    zoneId: 1,
    locked: false,
    isHidden: false,
  });

  // East Wing Labyrinth -> East Generator Breaker Room (zone 2 at 4,1, LOCKED)
  [
    [2, 4],
    [3, 4],
    [3, 3],
    [4, 3],
    [5, 3],
    [5, 2],
    [5, 1],
    [4, 4],
    [4, 5],
    [5, 5],
  ].forEach(([gx, gz]) => zoneMap.set(key(gx, gz), 0));
  zoneMap.set(key(4, 1), 2);
  doorEdges.set(edgeKey(4, 1, 5, 1), {
    roomGx: 4,
    roomGz: 1,
    hallGx: 5,
    hallGz: 1,
    zoneId: 2,
    locked: true,
    isHidden: true,
  });

  // North Switchgear Labyrinth (branches off 1,5 leaving 0,6 enclosed) -> North Breaker Room (zone 3 at 0,11, LOCKED)
  [
    [2, 5],
    [2, 6],
    [2, 7],
    [1, 7],
    [1, 8],
    [0, 8],
    [-1, 8],
    [-1, 9],
    [-1, 10],
    [0, 10],
  ].forEach(([gx, gz]) => zoneMap.set(key(gx, gz), 0));
  zoneMap.set(key(0, 11), 3);
  doorEdges.set(edgeKey(0, 11, 0, 10), {
    roomGx: 0,
    roomGz: 11,
    hallGx: 0,
    hallGz: 10,
    zoneId: 3,
    locked: true,
    isHidden: true,
  });

  // 9 Side Guest Suites & Storage Rooms across the 3 Wings (2 hide Breaker Room Keys!)
  const bonusRooms: Array<{
    rx: number;
    rz: number;
    hx: number;
    hz: number;
    zid: number;
    hasKey: boolean;
    coins: number;
  }> = [
    { rx: -4, rz: 5, hx: -4, hz: 4, zid: 4, hasKey: false, coins: 0 },
    { rx: -3, rz: 3, hx: -4, hz: 3, zid: 5, hasKey: true, coins: 0 },
    { rx: -4, rz: 2, hx: -5, hz: 2, zid: 6, hasKey: false, coins: 3 },
    { rx: 5, rz: 4, hx: 5, hz: 5, zid: 7, hasKey: false, coins: 2 },
    { rx: 3, rz: 2, hx: 3, hz: 3, zid: 8, hasKey: true, coins: 0 },
    { rx: 2, rz: 3, hx: 3, hz: 3, zid: 9, hasKey: false, coins: 0 },
    { rx: 0, rz: 9, hx: 0, hz: 8, zid: 10, hasKey: false, coins: 3 },
    { rx: 1, rz: 9, hx: 1, hz: 8, zid: 11, hasKey: false, coins: 0 },
    { rx: -2, rz: 8, hx: -1, hz: 8, zid: 12, hasKey: false, coins: 3 },
  ];
  for (const br of bonusRooms) {
    zoneMap.set(key(br.rx, br.rz), br.zid);
    doorEdges.set(edgeKey(br.rx, br.rz, br.hx, br.hz), {
      roomGx: br.rx,
      roomGz: br.rz,
      hallGx: br.hx,
      hallGz: br.hz,
      zoneId: br.zid,
    });
  }

  const cells: GeneratedFloor['cells'] = [];
  const cellSet = new Set<string>();
  zoneMap.forEach((zid, k) => {
    const [gx, gz] = k.split(',').map(Number);
    cellSet.add(k);
    cells.push({
      gx,
      gz,
      cx: gx * CELL_SIZE,
      cz: gz * CELL_SIZE,
      isRoomCenter: zid > 0 || (gx === 0 && gz === 4),
      isHallway: zid === 0,
    });
  });

  const wallSegments: Array<{ x: number; z: number; w: number; d: number }> = [];
  const colliders: AABB[] = [];
  const tables: Array<{ x: number; z: number; rotY: number }> = [];
  const doors: DoorInstance[] = [];
  const drawers: DrawerInstance[] = [];
  const coins: ClassCoinInstance[] = [];
  const lamps: HotelLamp[] = [];

  const addWallSeg = (x: number, z: number, w: number, d: number) => {
    wallSegments.push({ x, z, w, d });
    colliders.push({
      minX: x - w * 0.5,
      maxX: x + w * 0.5,
      minZ: z - d * 0.5,
      maxZ: z + d * 0.5,
    });
  };

  let nextDoorId = 1;
  const dirs: Array<[number, number]> = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  const processedEdges = new Set<string>();

  for (const c of cells) {
    const myZid = zoneMap.get(key(c.gx, c.gz)) ?? 0;
    for (const [dx, dz] of dirs) {
      const nx = c.gx + dx;
      const nz = c.gz + dz;
      const ek = edgeKey(c.gx, c.gz, nx, nz);
      if (processedEdges.has(ek)) continue;
      processedEdges.add(ek);

      const nZid = zoneMap.get(key(nx, nz));
      if (nZid === myZid) continue;

      const doorSpec = doorEdges.get(ek);
      const wx = c.cx + dx * half;
      const wz = c.cz + dz * half;

      if (doorSpec) {
        const doorW = 1.48;
        const sideSpan = (CELL_SIZE - doorW) * 0.5;
        const locked = Boolean(doorSpec.locked);
        const isHidden = Boolean(doorSpec.isHidden);
        if (dx !== 0) {
          addWallSeg(wx, wz - (doorW * 0.5 + sideSpan * 0.5), wallT, sideSpan);
          addWallSeg(wx, wz + (doorW * 0.5 + sideSpan * 0.5), wallT, sideSpan);
          doors.push({
            id: nextDoorId++,
            x: wx,
            z: wz,
            rotY: Math.PI / 2,
            swingDir: 1,
            zoneId: doorSpec.zoneId,
            isOpen: false,
            locked,
            isHidden,
            collider: { minX: wx - 0.18, maxX: wx + 0.18, minZ: wz - 0.72, maxZ: wz + 0.72 },
          });
        } else {
          addWallSeg(wx - (doorW * 0.5 + sideSpan * 0.5), wz, sideSpan, wallT);
          addWallSeg(wx + (doorW * 0.5 + sideSpan * 0.5), wz, sideSpan, wallT);
          doors.push({
            id: nextDoorId++,
            x: wx,
            z: wz,
            rotY: 0,
            swingDir: 1,
            zoneId: doorSpec.zoneId,
            isOpen: false,
            locked,
            isHidden,
            collider: { minX: wx - 0.72, maxX: wx + 0.72, minZ: wz - 0.18, maxZ: wz + 0.18 },
          });
        }
      } else {
        if (dx !== 0) {
          addWallSeg(wx, wz, wallT, CELL_SIZE + wallT * 0.25);
        } else {
          addWallSeg(wx, wz, CELL_SIZE + wallT * 0.25, wallT);
        }
      }
    }
  }

  // 3 Power Breaker Levers mounted deep inside the 3 Breaker Rooms
  const breakers: BreakerLeverInstance[] = [
    {
      id: 1,
      x: -3 * CELL_SIZE,
      z: 1 * CELL_SIZE - 1.9,
      rotY: 0,
      pulled: false,
      zoneName: '서쪽 보일러실',
    },
    {
      id: 2,
      x: 4 * CELL_SIZE,
      z: 1 * CELL_SIZE - 1.9,
      rotY: 0,
      pulled: false,
      zoneName: '동쪽 발전기실',
    },
    {
      id: 3,
      x: 0,
      z: 11 * CELL_SIZE + 1.9,
      rotY: Math.PI,
      pulled: false,
      zoneName: '북쪽 배전실',
    },
  ];
  for (const br of breakers) {
    colliders.push({
      minX: br.x - 0.55,
      maxX: br.x + 0.55,
      minZ: br.z - 0.45,
      maxZ: br.z + 0.45,
    });
  }

  // Empty Hotel Dining Hall Tables flanking the central aisle (nobody is here)
  [
    { x: -3.4, z: 18.2, rotY: 0 },
    { x: 3.4, z: 18.2, rotY: 0 },
    { x: -3.4, z: 22.8, rotY: 0 },
    { x: 3.4, z: 22.8, rotY: 0 },
  ].forEach((tb) => {
    tables.push(tb);
    colliders.push({
      minX: tb.x - 0.85,
      maxX: tb.x + 0.85,
      minZ: tb.z - 0.62,
      maxZ: tb.z + 0.62,
    });
  });

  // Familiar Hotel Elevator Alcove Center at (0, 6) facing -Z
  const banquetPos = { x: 0, z: 6 * CELL_SIZE - 0.2 };
  // Side & rear interior colliders of the familiar elevator cab (entry at -Z stays open)
  colliders.push(
    { minX: -2.4, maxX: -1.92, minZ: banquetPos.z - 2.3, maxZ: banquetPos.z + 2.3 },
    { minX: 1.92, maxX: 2.4, minZ: banquetPos.z - 2.3, maxZ: banquetPos.z + 2.3 },
    { minX: -2.4, maxX: 2.4, minZ: banquetPos.z + 1.85, maxZ: banquetPos.z + 2.4 },
  );

  // Drawers & Class Coins in the 9 side rooms (including 2 hidden Breaker Room Keys)
  let nextDrawerId = 1;
  let nextCoinId = 1;
  for (const br of bonusRooms) {
    const cx = br.rx * CELL_SIZE;
    const cz = br.rz * CELL_SIZE;
    const dirX = br.rx - br.hx;
    const dirZ = br.rz - br.hz;
    let dx = cx;
    let dz = cz;
    let rotY = 0;
    if (dirX !== 0) {
      dx = cx + dirX * 1.92;
      rotY = dirX < 0 ? Math.PI / 2 : -Math.PI / 2;
      colliders.push({ minX: dx - 0.45, maxX: dx + 0.45, minZ: dz - 0.5, maxZ: dz + 0.5 });
    } else {
      dz = cz + dirZ * 1.92;
      rotY = dirZ < 0 ? 0 : Math.PI;
      colliders.push({ minX: dx - 0.5, maxX: dx + 0.5, minZ: dz - 0.45, maxZ: dz + 0.45 });
    }

    drawers.push({
      id: nextDrawerId++,
      x: dx,
      z: dz,
      rotY,
      zoneId: br.zid,
      opened: false,
      hasKey: br.hasKey,
      keyTaken: false,
      containedLootId: null,
      containedCoins: br.coins,
    });

    if (br.zid === 4 || br.zid === 7 || br.zid === 10) {
      coins.push({
        id: nextCoinId++,
        value: 2,
        x: cx,
        y: 0.72,
        z: cz,
        collected: false,
        revealed: true,
      });
    }
  }

  // Reward coins inside the breaker rooms
  breakers.forEach((br) => {
    coins.push({
      id: nextCoinId++,
      value: 3,
      x: br.x + (br.id === 3 ? 1.1 : 0),
      y: 0.72,
      z: br.z + (br.rotY === 0 ? 1.55 : -1.55),
      collected: false,
      revealed: true,
    });
  });

  // Lamps start OFF (intensity 0) during Blackout and ignite when levers / full power restore!
  // [0..2] Breaker Rooms, [3..5] Familiar Elevator Bay & Empty Grand Hall
  lamps.push(
    { x: -3 * CELL_SIZE, z: 1.1 * CELL_SIZE, warmColor: 0xfde68a, baseIntensity: 0 },
    { x: 4 * CELL_SIZE, z: 1.1 * CELL_SIZE, warmColor: 0xfde68a, baseIntensity: 0 },
    { x: 0, z: 10.7 * CELL_SIZE, warmColor: 0xfde68a, baseIntensity: 0 },
    { x: 0, z: 5.55 * CELL_SIZE, warmColor: 0xffd28a, baseIntensity: 0 },
    { x: 0, z: 4 * CELL_SIZE, warmColor: 0xffc778, baseIntensity: 0 },
    { x: 0, z: 1.5 * CELL_SIZE, warmColor: 0xffc778, baseIntensity: 0 },
  );

  // O(1) spatial hash grid
  const colliderBuckets = new Map<string, AABB[]>();
  for (const col of colliders) {
    const gxMin = Math.floor((col.minX + half) / CELL_SIZE) - 1;
    const gxMax = Math.floor((col.maxX + half) / CELL_SIZE) + 1;
    const gzMin = Math.floor((col.minZ + half) / CELL_SIZE) - 1;
    const gzMax = Math.floor((col.maxZ + half) / CELL_SIZE) + 1;
    for (let gx = gxMin; gx <= gxMax; gx++) {
      for (let gz = gzMin; gz <= gzMax; gz++) {
        const bk = key(gx, gz);
        let arr = colliderBuckets.get(bk);
        if (!arr) {
          arr = [];
          colliderBuckets.set(bk, arr);
        }
        arr.push(col);
      }
    }
  }

  return {
    floor: 1,
    theme: 'black_out',
    quota: 0,
    cells,
    cellSet,
    colliders,
    colliderBuckets,
    wallSegments,
    pillars: [],
    tables,
    grates: [],
    pipes: [],
    lamps,
    doors,
    drawers,
    loot: [],
    coins,
    ladderPos: null,
    breakers,
    banquetPos,
  };
  });
}

export function generateAscentFloorLayout(floor: number, seed?: number): GeneratedFloor {
  return withSeededRandom(seed, () => {
  const clampedFloor = Math.max(1, Math.min(ASCENT_START_FLOOR, Math.floor(floor)));
  const progress = (ASCENT_START_FLOOR - clampedFloor) / Math.max(1, ASCENT_START_FLOOR - 1); // 0 at 25F -> 1 at 1F
  const zoneMap = new Map<string, number>();
  const doorEdges = new Map<
    string,
    { roomGx: number; roomGz: number; hallGx: number; hallGz: number; zoneId: number }
  >();
  const roomCellsList: Array<{ gx: number; gz: number; zoneId: number }> = [];

  const inBounds = (gx: number, gz: number) =>
    gx >= -6 && gx <= 6 && gz >= 1 && gz <= 10;

  zoneMap.set(key(0, 0), 0);
  const mainLen = clampedFloor === ASCENT_START_FLOOR ? 4 : Math.min(6, 4 + Math.floor(progress * 2));
  for (let gz = 1; gz <= mainLen; gz++) {
    zoneMap.set(key(0, gz), 0);
  }

  const wingRows = mainLen >= 6 ? [2, 4, 6] : [2, 4];
  const maxWing = clampedFloor === ASCENT_START_FLOOR ? 2 : Math.min(3, 2 + Math.floor(progress * 1.2));
  for (const wr of wingRows) {
    const westReach = Math.max(1, Math.round(maxWing) - (Math.random() < 0.2 ? 1 : 0));
    const eastReach = Math.max(1, Math.round(maxWing) - (Math.random() < 0.2 ? 1 : 0));
    for (let gx = -westReach; gx <= eastReach; gx++) {
      zoneMap.set(key(gx, wr), 0);
    }
  }

  const dirs: Array<[number, number]> = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  const candidates: Array<{ gx: number; gz: number; hallX: number; hallZ: number }> = [];
  for (let gx = -6; gx <= 6; gx++) {
    for (let gz = 1; gz <= 12; gz++) {
      if (zoneMap.has(key(gx, gz))) continue;
      for (const [dx, dz] of dirs) {
        const hx = gx + dx;
        const hz = gz + dz;
        if (hx === 0 && hz === 0) continue;
        if (zoneMap.get(key(hx, hz)) === 0) {
          candidates.push({ gx, gz, hallX: hx, hallZ: hz });
          break;
        }
      }
    }
  }

  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = candidates[i];
    candidates[i] = candidates[j];
    candidates[j] = tmp;
  }

  let nextZoneId = 1;
  const roomCenters = new Set<string>();
  const zoneDoorCounts = new Map<number, number>();
  const zoneCellsByZone = new Map<number, Array<{ gx: number; gz: number }>>();

  for (const cand of candidates) {
    const ck = key(cand.gx, cand.gz);
    if (zoneMap.has(ck)) continue;

    const zid = nextZoneId++;
    const assigned: Array<{ gx: number; gz: number }> = [{ gx: cand.gx, gz: cand.gz }];
    zoneMap.set(ck, zid);
    doorEdges.set(edgeKey(cand.gx, cand.gz, cand.hallX, cand.hallZ), {
      roomGx: cand.gx,
      roomGz: cand.gz,
      hallGx: cand.hallX,
      hallGz: cand.hallZ,
      zoneId: zid,
    });
    zoneDoorCounts.set(zid, 1);

    if (Math.random() < 0.35) {
      const awayX = cand.gx - cand.hallX;
      const awayZ = cand.gz - cand.hallZ;
      const ext = { gx: cand.gx + awayX, gz: cand.gz + awayZ };
      if (inBounds(ext.gx, ext.gz) && !zoneMap.has(key(ext.gx, ext.gz))) {
        zoneMap.set(key(ext.gx, ext.gz), zid);
        assigned.push(ext);
      }
    }

    zoneCellsByZone.set(zid, assigned);
    for (const ac of assigned) {
      roomCellsList.push({ gx: ac.gx, gz: ac.gz, zoneId: zid });
    }
  }

  // Pick 1 single-door room away from the elevator to serve as the Locked Gear/Vault Room
  let hiddenZoneId = -1;
  let bestHiddenDist = -1;
  for (const [zid, dCount] of zoneDoorCounts.entries()) {
    if (dCount !== 1) continue;
    const zCells = zoneCellsByZone.get(zid);
    if (!zCells || zCells.length === 0) continue;
    const dist = Math.hypot(zCells[0].gx * CELL_SIZE, zCells[0].gz * CELL_SIZE);
    if (dist > bestHiddenDist) {
      bestHiddenDist = dist;
      hiddenZoneId = zid;
    }
  }

  const cellSet = new Set<string>(zoneMap.keys());
  const cells: GeneratedFloor['cells'] = [];
  for (const k of cellSet) {
    const [gx, gz] = k.split(',').map(Number);
    const zid = zoneMap.get(k) ?? 0;
    cells.push({
      gx,
      gz,
      cx: gx * CELL_SIZE,
      cz: gz * CELL_SIZE,
      isRoomCenter: roomCenters.has(k),
      isHallway: zid === 0 && !(gx === 0 && gz === 0),
    });
  }

  const wallThickness = 0.56;
  const half = CELL_SIZE / 2;
  const jambOffset = 1.765;
  const jambLen = 2.03;
  const wallSegments: GeneratedFloor['wallSegments'] = [];
  const colliders: AABB[] = [];
  const addedWalls = new Set<string>();
  const doors: DoorInstance[] = [];
  const addedDoorEdges = new Set<string>();
  let nextDoorId = 1;

  const pushWall = (x: number, z: number, w: number, d: number) => {
    const wKey = `${x.toFixed(2)},${z.toFixed(2)},${w.toFixed(2)},${d.toFixed(2)}`;
    if (addedWalls.has(wKey)) return;
    addedWalls.add(wKey);
    wallSegments.push({ x, z, w, d });
    colliders.push({
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
    });
  };

  const pushDoorway = (
    ax: number,
    az: number,
    bx: number,
    bz: number,
    horizontalWall: boolean,
    wx: number,
    wz: number,
  ) => {
    const ek = edgeKey(ax, az, bx, bz);
    if (addedDoorEdges.has(ek)) return;
    addedDoorEdges.add(ek);
    const info = doorEdges.get(ek);
    if (!info) return;

    const isHidden = info.zoneId === hiddenZoneId;
    const swingDir = horizontalWall
      ? info.roomGz > info.hallGz
        ? -1
        : 1
      : info.roomGx > info.hallGx
        ? -1
        : 1;

    doors.push({
      id: nextDoorId++,
      x: wx,
      z: wz,
      rotY: horizontalWall ? 0 : Math.PI / 2,
      swingDir,
      zoneId: info.zoneId,
      isOpen: false,
      locked: isHidden,
      isHidden,
      collider: horizontalWall
        ? { minX: wx - 0.8, maxX: wx + 0.8, minZ: wz - 0.25, maxZ: wz + 0.25 }
        : { minX: wx - 0.25, maxX: wx + 0.25, minZ: wz - 0.8, maxZ: wz + 0.8 },
    });
  };

  for (const c of cells) {
    const myZone = zoneMap.get(key(c.gx, c.gz)) ?? 0;

    // North
    {
      const nZone = zoneMap.get(key(c.gx, c.gz - 1));
      const edgeZ = c.cz - half;
      if (nZone === undefined) {
        pushWall(c.cx, edgeZ, CELL_SIZE + wallThickness, wallThickness);
      } else if (myZone !== nZone) {
        if (doorEdges.has(edgeKey(c.gx, c.gz, c.gx, c.gz - 1))) {
          pushWall(c.cx - jambOffset, edgeZ, jambLen, wallThickness);
          pushWall(c.cx + jambOffset, edgeZ, jambLen, wallThickness);
          pushDoorway(c.gx, c.gz, c.gx, c.gz - 1, true, c.cx, edgeZ);
        } else {
          pushWall(c.cx, edgeZ, CELL_SIZE + wallThickness, wallThickness);
        }
      }
    }
    // South
    {
      const nZone = zoneMap.get(key(c.gx, c.gz + 1));
      const edgeZ = c.cz + half;
      if (nZone === undefined) {
        pushWall(c.cx, edgeZ, CELL_SIZE + wallThickness, wallThickness);
      } else if (myZone !== nZone) {
        if (doorEdges.has(edgeKey(c.gx, c.gz, c.gx, c.gz + 1))) {
          pushWall(c.cx - jambOffset, edgeZ, jambLen, wallThickness);
          pushWall(c.cx + jambOffset, edgeZ, jambLen, wallThickness);
          pushDoorway(c.gx, c.gz, c.gx, c.gz + 1, true, c.cx, edgeZ);
        } else {
          pushWall(c.cx, edgeZ, CELL_SIZE + wallThickness, wallThickness);
        }
      }
    }
    // West
    {
      const nZone = zoneMap.get(key(c.gx - 1, c.gz));
      const edgeX = c.cx - half;
      if (nZone === undefined) {
        pushWall(edgeX, c.cz, wallThickness, CELL_SIZE + wallThickness);
      } else if (myZone !== nZone) {
        if (doorEdges.has(edgeKey(c.gx, c.gz, c.gx - 1, c.gz))) {
          pushWall(edgeX, c.cz - jambOffset, wallThickness, jambLen);
          pushWall(edgeX, c.cz + jambOffset, wallThickness, jambLen);
          pushDoorway(c.gx, c.gz, c.gx - 1, c.gz, false, edgeX, c.cz);
        } else {
          pushWall(edgeX, c.cz, wallThickness, CELL_SIZE + wallThickness);
        }
      }
    }
    // East
    {
      const nZone = zoneMap.get(key(c.gx + 1, c.gz));
      const edgeX = c.cx + half;
      if (nZone === undefined) {
        pushWall(edgeX, c.cz, wallThickness, CELL_SIZE + wallThickness);
      } else if (myZone !== nZone) {
        if (doorEdges.has(edgeKey(c.gx, c.gz, c.gx + 1, c.gz))) {
          pushWall(edgeX, c.cz - jambOffset, wallThickness, jambLen);
          pushWall(edgeX, c.cz + jambOffset, wallThickness, jambLen);
          pushDoorway(c.gx, c.gz, c.gx + 1, c.gz, false, edgeX, c.cz);
        } else {
          pushWall(edgeX, c.cz, wallThickness, CELL_SIZE + wallThickness);
        }
      }
    }
  }

  const pillars: GeneratedFloor['pillars'] = [
    { x: -2.05, z: 2.75 },
    { x: 2.05, z: 2.75 },
  ];
  const tables: GeneratedFloor['tables'] = [];
  const drawers: DrawerInstance[] = [];
  const grates: GeneratedFloor['grates'] = [];
  const pipes: GeneratedFloor['pipes'] = [];
  const tableCells = new Map<string, { x: number; z: number; rotY: number }>();
  let nextDrawerId = 1;

  const addPropCollider = (cx: number, cz: number, hw: number, hd: number) => {
    colliders.push({ minX: cx - hw, maxX: cx + hw, minZ: cz - hd, maxZ: cz + hd });
  };
  addPropCollider(-2.05, 2.75, 0.28, 0.28);
  addPropCollider(2.05, 2.75, 0.28, 0.28);

  for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    if (c.gx === 0 && c.gz === 0) continue;

    const myZone = zoneMap.get(key(c.gx, c.gz)) ?? 0;
    const isSolidSide = (nx: number, nz: number) => {
      const nzId = zoneMap.get(key(nx, nz));
      if (nzId === undefined) return true;
      if (nzId === myZone) return false;
      return !doorEdges.has(edgeKey(c.gx, c.gz, nx, nz));
    };

    const solidN = isSolidSide(c.gx, c.gz - 1);
    const solidS = isSolidSide(c.gx, c.gz + 1);
    const solidW = isSolidSide(c.gx - 1, c.gz);
    const solidE = isSolidSide(c.gx + 1, c.gz);

    const openN = zoneMap.get(key(c.gx, c.gz - 1)) === myZone;
    const openS = zoneMap.get(key(c.gx, c.gz + 1)) === myZone;
    const openW = zoneMap.get(key(c.gx - 1, c.gz)) === myZone;
    const openE = zoneMap.get(key(c.gx + 1, c.gz)) === myZone;

    if (i % 2 === 0) {
      pipes.push({ x: c.cx, z: c.cz, rotY: openE || openW ? Math.PI / 2 : 0 });
    }
    if (
      c.isHallway &&
      (Number(openN) + Number(openS) + Number(openW) + Number(openE) >= 3 ||
        (c.gx === 0 && c.gz === 1))
    ) {
      grates.push({ x: c.cx, z: c.cz });
    }

    if (myZone >= 1) {
      const drawerChance = 0.58;
      if (solidN && Math.random() < drawerChance) {
        const sx = c.cx;
        const sz = c.cz - half + 0.6;
        drawers.push({
          id: nextDrawerId++,
          x: sx,
          z: sz,
          rotY: 0,
          zoneId: myZone,
          opened: false,
          hasKey: false,
          keyTaken: false,
          containedLootId: null,
          containedCoins: 0,
          containedFuel: 0,
        });
        addPropCollider(sx, sz, 0.8, 0.31);
      } else if (solidS && Math.random() < drawerChance) {
        const sx = c.cx;
        const sz = c.cz + half - 0.6;
        drawers.push({
          id: nextDrawerId++,
          x: sx,
          z: sz,
          rotY: Math.PI,
          zoneId: myZone,
          opened: false,
          hasKey: false,
          keyTaken: false,
          containedLootId: null,
          containedCoins: 0,
          containedFuel: 0,
        });
        addPropCollider(sx, sz, 0.8, 0.31);
      } else if (solidW && Math.random() < drawerChance) {
        const sx = c.cx - half + 0.6;
        const sz = c.cz;
        drawers.push({
          id: nextDrawerId++,
          x: sx,
          z: sz,
          rotY: Math.PI / 2,
          zoneId: myZone,
          opened: false,
          hasKey: false,
          keyTaken: false,
          containedLootId: null,
          containedCoins: 0,
          containedFuel: 0,
        });
        addPropCollider(sx, sz, 0.31, 0.8);
      } else if (solidE && Math.random() < drawerChance) {
        const sx = c.cx + half - 0.6;
        const sz = c.cz;
        drawers.push({
          id: nextDrawerId++,
          x: sx,
          z: sz,
          rotY: -Math.PI / 2,
          zoneId: myZone,
          opened: false,
          hasKey: false,
          keyTaken: false,
          containedLootId: null,
          containedCoins: 0,
          containedFuel: 0,
        });
        addPropCollider(sx, sz, 0.31, 0.8);
      }

      if (!(clampedFloor === ASCENT_START_FLOOR && myZone === hiddenZoneId) && Math.random() < 0.56) {
        const rotY = Math.random() < 0.5 ? 0 : Math.PI / 2;
        const tx = c.cx + (Math.random() - 0.5) * 0.3;
        const tz = c.cz + (Math.random() - 0.5) * 0.3;
        tables.push({ x: tx, z: tz, rotY });
        tableCells.set(key(c.gx, c.gz), { x: tx, z: tz, rotY });
        if (rotY === 0) addPropCollider(tx, tz, 0.74, 0.49);
        else addPropCollider(tx, tz, 0.49, 0.74);
      }
    }
  }

  let nonHiddenDrawers = drawers.filter((d) => d.zoneId !== hiddenZoneId);
  if (nonHiddenDrawers.length === 0) {
    const fx = -1.65;
    const fz = 5.0;
    const fallbackDrawer: DrawerInstance = {
      id: nextDrawerId++,
      x: fx,
      z: fz,
      rotY: Math.PI / 2,
      zoneId: 0,
      opened: false,
      hasKey: false,
      keyTaken: false,
      containedLootId: null,
      containedCoins: 0,
      containedFuel: 0,
    };
    drawers.push(fallbackDrawer);
    addPropCollider(fx, fz, 0.31, 0.8);
    nonHiddenDrawers = [fallbackDrawer];
  }
  nonHiddenDrawers.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
  const nearPoolSize = Math.min(2, nonHiddenDrawers.length);
  const keyDrawer = nonHiddenDrawers[Math.floor(Math.random() * nearPoolSize)];
  keyDrawer.hasKey = true;

  // Hidden Elevator Gear on Floor 25 inside the Locked Hidden Room!
  let gearPos: { x: number; z: number } | null = null;
  if (clampedFloor === ASCENT_START_FLOOR) {
    const hCells = hiddenZoneId !== -1 ? zoneCellsByZone.get(hiddenZoneId) : undefined;
    const gc = hCells && hCells.length > 0 ? hCells[0] : { gx: 0, gz: mainLen };
    gearPos = { x: gc.gx * CELL_SIZE, z: gc.gz * CELL_SIZE };
    addPropCollider(gearPos.x, gearPos.z, 0.44, 0.44);

    // Designate one unlocked door on Floor 25 as the suspicious green door
    const greenCandidates = doors.filter((d) => !d.isHidden && !d.locked);
    if (greenCandidates.length > 0) {
      const picked = greenCandidates[Math.floor(Math.random() * greenCandidates.length)];
      picked.isGreenDoor = true;
    }
  }

  // Fuel Quota & Fuel Canisters (50L each) across normal rooms & drawers (accessible pacing for 25F -> 1F)
  const fuelQuota = clampedFloor >= 11 ? 50 : 100;
  const neededCans = Math.ceil(fuelQuota / 50);
  const worldCanCount = neededCans + 6;

  const normalRoomCells = roomCellsList
    .filter((r) => r.zoneId !== hiddenZoneId)
    .map((r) => ({ gx: r.gx, gz: r.gz, cx: r.gx * CELL_SIZE, cz: r.gz * CELL_SIZE }));
  const spawnPool =
    normalRoomCells.length > 0
      ? normalRoomCells
      : cells
          .filter((c) => !(c.gx === 0 && c.gz === 0))
          .map((c) => ({ gx: c.gx, gz: c.gz, cx: c.cx, cz: c.cz }));

  for (let i = spawnPool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = spawnPool[i];
    spawnPool[i] = spawnPool[j];
    spawnPool[j] = tmp;
  }

  const fuelCans: FuelCanInstance[] = [];
  let nextFuelId = 1;
  for (let i = 0; i < worldCanCount; i++) {
    const cell = spawnPool[i % spawnPool.length];
    const tbl = tableCells.get(key(cell.gx, cell.gz));
    const fx = tbl ? tbl.x + (Math.random() - 0.5) * 0.4 : cell.cx + (Math.random() - 0.5) * 1.9;
    const fz = tbl ? tbl.z + (Math.random() - 0.5) * 0.3 : cell.cz + (Math.random() - 0.5) * 1.9;
    const fy = tbl ? 0.76 : 0.02;
    fuelCans.push({
      id: nextFuelId++,
      amount: 50,
      x: fx,
      y: fy,
      z: fz,
      collected: false,
      revealed: true,
    });
  }

  // Drawers also yield extra Fuel Canisters and Class Coins
  const coins: ClassCoinInstance[] = [];
  let nextCoinId = 1;
  for (const dr of drawers) {
    if (dr.hasKey) continue;
    const roll = Math.random();
    if (roll < 0.58) {
      dr.containedFuel = 50;
    } else if (roll < 0.85) {
      dr.containedCoins = Math.random() < 0.35 ? 2 : 1;
    }
  }

  if (hiddenZoneId !== -1) {
    const hCells = zoneCellsByZone.get(hiddenZoneId) ?? [];
    if (hCells.length > 0) {
      const hc = hCells[0];
      coins.push({
        id: nextCoinId++,
        value: 3,
        x: hc.gx * CELL_SIZE + (clampedFloor === ASCENT_START_FLOOR ? 1.15 : 0),
        y: 0.72,
        z: hc.gz * CELL_SIZE,
        collected: false,
        revealed: true,
      });
      if (clampedFloor !== ASCENT_START_FLOOR) {
        fuelCans.push({
          id: nextFuelId++,
          amount: 50,
          x: hc.gx * CELL_SIZE - 0.85,
          y: 0.02,
          z: hc.gz * CELL_SIZE,
          collected: false,
          revealed: true,
        });
      }
    }
  }

  const colliderBuckets = new Map<string, AABB[]>();
  for (const col of colliders) {
    const gxMin = Math.floor((col.minX + half) / CELL_SIZE) - 1;
    const gxMax = Math.floor((col.maxX + half) / CELL_SIZE) + 1;
    const gzMin = Math.floor((col.minZ + half) / CELL_SIZE) - 1;
    const gzMax = Math.floor((col.maxZ + half) / CELL_SIZE) + 1;
    for (let gx = gxMin; gx <= gxMax; gx++) {
      for (let gz = gzMin; gz <= gzMax; gz++) {
        const bk = key(gx, gz);
        let arr = colliderBuckets.get(bk);
        if (!arr) {
          arr = [];
          colliderBuckets.set(bk, arr);
        }
        arr.push(col);
      }
    }
  }

  return {
    floor: clampedFloor,
    theme: 'ascent',
    quota: fuelQuota,
    cells,
    cellSet,
    colliders,
    colliderBuckets,
    wallSegments,
    pillars,
    tables,
    grates,
    pipes,
    lamps: [],
    doors,
    drawers,
    loot: [],
    coins,
    fuelCans,
    fuelQuota,
    gearPos,
    ladderPos: null,
  };
  });
}
