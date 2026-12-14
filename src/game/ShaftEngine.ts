import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { shaftAudio } from './audio';
import {
  AABB,
  BreakerLeverInstance,
  CELL_SIZE,
  deriveMultiplayerFloorSeed,
  DoorInstance,
  DrawerInstance,
  GeneratedFloor,
  generateAscentFloorLayout,
  generateBlackoutHotel,
  generateFloorLayout,
  generateMineCorridorRun,
  HideCabinetInstance,
} from './levelGen';
import {
  BreakerLeverRig,
  CableCarRig,
  CrucifixSealRig,
  createAbyssExplorerRig,
  createApprenticeBellboyRig,
  createBreakerLeverRig,
  createCableCarRig,
  createCoreRodRig,
  createCreatorCharacterRig,
  createCrucifixSealRig,
  createElevatorGearRig,
  createElevatorRig,
  createEscapeLadder,
  createEscapePodRig,
  createFirstPersonArmsRig,
  createFlyrusRig,
  createFuelCanisterRig,
  createGrandmasterRig,
  createHelicopterCallerRig,
  createMineChaserRig,
  createMonsterJumpscareRig,
  createMoonHotelDiorama,
  createRemotePlayerNameTag,
  createRescueHelicopterRig,
  createRooftopGeneratorRig,
  createRunnerRig,
  createSewerValveRig,
  createTreasureHunterRig,
  createVissionRig,
  disposeFirstPersonArmsRig,
  disposePlayerRig,
  DoorRig,
  DrawerRig,
  ElevatorGearRig,
  ElevatorRig,
  EscapePodRig,
  FirstPersonArmsRig,
  FlyrusRig,
  FoodAssetCache,
  HelicopterCallerRig,
  HidingCabinetRig,
  HotelInteractiveCache,
  MineChaserRig,
  MonsterJumpscareRig,
  RescueHelicopterRig,
  RooftopGeneratorRig,
  ScavengerRig,
  setRigEquippedProp,
  SewerValveRig,
  VissionRig,
} from './models';
import { LocalTransformPayload, MultiplayerClient } from './multiplayer';
import { createShaftTextures, ShaftTextures } from './textures';
import {
  ASCENT_START_FLOOR,
  BADGE_DEFS,
  BadgeDefinition,
  BadgeId,
  CameraMode,
  ChapterId,
  CLASS_DEFS,
  ClassCoinInstance,
  ClassDefinition,
  CreatorGiftKind,
  EquippedInventoryItem,
  FINAL_FLOOR,
  FuelCanInstance,
  GamePhase,
  HOTEL_FINAL_FLOOR,
  HudSnapshot,
  LOOT_DEFS,
  LootInstance,
  MINE_START_FLOOR,
  MUTATION_DEFS,
  OUT_HOTEL_TARGET_KM,
  PlayerClassId,
  REVIVE_TICKET_COST,
  SyncedWorldEvent,
  UpgradeId,
  UpgradeState,
} from './types';

// Pre-allocated scratch math objects (Zero GC in render loop)
const _vec3 = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const EMPTY_LOOT_BLIPS: Array<{ x: number; z: number; color: string }> = [];
const _heliEye = new THREE.Vector3();
const _heliLook = new THREE.Vector3();
const _heliDoorPos = new THREE.Vector3();
const _snowSinLut = new Float64Array(8);
const _snowCosLut = new Float64Array(8);

interface CameraBox3D {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  colorHex: number;
}

interface RemoteAvatarEntry {
  id: string;
  classId: PlayerClassId;
  creatorEvil: boolean;
  name: string;
  featuredBadgeId: BadgeId | null;
  equippedItem: EquippedInventoryItem;
  rig: ScavengerRig;
  nameTag: THREE.Sprite;
  x: number;
  y: number;
  z: number;
  yaw: number;
  walkCycle: number;
  handActionType: 'door' | 'drawer' | 'pickup' | 'crucifix_banish' | null;
  handActionTimer: number;
  handActionDuration: number;
}

export class ShaftEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private hemiLight!: THREE.HemisphereLight;
  private keyLight!: THREE.DirectionalLight;
  private textures!: ShaftTextures;
  private foodCache!: FoodAssetCache;
  private hotelCache!: HotelInteractiveCache;
  private isSoftwareGl = false;

  private elevator!: ElevatorRig;
  private player!: ScavengerRig;
  private localNameTag: THREE.Sprite | null = null;
  private firstPersonArms!: FirstPersonArmsRig;
  private shaftGroup!: THREE.Group;
  private shaftMat!: THREE.MeshStandardMaterial;
  private shaftRings: THREE.Group[] = [];
  private levelGroup!: THREE.Group;

  // Dynamic level entities
  private currentLayout: GeneratedFloor | null = null;
  private exploredCellKeys = new Set<string>();
  private lootById = new Map<number, LootInstance>();
  private lootMeshes = new Map<number, THREE.Group>();
  private coinById = new Map<number, ClassCoinInstance>();
  private coinMeshes = new Map<number, THREE.Group>();
  private pingBeacons = new Map<number, THREE.Mesh>();
  private doorRigs = new Map<number, { rig: DoorRig; inst: DoorInstance }>();
  private drawerRigs = new Map<number, { rig: DrawerRig; inst: DrawerInstance }>();
  private hideCabinetRigs = new Map<number, { rig: HidingCabinetRig; inst: HideCabinetInstance }>();
  private hidingCabinetId: number | null = null;
  private cabinetMotion: {
    mode: 'enter' | 'exit';
    cabId: number;
    timer: number;
    duration: number;
    closedAtDoor: boolean;
    startX: number;
    startZ: number;
    startYaw: number;
    midYaw: number;
    threshX: number;
    threshZ: number;
    targetX: number;
    targetZ: number;
    targetYaw: number;
  } | null = null;
  private activeAnimatingDoors = new Set<number>();
  private activeAnimatingDrawers = new Set<number>();
  private activeAnimatingCabinets = new Set<number>();
  private activeParticleCount = 0;
  private flyrusRig: FlyrusRig | null = null;
  private flyrusState: 'idle' | 'warning' | 'rushing' = 'idle';
  private flyrusCooldown = 19.8;
  private flyrusWarningTimer = 0;
  private flyrusPathIdx = 0;
  private flyrusEndIdx = 0;
  private flyrusSpawnCount = 0;
  private flyrusKilledPlayer = false;
  private flyrusCustomStart: THREE.Vector3 | null = null;
  private flyrusCustomEnd: THREE.Vector3 | null = null;
  private flyrusCustomProgress = 0;
  private vissionRig: VissionRig | null = null;
  private vissionState: 'idle' | 'warning' | 'rushing' = 'idle';
  private vissionWarningTimer = 0;
  private vissionStartIdx = 0;
  private vissionEndIdx = 0;
  private vissionPassIdx = 0;
  private vissionProgress = 0;
  private vissionKilledPlayer = false;
  private vissionSpawnedThisRun = false;
  private vissionTriggerWp = 9999;
  private vissionCustomStart: THREE.Vector3 | null = null;
  private vissionCustomEnd: THREE.Vector3 | null = null;
  private minePlayerWpIdx = 0;
  private mineChaserRig: MineChaserRig | null = null;
  private mineChaseTriggered = false;
  private mineChaseActive = false;
  private mineChaseFreePursuit = false;
  private mineChasePathIdx = 0;
  private mineChaseStepTimer = 0;
  private mineChaseCrucifixImmuneTimer = 0;
  private ch2DrawersSinceCrucifix = 0;
  private chaseCutsceneChaserX = 0;
  private chaseCutsceneChaserZ = 0;
  private chaseCutsceneLookAtChaserYaw = 0;
  private chaseCutsceneReturnYaw = 0;
  private monsterJumpscareRig: MonsterJumpscareRig | null = null;
  private activeJumpscareKind: 'flyrus' | 'vission' | 'chaser' | null = null;
  private crucifixSealRig: CrucifixSealRig | null = null;
  private crucifixSealState: {
    active: boolean;
    monster: 'flyrus' | 'vission' | 'chaser';
    timer: number;
    duration: number;
    x: number;
    y: number;
    z: number;
    previewOnly?: boolean;
  } | null = null;
  private breakerRigs = new Map<number, { rig: BreakerLeverRig; inst: BreakerLeverInstance }>();
  private blackoutElevatorRig: ElevatorRig | null = null;
  private blackoutFlickerTimer = 0;
  private gearRig: ElevatorGearRig | null = null;
  private gearBeacon: THREE.Mesh | null = null;
  private fuelById = new Map<number, FuelCanInstance>();
  private fuelMeshes = new Map<number, THREE.Group>();
  private fuelBeacons = new Map<number, THREE.Mesh>();
  private levelDisposables: Array<{ dispose: () => void }> = [];

  // Pooled warm hotel corridor/room lights (fixed 4-light pool + 1 shared entity glow -> fast shaders)
  private hotelLightPool: THREE.PointLight[] = [];
  private readonly maxHotelLights = 4;
  private nearestLampIdx = new Int32Array(4);
  private nearestLampDist = new Float32Array(4);
  private lastLightPoolRefX = 9999;
  private lastLightPoolRefZ = 9999;
  private lastLightPoolLampsRef: unknown = null;
  private entityGlowLight!: THREE.PointLight;

  // Particle pool
  private particleMesh!: THREE.InstancedMesh;
  private particles: ParticleSlot[] = [];
  private readonly maxParticles = 100;

  // Scanner pulse ring
  private scannerRing!: THREE.Mesh;
  private scannerRingMat!: THREE.MeshBasicMaterial;
  private scannerWaveTimer = 0;
  private scannerRevealTimer = 0;
  private scannerCooldown = 0;

  // Game state
  private phase: GamePhase = 'lobby';
  private splashActive = true;
  private chapter: ChapterId = 1;
  private floor = 1;
  private stamina = 100;
  private deliveredValue = 0;
  private carryoverValue = 0;
  private credits = 0;
  private totalScore = 0;
  private bestFloor = 1;
  private classCoins = 0;
  private reviveTickets = 0;
  private reviveGraceTimer = 0;
  private creatorGodMode = false;
  private creatorNoclip = false;
  private creatorMaxFlashlight = false;
  private creatorTimeFreeze = false;
  private creatorCrucifixAura = false;
  private creatorAutoMagnet = false;
  private creatorXray = false;
  private creatorLuckBoost: 1 | 5 | 20 | 100 | 1000 | 10000 = 1;
  private creatorSpeedMult: 1 | 2 | 3.5 | 6 | 10 | 15 | 25 = 1;
  private unlockedClasses = new Set<PlayerClassId>(['rookie']);
  private selectedClass: PlayerClassId = 'rookie';
  private hasHiddenKey = false;
  private crucifixCount = 0;
  private bandageCount = 0;
  private equippedItem: EquippedInventoryItem = 'none';
  private floorBannerTimer = 0;
  private pausedFromPhase: 'descending' | 'exploring' = 'exploring';
  private cutsceneElapsed = 0;
  private cutsceneStage = 0;
  private cutsceneMode:
    | 'crash50'
    | 'escape100'
    | 'plane3'
    | 'blackout4'
    | 'ascent1'
    | 'rooftop6'
    | 'sewer7'
    | 'core8'
    | 'mineChase70'
    | 'death' = 'crash50';
  private cutsceneSubtitle: string | null = null;
  private cutsceneTitleCard = false;
  private cutsceneCrashBuilt = false;
  private cutsceneBlackout = 0;
  private cutsceneInstantBlackout = false;
  private cutsceneInteractive = false;
  private cutsceneCollapseEyeY = 1.56;
  private cutsceneCollapseRoll = 0;
  private cutsceneFovOffset = 0;
  private cutsceneVignette = 0.42;
  private cutsceneImpactFlash = 0;
  private deathEncroachProgress = 0;
  private deathSkullProgress = 0;
  private cutsceneHandMode:
    | 'none'
    | 'walk'
    | 'climb_ladder'
    | 'pull_lever'
    | 'reach_hatch'
    | 'fall_flail'
    | 'brace_impact'
    | 'get_up'
    | 'shield_heat' = 'none';
  private cutsceneHandProgress = 0;
  private cutsceneStepCount = 0;
  private cutsceneWalkSpeed = 0;
  private cutsceneCaptureKey = '';
  private cutsceneCapX = 0;
  private cutsceneCapY = 1.56;
  private cutsceneCapZ = 0;
  private cutsceneCapYaw = 0;
  private cutsceneCapPitch = 0;
  private cutsceneCapRoll = 0;
  private cutsceneStepWeight = 0;
  private cutsceneWalkPhase = 0;
  private csArmsVisibleAlpha = 0;
  private coreBrokenLidMesh: THREE.Group | null = null;
  private sceneEnvironmentTex: THREE.Texture | null = null;
  private pendingDeathReason = '사망했습니다';
  private ladderStepCount = 0;
  private exteriorDoorLockGroup: THREE.Group | null = null;
  private wasInLobbyElevator = false;
  private lobbyElevatorPositions: Array<{ x: number; z: number }> = [];
  private rainInst: THREE.InstancedMesh | null = null;
  private rainDrops: Array<{ x: number; y: number; z: number; speed: number }> = [];
  private rainIntensity = 0;
  // Fog-distance culling & HUD cache (eliminates draw-call & GC lag in large levels)
  private lastCullX = 9999;
  private lastCullZ = 9999;
  private cullTimer = 0;
  private lastVisitedGx = 9999;
  private lastVisitedGz = 9999;
  private cachedExploredSize = -1;
  private cachedExploredCells: Array<{ gx: number; gz: number }> = [];
  private cachedCarriedKey = '';
  private cachedCarriedHudItems: HudSnapshot['carriedItems'] = [];
  // Chapter 3: THE OUT HOTEL (Dark Rainy Forest & Helicopter Rescue)
  private outCallerRig: HelicopterCallerRig | null = null;
  private outCallerBeacon: THREE.Mesh | null = null;
  private outCallerPos = new THREE.Vector3(0, 0, -48);
  private outCallerFound = false;
  private outFlareBeacons: THREE.Mesh[] = [];
  private outFlareLitMat: THREE.MeshBasicMaterial | null = null;
  private outFlareDimMat: THREE.MeshBasicMaterial | null = null;
  private outFlareGreenMat: THREE.MeshBasicMaterial | null = null;
  private rescueChopperRig: RescueHelicopterRig | null = null;
  private hotelRearDoorPivot: THREE.Group | null = null;
  private heliFootstepTimer = 0;
  private outForestCoins: Array<{
    id: number;
    mesh: THREE.Group;
    beacon: THREE.Mesh;
    x: number;
    y: number;
    z: number;
    value: number;
    collected: boolean;
  }> = [];
  private outCoinsCollected = 0;
  private outCoinsTotal = 8;
  private outHotelElapsed = 0;
  private cartDistanceKm = 0;
  private cartSpeed = 0;
  private cartMounted = false;
  private airfieldArrived = false;
  // Chapter 4: THE BLACK OUT
  private leversPulled = 0;
  private powerRestored = false;
  private blackoutElevatorHits = 0;
  // Chapter 5: THE ASCENT
  private gearCollected = false;
  private gearInstalled = false;
  private fuelDelivered = 0;
  private fuelCarried = 0;
  // Chapter 6: THE ROOFTOP (Snowy Blizzard Rooftop & Mountain Cable Car)
  private rooftopGenerators: Array<{
    id: number;
    zoneName: string;
    x: number;
    z: number;
    rotY: number;
    active: boolean;
    crankProgress: number;
    crankCooldown: number;
    rig: RooftopGeneratorRig;
    beacon: THREE.Mesh;
  }> = [];
  private rooftopGeneratorsActive = 0;
  private readonly rooftopGeneratorsTotal = 3;
  private rooftopWarmth = 100;
  private rooftopWindTimer = 0;
  private rooftopWindActive = false;
  private rooftopWindDirX = 1;
  private rooftopIcePatches: Array<{ x: number; z: number; rx: number; rz: number }> = [];
  private cableCarRig: CableCarRig | null = null;
  private cableCarStationBeacon: THREE.Mesh | null = null;
  private cableCarPos = new THREE.Vector3(0, 0, -29.0);
  private rooftopCoins: Array<{
    id: number;
    mesh: THREE.Group;
    beacon: THREE.Mesh;
    x: number;
    y: number;
    z: number;
    value: number;
    collected: boolean;
  }> = [];
  private rooftopCoinsCollected = 0;
  private rooftopCoinsTotal = 8;
  private snowInst: THREE.InstancedMesh | null = null;
  private snowDrops: Array<{ x: number; y: number; z: number; speed: number; drift: number; phase: number }> = [];
  private snowIntensity = 0;
  private snowBounds: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    excludeMaxX: number;
    excludeMaxZ: number;
  } | null = null;
  private clearedChapters = new Set<number>();
  private earnedBadges = new Set<BadgeId>();
  private featuredBadgeId: BadgeId | null = null;
  private openedDrawersTotal = 0;
  private uiModalOpen = false;
  private cachedUnlockedClasses: PlayerClassId[] = [];
  private cachedUnlockedClassesSize = -1;
  private cachedClearedChapters: number[] = [];
  private cachedClearedChaptersSize = -1;
  private cachedEarnedBadges: BadgeId[] = [];
  private cachedEarnedBadgesSize = -1;
  private cachedUpgradeCosts: Record<UpgradeId, number> = {
    capacity: 100,
    speed: 85,
    scanner: 80,
    stamina: 80,
  };
  private cachedUpgradeKey = '';
  private endingTitle: string | null = null;
  private endingVariantLabel: string | null = null;
  private endingEpilogue: string | null = null;
  private endingRank: 'S+' | 'S' | 'A' | 'B' | null = null;
  private runDeathCount = 0;
  private runCrucifixDefenseCount = 0;
  private blackoutElapsed = 0;
  private rooftopMinWarmth = 100;

  // Chapter 7: THE SEWER
  private sewerValves: Array<{
    id: number;
    zoneName: string;
    x: number;
    z: number;
    rotY: number;
    turned: boolean;
    rig: SewerValveRig;
    beacon: THREE.Mesh;
  }> = [];
  private sewerValvesActive = 0;
  private readonly sewerValvesTotal = 4;
  private sewerToxicity = 0;
  private sewerMaxToxicity = 0;
  private sewerSludgePools: Array<{ x: number; z: number; rx: number; rz: number }> = [];
  private sewerHatchDoor: THREE.Mesh | null = null;
  private sewerHatchBeacon: THREE.Mesh | null = null;
  private sewerCoins: Array<{
    id: number;
    mesh: THREE.Group;
    beacon: THREE.Mesh;
    x: number;
    y: number;
    z: number;
    value: number;
    collected: boolean;
  }> = [];
  private sewerCoinsCollected = 0;
  private sewerCoinsTotal = 8;

  // Chapter 8: THE MOON
  private coreRods: Array<{
    id: number;
    x: number;
    y: number;
    z: number;
    collected: boolean;
    mesh: THREE.Group;
    beacon: THREE.Mesh;
  }> = [];
  private coreRodsCarried = 0;
  private coreRodsInstalled = 0;
  private readonly coreRodsTotal = 3;
  private coreStability = 100;
  private coreEscapePodRig: EscapePodRig | null = null;
  private corePodBeacon: THREE.Mesh | null = null;
  private coreSocketMeshes: THREE.Mesh[] = [];
  private coreCoins: Array<{
    id: number;
    mesh: THREE.Group;
    beacon: THREE.Mesh;
    x: number;
    y: number;
    z: number;
    value: number;
    collected: boolean;
  }> = [];
  private coreCoinsCollected = 0;
  private coreCoinsTotal = 8;
  private moonHotelDiorama: THREE.Group | null = null;
  private moonEarthGroup: THREE.Group | null = null;
  private usedReviveInCore = false;
  private coreMinStability = 100;

  private carriedItems: LootInstance[] = [];
  private upgrades: UpgradeState = {
    capacityLevel: 0,
    speedLevel: 0,
    scannerLevel: 0,
    staminaLevel: 0,
  };
  private cachedUpgradesSnapshot: UpgradeState = {
    capacityLevel: 0,
    speedLevel: 0,
    scannerLevel: 0,
    staminaLevel: 0,
  };
  private flashlightOn = true;
  private cameraMode: CameraMode = 'visor';
  private lookYaw = 0;
  private lookPitch = -0.06;
  private thirdPersonPitch = 0.68;
  private thirdPersonZoom = 1.0;
  private cameraSensitivity = 1.0;
  private cameraWallBoxes: CameraBox3D[] = [];
  private cameraWallBoxesBuilt = false;
  private cameraSpringDist = 13.6;
  private sewerCeilingMesh: THREE.Mesh | null = null;
  private isPointerLocked = false;
  private headBobPhase = 0;
  private descentTimer = 0;
  private hitstopTimer = 0;
  private shakeIntensity = 0;
  private gameOverReason: string | null = null;
  private toastMessage: string | null = null;
  private toastTimer = 0;

  // Player kinematics
  private playerPos = new THREE.Vector3(0, 0, 0.4);
  private playerVel = new THREE.Vector3();
  private playerGrounded = true;
  private jumpCooldown = 0;
  private playerYaw = 0;
  private walkCycle = 0;
  private fpWalkBlend = 0;
  private fpIdlePhase = 0;
  private fpSwayX = 0;
  private prevLookYaw = 0;
  private actionHop = 0;
  private handActionType: 'door' | 'drawer' | 'pickup' | 'crucifix_banish' | null = null;
  private handActionTimer = 0;
  private handActionDuration = 0.48;
  private clickTarget: THREE.Vector3 | null = null;

  // Input state
  private heldKeys = new Set<string>();
  private virtualMoveX = 0;
  private virtualMoveY = 0;
  private virtualSprint = false;
  private isLookDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private pointerDownPos = { x: 0, y: 0 };
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  // Loop management
  private frameId = 0;
  private disposed = false;
  private clock = new THREE.Clock();
  private hudEmitTimer = 0;
  private titleOrbitAngle = 0.45;
  private shaftScroll = 0;

  // Real-time PeerJS Multiplayer
  private mp!: MultiplayerClient;
  private remoteAvatars = new Map<string, RemoteAvatarEntry>();
  private pendingSyncedEvents: SyncedWorldEvent[] = [];
  private pendingWarpCoords: {
    chapter: number;
    floor: number;
    x: number;
    y: number;
    z: number;
    yaw: number;
  } | null = null;
  private lastSyncedMetaSig = '';
  private creatorVerified = false;
  private creatorEvil = false;
  private readonly localTransformBuf: LocalTransformPayload = {
    name: '벨보이',
    classId: 'rookie',
    chapter: 1,
    floor: 1,
    phase: 'lobby',
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    speed: 0,
    cartMounted: false,
    cartDistanceKm: 0,
    featuredBadgeId: null,
    equippedItem: 'none',
    creatorEvil: false,
  };

  constructor(container: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;

    try {
      const savedBest = Number(localStorage.getItem('deepshaft_best_floor') || '1');
      if (Number.isFinite(savedBest) && savedBest >= 1) this.bestFloor = savedBest;

      const savedCoins = Number(localStorage.getItem('deepshaft_class_coins') || '0');
      if (Number.isFinite(savedCoins) && savedCoins >= 0) {
        this.classCoins = Math.floor(savedCoins);
      }

      const savedRevives = Number(localStorage.getItem('deepshaft_revive_tickets') || '0');
      if (Number.isFinite(savedRevives) && savedRevives >= 0) {
        this.reviveTickets = Math.floor(savedRevives);
      }

      const isSessionCreator =
        sessionStorage.getItem('deepshaft_creator_verified') === '1' &&
        Boolean(sessionStorage.getItem('deepshaft_creator_token'));
      this.creatorVerified = isSessionCreator;
      if (this.creatorVerified && localStorage.getItem('deepshaft_creator_evil') === '1') {
        this.creatorEvil = true;
      }

      const rawUnlocked = localStorage.getItem('deepshaft_unlocked_classes');
      if (rawUnlocked) {
        const parsed = JSON.parse(rawUnlocked) as unknown;
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (typeof item === 'string' && item in CLASS_DEFS) {
              if (item === 'creator' && !this.creatorVerified) continue;
              this.unlockedClasses.add(item as PlayerClassId);
            }
          }
        }
      }
      if (!this.creatorVerified) {
        this.unlockedClasses.delete('creator');
      }

      const savedSelected = localStorage.getItem('deepshaft_selected_class');
      if (
        savedSelected &&
        savedSelected in CLASS_DEFS &&
        this.unlockedClasses.has(savedSelected as PlayerClassId) &&
        (savedSelected !== 'creator' || this.creatorVerified)
      ) {
        this.selectedClass = savedSelected as PlayerClassId;
      } else if (savedSelected === 'creator' && !this.creatorVerified) {
        this.selectedClass = 'rookie';
        this.saveClassState();
      }
      this.stamina = this.getClassDef().staminaMax;

      const rawCleared = localStorage.getItem('deepshaft_cleared_chapters');
      if (rawCleared) {
        const parsedCleared = JSON.parse(rawCleared) as unknown;
        if (Array.isArray(parsedCleared)) {
          for (const ch of parsedCleared) {
            if (typeof ch === 'number' && ch >= 1 && ch <= 8) {
              this.clearedChapters.add(Math.floor(ch));
            }
          }
        }
      }

      if (this.bestFloor >= HOTEL_FINAL_FLOOR) {
        this.clearedChapters.add(1);
      }
      if (this.bestFloor >= FINAL_FLOOR) {
        this.clearedChapters.add(2);
      }

      const rawBadges = localStorage.getItem('deepshaft_earned_badges');
      if (rawBadges) {
        const parsedBadges = JSON.parse(rawBadges) as unknown;
        if (Array.isArray(parsedBadges)) {
          const validIds = new Set<string>(BADGE_DEFS.map((b) => b.id));
          for (const item of parsedBadges) {
            if (typeof item === 'string' && validIds.has(item)) {
              this.earnedBadges.add(item as BadgeId);
            }
          }
        }
      }
      const savedDrawers = Number(localStorage.getItem('deepshaft_opened_drawers_total') || '0');
      if (Number.isFinite(savedDrawers) && savedDrawers >= 0) {
        this.openedDrawersTotal = Math.floor(savedDrawers);
      }
      this.syncMilestoneBadges(false);
      const savedSens = Number(localStorage.getItem('deepshaft_cam_sens') || '1');
      if (Number.isFinite(savedSens) && savedSens >= 0.4 && savedSens <= 2.2) {
        this.cameraSensitivity = Math.round(savedSens * 10) / 10;
      }
      const savedFeatured = localStorage.getItem('deepshaft_featured_badge');
      if (savedFeatured && this.earnedBadges.has(savedFeatured as BadgeId)) {
        this.featuredBadgeId = savedFeatured as BadgeId;
      } else if (this.earnedBadges.size > 0) {
        this.featuredBadgeId = Array.from(this.earnedBadges)[0];
      }
    } catch {
      // ignore
    }

    this.mp = new MultiplayerClient({
      onStateChange: () => {
        if (!this.disposed) this.emitHud();
      },
      onRoomSeed: () => {
        if (!this.disposed && this.mp.isConnected()) {
          if (this.mp.getIsHost()) {
            this.showToast(`방 개설 완료! 코드 [${this.mp.getRoomId()}]를 선생님께 알려주세요`);
          } else {
            this.showToast(`방 [${this.mp.getRoomId()}]에 연결되었습니다!`);
          }
          this.mp.updateLocalTransform(this.buildLocalTransformPayload(), true);
        }
      },
      onWorldEvents: (events) => {
        if (!this.disposed) this.applySyncedWorldEvents(events);
      },
      onChat: (msg) => {
        if (!this.disposed && msg.playerId !== this.mp.getHudState().playerId) {
          this.showToast(`${msg.name}: ${msg.text}`);
        }
      },
      onCreatorCoinGift: (fromName, amount, _targetAll, giftKind) => {
        if (this.disposed) return;
        if (giftKind === 'tickets') {
          this.reviveTickets += amount;
          this.saveClassState();
          shaftAudio.playUnlock();
          this.spawnBurst(this.playerPos.x, 1.2, this.playerPos.z, 0x38bdf8, 22);
          this.showToast(`👑 제작자 ${fromName}님이 부활권 +${amount.toLocaleString()}장을 지급했습니다!`);
        } else if (giftKind === 'mega') {
          const ticketAdd = Math.max(5, Math.round(amount / 100));
          this.classCoins += amount;
          this.reviveTickets += ticketAdd;
          this.crucifixCount = Math.min(9, this.crucifixCount + 2);
          this.bandageCount = Math.min(9, this.bandageCount + 3);
          this.saveClassState();
          this.syncMilestoneBadges(false);
          shaftAudio.playUnlock();
          this.spawnBurst(this.playerPos.x, 1.3, this.playerPos.z, 0xfacc15, 28);
          this.showToast(`👑 제작자 ${fromName}님의 축복 풀패키지 수신! (+${amount.toLocaleString()} 코인 · 부활권 +${ticketAdd} · 십자가+2 · 붕대+3)`);
        } else {
          this.classCoins += amount;
          this.saveClassState();
          this.syncMilestoneBadges(false);
          shaftAudio.playClassCoinPickup(amount);
          this.spawnBurst(this.playerPos.x, 1.2, this.playerPos.z, 0xfacc15, 22);
          this.showToast(`👑 제작자 ${fromName}님이 클래스코인 +${amount.toLocaleString()}개를 지급했습니다!`);
        }
        this.emitHud();
      },
      onCreatorGiftResult: (res) => {
        if (this.disposed) return;
        if (!res.ok || res.matchedNames.length === 0) {
          shaftAudio.playError();
          this.showToast(`❌ "${res.targetName}" 이름의 접속 중인 플레이어를 찾을 수 없습니다`);
          return;
        }
        const kindLabel =
          res.giftKind === 'tickets'
            ? `부활권 +${res.amount.toLocaleString()}장`
            : res.giftKind === 'mega'
              ? `축복 풀패키지 (+${res.amount.toLocaleString()} 코인 외)`
              : `클래스코인 +${res.amount.toLocaleString()}개`;
        shaftAudio.playUnlock();
        this.showToast(`✅ [${res.matchedNames.join(', ')}]님에게 ${kindLabel} 지급 완료!`);
      },
      onRevivedByTeammate: (fromName, ch) => {
        if (this.disposed || ch !== 2) return;
        this.reviveFromTeammateBandage(fromName);
      },
    });

    this.initThree();
    this.buildStaticWorld();
    this.enterLobby(true);
    this.bindEvents();
    if (this.mp.getPendingInviteRoom()) {
      this.mp.connect(undefined, this.buildLocalTransformPayload());
    }
    this.emitHud();
    this.startLoop();
  }

  private detectSoftwareGl(): boolean {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  }

  private initThree(): void {
    this.isSoftwareGl = this.detectSoftwareGl();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x040305);
    this.scene.fog = new THREE.FogExp2(0x040305, 0.092);

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(72, w / h, 0.07, 75);
    this.camera.position.set(0, 10, 10);
    this.scene.add(this.camera);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.setSize(w, h);
    const isCoarsePointer =
      typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
    const maxDpr = this.isSoftwareGl || isCoarsePointer ? 1 : 1.15;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.tabIndex = 0;
    this.renderer.domElement.style.outline = 'none';
    this.container.appendChild(this.renderer.domElement);

    const pmremGen = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.sceneEnvironmentTex = pmremGen.fromScene(roomEnv, 0.04).texture;
    this.scene.environment = this.sceneEnvironmentTex;
    this.scene.environmentIntensity = 0.22;
    roomEnv.dispose();
    pmremGen.dispose();

    this.hemiLight = new THREE.HemisphereLight(0x4a382d, 0x090708, 0.19);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xc49c74, 0.12);
    this.keyLight.position.set(8, 18, 10);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.width = 512;
    this.keyLight.shadow.mapSize.height = 512;
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 42;
    const d = 16;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.textures = createShaftTextures(
      this.renderer.capabilities.getMaxAnisotropy(),
    );
    this.foodCache = new FoodAssetCache();
    this.hotelCache = new HotelInteractiveCache(this.textures);
  }

  private buildStaticWorld(): void {
    this.elevator = createElevatorRig(this.textures);
    this.scene.add(this.elevator.group);

    this.shaftGroup = new THREE.Group();
    this.shaftMat = new THREE.MeshStandardMaterial({
      map: this.textures.wallPanelMap,
      color: 0x3b221a,
      roughness: 0.72,
      metalness: 0.28,
      side: THREE.BackSide,
    });
    const shaftTube = new THREE.Mesh(
      new THREE.CylinderGeometry(4.0, 4.0, 34, 8, 1, true),
      this.shaftMat,
    );
    shaftTube.position.y = 4;
    shaftTube.rotation.y = Math.PI / 8;
    shaftTube.updateMatrix();
    shaftTube.matrixAutoUpdate = false;
    this.shaftGroup.add(shaftTube);

    const ringGeo = new THREE.BoxGeometry(5.8, 0.35, 0.35);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xb88635,
      metalness: 0.78,
      roughness: 0.3,
    });
    const markerMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.95,
    });
    const markerGeo = new THREE.BoxGeometry(0.4, 0.18, 0.18);
    for (let i = 0; i < 8; i++) {
      const rGroup = new THREE.Group();
      const bN = new THREE.Mesh(ringGeo, ringMat);
      bN.position.set(0, 0, -2.8);
      bN.updateMatrix();
      bN.matrixAutoUpdate = false;
      const bW = new THREE.Mesh(ringGeo, ringMat);
      bW.rotation.y = Math.PI / 2;
      bW.position.set(-2.8, 0, 0);
      bW.updateMatrix();
      bW.matrixAutoUpdate = false;
      const bE = new THREE.Mesh(ringGeo, ringMat);
      bE.rotation.y = Math.PI / 2;
      bE.position.set(2.8, 0, 0);
      bE.updateMatrix();
      bE.matrixAutoUpdate = false;
      const beacon = new THREE.Mesh(markerGeo, markerMat);
      beacon.position.set(0, 0, -2.6);
      beacon.updateMatrix();
      beacon.matrixAutoUpdate = false;
      rGroup.add(bN, bW, bE, beacon);
      rGroup.position.y = -12 + i * 4.2;
      this.shaftGroup.add(rGroup);
      this.shaftRings.push(rGroup);
    }
    this.scene.add(this.shaftGroup);

    this.player = this.createLocalPlayerRig(this.selectedClass);
    this.player.group.position.copy(this.playerPos);
    this.player.group.rotation.y = this.playerYaw;
    this.scene.add(this.player.group);

    this.firstPersonArms = this.createFirstPersonArmsForClass(this.selectedClass);
    this.firstPersonArms.group.visible = false;
    this.camera.add(this.firstPersonArms.group);

    this.monsterJumpscareRig = createMonsterJumpscareRig();
    this.camera.add(this.monsterJumpscareRig.group);

    this.scannerRingMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.scannerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1.0, 40),
      this.scannerRingMat,
    );
    this.scannerRing.rotation.x = -Math.PI / 2;
    this.scannerRing.position.y = 0.06;
    this.scannerRing.visible = false;
    this.scene.add(this.scannerRing);

    const pGeo = new THREE.OctahedronGeometry(0.085, 0);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, this.maxParticles);
    this.particleMesh.frustumCulled = false;
    for (let i = 0; i < this.maxParticles; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        scale: 1,
        colorHex: 0xffffff,
      });
      _dummy.position.set(0, -50, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, _color.setHex(0xffffff));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.particleMesh);

    this.levelGroup = new THREE.Group();
    this.scene.add(this.levelGroup);

    // Pre-allocate 4 warm hotel point lights + 1 shared dynamic entity glow light before initial shader compile
    for (let i = 0; i < this.maxHotelLights; i++) {
      const pt = new THREE.PointLight(0xffbd6b, 0, 14.5, 1.85);
      pt.castShadow = false;
      this.scene.add(pt);
      this.hotelLightPool.push(pt);
    }
    this.entityGlowLight = new THREE.PointLight(0xffffff, 0, 16, 1.5);
    this.entityGlowLight.castShadow = false;
    this.scene.add(this.entityGlowLight);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private setCameraFar(far: number): void {
    if (Math.abs(this.camera.far - far) > 0.5) {
      this.camera.far = far;
      this.camera.updateProjectionMatrix();
    }
  }

  private clearCurrentLevel(): void {
    while (this.levelGroup.children.length > 0) {
      this.levelGroup.remove(this.levelGroup.children[0]);
    }
    if (this.levelDisposables.length > 0) {
      new Set(this.levelDisposables).forEach((d) => d.dispose());
      this.levelDisposables = [];
    }
    this.lastLightPoolLampsRef = null;
    if (this.elevator) {
      this.elevator.group.position.set(0, 0, 0);
    }
    this.exteriorDoorLockGroup = null;
    this.lobbyElevatorPositions = [];
    this.rainInst = null;
    this.rainDrops = [];
    this.rainIntensity = 0;
    this.outCallerRig = null;
    this.outCallerBeacon = null;
    this.outCallerFound = false;
    this.outFlareBeacons = [];
    this.outFlareLitMat = null;
    this.outFlareDimMat = null;
    this.outFlareGreenMat = null;
    this.rescueChopperRig = null;
    this.hotelRearDoorPivot = null;
    this.heliFootstepTimer = 0;
    this.outForestCoins = [];
    this.outCoinsCollected = 0;
    this.rooftopGenerators = [];
    this.rooftopGeneratorsActive = 0;
    this.rooftopWarmth = 100;
    this.rooftopWindTimer = 0;
    this.rooftopWindActive = false;
    this.rooftopIcePatches = [];
    this.cableCarRig = null;
    this.cableCarStationBeacon = null;
    this.rooftopCoins = [];
    this.rooftopCoinsCollected = 0;
    this.snowInst = null;
    this.snowDrops = [];
    this.snowIntensity = 0;
    this.snowBounds = null;
    this.sewerValves = [];
    this.sewerValvesActive = 0;
    this.sewerToxicity = 0;
    this.sewerMaxToxicity = 0;
    this.sewerSludgePools = [];
    this.sewerHatchDoor = null;
    this.sewerHatchBeacon = null;
    this.sewerCoins = [];
    this.sewerCoinsCollected = 0;
    this.coreRods = [];
    this.coreRodsCarried = 0;
    this.coreRodsInstalled = 0;
    this.coreStability = 100;
    if (this.entityGlowLight) {
      this.entityGlowLight.intensity = 0;
    }
    this.coreEscapePodRig = null;
    this.corePodBeacon = null;
    this.coreSocketMeshes = [];
    this.coreBrokenLidMesh = null;
    this.coreCoins = [];
    this.coreCoinsCollected = 0;
    this.moonHotelDiorama = null;
    this.moonEarthGroup = null;
    this.lootById.clear();
    this.lootMeshes.clear();
    this.coinById.clear();
    this.coinMeshes.clear();
    this.pingBeacons.clear();
    this.doorRigs.clear();
    this.drawerRigs.clear();
    this.hideCabinetRigs.clear();
    this.hidingCabinetId = null;
    this.cabinetMotion = null;
    this.activeAnimatingDoors.clear();
    this.activeAnimatingDrawers.clear();
    this.activeAnimatingCabinets.clear();
    this.flyrusRig = null;
    this.flyrusState = 'idle';
    this.flyrusCooldown = 19.8;
    this.flyrusWarningTimer = 0;
    this.flyrusPathIdx = 0;
    this.flyrusEndIdx = 0;
    this.flyrusSpawnCount = 0;
    this.flyrusKilledPlayer = false;
    this.flyrusCustomStart = null;
    this.flyrusCustomEnd = null;
    this.flyrusCustomProgress = 0;
    this.vissionRig = null;
    this.vissionState = 'idle';
    this.vissionWarningTimer = 0;
    this.vissionStartIdx = 0;
    this.vissionEndIdx = 0;
    this.vissionPassIdx = 0;
    this.vissionProgress = 0;
    this.vissionKilledPlayer = false;
    this.vissionCustomStart = null;
    this.vissionCustomEnd = null;
    this.minePlayerWpIdx = 0;
    this.mineChaserRig = null;
    this.mineChaseTriggered = false;
    this.mineChaseActive = false;
    this.mineChaseFreePursuit = false;
    this.mineChasePathIdx = 0;
    this.mineChaseStepTimer = 0;
    this.mineChaseCrucifixImmuneTimer = 0;
    this.crucifixSealRig = null;
    this.crucifixSealState = null;
    this.breakerRigs.clear();
    this.blackoutElevatorRig = null;
    this.blackoutFlickerTimer = 0;
    this.gearRig = null;
    this.gearBeacon = null;
    this.fuelById.clear();
    this.fuelMeshes.clear();
    this.fuelBeacons.clear();
    this.leversPulled = 0;
    this.powerRestored = false;
    this.exploredCellKeys.clear();
    this.lastCullX = 9999;
    this.lastCullZ = 9999;
    this.cullTimer = 0;
    this.lastVisitedGx = 9999;
    this.lastVisitedGz = 9999;
    this.cachedExploredSize = -1;
    this.cachedExploredCells = [];
    this.cameraWallBoxes = [];
    this.cameraWallBoxesBuilt = false;
    this.cameraSpringDist = 13.6;
    this.sewerCeilingMesh = null;
  }

  private collectGroupDisposables(group: THREE.Object3D): void {
    group.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        this.levelDisposables.push(child.geometry);
        if (Array.isArray(child.material)) {
          child.material.forEach((m) => this.levelDisposables.push(m));
        } else {
          this.levelDisposables.push(child.material);
        }
      } else if (child instanceof THREE.Sprite) {
        if (child.material.map) {
          this.levelDisposables.push(child.material.map);
        }
        this.levelDisposables.push(child.material);
      }
    });
  }

  private getActiveMultiplayerSeed(chapter: number, floor: number): number | undefined {
    const roomSeed = this.mp?.getRoomSeed();
    if (roomSeed === null || roomSeed === undefined) return undefined;
    return deriveMultiplayerFloorSeed(roomSeed, chapter, floor);
  }

  private buildLevel(floorNum: number): void {
    this.clearCurrentLevel();
    const targetChapter = floorNum >= MINE_START_FLOOR ? 2 : 1;
    const mpSeed = this.getActiveMultiplayerSeed(targetChapter, floorNum);
    const layout =
      floorNum >= MINE_START_FLOOR
        ? generateMineCorridorRun(this.creatorLuckBoost, mpSeed)
        : generateFloorLayout(floorNum, this.creatorLuckBoost, mpSeed);
    const isMine = layout.theme === 'mine';
    this.chapter = isMine ? 2 : 1;
    this.currentLayout = layout;
    this.deliveredValue = isMine ? 0 : this.carryoverValue;
    this.carryoverValue = 0;
    this.hasHiddenKey = false;
    this.carriedItems = [];
    this.syncCarriedCargoVisuals();

    this.resetStandardLighting();
    this.scene.background = new THREE.Color(isMine ? 0x030508 : 0x040305);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(isMine ? 0x030508 : 0x040305);
      this.scene.fog.density = isMine ? 0.094 : 0.092;
    }

    this.setCameraFar(26);
    this.exploredCellKeys.add('0,0');
    this.exploredCellKeys.add('0,1');

    this.renderGridLayout(layout, isMine, true);
    this.updateInteriorVisibilityCulling(true);
    this.updateElevatorVisuals();
    this.updateHotelLightPool(0, 0, 2.5);
    if (!this.isSoftwareGl) {
      this.keyLight.position.set(8, 18, 10);
      this.keyLight.target.position.set(0, 0, 0);
      this.renderer.shadowMap.needsUpdate = true;
      this.renderer.compile(this.scene, this.camera);
    }
    this.flushPendingWorldEvents();
  }

  private renderGridLayout(layout: GeneratedFloor, isMine: boolean, skipStartTile: boolean): void {
    // 1. Instanced Floor Tiles (Hotel Carpet or Damp Mine Slate)
    const floorGeo = new THREE.BoxGeometry(CELL_SIZE, 0.22, CELL_SIZE);
    const floorMat = new THREE.MeshStandardMaterial({
      map: isMine ? this.textures.mineFloorMap : this.textures.concreteFloorMap,
      roughness: isMine ? 0.92 : 0.88,
      metalness: isMine ? 0.1 : 0.06,
    });
    this.levelDisposables.push(floorGeo, floorMat);

    const walkableCells = skipStartTile
      ? layout.cells.filter((c) => !(c.gx === 0 && c.gz === 0))
      : layout.cells;
    const floorInst = new THREE.InstancedMesh(floorGeo, floorMat, walkableCells.length);
    floorInst.receiveShadow = true;
    walkableCells.forEach((c, i) => {
      _dummy.position.set(c.cx, -0.11, c.cz);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      floorInst.setMatrixAt(i, _dummy.matrix);
    });
    floorInst.instanceMatrix.needsUpdate = true;
    floorInst.computeBoundingSphere();
    floorInst.updateMatrix();
    floorInst.matrixAutoUpdate = false;
    this.levelGroup.add(floorInst);

    // 2. Instanced Walls (Hotel Wallpaper + Wainscoting or Cavern Stone + Timber Bracing)
    const wallHeight = 3.55;
    const wallMat = new THREE.MeshStandardMaterial({
      map: isMine ? this.textures.mineWallMap : this.textures.wallPanelMap,
      roughness: isMine ? 0.86 : 0.72,
      metalness: isMine ? 0.06 : 0.14,
    });
    const wallGeo = new THREE.BoxGeometry(1, wallHeight, 1);
    this.levelDisposables.push(wallGeo, wallMat);

    const wallInst = new THREE.InstancedMesh(wallGeo, wallMat, layout.wallSegments.length);
    wallInst.receiveShadow = true;
    layout.wallSegments.forEach((ws, i) => {
      _dummy.position.set(ws.x, wallHeight / 2, ws.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(ws.w, 1, ws.d);
      _dummy.updateMatrix();
      wallInst.setMatrixAt(i, _dummy.matrix);
    });
    wallInst.instanceMatrix.needsUpdate = true;
    wallInst.computeBoundingSphere();
    wallInst.updateMatrix();
    wallInst.matrixAutoUpdate = false;
    this.levelGroup.add(wallInst);

    // 3. Instanced Architecture & Furniture
    if (layout.pillars.length > 0) {
      const pilGeo = new THREE.BoxGeometry(0.56, wallHeight, 0.56);
      const pilMat = new THREE.MeshStandardMaterial({
        map: isMine ? this.textures.mineWallMap : this.textures.wallPanelMap,
        color: isMine ? 0x422a18 : 0x3d2014,
        roughness: isMine ? 0.85 : 0.56,
        metalness: isMine ? 0.05 : 0.22,
      });
      this.levelDisposables.push(pilGeo, pilMat);
      const pilInst = new THREE.InstancedMesh(pilGeo, pilMat, layout.pillars.length);
      pilInst.receiveShadow = true;
      layout.pillars.forEach((p, i) => {
        _dummy.position.set(p.x, wallHeight / 2, p.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        pilInst.setMatrixAt(i, _dummy.matrix);
      });
      pilInst.instanceMatrix.needsUpdate = true;
      pilInst.computeBoundingSphere();
      pilInst.updateMatrix();
      pilInst.matrixAutoUpdate = false;
      this.levelGroup.add(pilInst);
    }

    if (layout.tables.length > 0) {
      const topGeo = new THREE.BoxGeometry(1.48, 0.14, 0.98);
      const legGeo = new THREE.BoxGeometry(1.16, 0.62, 0.7);
      const topMat = new THREE.MeshStandardMaterial({
        color: isMine ? 0x6b4728 : 0xf2ece1,
        roughness: isMine ? 0.85 : 0.74,
        metalness: 0.04,
      });
      const legMat = new THREE.MeshStandardMaterial({
        color: isMine ? 0x3b2414 : 0x3a1e12,
        roughness: isMine ? 0.85 : 0.52,
        metalness: isMine ? 0.08 : 0.22,
      });
      this.levelDisposables.push(topGeo, legGeo, topMat, legMat);

      const topInst = new THREE.InstancedMesh(topGeo, topMat, layout.tables.length);
      const legInst = new THREE.InstancedMesh(legGeo, legMat, layout.tables.length);
      topInst.receiveShadow = true;
      layout.tables.forEach((t, i) => {
        _dummy.position.set(t.x, 0.69, t.z);
        _dummy.rotation.set(0, t.rotY, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        topInst.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(t.x, 0.31, t.z);
        _dummy.updateMatrix();
        legInst.setMatrixAt(i, _dummy.matrix);
      });
      topInst.instanceMatrix.needsUpdate = true;
      legInst.instanceMatrix.needsUpdate = true;
      topInst.computeBoundingSphere();
      legInst.computeBoundingSphere();
      topInst.updateMatrix();
      topInst.matrixAutoUpdate = false;
      legInst.updateMatrix();
      legInst.matrixAutoUpdate = false;
      this.levelGroup.add(topInst, legInst);
    }

    // 3b. Interactive Hinged Doors (Hotel rooms + Mine numbered doors 031..080 + Ascent green door)
    layout.doors.forEach((d) => {
      const rig = this.hotelCache.spawnDoor(
        d.isHidden,
        d.doorNumber,
        isMine,
        Boolean(d.isGreenDoor),
      );
      rig.group.position.set(d.x, 0, d.z);
      rig.group.rotation.y = d.rotY;
      rig.group.updateMatrix();
      rig.group.matrixAutoUpdate = false;
      this.levelGroup.add(rig.group);
      this.doorRigs.set(d.id, { rig, inst: d });
    });

    // 3c. Interactive Sliding Drawers (food, Class Coins, or Hidden/Vault Keys)
    const lootToDrawer = new Map<number, number>();
    layout.drawers.forEach((dr) => {
      const rig = this.hotelCache.spawnDrawer(dr.hasKey, dr.containedCoins);
      rig.group.position.set(dr.x, 0, dr.z);
      rig.group.rotation.y = dr.rotY;
      rig.group.updateMatrix();
      rig.group.matrixAutoUpdate = false;
      this.levelGroup.add(rig.group);
      this.drawerRigs.set(dr.id, { rig, inst: dr });
      if (dr.containedLootId !== null) {
        lootToDrawer.set(dr.containedLootId, dr.id);
      }
    });

    // 3d. Occasional Hiding Cabinets in THE MINE (shield player from Flyrus)
    (layout.hideCabinets ?? []).forEach((hc) => {
      const rig = this.hotelCache.spawnHidingCabinet();
      rig.group.position.set(hc.x, 0, hc.z);
      rig.group.rotation.y = hc.rotY;
      rig.group.updateMatrix();
      rig.group.matrixAutoUpdate = false;
      this.levelGroup.add(rig.group);
      this.hideCabinetRigs.set(hc.id, { rig, inst: hc });
    });

    if (isMine) {
      const flyrus = createFlyrusRig();
      flyrus.group.visible = false;
      this.collectGroupDisposables(flyrus.group);
      this.levelGroup.add(flyrus.group);
      this.flyrusRig = flyrus;

      const vission = createVissionRig();
      vission.group.visible = false;
      this.collectGroupDisposables(vission.group);
      this.levelGroup.add(vission.group);
      this.vissionRig = vission;

      const chaser = createMineChaserRig();
      chaser.group.visible = false;
      this.collectGroupDisposables(chaser.group);
      this.levelGroup.add(chaser.group);
      this.mineChaserRig = chaser;
    }

    if (layout.grates.length > 0) {
      const grateGeo = new THREE.BoxGeometry(1.65, 0.025, 1.65);
      const grateMat = new THREE.MeshStandardMaterial({
        map: this.textures.diamondPlateMap,
        color: isMine ? 0x56606b : 0xb98937,
        roughness: isMine ? 0.72 : 0.55,
        metalness: isMine ? 0.55 : 0.35,
      });
      this.levelDisposables.push(grateGeo, grateMat);
      const grateInst = new THREE.InstancedMesh(grateGeo, grateMat, layout.grates.length);
      grateInst.receiveShadow = true;
      layout.grates.forEach((g, i) => {
        _dummy.position.set(g.x, 0.014, g.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        grateInst.setMatrixAt(i, _dummy.matrix);
      });
      grateInst.instanceMatrix.needsUpdate = true;
      grateInst.computeBoundingSphere();
      grateInst.updateMatrix();
      grateInst.matrixAutoUpdate = false;
      this.levelGroup.add(grateInst);
    }

    if (layout.pipes.length > 0) {
      const beamGeo = new THREE.BoxGeometry(0.24, 0.2, CELL_SIZE);
      const beamMat = new THREE.MeshStandardMaterial({
        color: isMine ? 0x2b1b0f : 0x2f180f,
        roughness: isMine ? 0.85 : 0.6,
        metalness: isMine ? 0.05 : 0.2,
      });
      this.levelDisposables.push(beamGeo, beamMat);
      const beamInst = new THREE.InstancedMesh(beamGeo, beamMat, layout.pipes.length);
      layout.pipes.forEach((p, i) => {
        _dummy.position.set(p.x, 3.24, p.z);
        _dummy.rotation.set(0, p.rotY, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        beamInst.setMatrixAt(i, _dummy.matrix);
      });
      beamInst.instanceMatrix.needsUpdate = true;
      beamInst.computeBoundingSphere();
      beamInst.updateMatrix();
      beamInst.matrixAutoUpdate = false;
      this.levelGroup.add(beamInst);
    }

    // 4. Floor ceiling lighting removed — pitch-dark atmosphere relies on flashlight & elevator beacon

    // 5. Cached 3D Food Items (size-scaled + mutated, grounded inside rooms or drawers) + Scanner Beacons
    const beaconGeo = new THREE.OctahedronGeometry(0.18, 0);
    const beaconMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.9,
      depthTest: false,
    });
    this.levelDisposables.push(beaconGeo, beaconMat);

    layout.loot.forEach((item) => {
      this.lootById.set(item.id, item);
      const model = this.foodCache.spawn(item.type, item.mutation);

      const drawerId = lootToDrawer.get(item.id);
      if (drawerId !== undefined) {
        const drEntry = this.drawerRigs.get(drawerId);
        if (drEntry) {
          model.position.set(0, 0.02, 0.04);
          model.scale.setScalar(Math.min(0.68, item.sizeScale * 0.56));
          model.visible = false;
          drEntry.rig.slideGroup.add(model);
        } else {
          model.position.set(item.x, item.y, item.z);
          model.scale.setScalar(item.sizeScale);
          this.levelGroup.add(model);
        }
      } else {
        model.position.set(item.x, item.y, item.z);
        model.rotation.y = (item.id * 1.7) % (Math.PI * 2);
        model.scale.setScalar(item.sizeScale);
        model.userData.baseY = item.y;
        this.levelGroup.add(model);
      }
      this.lootMeshes.set(item.id, model);

      const ping = new THREE.Mesh(beaconGeo, beaconMat);
      ping.position.set(item.x, item.y + 1.35, item.z);
      ping.renderOrder = 10;
      ping.visible = false;
      this.levelGroup.add(ping);
      this.pingBeacons.set(item.id, ping);
    });

    // 5b. Cached 3D Spinning Class Coin Collectibles
    layout.coins.forEach((coin) => {
      this.coinById.set(coin.id, coin);
      const coinMesh = this.hotelCache.spawnClassCoin(coin.value);
      coinMesh.position.set(coin.x, coin.y, coin.z);
      coinMesh.rotation.y = (coin.id * 1.1) % (Math.PI * 2);
      coinMesh.userData.baseY = coin.y;
      coinMesh.visible = coin.revealed && !coin.collected;
      this.levelGroup.add(coinMesh);
      this.coinMeshes.set(coin.id, coinMesh);
    });

    // 6. Chapter 2 Escape Ladder beyond Door 100 + subtle pooled skylight beacon
    if (layout.ladderPos) {
      const ladder = createEscapeLadder();
      ladder.position.set(layout.ladderPos.x, 0, layout.ladderPos.z);
      ladder.rotation.y = layout.ladderPos.rotY;
      ladder.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          this.levelDisposables.push(child.geometry);
          if (Array.isArray(child.material)) {
            child.material.forEach((m) => this.levelDisposables.push(m));
          } else {
            this.levelDisposables.push(child.material);
          }
        }
      });
      this.levelGroup.add(ladder);
      layout.lamps.push({
        x: layout.ladderPos.x,
        z: layout.ladderPos.z,
        warmColor: 0x60a5fa,
        baseIntensity: 13,
      });
    }
  }

  private makeMarqueeTexture(
    eyebrow: string,
    title: string,
    sub: string,
    bgHex: string,
    borderHex: string,
    titleHex: string,
  ): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 192;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 512, 192);
    ctx.strokeStyle = borderHex;
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 496, 176);

    ctx.textAlign = 'center';
    ctx.fillStyle = borderHex;
    ctx.font = 'bold 24px monospace';
    ctx.fillText(eyebrow, 256, 48);

    ctx.fillStyle = titleHex;
    ctx.font = '900 54px sans-serif';
    ctx.fillText(title, 256, 112);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 24px monospace';
    ctx.fillText(sub, 256, 154);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    this.levelDisposables.push(tex);
    return tex;
  }

  private buildLobby(): void {
    this.clearCurrentLevel();
    this.carriedItems = [];
    this.hasHiddenKey = false;
    this.syncCarriedCargoVisuals();

    this.scene.background = new THREE.Color(0x080506);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(0x080506);
      this.scene.fog.density = 0.042;
    }

    // Lobby Carpet Floor (36m wide x 14.5m deep: x -18..18, z -5.5..8.9)
    const tileGeo = new THREE.BoxGeometry(4.5, 0.22, 4.8);
    const tileMat = new THREE.MeshStandardMaterial({
      map: this.textures.concreteFloorMap,
      roughness: 0.86,
      metalness: 0.08,
    });
    this.levelDisposables.push(tileGeo, tileMat);
    const tileInst = new THREE.InstancedMesh(tileGeo, tileMat, 24);
    tileInst.receiveShadow = true;
    let tileIdx = 0;
    for (let ix = 0; ix < 8; ix++) {
      for (let iz = 0; iz < 3; iz++) {
        _dummy.position.set(-15.75 + ix * 4.5, -0.11, -3.1 + iz * 4.8);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        tileInst.setMatrixAt(tileIdx++, _dummy.matrix);
      }
    }
    tileInst.instanceMatrix.needsUpdate = true;
    tileInst.computeBoundingSphere();
    tileInst.updateMatrix();
    tileInst.matrixAutoUpdate = false;
    this.levelGroup.add(tileInst);

    // Grand Lobby Center Brass Medallion
    const medMat = new THREE.MeshStandardMaterial({
      map: this.textures.diamondPlateMap,
      color: 0xc5933a,
      roughness: 0.45,
      metalness: 0.35,
    });
    const medGeo = new THREE.BoxGeometry(5.2, 0.03, 5.2);
    this.levelDisposables.push(medGeo, medMat);
    const med = new THREE.Mesh(medGeo, medMat);
    med.position.set(0, 0.015, 2.2);
    med.receiveShadow = true;
    med.updateMatrix();
    med.matrixAutoUpdate = false;
    this.levelGroup.add(med);

    // Perimeter Lobby Walls
    const wallMat = new THREE.MeshStandardMaterial({
      map: this.textures.wallPanelMap,
      roughness: 0.72,
      metalness: 0.14,
    });
    const h = 3.85;
    const addWallMesh = (x: number, z: number, w: number, d: number, customMat?: THREE.Material) => {
      const g = new THREE.BoxGeometry(w, h, d);
      this.levelDisposables.push(g);
      const m = new THREE.Mesh(g, customMat ?? wallMat);
      m.position.set(x, h / 2, z);
      m.castShadow = true;
      m.receiveShadow = true;
      m.updateMatrix();
      m.matrixAutoUpdate = false;
      this.levelGroup.add(m);
    };
    this.levelDisposables.push(wallMat);

    // South, West, East outer walls
    addWallMesh(0, 8.9, 36.4, 0.4);
    addWallMesh(-18.0, 1.7, 0.4, 14.8);
    addWallMesh(18.0, 1.7, 0.4, 14.8);

    // North wall split around 5 Grand Elevator doorways (centered at x = -12, -6, 0, 6, 12; opening width = 4.0m)
    const northWallSegments: Array<[number, number]> = [
      [-18.0, -14.0],
      [-10.0, -8.0],
      [-4.0, -2.0],
      [2.0, 4.0],
      [8.0, 10.0],
      [14.0, 18.0],
    ];
    northWallSegments.forEach(([x0, x1]) => {
      addWallMesh((x0 + x1) / 2, -5.2, x1 - x0, 0.4);
    });

    // Colliders for outer perimeter & North wall piers
    const colliders: AABB[] = [
      { minX: -18.2, maxX: 18.2, minZ: 8.65, maxZ: 9.4 },
      { minX: -18.3, maxX: -17.75, minZ: -5.8, maxZ: 9.2 },
      { minX: 17.75, maxX: 18.3, minZ: -5.8, maxZ: 9.2 },
      ...northWallSegments.map(([x0, x1]) => ({
        minX: x0,
        maxX: x1,
        minZ: -5.45,
        maxZ: -4.95,
      })),
    ];

    // 4 Grand Mahogany Lobby Columns
    const pilGeo = new THREE.BoxGeometry(0.65, h, 0.65);
    const pilMat = new THREE.MeshStandardMaterial({
      map: this.textures.wallPanelMap,
      color: 0x432316,
      roughness: 0.55,
      metalness: 0.22,
    });
    this.levelDisposables.push(pilGeo, pilMat);
    [
      [-15.2, 0.4],
      [15.2, 0.4],
      [-15.2, 5.2],
      [15.2, 5.2],
    ].forEach(([px, pz]) => {
      const p = new THREE.Mesh(pilGeo, pilMat);
      p.position.set(px, h / 2, pz);
      p.castShadow = true;
      p.receiveShadow = true;
      this.levelGroup.add(p);
      colliders.push({ minX: px - 0.36, maxX: px + 0.36, minZ: pz - 0.36, maxZ: pz + 0.36 });
    });

    // West Reception Desk + Decorative Food Platter
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x3b1e13, roughness: 0.54, metalness: 0.16 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a348, roughness: 0.28, metalness: 0.85 });
    const deskGeo = new THREE.BoxGeometry(1.1, 1.05, 3.6);
    const deskTopGeo = new THREE.BoxGeometry(1.24, 0.1, 3.74);
    this.levelDisposables.push(woodMat, brassMat, deskGeo, deskTopGeo);
    const desk = new THREE.Mesh(deskGeo, woodMat);
    desk.position.set(-16.1, 0.525, 3.2);
    const deskTop = new THREE.Mesh(deskTopGeo, brassMat);
    deskTop.position.set(-16.1, 1.08, 3.2);
    this.levelGroup.add(desk, deskTop);
    colliders.push({ minX: -16.75, maxX: -15.45, minZ: 1.3, maxZ: 5.1 });

    const cakeProp = this.foodCache.spawn('cake', 'golden');
    cakeProp.position.set(-16.05, 1.15, 2.6);
    cakeProp.scale.setScalar(0.95);
    const appleProp = this.foodCache.spawn('apple', 'normal');
    appleProp.position.set(-16.05, 1.15, 3.7);
    this.levelGroup.add(cakeProp, appleProp);

    // East Lounge Table
    const tblTopGeo = new THREE.BoxGeometry(1.6, 0.12, 2.2);
    const tblTopMat = new THREE.MeshStandardMaterial({ color: 0xf2ece1, roughness: 0.72 });
    const tblLegGeo = new THREE.BoxGeometry(1.2, 0.65, 1.7);
    this.levelDisposables.push(tblTopGeo, tblTopMat, tblLegGeo);
    const tblTop = new THREE.Mesh(tblTopGeo, tblTopMat);
    tblTop.position.set(16.0, 0.71, 3.2);
    const tblLeg = new THREE.Mesh(tblLegGeo, woodMat);
    tblLeg.position.set(16.0, 0.325, 3.2);
    this.levelGroup.add(tblTop, tblLeg);
    colliders.push({ minX: 15.15, maxX: 16.85, minZ: 2.05, maxZ: 4.35 });

    // === 5 GRAND WALK-IN LOBBY ELEVATORS ALONG THE NORTH WALL ===
    const carpetMat = new THREE.MeshStandardMaterial({
      color: 0x6b141c,
      roughness: 0.85,
      metalness: 0.05,
    });
    const runnerGeo = new THREE.BoxGeometry(2.6, 0.025, 9.6);
    const runnerEdgeGeo = new THREE.BoxGeometry(2.82, 0.018, 9.65);
    const archHeaderGeo = new THREE.BoxGeometry(4.65, 0.82, 0.56);
    const archSignGeo = new THREE.PlaneGeometry(3.6, 1.05);
    const jambGeo = new THREE.BoxGeometry(0.32, h, 0.56);
    this.levelDisposables.push(
      carpetMat,
      runnerGeo,
      runnerEdgeGeo,
      archHeaderGeo,
      archSignGeo,
      jambGeo,
    );

    const lobbyLifts: Array<{
      x: number;
      eyebrow: string;
      title: string;
      sub: string;
      bg: string;
      accent: string;
      text: string;
      beaconHex: number;
    }> = [
      {
        x: -12,
        eyebrow: 'LIFT 01 · CH 1 ~ 2',
        title: 'HOTEL · MINE',
        sub: 'ROOM SERVICE · SHAFT',
        bg: '#1b0d0b',
        accent: '#fbbf24',
        text: '#fef3c7',
        beaconHex: 0xffbe66,
      },
      {
        x: -6,
        eyebrow: 'LIFT 02 · CH 3 ~ 4',
        title: 'FOREST · OUTAGE',
        sub: 'OUT HOTEL · BLACK OUT',
        bg: '#141118',
        accent: '#a78bfa',
        text: '#ede9fe',
        beaconHex: 0xa78bfa,
      },
      {
        x: 0,
        eyebrow: 'GRAND LIFT 03',
        title: 'THE ELEVATOR',
        sub: 'ALL CHAPTERS 1 ~ 8',
        bg: '#1a0d0a',
        accent: '#facc15',
        text: '#fef3c7',
        beaconHex: 0xffbe66,
      },
      {
        x: 6,
        eyebrow: 'LIFT 04 · CH 5 ~ 6',
        title: 'ASCENT · PEAK',
        sub: 'ASCENT · ROOFTOP',
        bg: '#0c1926',
        accent: '#38bdf8',
        text: '#e0f2fe',
        beaconHex: 0x38bdf8,
      },
      {
        x: 12,
        eyebrow: 'LIFT 05 · CH 7 ~ 8',
        title: 'SEWER · CORE',
        sub: 'DRAIN · REACTOR POD',
        bg: '#1e0b11',
        accent: '#fb7185',
        text: '#ffe4e6',
        beaconHex: 0xfb7185,
      },
    ];

    const elevZ = -7.25;
    this.lobbyElevatorPositions = lobbyLifts.map((lift) => ({ x: lift.x, z: elevZ }));

    lobbyLifts.forEach((lift) => {
      const ex = lift.x;

      // Crimson & brass runner carpet leading to each elevator
      const runner = new THREE.Mesh(runnerGeo, carpetMat);
      runner.position.set(ex, 0.015, -0.2);
      runner.receiveShadow = true;
      const runnerEdge = new THREE.Mesh(runnerEdgeGeo, brassMat);
      runnerEdge.position.set(ex, 0.008, -0.2);

      // Ornate archway & marquee above each elevator
      const archHeader = new THREE.Mesh(archHeaderGeo, woodMat);
      archHeader.position.set(ex, h - 0.36, -5.2);
      const jambL = new THREE.Mesh(jambGeo, brassMat);
      jambL.position.set(ex - 2.12, h / 2, -5.18);
      const jambR = new THREE.Mesh(jambGeo, brassMat);
      jambR.position.set(ex + 2.12, h / 2, -5.18);

      const archSignTex = this.makeMarqueeTexture(
        lift.eyebrow,
        lift.title,
        lift.sub,
        lift.bg,
        lift.accent,
        lift.text,
      );
      const archSignMat = new THREE.MeshBasicMaterial({ map: archSignTex });
      this.levelDisposables.push(archSignMat);
      const archSign = new THREE.Mesh(archSignGeo, archSignMat);
      archSign.position.set(ex, 3.5, -4.88);
      this.levelGroup.add(runner, runnerEdge, archHeader, jambL, jambR, archSign);

      // Walk-in Elevator Cab (Center uses main elevator; other 4 spawn dedicated lobby cabs)
      if (ex === 0) {
        this.elevator.group.visible = true;
        this.elevator.group.position.set(0, 0, elevZ);
        this.elevator.gateMesh.position.y = 3.08;
        this.elevator.beaconLight.color.setHex(lift.beaconHex);
        this.elevator.beaconLight.intensity = 5.2;
        this.elevator.beaconMat.emissive.setHex(lift.beaconHex);
      } else {
        const extraElev = createElevatorRig(this.textures);
        extraElev.group.position.set(ex, 0, elevZ);
        extraElev.gateMesh.position.y = 3.08;
        extraElev.beaconLight.parent?.remove(extraElev.beaconLight);
        extraElev.beaconMat.color.setHex(lift.beaconHex);
        extraElev.beaconMat.emissive.setHex(lift.beaconHex);
        extraElev.beaconMat.emissiveIntensity = 1.85;
        this.collectGroupDisposables(extraElev.group);
        this.levelGroup.add(extraElev.group);
      }

      // Cab perimeter walls & interior console colliders for this elevator
      colliders.push(
        { minX: ex - 2.55, maxX: ex - 2.02, minZ: -9.7, maxZ: -5.0 },
        { minX: ex + 2.02, maxX: ex + 2.55, minZ: -9.7, maxZ: -5.0 },
        { minX: ex - 2.55, maxX: ex + 2.55, minZ: -9.7, maxZ: -9.15 },
        { minX: ex - 2.02, maxX: ex - 0.82, minZ: -9.2, maxZ: -8.3 },
        { minX: ex + 1.08, maxX: ex + 2.02, minZ: -9.15, maxZ: -8.35 },
      );
    });

    // Populate O(1) spatial buckets for Lobby colliders
    const colliderBuckets = new Map<string, AABB[]>();
    for (const c of colliders) {
      const minGx = Math.floor(c.minX / CELL_SIZE) - 1;
      const maxGx = Math.floor(c.maxX / CELL_SIZE) + 1;
      const minGz = Math.floor(c.minZ / CELL_SIZE) - 1;
      const maxGz = Math.floor(c.maxZ / CELL_SIZE) + 1;
      for (let gx = minGx; gx <= maxGx; gx++) {
        for (let gz = minGz; gz <= maxGz; gz++) {
          const bk = `${gx},${gz}`;
          const arr = colliderBuckets.get(bk) ?? [];
          arr.push(c);
          colliderBuckets.set(bk, arr);
        }
      }
    }

    // Lobby ceiling brass chandeliers (6 lights matching maxHotelLights pool)
    const lobbyLamps = [
      { x: 0, z: 2.8, warmColor: 0xffd084, baseIntensity: 19 },
      { x: 0, z: -2.4, warmColor: 0xffbe66, baseIntensity: 18 },
      { x: -12, z: -2.2, warmColor: 0xffc66e, baseIntensity: 16 },
      { x: -6, z: -2.2, warmColor: 0xff9436, baseIntensity: 16 },
      { x: 6, z: -2.2, warmColor: 0x93c5fd, baseIntensity: 16 },
      { x: 12, z: -2.2, warmColor: 0x34d399, baseIntensity: 16 },
    ];
    const brassRingGeo = new THREE.CylinderGeometry(0.16, 0.34, 0.14, 12);
    const shadeGeo = new THREE.CylinderGeometry(0.18, 0.28, 0.24, 12);
    const shadeMat = new THREE.MeshStandardMaterial({
      color: 0xffe9b5,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.5,
      roughness: 0.3,
    });
    this.levelDisposables.push(brassRingGeo, shadeGeo, shadeMat);
    const ringInst = new THREE.InstancedMesh(brassRingGeo, brassMat, lobbyLamps.length);
    const shadeInst = new THREE.InstancedMesh(shadeGeo, shadeMat, lobbyLamps.length);
    lobbyLamps.forEach((lp, i) => {
      _dummy.position.set(lp.x, 3.68, lp.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      ringInst.setMatrixAt(i, _dummy.matrix);
      _dummy.position.set(lp.x, 3.5, lp.z);
      _dummy.updateMatrix();
      shadeInst.setMatrixAt(i, _dummy.matrix);
    });
    ringInst.instanceMatrix.needsUpdate = true;
    shadeInst.instanceMatrix.needsUpdate = true;
    ringInst.updateMatrix();
    ringInst.matrixAutoUpdate = false;
    shadeInst.updateMatrix();
    shadeInst.matrixAutoUpdate = false;
    this.levelGroup.add(ringInst, shadeInst);

    this.currentLayout = {
      floor: 0,
      theme: 'hotel',
      quota: 0,
      cells: [],
      cellSet: new Set<string>(),
      colliders,
      colliderBuckets,
      wallSegments: [],
      pillars: [],
      tables: [],
      grates: [],
      pipes: [],
      lamps: lobbyLamps,
      doors: [],
      drawers: [],
      loot: [],
      coins: [],
      ladderPos: null,
    };
    this.updateHotelLightPool(0, 0, 2);
    if (!this.isSoftwareGl) {
      this.keyLight.position.set(8, 18, 10);
      this.keyLight.target.position.set(0, 0, 0);
      this.renderer.shadowMap.needsUpdate = true;
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private resetStandardLighting(): void {
    if (this.hemiLight) {
      this.hemiLight.intensity = 0.19;
    }
    if (this.keyLight) {
      this.keyLight.color.setHex(0xc49c74);
      this.keyLight.intensity = 0.12;
    }
  }

  private buildHotelExterior(showForestEnding = false): void {
    this.clearCurrentLevel();
    this.setCameraFar(95);
    this.resetStandardLighting();
    this.carriedItems = [];
    this.hasHiddenKey = false;
    this.syncCarriedCargoVisuals();

    this.scene.background = new THREE.Color(0x050912);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(0x050912);
      this.scene.fog.density = showForestEnding ? 0.032 : 0.026;
    }

    // Wet cobblestone plaza floor in front of THE HOTEL
    const groundGeo = new THREE.BoxGeometry(30, 0.25, 22);
    const groundMat = new THREE.MeshStandardMaterial({
      map: this.textures.mineFloorMap,
      color: 0x262d38,
      roughness: 0.34,
      metalness: 0.22,
    });
    this.levelDisposables.push(groundGeo, groundMat);
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.set(0, -0.125, -1.5);
    ground.receiveShadow = true;
    this.levelGroup.add(ground);

    // Sidewalk entrance steps in front of THE HOTEL
    const stepMat = new THREE.MeshStandardMaterial({ color: 0x3f4754, roughness: 0.65 });
    const stepGeo = new THREE.BoxGeometry(7.2, 0.24, 2.0);
    this.levelDisposables.push(stepMat, stepGeo);
    const step = new THREE.Mesh(stepGeo, stepMat);
    step.position.set(0, 0.12, -3.5);
    step.receiveShadow = true;
    this.levelGroup.add(step);

    // THE HOTEL Exterior Night Facade (behind z = -4.5)
    const facadeMat = new THREE.MeshStandardMaterial({
      map: this.textures.wallPanelMap,
      color: 0x2d1a16,
      roughness: 0.72,
      metalness: 0.12,
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x45271a, roughness: 0.55 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a348, roughness: 0.3, metalness: 0.85 });
    const windowGlowMat = new THREE.MeshStandardMaterial({
      color: 0xfde68a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    });
    const windowDarkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25, metalness: 0.4 });
    const bodyGeo = new THREE.BoxGeometry(18.5, 11.2, 6.5);
    const pilGeo = new THREE.BoxGeometry(0.7, 11.4, 0.45);
    const roofGeo = new THREE.BoxGeometry(19.2, 0.65, 7.1);
    const canopyGeo = new THREE.BoxGeometry(5.6, 0.28, 2.6);
    const doorGeo = new THREE.BoxGeometry(2.5, 3.0, 0.25);
    const winGeo = new THREE.BoxGeometry(1.45, 1.85, 0.14);

    this.levelDisposables.push(
      facadeMat,
      trimMat,
      brassMat,
      windowGlowMat,
      windowDarkMat,
      bodyGeo,
      pilGeo,
      roofGeo,
      canopyGeo,
      doorGeo,
      winGeo,
    );

    const facade = new THREE.Mesh(bodyGeo, facadeMat);
    facade.position.set(0, 5.6, -7.8);
    facade.castShadow = true;
    facade.receiveShadow = true;
    const roof = new THREE.Mesh(roofGeo, trimMat);
    roof.position.set(0, 11.45, -7.8);
    const canopy = new THREE.Mesh(canopyGeo, brassMat);
    canopy.position.set(0, 3.55, -3.4);
    const entranceDoors = new THREE.Mesh(doorGeo, trimMat);
    entranceDoors.position.set(0, 1.5, -4.55);
    this.levelGroup.add(facade, roof, canopy, entranceDoors);

    [-7.5, -3.5, 3.5, 7.5].forEach((px) => {
      const p = new THREE.Mesh(pilGeo, trimMat);
      p.position.set(px, 5.7, -4.45);
      this.levelGroup.add(p);
    });

    // Illuminated & dark hotel windows on floors 1-3
    const winCols = [-6.2, -3.0, 0, 3.0, 6.2];
    const winRows = [5.3, 8.6];
    winRows.forEach((wy, ri) => {
      winCols.forEach((wx, ci) => {
        const lit = (ri + ci) % 2 === 0;
        const win = new THREE.Mesh(winGeo, lit ? windowGlowMat : windowDarkMat);
        win.position.set(wx, wy, -4.5);
        this.levelGroup.add(win);
      });
    });

    // Self-lit "THE HOTEL" Exterior Marquee Sign
    const marqueeTex = this.makeMarqueeTexture(
      'GRAND NIGHT HOTEL',
      'THE HOTEL',
      'SURFACE EXIT',
      '#190b0a',
      '#fbbf24',
      '#fef3c7',
    );
    const marqueeMat = new THREE.MeshBasicMaterial({ map: marqueeTex });
    const marqueeGeo = new THREE.PlaneGeometry(4.6, 1.55);
    this.levelDisposables.push(marqueeMat, marqueeGeo);
    const marquee = new THREE.Mesh(marqueeGeo, marqueeMat);
    marquee.position.set(0, 4.55, -3.2);
    this.levelGroup.add(marquee);

    // Classic Wrought-Iron Streetlamps + Pine Trees framing the courtyard & forest path ahead
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.45 });
    const globeMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.9,
    });
    const poleGeo = new THREE.CylinderGeometry(0.09, 0.14, 3.6, 8);
    const globeGeo = new THREE.SphereGeometry(0.24, 10, 10);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x2b1b12, roughness: 0.9 });
    const pineMat = new THREE.MeshStandardMaterial({ color: 0x0d2419, roughness: 0.88 });
    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.34, 2.6, 8);
    const coneGeo = new THREE.ConeGeometry(1.55, 4.2, 8);
    this.levelDisposables.push(ironMat, globeMat, poleGeo, globeGeo, trunkMat, pineMat, trunkGeo, coneGeo);

    const colliders: AABB[] = [
      { minX: -11.5, maxX: 11.5, minZ: -6.0, maxZ: -3.2 },
      { minX: -12.0, maxX: -10.8, minZ: -6.0, maxZ: 60.0 },
      { minX: 10.8, maxX: 12.0, minZ: -6.0, maxZ: 60.0 },
    ];

    const lamps = [
      { x: 0, z: -2.4, warmColor: 0xffc66e, baseIntensity: 18 },
      { x: -4.8, z: 2.2, warmColor: 0xffd084, baseIntensity: 16 },
      { x: 4.8, z: 2.2, warmColor: 0xffd084, baseIntensity: 16 },
      { x: -3.4, z: 11.5, warmColor: 0xf59e0b, baseIntensity: 10 },
      { x: 3.4, z: 20.5, warmColor: 0x7dd3fc, baseIntensity: 8 },
    ];

    [
      [-4.8, 2.2],
      [4.8, 2.2],
      [-3.4, 11.5],
      [3.4, 20.5],
    ].forEach(([lx, lz]) => {
      const pole = new THREE.Mesh(poleGeo, ironMat);
      pole.position.set(lx, 1.8, lz);
      const globe = new THREE.Mesh(globeGeo, globeMat);
      globe.position.set(lx, 3.7, lz);
      this.levelGroup.add(pole, globe);
      colliders.push({ minX: lx - 0.25, maxX: lx + 0.25, minZ: lz - 0.25, maxZ: lz + 0.25 });
    });

    // Dark Forest Terrain & Winding Dirt Trail ahead (+Z direction away from THE HOTEL)
    const forestFloorGeo = new THREE.BoxGeometry(76, 0.25, 62);
    const forestFloorMat = new THREE.MeshStandardMaterial({
      color: 0x0b1610,
      roughness: 0.94,
      metalness: 0.04,
    });
    const trailGeo = new THREE.BoxGeometry(3.8, 0.05, 52);
    const trailMat = new THREE.MeshStandardMaterial({
      map: this.textures.mineFloorMap,
      color: 0x2f251b,
      roughness: 0.92,
      metalness: 0.05,
    });
    this.levelDisposables.push(forestFloorGeo, forestFloorMat, trailGeo, trailMat);

    const forestFloor = new THREE.Mesh(forestFloorGeo, forestFloorMat);
    forestFloor.position.set(0, -0.14, 38.0);
    forestFloor.receiveShadow = true;
    const forestTrail = new THREE.Mesh(trailGeo, trailMat);
    forestTrail.position.set(0, 0.012, 34.5);
    forestTrail.receiveShadow = true;
    this.levelGroup.add(forestFloor, forestTrail);

    // Dense pine woods flanking the courtyard and lining the forest trail ahead (no vehicles!)
    const treeCoords: Array<[number, number, number]> = [
      [-8.8, -0.5, 1.0],
      [8.8, -0.5, 1.05],
      [-9.2, 5.2, 1.1],
      [9.2, 5.2, 1.0],
    ];
    for (let i = 0; i < 12; i++) {
      const tz = 10.5 + i * 4.4;
      const offsetL = 3.6 + (i % 3) * 1.15;
      const offsetR = 3.6 + ((i + 1) % 3) * 1.15;
      treeCoords.push([-offsetL, tz, 0.95 + (i % 3) * 0.16]);
      treeCoords.push([offsetR, tz, 1.0 + ((i + 1) % 3) * 0.15]);
      treeCoords.push([-offsetL - 4.4, tz + 1.8, 1.18]);
      treeCoords.push([offsetR + 4.4, tz + 1.8, 1.22]);
    }
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
    const foliageInst = new THREE.InstancedMesh(coneGeo, pineMat, treeCoords.length);
    trunkInst.matrixAutoUpdate = false;
    foliageInst.matrixAutoUpdate = false;
    treeCoords.forEach(([tx, tz, sc], i) => {
      _dummy.position.set(tx, 1.3 * sc, tz);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.setScalar(sc);
      _dummy.updateMatrix();
      trunkInst.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(tx, 3.8 * sc, tz);
      _dummy.updateMatrix();
      foliageInst.setMatrixAt(i, _dummy.matrix);
      colliders.push({ minX: tx - 0.65, maxX: tx + 0.65, minZ: tz - 0.65, maxZ: tz + 0.65 });
    });
    trunkInst.instanceMatrix.needsUpdate = true;
    foliageInst.instanceMatrix.needsUpdate = true;
    trunkInst.computeBoundingSphere();
    foliageInst.computeBoundingSphere();
    this.levelGroup.add(trunkInst, foliageInst);

    // Pre-allocate 200 3D Rain Streaks (scaled to 0 until rain starts in cutscene)
    const rainGeo = new THREE.BoxGeometry(0.022, 0.72, 0.022);
    const rainMat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    this.levelDisposables.push(rainGeo, rainMat);
    const rainCount = 120;
    const rainInst = new THREE.InstancedMesh(rainGeo, rainMat, rainCount);
    rainInst.frustumCulled = false;
    this.rainDrops = [];
    for (let i = 0; i < rainCount; i++) {
      const rx = (Math.random() - 0.5) * 24;
      const ry = 0.5 + Math.random() * 14;
      const rz = -4 + Math.random() * 24;
      this.rainDrops.push({ x: rx, y: ry, z: rz, speed: 19 + Math.random() * 8 });
      _dummy.position.set(rx, ry, rz);
      _dummy.scale.set(0, 0, 0);
      _dummy.updateMatrix();
      rainInst.setMatrixAt(i, _dummy.matrix);
    }
    rainInst.instanceMatrix.needsUpdate = true;
    this.levelGroup.add(rainInst);
    this.rainInst = rainInst;

    if (showForestEnding) {
      // Heavy iron bar + glowing brass padlock visibly sealing the Hotel Front Entrance (forest trail only ahead)
      const lockGroup = new THREE.Group();
      lockGroup.position.set(0, 1.48, -4.38);
      const barGeo = new THREE.BoxGeometry(2.65, 0.14, 0.12);
      const barMat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        metalness: 0.8,
        roughness: 0.35,
      });
      const lockBodyGeo = new THREE.BoxGeometry(0.42, 0.52, 0.22);
      const lockBodyMat = new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xb45309,
        emissiveIntensity: 0.55,
        metalness: 0.85,
        roughness: 0.24,
      });
      const shackleGeo = new THREE.TorusGeometry(0.16, 0.045, 6, 12, Math.PI);
      this.levelDisposables.push(barGeo, barMat, lockBodyGeo, lockBodyMat, shackleGeo);
      const bar = new THREE.Mesh(barGeo, barMat);
      const padlock = new THREE.Mesh(lockBodyGeo, lockBodyMat);
      padlock.position.set(0, -0.08, 0.08);
      const shackle = new THREE.Mesh(shackleGeo, barMat);
      shackle.position.set(0, 0.18, 0.08);
      lockGroup.add(bar, padlock, shackle);
      this.levelGroup.add(lockGroup);
      this.exteriorDoorLockGroup = lockGroup;
    }

    const colliderBuckets = new Map<string, AABB[]>();
    for (const c of colliders) {
      const minGx = Math.floor(c.minX / CELL_SIZE) - 1;
      const maxGx = Math.floor(c.maxX / CELL_SIZE) + 1;
      const minGz = Math.floor(c.minZ / CELL_SIZE) - 1;
      const maxGz = Math.floor(c.maxZ / CELL_SIZE) + 1;
      for (let gx = minGx; gx <= maxGx; gx++) {
        for (let gz = minGz; gz <= maxGz; gz++) {
          const bk = `${gx},${gz}`;
          const arr = colliderBuckets.get(bk) ?? [];
          arr.push(c);
          colliderBuckets.set(bk, arr);
        }
      }
    }

    this.currentLayout = {
      floor: 100,
      theme: 'hotel',
      quota: 0,
      cells: [],
      cellSet: new Set<string>(),
      colliders,
      colliderBuckets,
      wallSegments: [],
      pillars: [],
      tables: [],
      grates: [],
      pipes: [],
      lamps,
      doors: [],
      drawers: [],
      loot: [],
      coins: [],
      ladderPos: null,
    };
    this.updateHotelLightPool(0, 0, 2);
    if (!this.isSoftwareGl) {
      this.keyLight.position.set(8, 18, 10);
      this.keyLight.target.position.set(0, 0, 2);
      this.renderer.shadowMap.needsUpdate = true;
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private buildHotelRearArrival(): void {
    this.clearCurrentLevel();
    this.setCameraFar(95);
    this.resetStandardLighting();
    this.carriedItems = [];
    this.hasHiddenKey = false;
    this.syncCarriedCargoVisuals();

    this.scene.background = new THREE.Color(0x050912);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(0x050912);
      this.scene.fog.density = 0.024;
    }

    const freeze = (m: THREE.Object3D) => {
      m.updateMatrix();
      m.matrixAutoUpdate = false;
    };

    // 1. Rear Service Courtyard & Illuminated Helipad Deck (z = -5.5)
    const groundGeo = new THREE.BoxGeometry(38, 0.25, 38);
    const groundMat = new THREE.MeshStandardMaterial({
      map: this.textures.mineFloorMap,
      color: 0x1e2530,
      roughness: 0.42,
      metalness: 0.22,
    });
    const padGeo = new THREE.BoxGeometry(8.8, 0.08, 8.8);
    const padMat = new THREE.MeshStandardMaterial({
      map: this.textures.concreteFloorMap,
      color: 0x334155,
      roughness: 0.56,
      metalness: 0.18,
    });
    const markWhiteMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const markYellowMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const beaconBulbMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 2.1,
    });
    const hSideGeo = new THREE.BoxGeometry(0.46, 0.03, 3.2);
    const hBarGeo = new THREE.BoxGeometry(2.1, 0.03, 0.48);
    const padEdgeNSGeo = new THREE.BoxGeometry(7.8, 0.03, 0.22);
    const padEdgeWEGeo = new THREE.BoxGeometry(0.22, 0.03, 7.8);
    const beaconBulbGeo = new THREE.SphereGeometry(0.11, 8, 8);

    this.levelDisposables.push(
      groundGeo,
      groundMat,
      padGeo,
      padMat,
      markWhiteMat,
      markYellowMat,
      beaconBulbMat,
      hSideGeo,
      hBarGeo,
      padEdgeNSGeo,
      padEdgeWEGeo,
      beaconBulbGeo,
    );

    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.set(0, -0.125, -4);
    ground.receiveShadow = true;
    freeze(ground);

    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.set(0, 0.04, -5.5);
    pad.receiveShadow = true;
    freeze(pad);

    const hLeft = new THREE.Mesh(hSideGeo, markWhiteMat);
    hLeft.position.set(-0.92, 0.085, -5.5);
    freeze(hLeft);
    const hRight = new THREE.Mesh(hSideGeo, markWhiteMat);
    hRight.position.set(0.92, 0.085, -5.5);
    freeze(hRight);
    const hCross = new THREE.Mesh(hBarGeo, markWhiteMat);
    hCross.position.set(0, 0.085, -5.5);
    freeze(hCross);

    const eN = new THREE.Mesh(padEdgeNSGeo, markYellowMat);
    eN.position.set(0, 0.085, -9.3);
    freeze(eN);
    const eS = new THREE.Mesh(padEdgeNSGeo, markYellowMat);
    eS.position.set(0, 0.085, -1.7);
    freeze(eS);
    const eW = new THREE.Mesh(padEdgeWEGeo, markYellowMat);
    eW.position.set(-3.8, 0.085, -5.5);
    freeze(eW);
    const eE = new THREE.Mesh(padEdgeWEGeo, markYellowMat);
    eE.position.set(3.8, 0.085, -5.5);
    freeze(eE);
    this.levelGroup.add(ground, pad, hLeft, hRight, hCross, eN, eS, eW, eE);

    const padBeaconInst = new THREE.InstancedMesh(beaconBulbGeo, beaconBulbMat, 8);
    const beaconCoords: Array<[number, number]> = [
      [-4.1, -9.6],
      [0, -9.6],
      [4.1, -9.6],
      [4.1, -5.5],
      [4.1, -1.4],
      [0, -1.4],
      [-4.1, -1.4],
      [-4.1, -5.5],
    ];
    beaconCoords.forEach(([bx, bz], i) => {
      _dummy.position.set(bx, 0.14, bz);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      padBeaconInst.setMatrixAt(i, _dummy.matrix);
    });
    padBeaconInst.instanceMatrix.needsUpdate = true;
    padBeaconInst.computeBoundingSphere();
    this.levelGroup.add(padBeaconInst);

    // 2. THE HOTEL Rear Facade (at z = +6.9 .. +14.5) with Open Rear Entrance Vestibule
    const facadeMat = new THREE.MeshStandardMaterial({
      map: this.textures.wallPanelMap,
      color: 0x2d1a16,
      roughness: 0.72,
      metalness: 0.12,
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x45271a, roughness: 0.52 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a348, roughness: 0.28, metalness: 0.85 });
    const windowGlowMat = new THREE.MeshStandardMaterial({
      color: 0xfde68a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.45,
      roughness: 0.2,
    });
    const windowDarkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25, metalness: 0.4 });
    const pipeMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.7 });
    const stepMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.65 });
    const carpetMat = new THREE.MeshStandardMaterial({
      map: this.textures.concreteFloorMap,
      color: 0x7f1d1d,
      roughness: 0.86,
    });
    const interiorWallMat = new THREE.MeshStandardMaterial({
      map: this.textures.wallPanelMap,
      color: 0x5c2d22,
      roughness: 0.65,
    });

    const sideWallGeo = new THREE.BoxGeometry(9.8, 12.2, 7.2);
    const lintelGeo = new THREE.BoxGeometry(2.4, 9.25, 1.2);
    const backRoofGeo = new THREE.BoxGeometry(22.4, 0.7, 7.6);
    const stepGeo = new THREE.BoxGeometry(4.2, 0.2, 2.0);
    const canopyGeo = new THREE.BoxGeometry(3.8, 0.24, 1.8);
    const winGeo = new THREE.BoxGeometry(1.45, 1.85, 0.14);
    const pilGeo = new THREE.BoxGeometry(0.65, 12.2, 0.4);
    const pipeGeo = new THREE.CylinderGeometry(0.11, 0.11, 11.4, 8);
    const vestFloorGeo = new THREE.BoxGeometry(5.2, 0.12, 6.0);
    const vestSideGeo = new THREE.BoxGeometry(0.3, 3.4, 5.8);
    const vestBackGeo = new THREE.BoxGeometry(5.2, 3.4, 0.3);
    const vestCeilGeo = new THREE.BoxGeometry(5.2, 0.25, 6.0);

    this.levelDisposables.push(
      facadeMat,
      trimMat,
      brassMat,
      windowGlowMat,
      windowDarkMat,
      pipeMat,
      stepMat,
      carpetMat,
      interiorWallMat,
      sideWallGeo,
      lintelGeo,
      backRoofGeo,
      stepGeo,
      canopyGeo,
      winGeo,
      pilGeo,
      pipeGeo,
      vestFloorGeo,
      vestSideGeo,
      vestBackGeo,
      vestCeilGeo,
    );

    const wallL = new THREE.Mesh(sideWallGeo, facadeMat);
    wallL.position.set(-6.05, 6.1, 10.5);
    wallL.castShadow = true;
    wallL.receiveShadow = true;
    freeze(wallL);
    const wallR = new THREE.Mesh(sideWallGeo, facadeMat);
    wallR.position.set(6.05, 6.1, 10.5);
    wallR.castShadow = true;
    wallR.receiveShadow = true;
    freeze(wallR);
    const lintel = new THREE.Mesh(lintelGeo, facadeMat);
    lintel.position.set(0, 7.575, 7.5);
    freeze(lintel);
    const backRoof = new THREE.Mesh(backRoofGeo, trimMat);
    backRoof.position.set(0, 12.45, 10.5);
    freeze(backRoof);
    const rearStep = new THREE.Mesh(stepGeo, stepMat);
    rearStep.position.set(0, 0.1, 5.9);
    rearStep.receiveShadow = true;
    freeze(rearStep);
    const rearCanopy = new THREE.Mesh(canopyGeo, brassMat);
    rearCanopy.position.set(0, 3.12, 6.0);
    freeze(rearCanopy);
    this.levelGroup.add(wallL, wallR, lintel, backRoof, rearStep, rearCanopy);

    // Warm Golden Illuminated Hotel Vestibule visible once the Rear Door opens
    const vestFloor = new THREE.Mesh(vestFloorGeo, carpetMat);
    vestFloor.position.set(0, 0.06, 9.75);
    freeze(vestFloor);
    const vestSideL = new THREE.Mesh(vestSideGeo, interiorWallMat);
    vestSideL.position.set(-2.45, 1.7, 9.75);
    freeze(vestSideL);
    const vestSideR = new THREE.Mesh(vestSideGeo, interiorWallMat);
    vestSideR.position.set(2.45, 1.7, 9.75);
    freeze(vestSideR);
    const vestBack = new THREE.Mesh(vestBackGeo, interiorWallMat);
    vestBack.position.set(0, 1.7, 12.6);
    freeze(vestBack);
    const vestCeil = new THREE.Mesh(vestCeilGeo, trimMat);
    vestCeil.position.set(0, 3.35, 9.75);
    freeze(vestCeil);
    this.levelGroup.add(vestFloor, vestSideL, vestSideR, vestBack, vestCeil);

    // Hinged Hotel Rear Service Door (swings inward +Z into the lit hotel vestibule)
    const rearDoorPivot = new THREE.Group();
    rearDoorPivot.position.set(-1.14, 0, 6.86);
    const doorLeafGeo = new THREE.BoxGeometry(2.28, 2.86, 0.14);
    const doorPaneGeo = new THREE.BoxGeometry(1.25, 0.88, 0.16);
    const doorBarGeo = new THREE.BoxGeometry(1.55, 0.09, 0.12);
    this.levelDisposables.push(doorLeafGeo, doorPaneGeo, doorBarGeo);
    const doorLeaf = new THREE.Mesh(doorLeafGeo, trimMat);
    doorLeaf.position.set(1.14, 1.43, 0);
    const doorPane = new THREE.Mesh(doorPaneGeo, windowGlowMat);
    doorPane.position.set(1.14, 2.02, 0);
    const doorHandle = new THREE.Mesh(doorBarGeo, brassMat);
    doorHandle.position.set(1.18, 1.12, -0.11);
    rearDoorPivot.add(doorLeaf, doorPane, doorHandle);
    this.levelGroup.add(rearDoorPivot);
    this.hotelRearDoorPivot = rearDoorPivot;

    // Exterior Rear Hotel Pilasters, Service Pipes & Windows
    [-8.2, -3.5, 3.5, 8.2].forEach((px) => {
      const p = new THREE.Mesh(pilGeo, trimMat);
      p.position.set(px, 6.1, 6.8);
      freeze(p);
      this.levelGroup.add(p);
    });
    [-5.0, 5.0].forEach((px) => {
      const pipe = new THREE.Mesh(pipeGeo, pipeMat);
      pipe.position.set(px, 5.7, 6.72);
      freeze(pipe);
      this.levelGroup.add(pipe);
    });
    [-6.6, -3.2, 0, 3.2, 6.6].forEach((wx, ci) => {
      [5.4, 8.7].forEach((wy, ri) => {
        const win = new THREE.Mesh(winGeo, (ri + ci) % 2 === 0 ? windowGlowMat : windowDarkMat);
        win.position.set(wx, wy, 6.84);
        freeze(win);
        this.levelGroup.add(win);
      });
    });

    // Self-lit Rear Entrance Marquee Sign (facing -Z toward helipad)
    const marqueeTex = this.makeMarqueeTexture(
      'THE HOTEL · REAR ENTRANCE',
      'STAFF ACCESS',
      'HELIPAD ARRIVAL',
      '#190b0a',
      '#fbbf24',
      '#fef3c7',
    );
    const marqueeMat = new THREE.MeshBasicMaterial({ map: marqueeTex });
    const marqueeGeo = new THREE.PlaneGeometry(3.6, 1.25);
    this.levelDisposables.push(marqueeMat, marqueeGeo);
    const marquee = new THREE.Mesh(marqueeGeo, marqueeMat);
    marquee.position.set(0, 3.92, 6.22);
    marquee.rotation.y = Math.PI;
    freeze(marquee);
    this.levelGroup.add(marquee);

    // Courtyard Lamps + Pine Perimeter (InstancedMesh)
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.45 });
    const globeMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.9,
    });
    const poleGeo = new THREE.CylinderGeometry(0.09, 0.14, 3.6, 8);
    const globeGeo = new THREE.SphereGeometry(0.24, 10, 10);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x2b1b12, roughness: 0.9 });
    const pineMat = new THREE.MeshStandardMaterial({ color: 0x0d2419, roughness: 0.88 });
    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.34, 2.6, 8);
    const coneGeo = new THREE.ConeGeometry(1.55, 4.2, 8);
    this.levelDisposables.push(ironMat, globeMat, poleGeo, globeGeo, trunkMat, pineMat, trunkGeo, coneGeo);

    [
      [-3.4, 4.2],
      [3.4, 4.2],
      [-6.5, -1.2],
      [6.5, -1.2],
    ].forEach(([lx, lz]) => {
      const pole = new THREE.Mesh(poleGeo, ironMat);
      pole.position.set(lx, 1.8, lz);
      freeze(pole);
      const globe = new THREE.Mesh(globeGeo, globeMat);
      globe.position.set(lx, 3.7, lz);
      freeze(globe);
      this.levelGroup.add(pole, globe);
    });

    const rearTrees: Array<[number, number, number]> = [
      [-11.5, 4.0, 1.15],
      [11.5, 4.0, 1.15],
      [-11.5, -2.5, 1.2],
      [11.5, -2.5, 1.2],
      [-11.0, -9.5, 1.25],
      [11.0, -9.5, 1.22],
      [-7.2, -14.5, 1.15],
      [0, -15.5, 1.2],
      [7.2, -14.5, 1.15],
      [-14.5, -12.0, 1.3],
      [14.5, -12.0, 1.3],
    ];
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, rearTrees.length);
    const foliageInst = new THREE.InstancedMesh(coneGeo, pineMat, rearTrees.length);
    trunkInst.matrixAutoUpdate = false;
    foliageInst.matrixAutoUpdate = false;
    rearTrees.forEach(([tx, tz, sc], i) => {
      _dummy.position.set(tx, 1.3 * sc, tz);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.setScalar(sc);
      _dummy.updateMatrix();
      trunkInst.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(tx, 3.8 * sc, tz);
      _dummy.updateMatrix();
      foliageInst.setMatrixAt(i, _dummy.matrix);
    });
    trunkInst.instanceMatrix.needsUpdate = true;
    foliageInst.instanceMatrix.needsUpdate = true;
    trunkInst.computeBoundingSphere();
    foliageInst.computeBoundingSphere();
    this.levelGroup.add(trunkInst, foliageInst);

    const lamps = [
      { x: 0, z: 9.2, warmColor: 0xffd27d, baseIntensity: 24 },
      { x: 0, z: 5.0, warmColor: 0xffc66e, baseIntensity: 18 },
      { x: -3.4, z: 4.2, warmColor: 0xffd084, baseIntensity: 14 },
      { x: 3.4, z: 4.2, warmColor: 0xffd084, baseIntensity: 14 },
      { x: -6.5, z: -1.2, warmColor: 0xf59e0b, baseIntensity: 12 },
      { x: 6.5, z: -1.2, warmColor: 0xf59e0b, baseIntensity: 12 },
    ];

    this.currentLayout = {
      floor: 100,
      theme: 'hotel',
      quota: 0,
      cells: [],
      cellSet: new Set<string>(),
      colliders: [],
      colliderBuckets: new Map(),
      wallSegments: [],
      pillars: [],
      tables: [],
      grates: [],
      pipes: [],
      lamps,
      doors: [],
      drawers: [],
      loot: [],
      coins: [],
      ladderPos: null,
    };
    this.updateHotelLightPool(0, 0, 5.5);
    if (!this.isSoftwareGl) {
      this.keyLight.position.set(8, 18, 10);
      this.keyLight.target.position.set(0, 0, 2);
      this.renderer.shadowMap.needsUpdate = true;
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private buildFirstFloorServiceLobby(): void {
    this.clearCurrentLevel();
    this.setCameraFar(75);
    this.carriedItems = [];
    this.hasHiddenKey = false;
    this.syncCarriedCargoVisuals();

    this.scene.background = new THREE.Color(0x0c1626);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(0x162438);
      this.scene.fog.density = 0.022;
    }
    this.keyLight.color.setHex(0xd8e8ff);
    this.keyLight.intensity = 0.85;
    this.keyLight.position.set(10, 18, 16);
    this.keyLight.target.position.set(0, 1, 4);

    // 1. Warm Burgundy & Gold Carpeted 1F Reception Hall (x -11..11, z -6.2..9.6)
    const floorGeo = new THREE.BoxGeometry(22, 0.24, 17.5);
    const floorMat = new THREE.MeshStandardMaterial({
      map: this.textures.concreteFloorMap,
      roughness: 0.78,
      metalness: 0.08,
    });
    const runnerGeo = new THREE.BoxGeometry(3.2, 0.03, 12.2);
    const runnerMat = new THREE.MeshStandardMaterial({
      map: this.textures.diamondPlateMap,
      color: 0xd4a348,
      roughness: 0.5,
      metalness: 0.22,
    });
    const wallMat = new THREE.MeshStandardMaterial({
      map: this.textures.wallPanelMap,
      color: 0x56261d,
      roughness: 0.65,
      metalness: 0.14,
    });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x3b1e13, roughness: 0.54, metalness: 0.18 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9a74a, roughness: 0.25, metalness: 0.86 });
    const frostGlassMat = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: 0x1e3a5f,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.24,
      roughness: 0.12,
      metalness: 0.25,
      depthWrite: false,
    });
    const snowGroundMat = new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      roughness: 0.86,
      metalness: 0.04,
    });
    const pineTrunkMat = new THREE.MeshStandardMaterial({ color: 0x2c1d14, roughness: 0.9 });
    const pineLeafMat = new THREE.MeshStandardMaterial({ color: 0x122620, roughness: 0.84 });
    this.levelDisposables.push(
      floorGeo,
      floorMat,
      runnerGeo,
      runnerMat,
      wallMat,
      woodMat,
      brassMat,
      frostGlassMat,
      snowGroundMat,
      pineTrunkMat,
      pineLeafMat,
    );

    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.set(0, -0.12, 1.0);
    floor.receiveShadow = true;
    const runner = new THREE.Mesh(runnerGeo, runnerMat);
    runner.position.set(0, 0.015, 2.2);
    runner.receiveShadow = true;
    this.levelGroup.add(floor, runner);

    const h = 4.2;
    const addHallWall = (x: number, y: number, z: number, w: number, wallH: number, d: number, mat: THREE.Material = wallMat) => {
      const geo = new THREE.BoxGeometry(w, wallH, d);
      this.levelDisposables.push(geo);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.receiveShadow = true;
      this.levelGroup.add(mesh);
    };

    // North wall flanking elevator alcove (elevator sits at x=0, z=-5.2) & West solid wall
    addHallWall(-6.8, h / 2, -6.2, 8.6, h, 0.4);
    addHallWall(6.8, h / 2, -6.2, 8.6, h, 0.4);
    addHallWall(0, 3.85, -6.2, 5.0, 0.7, 0.4);
    addHallWall(-11.0, h / 2, 1.7, 0.4, h, 16.2);

    // South wall with 3 large real panoramic window openings looking into the outdoor blizzard (x = -6, 0, +6)
    addHallWall(0, 0.525, 9.6, 22.4, 1.05, 0.4);
    addHallWall(0, 3.775, 9.6, 22.4, 0.85, 0.4);
    addHallWall(-9.3, 2.2, 9.6, 3.8, 2.3, 0.4);
    addHallWall(-3.0, 2.2, 9.6, 3.2, 2.3, 0.4);
    addHallWall(3.0, 2.2, 9.6, 3.2, 2.3, 0.4);
    addHallWall(9.3, 2.2, 9.6, 3.8, 2.3, 0.4);

    // East wall with 2 large real panoramic window openings looking into the outdoor blizzard (z = -1.5, +4.0)
    addHallWall(11.0, 0.525, 1.7, 0.4, 1.05, 16.2);
    addHallWall(11.0, 3.775, 1.7, 0.4, 0.85, 16.2);
    addHallWall(11.0, 2.2, -4.65, 0.4, 2.3, 3.5);
    addHallWall(11.0, 2.2, 1.25, 0.4, 2.3, 2.7);
    addHallWall(11.0, 2.2, 7.6, 0.4, 2.3, 4.4);

    // Frosted Glass Panes, Dark Wood Mullions & Snow-Dusted Window Sills
    const paneGeo = new THREE.BoxGeometry(2.8, 2.3, 0.06);
    const mullionVGeo = new THREE.BoxGeometry(0.08, 2.3, 0.14);
    const mullionHGeo = new THREE.BoxGeometry(2.8, 0.08, 0.14);
    const sillSnowGeo = new THREE.BoxGeometry(2.86, 0.08, 0.24);
    this.levelDisposables.push(paneGeo, mullionVGeo, mullionHGeo, sillSnowGeo);

    [-6.0, 0, 6.0].forEach((wx) => {
      const pane = new THREE.Mesh(paneGeo, frostGlassMat);
      pane.position.set(wx, 2.2, 9.6);
      const mv = new THREE.Mesh(mullionVGeo, woodMat);
      mv.position.set(wx, 2.2, 9.6);
      const mh = new THREE.Mesh(mullionHGeo, woodMat);
      mh.position.set(wx, 2.35, 9.6);
      const sillSnow = new THREE.Mesh(sillSnowGeo, snowGroundMat);
      sillSnow.position.set(wx, 1.07, 9.75);
      this.levelGroup.add(pane, mv, mh, sillSnow);
    });
    [-1.5, 4.0].forEach((wz) => {
      const pane = new THREE.Mesh(paneGeo, frostGlassMat);
      pane.rotation.y = Math.PI / 2;
      pane.position.set(11.0, 2.2, wz);
      const mv = new THREE.Mesh(mullionVGeo, woodMat);
      mv.rotation.y = Math.PI / 2;
      mv.position.set(11.0, 2.2, wz);
      const mh = new THREE.Mesh(mullionHGeo, woodMat);
      mh.rotation.y = Math.PI / 2;
      mh.position.set(11.0, 2.35, wz);
      const sillSnow = new THREE.Mesh(sillSnowGeo, snowGroundMat);
      sillSnow.rotation.y = Math.PI / 2;
      sillSnow.position.set(11.15, 1.07, wz);
      this.levelGroup.add(pane, mv, mh, sillSnow);
    });

    // Outdoor Winter Blizzard Landscape visible outside South & East Lobby Windows
    const southSnowGroundGeo = new THREE.BoxGeometry(58, 0.3, 28);
    const eastSnowGroundGeo = new THREE.BoxGeometry(26, 0.3, 24);
    const driftGeo = new THREE.SphereGeometry(3.8, 12, 8);
    this.levelDisposables.push(southSnowGroundGeo, eastSnowGroundGeo, driftGeo);

    const southGround = new THREE.Mesh(southSnowGroundGeo, snowGroundMat);
    southGround.position.set(4, -0.18, 23.8);
    const eastGround = new THREE.Mesh(eastSnowGroundGeo, snowGroundMat);
    eastGround.position.set(24.0, -0.18, 2.0);
    this.levelGroup.add(southGround, eastGround);

    [
      [-7.5, 13.5, 1.2, 0.25],
      [2.5, 15.2, 1.5, 0.3],
      [9.0, 13.0, 1.3, 0.28],
      [14.5, 3.2, 1.4, 0.28],
      [15.2, -3.5, 1.25, 0.25],
    ].forEach(([dx, dz, sx, sy]) => {
      const drift = new THREE.Mesh(driftGeo, snowGroundMat);
      drift.position.set(dx, -0.25, dz);
      drift.scale.set(sx, sy, sx);
      this.levelGroup.add(drift);
    });

    // Snow-laden evergreen pine silhouettes outside the windows
    const pineSpecs = [
      [-9.2, 14.5, 1.15],
      [-4.2, 16.5, 1.3],
      [-1.0, 19.0, 1.45],
      [4.2, 15.8, 1.25],
      [8.5, 17.5, 1.35],
      [13.5, 13.2, 1.2],
      [15.8, 5.5, 1.3],
      [14.5, -0.5, 1.15],
      [17.5, -4.8, 1.4],
      [19.0, 9.5, 1.5],
    ];
    const trunkGeo = new THREE.CylinderGeometry(0.2, 0.3, 1.8, 7);
    const coneGeo = new THREE.ConeGeometry(1.55, 4.4, 8);
    const snowCapGeo = new THREE.ConeGeometry(1.42, 1.8, 8);
    this.levelDisposables.push(trunkGeo, coneGeo, snowCapGeo);
    const trunkInst = new THREE.InstancedMesh(trunkGeo, pineTrunkMat, pineSpecs.length);
    const coneInst = new THREE.InstancedMesh(coneGeo, pineLeafMat, pineSpecs.length);
    const capInst = new THREE.InstancedMesh(snowCapGeo, snowGroundMat, pineSpecs.length);
    pineSpecs.forEach(([px, pz, sc], idx) => {
      _dummy.position.set(px, 0.85 * sc, pz);
      _dummy.rotation.set(0, idx * 0.6, 0);
      _dummy.scale.setScalar(sc);
      _dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, _dummy.matrix);

      _dummy.position.set(px, 3.2 * sc, pz);
      _dummy.updateMatrix();
      coneInst.setMatrixAt(idx, _dummy.matrix);

      _dummy.position.set(px, 4.25 * sc, pz);
      _dummy.updateMatrix();
      capInst.setMatrixAt(idx, _dummy.matrix);
    });
    trunkInst.instanceMatrix.needsUpdate = true;
    coneInst.instanceMatrix.needsUpdate = true;
    capInst.instanceMatrix.needsUpdate = true;
    this.levelGroup.add(trunkInst, coneInst, capInst);

    // Outdoor Blizzard Particles strictly outside the South & East windows
    const blizzardGeo = new THREE.OctahedronGeometry(0.084, 0);
    const blizzardMat = new THREE.MeshBasicMaterial({
      color: 0xf1f5f9,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    this.levelDisposables.push(blizzardGeo, blizzardMat);
    const blizzardCount = 160;
    const blizzardInst = new THREE.InstancedMesh(blizzardGeo, blizzardMat, blizzardCount);
    blizzardInst.frustumCulled = false;
    this.snowDrops = [];
    this.snowBounds = {
      minX: -14,
      maxX: 24,
      minZ: -7,
      maxZ: 24,
      excludeMaxX: 11.4,
      excludeMaxZ: 10.1,
    };
    for (let i = 0; i < blizzardCount; i++) {
      let sx = -14 + Math.random() * 38;
      let sz = -7 + Math.random() * 31;
      if (sx < 11.4 && sz < 10.1) {
        if (Math.random() < 0.65) {
          sz = 10.2 + Math.random() * 13.8;
        } else {
          sx = 11.5 + Math.random() * 12.5;
        }
      }
      const sy = 0.2 + Math.random() * 8.5;
      this.snowDrops.push({
        x: sx,
        y: sy,
        z: sz,
        speed: 3.6 + Math.random() * 2.8,
        drift: 6.2 + Math.random() * 4.5,
        phase: Math.random() * Math.PI * 2,
      });
      _dummy.position.set(sx, sy, sz);
      _dummy.scale.set(1.4, 0.85, 1.0);
      _dummy.updateMatrix();
      blizzardInst.setMatrixAt(i, _dummy.matrix);
    }
    blizzardInst.instanceMatrix.needsUpdate = true;
    this.levelGroup.add(blizzardInst);
    this.snowInst = blizzardInst;
    this.snowIntensity = 1.0;

    // Mahogany Reception Desk (Left side at x = -3.8, z = 2.6) + Service Bell & Marquee Sign
    const deskBaseGeo = new THREE.BoxGeometry(1.3, 1.08, 4.6);
    const deskTopGeo = new THREE.BoxGeometry(1.48, 0.1, 4.8);
    const bellBaseGeo = new THREE.CylinderGeometry(0.16, 0.2, 0.05, 14);
    const bellDomeGeo = new THREE.SphereGeometry(0.14, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2);
    const signTex = this.makeMarqueeTexture(
      'THE HOTEL · FLOOR 1',
      'HOTEL SERVICE',
      '1F 룸서비스 영업 시작',
      '#1b0d0b',
      '#fbbf24',
      '#fef3c7',
    );
    const signMat = new THREE.MeshBasicMaterial({ map: signTex });
    const signGeo = new THREE.PlaneGeometry(4.2, 1.45);
    this.levelDisposables.push(deskBaseGeo, deskTopGeo, bellBaseGeo, bellDomeGeo, signMat, signGeo);

    const desk = new THREE.Mesh(deskBaseGeo, woodMat);
    desk.position.set(-3.8, 0.54, 2.6);
    const deskTop = new THREE.Mesh(deskTopGeo, brassMat);
    deskTop.position.set(-3.8, 1.12, 2.6);
    const bellBase = new THREE.Mesh(bellBaseGeo, woodMat);
    bellBase.position.set(-3.3, 1.19, 1.85);
    const bellDome = new THREE.Mesh(bellDomeGeo, brassMat);
    bellDome.position.set(-3.3, 1.21, 1.85);
    const receptionSign = new THREE.Mesh(signGeo, signMat);
    receptionSign.rotation.y = Math.PI / 2;
    receptionSign.position.set(-10.72, 2.75, 2.6);
    const cakeDisplay = this.foodCache.spawn('cake', 'golden');
    cakeDisplay.position.set(-3.6, 1.18, 3.4);
    this.levelGroup.add(desk, deskTop, bellBase, bellDome, receptionSign, cakeDisplay);

    // Prepared Golden Room-Service Trolley (Right-Center at x = 1.9, z = 1.6)
    const cartGrp = new THREE.Group();
    cartGrp.position.set(1.9, 0, 1.6);
    cartGrp.rotation.y = -0.32;
    const shelfGeo = new THREE.BoxGeometry(1.55, 0.08, 0.96);
    const postGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.96, 8);
    const wheelGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.06, 10);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
    this.levelDisposables.push(shelfGeo, postGeo, wheelGeo, wheelMat);

    const botShelf = new THREE.Mesh(shelfGeo, woodMat);
    botShelf.position.y = 0.24;
    const topShelf = new THREE.Mesh(shelfGeo, brassMat);
    topShelf.position.y = 0.92;
    cartGrp.add(botShelf, topShelf);
    [
      [-0.68, -0.4],
      [0.68, -0.4],
      [-0.68, 0.4],
      [0.68, 0.4],
    ].forEach(([px, pz]) => {
      const post = new THREE.Mesh(postGeo, brassMat);
      post.position.set(px, 0.56, pz);
      const wheel = new THREE.Mesh(wheelGeo, wheelMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(px, 0.11, pz);
      cartGrp.add(post, wheel);
    });
    const dish1 = this.foodCache.spawn('steak', 'golden');
    dish1.position.set(-0.38, 0.97, 0);
    dish1.scale.setScalar(0.88);
    const dish2 = this.foodCache.spawn('lobster', 'normal');
    dish2.position.set(0.35, 0.97, 0.04);
    dish2.scale.setScalar(0.85);
    const dish3 = this.foodCache.spawn('croissant', 'normal');
    dish3.position.set(0, 0.29, 0);
    dish3.scale.setScalar(0.85);
    cartGrp.add(dish1, dish2, dish3);
    this.levelGroup.add(cartGrp);

    // Warm Brass Chandeliers + Pooled Outdoor Blizzard Window Glow
    const lamps = [
      { x: 0, z: -1.8, warmColor: 0xffd58f, baseIntensity: 20 },
      { x: 0, z: 2.8, warmColor: 0xffe0a8, baseIntensity: 22 },
      { x: -4.2, z: 2.6, warmColor: 0xffc970, baseIntensity: 18 },
      { x: 4.0, z: 2.8, warmColor: 0xffd58f, baseIntensity: 18 },
      { x: 0, z: 10.6, warmColor: 0x93c5fd, baseIntensity: 24 },
      { x: 11.4, z: 1.5, warmColor: 0xbae6fd, baseIntensity: 22 },
    ];
    const chandelierCount = 4;
    const ringGeo = new THREE.CylinderGeometry(0.16, 0.34, 0.14, 12);
    const shadeGeo = new THREE.CylinderGeometry(0.18, 0.28, 0.24, 12);
    const shadeMat = new THREE.MeshStandardMaterial({
      color: 0xffefc2,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.6,
      roughness: 0.28,
    });
    this.levelDisposables.push(ringGeo, shadeGeo, shadeMat);
    const ringInst = new THREE.InstancedMesh(ringGeo, brassMat, chandelierCount);
    const shadeInst = new THREE.InstancedMesh(shadeGeo, shadeMat, chandelierCount);
    for (let i = 0; i < chandelierCount; i++) {
      const lp = lamps[i];
      _dummy.position.set(lp.x, 3.88, lp.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      ringInst.setMatrixAt(i, _dummy.matrix);
      _dummy.position.set(lp.x, 3.7, lp.z);
      _dummy.updateMatrix();
      shadeInst.setMatrixAt(i, _dummy.matrix);
    }
    ringInst.instanceMatrix.needsUpdate = true;
    shadeInst.instanceMatrix.needsUpdate = true;
    this.levelGroup.add(ringInst, shadeInst);

    this.currentLayout = {
      floor: 1,
      theme: 'hotel',
      quota: 0,
      cells: [],
      cellSet: new Set<string>(),
      colliders: [],
      colliderBuckets: new Map<string, AABB[]>(),
      wallSegments: [],
      pillars: [],
      tables: [],
      grates: [],
      pipes: [],
      lamps,
      doors: [],
      drawers: [],
      loot: [],
      coins: [],
      ladderPos: null,
    };
    this.updateHotelLightPool(0, 0, 1.0);
    if (!this.isSoftwareGl) {
      this.renderer.shadowMap.needsUpdate = true;
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private getLobbyTargetChapter(): ChapterId | null {
    return null;
  }

  private getClassDef(): ClassDefinition {
    return CLASS_DEFS[this.selectedClass];
  }

  private getFlashlightPower(): number {
    if (!this.flashlightOn) return 0;
    if (this.creatorMaxFlashlight) return 148;
    const godBonus = this.creatorGodMode ? 88 : 0;
    return 54 + this.upgrades.scannerLevel * 6 + this.getClassDef().flashlightBonus + godBonus;
  }

  public setUiModalOpen(open: boolean): void {
    this.uiModalOpen = open;
    if (open) {
      this.heldKeys.clear();
      this.isLookDragging = false;
    }
  }

  public setFeaturedBadge(id: BadgeId | null): void {
    if (id !== null && !this.earnedBadges.has(id)) {
      shaftAudio.playError();
      this.showToast('아직 획득하지 않은 배지입니다');
      return;
    }
    this.featuredBadgeId = id;
    try {
      if (id) localStorage.setItem('deepshaft_featured_badge', id);
      else localStorage.removeItem('deepshaft_featured_badge');
    } catch {
      // ignore
    }
    shaftAudio.playUpgrade();
    this.refreshLocalNameTag();
    if (this.mp.isConnected()) {
      this.mp.updateLocalTransform(this.buildLocalTransformPayload(), true);
    }
    if (id) {
      const def = BADGE_DEFS.find((b) => b.id === id);
      if (def) {
        this.showToast(`🏅 대표 배지 설정: [${def.name}] (로비 머리 위 표시)`);
      }
    } else {
      this.showToast('대표 배지 장착을 해제했습니다');
    }
    this.emitHud();
  }

  private getOverheadBadgeDef(): BadgeDefinition | null {
    if (this.featuredBadgeId && this.earnedBadges.has(this.featuredBadgeId)) {
      return BADGE_DEFS.find((b) => b.id === this.featuredBadgeId) ?? null;
    }
    if (this.earnedBadges.size > 0) {
      const firstId = Array.from(this.earnedBadges)[0];
      return BADGE_DEFS.find((b) => b.id === firstId) ?? null;
    }
    return null;
  }

  private saveClassState(): void {
    try {
      localStorage.setItem('deepshaft_class_coins', String(this.classCoins));
      localStorage.setItem('deepshaft_revive_tickets', String(this.reviveTickets));
      localStorage.setItem(
        'deepshaft_unlocked_classes',
        JSON.stringify(Array.from(this.unlockedClasses)),
      );
      localStorage.setItem('deepshaft_selected_class', this.selectedClass);
      localStorage.setItem('deepshaft_creator_evil', this.creatorEvil ? '1' : '0');
    } catch {
      // ignore
    }
  }

  private saveClearedChapters(): void {
    try {
      localStorage.setItem(
        'deepshaft_cleared_chapters',
        JSON.stringify(Array.from(this.clearedChapters).sort((a, b) => a - b)),
      );
    } catch {
      // ignore
    }
  }

  private saveEarnedBadges(): void {
    try {
      localStorage.setItem(
        'deepshaft_earned_badges',
        JSON.stringify(Array.from(this.earnedBadges)),
      );
    } catch {
      // ignore
    }
  }

  private unlockBadge(id: BadgeId, notify = true): boolean {
    if (this.earnedBadges.has(id)) return false;
    this.earnedBadges.add(id);
    if (!this.featuredBadgeId) {
      this.featuredBadgeId = id;
      try {
        localStorage.setItem('deepshaft_featured_badge', id);
      } catch {
        // ignore
      }
    }
    this.saveEarnedBadges();
    this.refreshLocalNameTag();
    if (this.mp?.isConnected()) {
      this.mp.updateLocalTransform(this.buildLocalTransformPayload(), true);
    }
    if (notify) {
      const def = BADGE_DEFS.find((b) => b.id === id);
      if (def) {
        shaftAudio.playUnlock();
        this.showToast(`🏅 배지 획득: [${def.name}] — ${def.condition}`);
      }
    }
    return true;
  }

  private refreshCachedUpgrades(): void {
    this.cachedUpgradesSnapshot = { ...this.upgrades };
  }

  private syncMilestoneBadges(notify = false): void {
    for (const def of BADGE_DEFS) {
      if (def.chapter !== undefined && this.clearedChapters.has(def.chapter)) {
        this.unlockBadge(def.id, false);
      }
    }
    let allEight = true;
    for (let ch = 1; ch <= 8; ch++) {
      if (!this.clearedChapters.has(ch)) {
        allEight = false;
        break;
      }
    }
    if (allEight) {
      this.unlockBadge('grand_conqueror', notify);
    }
    if (this.unlockedClasses.size >= 3 || this.classCoins >= 500) {
      this.unlockBadge('class_collector', notify);
    }
    if (this.bestFloor >= 10) {
      this.unlockBadge('floor_10', notify);
    }
    if (this.bestFloor >= 50) {
      this.unlockBadge('floor_50', notify);
    }
    if (this.bestFloor >= FINAL_FLOOR) {
      this.unlockBadge('floor_80', notify);
    }
    if (this.totalScore >= 1500) {
      this.unlockBadge('rich_bellboy', notify);
    }
    if (this.classCoins >= 2500) {
      this.unlockBadge('coin_tycoon', notify);
    }
    if (
      this.unlockedClasses.has('rookie') &&
      this.unlockedClasses.has('courier') &&
      this.unlockedClasses.has('treasure_hunter') &&
      this.unlockedClasses.has('shadow_stalker') &&
      this.unlockedClasses.has('vip_chairman')
    ) {
      this.unlockBadge('class_master', notify);
    }
    if (
      this.upgrades.capacityLevel >= 5 ||
      this.upgrades.speedLevel >= 5 ||
      this.upgrades.scannerLevel >= 5 ||
      this.upgrades.staminaLevel >= 5
    ) {
      this.unlockBadge('max_upgrade', notify);
    }
    if (this.openedDrawersTotal >= 15) {
      this.unlockBadge('drawer_looter', notify);
    }
    if (this.outCoinsCollected >= 3) {
      this.unlockBadge('speed_driver', notify);
    }
  }

  private refreshLocalNameTag(): void {
    if (!this.player) return;
    if (this.localNameTag) {
      this.player.group.remove(this.localNameTag);
      this.localNameTag.material.map?.dispose();
      this.localNameTag.material.dispose();
      this.localNameTag = null;
    }
    const tag = createRemotePlayerNameTag(
      this.mp?.getPlayerName() ?? '벨보이',
      CLASS_DEFS[this.selectedClass].color,
      this.selectedClass === 'creator',
      this.getOverheadBadgeDef(),
    );
    tag.visible = this.phase === 'lobby' && this.cameraMode === 'tactical';
    this.player.group.add(tag);
    this.localNameTag = tag;
  }

  private markChapterCleared(chapterNum: ChapterId): void {
    this.clearedChapters.add(chapterNum);
    this.saveClearedChapters();
    const chapterBadge = BADGE_DEFS.find((b) => b.chapter === chapterNum);
    if (chapterBadge) {
      this.unlockBadge(chapterBadge.id, false);
    }
    this.syncMilestoneBadges(false);
  }

  private awardClassCoins(
    baseAmount: number,
    sourceX: number,
    sourceY: number,
    sourceZ: number,
  ): number {
    const cls = this.getClassDef();
    const gained = Math.max(
      1,
      Math.round((baseAmount + cls.coinBonus) * cls.coinMult * this.creatorLuckBoost),
    );
    this.classCoins += gained;
    this.saveClassState();
    this.syncMilestoneBadges(false);
    this.spawnBurst(sourceX, sourceY, sourceZ, 0xfacc15, 16);
    this.spawnBurst(sourceX, sourceY + 0.15, sourceZ, 0xc084fc, 8);
    shaftAudio.playClassCoinPickup(gained);
    return gained;
  }

  private getMaxCarry(): number {
    return 5 + this.upgrades.capacityLevel + this.getClassDef().extraCarry;
  }

  private getUpgradeCosts(): Record<UpgradeId, number> {
    const key = `${this.upgrades.capacityLevel},${this.upgrades.speedLevel},${this.upgrades.scannerLevel},${this.upgrades.staminaLevel}`;
    if (key !== this.cachedUpgradeKey) {
      this.cachedUpgradeKey = key;
      this.cachedUpgradeCosts = {
        capacity: 100 + this.upgrades.capacityLevel * 90,
        speed: 85 + this.upgrades.speedLevel * 80,
        scanner: 80 + this.upgrades.scannerLevel * 75,
        stamina: 80 + this.upgrades.staminaLevel * 75,
      };
    }
    return this.cachedUpgradeCosts;
  }

  private createRigForClass(
    classId: PlayerClassId,
    enableLight: boolean,
    creatorEvil = this.creatorEvil,
  ): ScavengerRig {
    if (classId === 'creator') {
      return createCreatorCharacterRig(this.textures, enableLight, creatorEvil);
    }
    if (classId === 'rookie') {
      return createApprenticeBellboyRig(this.textures, enableLight);
    }
    if (classId === 'courier') {
      return createRunnerRig(this.textures, enableLight);
    }
    if (classId === 'treasure_hunter') {
      return createTreasureHunterRig(this.textures, enableLight);
    }
    if (classId === 'shadow_stalker') {
      return createAbyssExplorerRig(this.textures, enableLight);
    }
    return createGrandmasterRig(this.textures, enableLight);
  }

  private createLocalPlayerRig(classId: PlayerClassId): ScavengerRig {
    const rig = this.createRigForClass(classId, true, this.creatorEvil);
    rig.bodyPivot.visible =
      this.cameraMode === 'tactical' && !(this.chapter === 3 && this.cartMounted);
    rig.flashlight.intensity =
      this.phase === 'lobby'
        ? this.flashlightOn
          ? 42
          : 0
        : this.chapter === 3 && this.cartMounted
          ? 0
          : this.getFlashlightPower();
    rig.flashlight.distance = 42;
    rig.flashlight.angle = Math.PI / 3.0;
    rig.flashlight.penumbra = 0.6;
    const visorFill = new THREE.PointLight(0x94a3b8, 0.5, 4.2, 1.8);
    visorFill.position.set(0, 1.45, 0.15);
    rig.group.add(visorFill);
    return rig;
  }

  private createFirstPersonArmsForClass(classId: PlayerClassId): FirstPersonArmsRig {
    const suitHex = new THREE.Color(CLASS_DEFS[classId].color).getHex();
    return createFirstPersonArmsRig(classId, suitHex, this.creatorEvil);
  }

  private rebuildLocalPlayerRig(): void {
    if (this.player) {
      this.scene.remove(this.player.group);
      disposePlayerRig(this.player);
      this.localNameTag = null;
    }
    this.player = this.createLocalPlayerRig(this.selectedClass);
    this.player.group.position.copy(this.playerPos);
    this.player.group.rotation.y = this.playerYaw;
    this.syncCarriedCargoVisuals();
    this.refreshLocalNameTag();
    this.scene.add(this.player.group);

    if (this.firstPersonArms) {
      this.camera.remove(this.firstPersonArms.group);
      disposeFirstPersonArmsRig(this.firstPersonArms);
    }
    this.firstPersonArms = this.createFirstPersonArmsForClass(this.selectedClass);
    this.firstPersonArms.group.visible =
      this.cameraMode === 'visor' &&
      this.phase !== 'title' &&
      this.phase !== 'cutscene' &&
      !(this.chapter === 3 && this.cartMounted);
    this.camera.add(this.firstPersonArms.group);
  }

  private triggerHandAction(
    kind: 'door' | 'drawer' | 'pickup' | 'crucifix_banish',
  ): void {
    this.handActionType = kind;
    this.handActionDuration =
      kind === 'crucifix_banish'
        ? 0.95
        : kind === 'drawer'
          ? 0.52
          : kind === 'door'
            ? 0.48
            : 0.42;
    this.handActionTimer = this.handActionDuration;
  }

  private buildLocalTransformPayload(): LocalTransformPayload {
    const b = this.localTransformBuf;
    b.name = this.mp?.getPlayerName() ?? '벨보이';
    b.classId = this.selectedClass;
    b.chapter = this.chapter;
    b.floor = this.floor;
    b.phase = this.phase;
    b.x = this.playerPos.x;
    b.y = this.playerPos.y;
    b.z = this.playerPos.z;
    b.yaw = this.playerYaw;
    b.speed = Math.hypot(this.playerVel.x, this.playerVel.z);
    b.cartMounted = this.cartMounted;
    b.cartDistanceKm = this.cartDistanceKm;
    b.featuredBadgeId = this.getOverheadBadgeDef()?.id ?? null;
    b.equippedItem = this.equippedItem;
    b.creatorEvil = this.creatorEvil;
    return b;
  }

  public equipInventoryItem(item: 'crucifix' | 'bandage'): void {
    if (this.phase !== 'exploring' && this.phase !== 'lobby') return;
    if (item === 'crucifix' && this.crucifixCount <= 0) {
      shaftAudio.playError();
      this.showToast('보유한 십자가가 없습니다');
      return;
    }
    if (item === 'bandage' && this.bandageCount <= 0) {
      shaftAudio.playError();
      this.showToast('보유한 붕대가 없습니다');
      return;
    }
    const nextItem: EquippedInventoryItem = this.equippedItem === item ? 'none' : item;
    this.equippedItem = nextItem;
    setRigEquippedProp(this.player, nextItem);
    if (this.mp.isConnected()) {
      this.mp.updateLocalTransform(this.buildLocalTransformPayload(), true);
    }
    shaftAudio.playUpgrade();
    if (nextItem === 'crucifix') {
      this.showToast('✝️ 십자가를 손에 들었습니다 (괴물 피격 100% 방어 · [1]로 넣기)');
    } else if (nextItem === 'bandage') {
      this.showToast('🩹 붕대를 손에 들었습니다 ([X] 또는 사용 버튼으로 회복 · [2]로 넣기)');
    } else {
      this.showToast('들고 있던 아이템을 가방에 넣었습니다');
    }
    this.emitHud();
  }

  public useBandage(): void {
    if (this.phase !== 'exploring') {
      shaftAudio.playError();
      this.showToast('탐색 중에만 붕대를 사용할 수 있습니다');
      return;
    }
    if (this.bandageCount <= 0) {
      shaftAudio.playError();
      this.showToast('사용할 붕대가 없습니다');
      return;
    }

    const nearDowned = this.findNearestDownedTeammate(2.85);
    this.bandageCount -= 1;
    if (this.bandageCount <= 0 && this.equippedItem === 'bandage') {
      this.equippedItem = 'none';
      setRigEquippedProp(this.player, 'none');
    }

    if (nearDowned) {
      this.actionHop = 1.0;
      this.triggerHandAction('pickup');
      this.spawnBurst(nearDowned.x, 0.9, nearDowned.z, 0x4ade80, 28);
      shaftAudio.playBandageHeal();
      this.mp.sendRevivePlayer(nearDowned.id);
      this.showToast(`🩹 붕대로 ${nearDowned.name}님을 즉시 부활시켰습니다! (남은 붕대 ${this.bandageCount}개)`);
    } else {
      const cls = this.getClassDef();
      this.stamina = cls.staminaMax;
      this.rooftopWarmth = Math.min(100, this.rooftopWarmth + 55);
      this.sewerToxicity = Math.max(0, this.sewerToxicity - 65);
      this.coreStability = Math.min(100, this.coreStability + 12);
      this.reviveGraceTimer = Math.max(this.reviveGraceTimer, 2.5);
      this.actionHop = 0.75;
      this.triggerHandAction('pickup');
      this.spawnBurst(this.playerPos.x, 1.2, this.playerPos.z, 0x34d399, 26);
      shaftAudio.playBandageHeal();
      this.showToast(`🩹 붕대 치료! 스태미나 100%·체온·해독·보호막 2.5초 적용! (남은 붕대 ${this.bandageCount}개)`);
    }
    this.unlockBadge('field_medic', true);
    if (this.mp.isConnected()) {
      this.mp.updateLocalTransform(this.buildLocalTransformPayload(), true);
    }
    this.emitHud();
  }

  // === Public Actions ===

  public async verifyCreatorPasscode(code: string): Promise<boolean> {
    try {
      const res = await fetch('/api/creator-auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      if (!res.ok) {
        shaftAudio.playError();
        this.showToast('제작자 코드가 일치하지 않습니다');
        return false;
      }
      const data = (await res.json()) as { ok?: boolean; creatorToken?: string };
      if (!data.ok || typeof data.creatorToken !== 'string') {
        shaftAudio.playError();
        return false;
      }
      this.creatorVerified = true;
      this.unlockedClasses.add('creator');
      try {
        sessionStorage.setItem('deepshaft_creator_verified', '1');
      } catch {
        // ignore
      }
      this.mp.setCreatorToken(data.creatorToken);
      this.saveClassState();
      shaftAudio.playUnlock();
      this.emitHud();
      return true;
    } catch {
      shaftAudio.playError();
      return false;
    }
  }

  public unlockOrSelectClass(id: PlayerClassId): void {
    const def = CLASS_DEFS[id];
    if (def.creatorOnly && !this.creatorVerified) {
      shaftAudio.playError();
      this.showToast('제작자 전용 캐릭터입니다');
      this.emitHud();
      return;
    }

    if (this.unlockedClasses.has(id)) {
      this.selectedClass = id;
      this.stamina = def.staminaMax;
      this.rebuildLocalPlayerRig();
      this.saveClassState();
      shaftAudio.playUpgrade();
      this.mp.updateLocalTransform(this.buildLocalTransformPayload(), true);
      this.showToast(`클래스 변경: ${def.name}`);
      this.emitHud();
      return;
    }

    if (this.classCoins < def.cost) {
      shaftAudio.playError();
      this.showToast(`클래스코인이 부족합니다 (${this.classCoins}/${def.cost})`);
      this.emitHud();
      return;
    }

    this.classCoins -= def.cost;
    this.unlockedClasses.add(id);
    this.selectedClass = id;
    this.stamina = def.staminaMax;
    this.rebuildLocalPlayerRig();
    this.saveClassState();
    this.syncMilestoneBadges(false);
    shaftAudio.playUnlock();
    this.mp.updateLocalTransform(this.buildLocalTransformPayload(), true);
    this.showToast(`클래스 해금 및 장착 완료: ${def.name}!`);
    this.emitHud();
  }

  public toggleCreatorCharacter(forceEquip?: boolean): void {
    if (!this.creatorVerified) {
      shaftAudio.playError();
      this.showToast('제작자 인증이 필요합니다');
      return;
    }
    const shouldEquip = forceEquip ?? this.selectedClass !== 'creator';
    if (shouldEquip) {
      this.unlockedClasses.add('creator');
      this.selectedClass = 'creator';
      this.stamina = CLASS_DEFS.creator.staminaMax;
      shaftAudio.playUnlock();
      this.showToast('제작자 3D 캐릭터 장착 완료! (다른 플레이어에게도 보입니다)');
    } else {
      this.selectedClass = 'rookie';
      this.stamina = CLASS_DEFS.rookie.staminaMax;
      shaftAudio.playUpgrade();
      this.showToast('기본 견습생 캐릭터로 복귀했습니다');
    }
    this.rebuildLocalPlayerRig();
    this.saveClassState();
    this.mp.updateLocalTransform(this.buildLocalTransformPayload(), true);
    this.emitHud();
  }

  public toggleCreatorEvil(forceEvil?: boolean): void {
    if (!this.creatorVerified) {
      shaftAudio.playError();
      this.showToast('제작자 인증이 필요합니다');
      return;
    }
    this.creatorEvil = forceEvil ?? !this.creatorEvil;
    if (this.selectedClass !== 'creator') {
      this.unlockedClasses.add('creator');
      this.selectedClass = 'creator';
      this.stamina = CLASS_DEFS.creator.staminaMax;
    }
    this.rebuildLocalPlayerRig();
    this.saveClassState();
    this.mp.updateLocalTransform(this.buildLocalTransformPayload(), true);
    if (this.creatorEvil) {
      shaftAudio.playUnlock();
      this.showToast('제작자 외형 변경: 사악한 형태 (빨간 X · X눈 · 톱니 이빨)');
    } else {
      shaftAudio.playUpgrade();
      this.showToast('제작자 외형 변경: 기본 형태 (초록 X · 하늘 건틀릿)');
    }
    this.emitHud();
  }

  public setVirtualMove(x: number, y: number): void {
    this.virtualMoveX = THREE.MathUtils.clamp(x, -1, 1);
    this.virtualMoveY = THREE.MathUtils.clamp(y, -1, 1);
  }

  public setVirtualSprint(active: boolean): void {
    this.virtualSprint = active;
  }

  public addLookDelta(dx: number, dy: number): void {
    const allowLook =
      this.phase === 'exploring' ||
      this.phase === 'descending' ||
      this.phase === 'lobby' ||
      (this.phase === 'cutscene' && this.cutsceneInteractive);
    if (!allowLook) return;
    const sens = this.cameraSensitivity;
    this.lookYaw -= dx * 0.0040 * sens;
    if (this.cameraMode === 'visor') {
      this.lookPitch = THREE.MathUtils.clamp(
        this.lookPitch - dy * 0.0030 * sens,
        -1.05,
        1.05,
      );
    } else {
      this.thirdPersonPitch = THREE.MathUtils.clamp(
        this.thirdPersonPitch + dy * 0.0029 * sens,
        0.18,
        1.24,
      );
    }
  }

  public setCameraSensitivity(value: number): void {
    const clamped = THREE.MathUtils.clamp(Math.round(value * 10) / 10, 0.4, 2.2);
    if (Math.abs(clamped - this.cameraSensitivity) < 0.001) return;
    this.cameraSensitivity = clamped;
    try {
      localStorage.setItem('deepshaft_cam_sens', String(clamped));
    } catch {
      // ignore
    }
    this.emitHud();
  }

  public adjustCameraSensitivity(delta: number): void {
    this.setCameraSensitivity(this.cameraSensitivity + delta);
    this.showToast(`시점 회전 감도 ${this.cameraSensitivity.toFixed(1)}x`);
  }

  public adjustThirdPersonZoom(delta: number): void {
    if (this.cameraMode !== 'tactical') return;
    this.thirdPersonZoom = THREE.MathUtils.clamp(
      this.thirdPersonZoom + delta,
      0.36,
      1.45,
    );
  }

  public resetThirdPersonCamera(): void {
    this.thirdPersonPitch = 0.68;
    this.thirdPersonZoom = 1.0;
    this.cameraSpringDist = (this.phase === 'descending' ? 9.8 : 13.6) * this.thirdPersonZoom;
    if (this.cameraMode === 'tactical') {
      this.showToast('3인칭 시점을 기본값으로 초기화했습니다');
    }
  }

  public triggerJump(): void {
    if (this.splashActive || this.uiModalOpen) return;
    const allowJump =
      this.phase === 'lobby' ||
      this.phase === 'exploring' ||
      this.phase === 'descending' ||
      (this.phase === 'cutscene' && this.cutsceneInteractive);
    if (!allowJump) return;
    if (this.cabinetMotion || this.hidingCabinetId !== null) return;
    if (this.chapter === 3 && this.cartMounted) return;
    if (!this.playerGrounded || this.jumpCooldown > 0) return;

    const isLunar = this.chapter === 8 && this.phase === 'exploring';
    this.playerVel.y = isLunar ? 6.2 : 7.4;
    this.playerGrounded = false;
    this.jumpCooldown = 0.08;
    shaftAudio.playJump();
  }

  public createMultiplayerRoom(): void {
    this.clearAllRemoteAvatars();
    this.pendingSyncedEvents = [];
    this.mp.createRoom(this.buildLocalTransformPayload());
    this.showToast('4자리 멀티플레이 방을 개설하는 중...');
    this.emitHud();
  }

  public joinMultiplayerRoom(roomId: string): void {
    this.clearAllRemoteAvatars();
    this.pendingSyncedEvents = [];
    this.mp.joinRoom(roomId, this.buildLocalTransformPayload());
    const cleaned = roomId.replace(/\D/g, '').slice(0, 4);
    if (cleaned.length === 4) {
      this.showToast(`방 [${cleaned}]에 접속 중...`);
    }
    this.emitHud();
  }

  public leaveMultiplayerRoom(): void {
    this.mp.disconnect();
    this.clearAllRemoteAvatars();
    this.pendingSyncedEvents = [];
    this.pendingWarpCoords = null;
    this.showToast('멀티플레이 방에서 퇴장했습니다');
    this.emitHud();
  }

  public setMultiplayerName(name: string): void {
    this.mp.setPlayerName(name);
    this.refreshLocalNameTag();
    this.mp.updateLocalTransform(this.buildLocalTransformPayload(), true);
    this.emitHud();
  }

  public sendMultiplayerChat(text: string): void {
    this.mp.sendChat(text);
  }

  private applyPendingWarpCoords(): void {
    const w = this.pendingWarpCoords;
    if (!w) return;
    const sameChapter = this.chapter === w.chapter;
    const sameFloor = this.chapter === 2 || this.floor === w.floor;
    if (!sameChapter || !sameFloor) return;
    this.pendingWarpCoords = null;
    this.playerPos.set(w.x, w.y, w.z);
    this.resolveCollisions(this.playerPos, 0.42);
    this.playerVel.set(0, 0, 0);
    this.playerYaw = w.yaw;
    this.lookYaw = w.yaw;
    this.player.group.position.copy(this.playerPos);
    this.player.group.rotation.y = this.playerYaw;
    if (this.mp.isConnected()) {
      this.mp.updateLocalTransform(this.buildLocalTransformPayload(), true);
    }
  }

  public warpToTeammate(playerId: string): void {
    const target = this.mp.getRemotePlayers().find((p) => p.id === playerId);
    if (!target) {
      this.showToast('대상 플레이어를 찾을 수 없습니다');
      return;
    }
    this.pendingWarpCoords = null;
    if (target.phase === 'lobby') {
      this.enterLobby();
      this.playerPos.set(target.x, target.y, target.z);
      this.resolveCollisions(this.playerPos, 0.42);
      this.player.group.position.copy(this.playerPos);
      this.mp.updateLocalTransform(this.buildLocalTransformPayload(), true);
      this.showToast(`${target.name}님이 있는 로비로 합류했습니다`);
      return;
    }
    const useDirectWarp = !(target.chapter === 3 && target.cartMounted);
    if (useDirectWarp) {
      this.pendingWarpCoords = {
        chapter: target.chapter,
        floor: target.floor,
        x: target.x,
        y: target.y,
        z: target.z,
        yaw: target.yaw,
      };
    }
    if (target.chapter === 1) {
      this.teleportToFloor(Math.max(1, Math.min(HOTEL_FINAL_FLOOR - 1, target.floor)));
    } else if (target.chapter === 2) {
      this.enterMineAtDoor(Math.max(MINE_START_FLOOR, Math.min(FINAL_FLOOR, target.floor)));
      this.applyPendingWarpCoords();
    } else if (target.chapter === 3) {
      this.enterOutHotel(target.cartDistanceKm || 0);
      this.applyPendingWarpCoords();
    } else if (target.chapter === 4) {
      this.enterBlackoutHotel(0);
      this.applyPendingWarpCoords();
    } else if (target.chapter === 5) {
      this.enterAscentChapter(
        Math.max(1, Math.min(ASCENT_START_FLOOR, target.floor)),
        target.floor < ASCENT_START_FLOOR,
      );
    } else if (target.chapter === 6) {
      this.enterRooftop(0);
      this.applyPendingWarpCoords();
    } else if (target.chapter === 7) {
      this.enterSewer(0);
      this.applyPendingWarpCoords();
    } else if (target.chapter === 8) {
      this.enterCore(0);
      this.applyPendingWarpCoords();
    }
    this.showToast(`${target.name}님의 위치 (CH${target.chapter} · ${target.floor}층)로 합류했습니다!`);
  }

  public grantCreatorCoins(amount: number): void {
    this.classCoins = Math.max(0, this.classCoins + Math.floor(amount));
    this.saveClassState();
    this.syncMilestoneBadges(false);
    shaftAudio.playClassCoinPickup(amount);
    this.showToast(`제작자 지원: 클래스코인 +${Math.floor(amount)}개 지급`);
    this.emitHud();
  }

  public toggleCreatorGodMode(): void {
    if (!this.creatorVerified) return;
    this.creatorGodMode = !this.creatorGodMode;
    if (this.creatorGodMode) {
      this.stamina = this.getClassDef().staminaMax;
      this.rooftopWarmth = 100;
    }
    this.player.flashlight.intensity = this.getFlashlightPower();
    shaftAudio.playUpgrade();
    this.showToast(
      this.creatorGodMode
        ? '제작자 무적 모드 ON (사망 면역 · 무한 스태미나 · 초강력 손전등)'
        : '제작자 무적 모드 OFF',
    );
    this.emitHud();
  }

  public toggleCreatorNoclip(): void {
    if (!this.creatorVerified) return;
    this.creatorNoclip = !this.creatorNoclip;
    shaftAudio.playUpgrade();
    this.showToast(
      this.creatorNoclip
        ? '제작자 노클립 ON (벽 · 잠긴 문 · 장애물 통과)'
        : '제작자 노클립 OFF',
    );
    this.emitHud();
  }

  public toggleCreatorMaxFlashlight(): void {
    if (!this.creatorVerified) return;
    this.creatorMaxFlashlight = !this.creatorMaxFlashlight;
    if (this.creatorMaxFlashlight) {
      this.flashlightOn = true;
    }
    this.player.flashlight.intensity = this.getFlashlightPower();
    shaftAudio.playUpgrade();
    this.showToast(
      this.creatorMaxFlashlight
        ? '제작자 초고휘도 무한 손전등 ON!'
        : '제작자 무한 손전등 OFF',
    );
    this.emitHud();
  }

  public setCreatorLuckBoost(level: 1 | 5 | 20 | 100 | 1000 | 10000): void {
    if (!this.creatorVerified) return;
    this.creatorLuckBoost = level;
    shaftAudio.playUpgrade();
    this.showToast(`제작자 행운 배율: ${level.toLocaleString()}x 적용!`);
    this.emitHud();
  }

  public setCreatorSpeedMult(mult: 1 | 2 | 3.5 | 6 | 10 | 15 | 25): void {
    if (!this.creatorVerified) return;
    this.creatorSpeedMult = mult;
    shaftAudio.playUpgrade();
    this.showToast(`제작자 이동 속도: ${mult}x 적용!`);
    this.emitHud();
  }

  public toggleCreatorTimeFreeze(): void {
    if (!this.creatorVerified) return;
    this.creatorTimeFreeze = !this.creatorTimeFreeze;
    shaftAudio.playUpgrade();
    this.showToast(
      this.creatorTimeFreeze
        ? '⏸️ 괴물 시간 정지 ON (플라이러스·비시온·러스트 완전 정지!)'
        : '▶️ 괴물 시간 정지 OFF',
    );
    this.emitHud();
  }

  public toggleCreatorCrucifixAura(): void {
    if (!this.creatorVerified) return;
    this.creatorCrucifixAura = !this.creatorCrucifixAura;
    shaftAudio.playUpgrade();
    this.showToast(
      this.creatorCrucifixAura
        ? '✝️ 무한 성역 십자가 오라 ON (접근하는 괴물 자동 봉인·소모 없음!)'
        : '✝️ 무한 십자가 오라 OFF',
    );
    this.emitHud();
  }

  public toggleCreatorAutoMagnet(): void {
    if (!this.creatorVerified) return;
    this.creatorAutoMagnet = !this.creatorAutoMagnet;
    shaftAudio.playUpgrade();
    this.showToast(
      this.creatorAutoMagnet
        ? '🧲 초광역 자석 회수 ON (반경 12m 아이템·코인·핵심봉 자동 흡수!)'
        : '🧲 자동 자석 회수 OFF',
    );
    this.emitHud();
  }

  public toggleCreatorXray(): void {
    if (!this.creatorVerified) return;
    this.creatorXray = !this.creatorXray;
    if (this.creatorXray) {
      this.scannerRevealTimer = 9999;
      this.scannerCooldown = 0;
    } else {
      this.scannerRevealTimer = 0;
    }
    shaftAudio.playUpgrade();
    this.showToast(
      this.creatorXray
        ? '👁️ 상시 전맵 투시 X-Ray ON (모든 코인·음식·목표 위치 상시 표시!)'
        : '👁️ 상시 투시 OFF',
    );
    this.emitHud();
  }

  public creatorActivateGodSuite(): void {
    if (!this.creatorVerified) return;
    this.creatorGodMode = true;
    this.creatorNoclip = true;
    this.creatorMaxFlashlight = true;
    this.creatorTimeFreeze = true;
    this.creatorCrucifixAura = true;
    this.creatorAutoMagnet = true;
    this.creatorXray = true;
    this.flashlightOn = true;
    this.scannerRevealTimer = 9999;
    this.scannerCooldown = 0;
    this.creatorLuckBoost = 10000;
    this.creatorSpeedMult = 15;
    this.upgrades = {
      capacityLevel: 10,
      speedLevel: 10,
      scannerLevel: 10,
      staminaLevel: 10,
    };
    this.refreshCachedUpgrades();
    (Object.keys(CLASS_DEFS) as PlayerClassId[]).forEach((cid) => {
      this.unlockedClasses.add(cid);
    });
    this.selectedClass = 'creator';
    this.classCoins = Math.max(this.classCoins, 999999);
    this.credits = Math.max(this.credits, 999999);
    this.reviveTickets = Math.max(this.reviveTickets, 999);
    this.crucifixCount = Math.max(this.crucifixCount, 9);
    this.bandageCount = Math.max(this.bandageCount, 9);
    this.hasHiddenKey = true;
    this.stamina = this.getClassDef().staminaMax;
    this.rooftopWarmth = 100;
    this.sewerToxicity = 0;
    this.coreStability = 100;
    for (let ch = 1; ch <= 8; ch++) this.clearedChapters.add(ch);
    this.saveClearedChapters();
    for (const def of BADGE_DEFS) this.earnedBadges.add(def.id);
    if (!this.featuredBadgeId) this.featuredBadgeId = 'grand_conqueror';
    this.saveEarnedBadges();
    this.saveClassState();
    this.rebuildLocalPlayerRig();
    this.player.flashlight.intensity = this.getFlashlightPower();
    if (this.mp.isConnected()) {
      this.mp.updateLocalTransform(this.buildLocalTransformPayload(), true);
    }
    this.spawnBurst(this.playerPos.x, 1.4, this.playerPos.z, 0xfacc15, 42);
    this.spawnBurst(this.playerPos.x, 1.8, this.playerPos.z, 0x38bdf8, 32);
    shaftAudio.playCrucifixBlock();
    this.showToast('⚡ 제작자 초월 신 모드 풀세트 가동! (무적·노클립·시간정지·십자가오라·자석·투시·만렙·10000x)');
    this.emitHud();
  }

  public creatorBanishAllMonsters(): void {
    if (!this.creatorVerified) return;
    let banishedCount = 0;
    const fx = this.playerPos.x + Math.sin(this.lookYaw) * 3.5;
    const fz = this.playerPos.z + Math.cos(this.lookYaw) * 3.5;
    let sealX = fx;
    let sealZ = fz;
    let sealKind: 'flyrus' | 'vission' | 'chaser' = 'chaser';

    if (this.flyrusState !== 'idle' || this.flyrusRig?.group.visible) {
      banishedCount += 1;
      sealKind = 'flyrus';
      if (this.flyrusRig?.group.visible) {
        sealX = this.flyrusRig.group.position.x;
        sealZ = this.flyrusRig.group.position.z;
      }
      this.flyrusState = 'idle';
      this.flyrusCustomStart = null;
      this.flyrusCustomEnd = null;
      if (this.flyrusRig) this.flyrusRig.group.visible = false;
    }
    if (this.vissionState !== 'idle' || this.vissionRig?.group.visible) {
      banishedCount += 1;
      sealKind = 'vission';
      if (this.vissionRig?.group.visible) {
        sealX = this.vissionRig.group.position.x;
        sealZ = this.vissionRig.group.position.z;
      }
      this.vissionState = 'idle';
      this.vissionCustomStart = null;
      this.vissionCustomEnd = null;
      if (this.vissionRig) this.vissionRig.group.visible = false;
    }
    let stunnedChaser = false;
    if (this.mineChaseActive || this.mineChaserRig?.group.visible) {
      banishedCount += 1;
      stunnedChaser = true;
      sealKind = 'chaser';
      if (this.mineChaserRig?.group.visible) {
        sealX = this.mineChaserRig.group.position.x;
        sealZ = this.mineChaserRig.group.position.z;
      }
      this.mineChaseActive = false;
      this.reviveGraceTimer = Math.max(this.reviveGraceTimer, 4.4);
    }

    const sealRig = this.ensureCrucifixSealRig();
    sealRig.group.position.set(sealX, 0, sealZ);
    sealRig.group.visible = true;
    this.crucifixSealState = {
      active: true,
      monster: sealKind,
      timer: 0,
      duration: stunnedChaser ? 3.0 : 1.95,
      x: sealX,
      y: 0,
      z: sealZ,
      previewOnly: !stunnedChaser,
    };
    this.triggerHandAction('crucifix_banish');
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.34);
    this.cutsceneFovOffset = 6;
    this.player.flashlight.intensity = this.getFlashlightPower();
    this.spawnBurst(sealX, 1.5, sealZ, 0x38bdf8, 36);
    this.spawnBurst(sealX, 1.9, sealZ, 0xfef08a, 24);
    shaftAudio.playCrucifixBlock();
    this.showToast(
      banishedCount > 0
        ? stunnedChaser
          ? '✝️ 심판의 빛 발동! 러스트가 3초 동안 그 자리에 속박되었습니다!'
          : `💥 심판의 빛 발동! 전 맵 괴물 ${banishedCount}체를 십자가로 즉결 봉인 처형했습니다!`
        : '💥 심판의 빛 발동! 주변 공간을 정화했습니다!',
    );
    this.emitHud();
  }

  public creatorMaxUpgrades(): void {
    if (!this.creatorVerified) return;
    this.upgrades = {
      capacityLevel: 10,
      speedLevel: 10,
      scannerLevel: 10,
      staminaLevel: 10,
    };
    this.refreshCachedUpgrades();
    this.unlockBadge('max_upgrade', true);
    this.stamina = this.getClassDef().staminaMax;
    this.player.flashlight.intensity = this.getFlashlightPower();
    shaftAudio.playUnlock();
    this.spawnBurst(this.playerPos.x, 1.35, this.playerPos.z, 0xc084fc, 28);
    this.showToast('제작자 초월 강화: 모든 장비 업그레이드 Lv.10 풀강 완료!');
    this.emitHud();
  }

  public creatorVacuumFloor(): void {
    if (!this.creatorVerified) return;
    if (this.phase !== 'exploring' || !this.currentLayout) {
      shaftAudio.playError();
      this.showToast('챕터 탐색 중일 때 아이템을 쓸어담을 수 있습니다');
      return;
    }
    let collectedCoins = 0;
    let collectedValue = 0;
    const luckMult = Math.max(1, this.creatorLuckBoost);

    for (const coin of this.currentLayout.coins) {
      if (!coin.collected) {
        coin.collected = true;
        coin.revealed = true;
        const m = this.coinMeshes.get(coin.id);
        if (m) m.visible = false;
        collectedCoins += coin.value * luckMult;
      }
    }
    for (const dr of this.currentLayout.drawers) {
      if (!dr.opened) {
        dr.opened = true;
        this.activeAnimatingDrawers.add(dr.id);
      }
      if (dr.hasKey && !dr.keyTaken) {
        dr.keyTaken = true;
        this.hasHiddenKey = true;
        const re = this.drawerRigs.get(dr.id);
        if (re) re.rig.keyMesh.visible = false;
      }
      if (dr.containedCoins > 0) {
        collectedCoins += dr.containedCoins * luckMult;
        dr.containedCoins = 0;
        const re = this.drawerRigs.get(dr.id);
        if (re) re.rig.coinMesh.visible = false;
      }
    }
    for (const item of this.currentLayout.loot) {
      if (!item.collected) {
        item.collected = true;
        item.revealed = true;
        item.deposited = true;
        const m = this.lootMeshes.get(item.id);
        if (m) m.visible = false;
        const b = this.pingBeacons.get(item.id);
        if (b) b.visible = false;
        collectedValue += Math.round(item.value * Math.max(1, this.getClassDef().valueMult));
      }
    }
    if (this.chapter === 3) {
      for (const fc of this.outForestCoins) {
        if (!fc.collected) {
          fc.collected = true;
          fc.mesh.visible = false;
          fc.beacon.visible = false;
          this.outCoinsCollected += 1;
          collectedCoins += fc.value * luckMult;
        }
      }
    } else if (this.chapter === 5) {
      this.gearCollected = true;
      if (this.gearRig) this.gearRig.group.visible = false;
      if (this.gearBeacon) this.gearBeacon.visible = false;
      for (const can of this.currentLayout.fuelCans ?? []) {
        if (!can.collected) {
          can.collected = true;
          this.fuelDelivered += can.amount;
          const m = this.fuelMeshes.get(can.id);
          if (m) m.visible = false;
          const b = this.fuelBeacons.get(can.id);
          if (b) b.visible = false;
        }
      }
      this.updateElevatorVisuals();
    } else if (this.chapter === 6) {
      for (const rc of this.rooftopCoins) {
        if (!rc.collected) {
          rc.collected = true;
          rc.mesh.visible = false;
          rc.beacon.visible = false;
          this.rooftopCoinsCollected += 1;
          collectedCoins += rc.value * luckMult;
        }
      }
    } else if (this.chapter === 7) {
      for (const sc of this.sewerCoins) {
        if (!sc.collected) {
          sc.collected = true;
          sc.mesh.visible = false;
          sc.beacon.visible = false;
          this.sewerCoinsCollected += 1;
          collectedCoins += sc.value * luckMult;
        }
      }
    } else if (this.chapter === 8) {
      for (const cc of this.coreCoins) {
        if (!cc.collected) {
          cc.collected = true;
          cc.mesh.visible = false;
          cc.beacon.visible = false;
          this.coreCoinsCollected += 1;
          collectedCoins += cc.value * luckMult;
        }
      }
      for (const rod of this.coreRods) {
        if (!rod.collected) {
          rod.collected = true;
          rod.mesh.visible = false;
          rod.beacon.visible = false;
          this.coreRodsCarried += 1;
        }
      }
    }

    if (collectedCoins > 0) {
      this.classCoins += collectedCoins;
      this.saveClassState();
    }
    if (collectedValue > 0) {
      this.deliveredValue += collectedValue;
      this.credits += collectedValue;
      this.totalScore += collectedValue;
      this.updateElevatorVisuals();
    }
    shaftAudio.playClassCoinPickup(Math.max(10, collectedCoins));
    this.spawnBurst(this.playerPos.x, 1.3, this.playerPos.z, 0xfacc15, 34);
    this.showToast(
      `현재 층 싹쓸이 완료! (+${collectedCoins.toLocaleString()} 코인${collectedValue > 0 ? `, +$${collectedValue.toLocaleString()}` : ''})`,
    );
    this.emitHud();
  }

  public creatorClearChapterNow(): void {
    if (!this.creatorVerified) return;
    if (this.phase !== 'exploring') {
      shaftAudio.playError();
      this.showToast('챕터 탐색 중일 때만 즉시 클리어할 수 있습니다');
      return;
    }
    this.creatorClearEntities();
    if (this.chapter === 1) {
      this.startFloor50CrashCutscene();
    } else if (this.chapter === 2) {
      this.startChapter2EscapeCutscene();
    } else if (this.chapter === 3) {
      this.startChapter3HelicopterEndingCutscene();
    } else if (this.chapter === 4) {
      this.leversPulled = 3;
      this.powerRestored = true;
      this.startChapter4BlackoutEndingCutscene();
    } else if (this.chapter === 5) {
      this.gearCollected = true;
      this.gearInstalled = true;
      this.startChapter5AscentEndingCutscene();
    } else if (this.chapter === 6) {
      this.rooftopGeneratorsActive = this.rooftopGeneratorsTotal;
      this.rooftopWarmth = 100;
      this.startChapter6RooftopEndingCutscene();
    } else if (this.chapter === 7) {
      this.sewerValvesActive = this.sewerValvesTotal;
      this.sewerToxicity = 0;
      this.startChapter7SewerEndingCutscene();
    } else if (this.chapter === 8) {
      this.coreRodsInstalled = this.coreRodsTotal;
      this.coreStability = 100;
      this.startChapter8CoreEndingCutscene();
    }
  }

  public creatorGrantReviveTickets(count: number): void {
    if (!this.creatorVerified) return;
    const add = Math.max(1, Math.floor(count));
    this.reviveTickets += add;
    this.saveClassState();
    shaftAudio.playUnlock();
    this.showToast(`제작자 지원: 부활권 +${add}장 지급 (보유 ${this.reviveTickets}장)`);
    this.emitHud();
  }

  public creatorGiftCoinsToTarget(targetId: string, amount: number): void {
    if (!this.creatorVerified) return;
    const amt = Math.max(1, Math.min(999999, Math.floor(amount)));
    if (targetId === 'SELF') {
      this.grantCreatorCoins(amt);
      return;
    }
    if (targetId === 'ALL') {
      this.classCoins += amt;
      this.saveClassState();
      this.syncMilestoneBadges(false);
      this.mp.sendCreatorGiftByName('전체', amt, 'coins');
      shaftAudio.playClassCoinPickup(amt);
      this.showToast(`방 안 모든 플레이어에게 클래스코인 +${amt.toLocaleString()}개 지급!`);
      this.emitHud();
      return;
    }
    const target = this.mp.getRemotePlayers().find((p) => p.id === targetId);
    if (!target) {
      this.showToast('대상 플레이어가 방에 없습니다');
      return;
    }
    this.mp.sendCreatorCoinGift(targetId, amt);
    shaftAudio.playClassCoinPickup(amt);
    this.showToast(`${target.name}님에게 클래스코인 +${amt.toLocaleString()}개 지급!`);
    this.emitHud();
  }

  public creatorGiftByName(
    rawTargetName: string,
    amount: number,
    giftKind: CreatorGiftKind = 'coins',
  ): void {
    if (!this.creatorVerified) return;
    const targetName = rawTargetName.trim();
    if (!targetName) {
      shaftAudio.playError();
      this.showToast('지급할 플레이어 이름을 입력하세요');
      return;
    }
    const amt = Math.max(1, Math.min(999999, Math.floor(amount)));
    const lower = targetName.toLowerCase();
    const myName = this.mp.getPlayerName().trim().toLowerCase();

    if (lower === '본인' || lower === 'me' || lower === '나' || lower === myName) {
      if (giftKind === 'tickets') {
        this.reviveTickets += amt;
        this.saveClassState();
        shaftAudio.playUnlock();
        this.showToast(`👑 본인에게 부활권 +${amt.toLocaleString()}장을 지급했습니다!`);
      } else if (giftKind === 'mega') {
        const tAdd = Math.max(5, Math.round(amt / 100));
        this.classCoins += amt;
        this.reviveTickets += tAdd;
        this.crucifixCount = Math.min(9, this.crucifixCount + 2);
        this.bandageCount = Math.min(9, this.bandageCount + 3);
        this.saveClassState();
        this.syncMilestoneBadges(false);
        shaftAudio.playUnlock();
        this.showToast(`👑 본인에게 축복 풀패키지 지급 완료!`);
      } else {
        this.grantCreatorCoins(amt);
      }
      this.emitHud();
      return;
    }

    if (lower === '전체' || lower === 'all') {
      if (giftKind === 'tickets') {
        this.reviveTickets += amt;
      } else if (giftKind === 'mega') {
        this.classCoins += amt;
        this.reviveTickets += Math.max(5, Math.round(amt / 100));
        this.crucifixCount = Math.min(9, this.crucifixCount + 2);
        this.bandageCount = Math.min(9, this.bandageCount + 3);
      } else {
        this.classCoins += amt;
      }
      this.saveClassState();
      this.syncMilestoneBadges(false);
    }

    if (!this.mp.isConnected()) {
      shaftAudio.playError();
      this.showToast('멀티플레이 서버에 연결되어 있어야 다른 플레이어에게 지급할 수 있습니다');
      return;
    }
    this.mp.sendCreatorGiftByName(targetName, amt, giftKind);
    this.emitHud();
  }

  public creatorGrantUltimateBundle(): void {
    if (!this.creatorVerified) return;
    this.classCoins += 100000;
    this.credits += 50000;
    this.reviveTickets += 99;
    this.crucifixCount = Math.min(9, this.crucifixCount + 5);
    this.bandageCount = Math.min(9, this.bandageCount + 5);
    this.hasHiddenKey = true;
    this.saveClassState();
    this.syncMilestoneBadges(false);
    this.spawnBurst(this.playerPos.x, 1.35, this.playerPos.z, 0xfacc15, 36);
    shaftAudio.playUnlock();
    this.showToast('💎 궁극 자원 풀충전! (코인 +100,000 · 자금 +$50,000 · 부활권 +99 · 십자가·붕대 +5 · 열쇠)');
    this.emitHud();
  }

  public creatorGrantCredits(amount: number): void {
    if (!this.creatorVerified) return;
    const add = Math.max(1, Math.floor(amount));
    this.credits += add;
    shaftAudio.playClassCoinPickup(10);
    this.showToast(`제작자 지원: 보유 자금 +$${add.toLocaleString()} 지급`);
    this.emitHud();
  }

  public creatorResetClassesForTest(): void {
    if (!this.creatorVerified) return;
    this.unlockedClasses.clear();
    this.unlockedClasses.add('rookie');
    this.unlockedClasses.add('creator');
    this.selectedClass = 'rookie';
    this.stamina = CLASS_DEFS.rookie.staminaMax;
    this.rebuildLocalPlayerRig();
    this.saveClassState();
    this.mp.updateLocalTransform(this.buildLocalTransformPayload(), true);
    shaftAudio.playUpgrade();
    this.showToast('구매 클래스가 견습생으로 초기화되었습니다 (상점에서 다시 구매 가능)');
    this.emitHud();
  }

  public creatorUnlockAllClasses(): void {
    if (!this.creatorVerified) return;
    (Object.keys(CLASS_DEFS) as PlayerClassId[]).forEach((cid) => {
      this.unlockedClasses.add(cid);
    });
    this.saveClassState();
    this.syncMilestoneBadges(false);
    shaftAudio.playUnlock();
    this.showToast('모든 클래스 전체 해금 완료!');
    this.emitHud();
  }

  public creatorCompleteFloorNow(): void {
    if (!this.creatorVerified) return;
    if (this.phase !== 'exploring') {
      shaftAudio.playError();
      this.showToast('챕터 탐색 중일 때만 목표를 완료할 수 있습니다');
      return;
    }
    if (this.currentLayout) {
      for (const { inst } of this.doorRigs.values()) {
        if (inst.locked) {
          inst.locked = false;
          inst.isOpen = true;
          this.activeAnimatingDoors.add(inst.id);
        }
      }
      this.deliveredValue = Math.max(this.deliveredValue, this.currentLayout.quota);
      this.credits += 500;
      this.updateElevatorVisuals();
    }
    if (this.chapter === 4) {
      for (const { inst } of this.breakerRigs.values()) {
        inst.pulled = true;
      }
      this.leversPulled = 3;
      this.powerRestored = true;
    } else if (this.chapter === 5) {
      this.gearCollected = true;
      this.gearInstalled = true;
      if (this.currentLayout) {
        this.fuelDelivered = Math.max(this.fuelDelivered, this.currentLayout.quota);
      }
      this.updateElevatorVisuals();
    } else if (this.chapter === 6) {
      for (const gen of this.rooftopGenerators) {
        gen.active = true;
      }
      this.rooftopGeneratorsActive = this.rooftopGeneratorsTotal;
      this.rooftopWarmth = 100;
    } else if (this.chapter === 7) {
      for (const v of this.sewerValves) {
        v.turned = true;
        v.rig.wheelPivot.rotation.z = Math.PI * 1.5;
        v.rig.statusMat.color.setHex(0x4ade80);
        v.rig.statusMat.emissive.setHex(0x22c55e);
        v.rig.beaconLight.color.setHex(0x22c55e);
      }
      this.sewerValvesActive = this.sewerValvesTotal;
      this.sewerToxicity = 0;
    } else if (this.chapter === 8) {
      for (const rod of this.coreRods) {
        rod.collected = true;
        rod.mesh.visible = false;
        rod.beacon.visible = false;
      }
      this.coreRodsCarried = 0;
      this.coreRodsInstalled = this.coreRodsTotal;
      this.coreStability = 100;
      this.coreSocketMeshes.forEach((m) => {
        (m.material as THREE.MeshStandardMaterial).emissive.setHex(0x38bdf8);
      });
      if (this.coreEscapePodRig) {
        this.coreEscapePodRig.statusMat.color.setHex(0x4ade80);
        this.coreEscapePodRig.statusMat.emissive.setHex(0x22c55e);
      }
    }
    shaftAudio.playUnlock();
    this.spawnBurst(this.playerPos.x, 1.4, this.playerPos.z, 0x4ade80, 24);
    this.showToast('제작자 권한으로 현재 층 목표 달성 & 모든 잠긴 문 해금 완료!');
    this.emitHud();
  }

  private ensureFlyrusRig(): FlyrusRig {
    if (!this.flyrusRig) {
      const rig = createFlyrusRig();
      rig.group.visible = false;
      this.collectGroupDisposables(rig.group);
      this.levelGroup.add(rig.group);
      this.flyrusRig = rig;
    }
    return this.flyrusRig;
  }

  private ensureVissionRig(): VissionRig {
    if (!this.vissionRig) {
      const rig = createVissionRig();
      rig.group.visible = false;
      this.collectGroupDisposables(rig.group);
      this.levelGroup.add(rig.group);
      this.vissionRig = rig;
    }
    return this.vissionRig;
  }

  private ensureMineChaserRig(): MineChaserRig {
    if (!this.mineChaserRig) {
      const chaser = createMineChaserRig();
      chaser.group.visible = false;
      this.collectGroupDisposables(chaser.group);
      this.levelGroup.add(chaser.group);
      this.mineChaserRig = chaser;
    }
    return this.mineChaserRig;
  }

  public creatorSpawnEntity(kind: 'flyrus' | 'chaser' | 'chaser_cutscene' | 'vission'): void {
    if (!this.creatorVerified) return;
    if (this.phase !== 'exploring') {
      this.showToast('탐색 중일 때 괴물을 소환할 수 있습니다');
      return;
    }

    if (kind === 'flyrus') {
      const rig = this.ensureFlyrusRig();
      this.flyrusKilledPlayer = false;
      this.flyrusState = 'warning';
      this.flyrusWarningTimer = 1.485;
      const wps = this.currentLayout?.mineWaypoints;
      if (!wps || wps.length < 4) {
        const fx = Math.sin(this.lookYaw);
        const fz = Math.cos(this.lookYaw);
        this.flyrusCustomStart = new THREE.Vector3(
          this.playerPos.x - fx * 24,
          1.48,
          this.playerPos.z - fz * 24,
        );
        this.flyrusCustomEnd = new THREE.Vector3(
          this.playerPos.x + fx * 24,
          1.48,
          this.playerPos.z + fz * 24,
        );
        this.flyrusCustomProgress = 0;
      } else {
        this.flyrusCustomStart = null;
        this.flyrusCustomEnd = null;
      }
      rig.group.visible = false;
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.08);
      shaftAudio.playLightFlicker();
      this.showToast('제작자 소환: 플라이러스가 접근합니다! 숨거나 피하세요!');
      this.emitHud();
      return;
    }

    if (kind === 'vission') {
      const rig = this.ensureVissionRig();
      this.vissionKilledPlayer = false;
      this.vissionState = 'warning';
      this.vissionWarningTimer = 4.2;
      this.vissionPassIdx = 0;
      this.vissionProgress = 0;
      const wps = this.currentLayout?.mineWaypoints;
      if (!wps || wps.length < 4) {
        const fx = Math.sin(this.lookYaw);
        const fz = Math.cos(this.lookYaw);
        this.vissionCustomStart = new THREE.Vector3(
          this.playerPos.x - fx * 24,
          1.55,
          this.playerPos.z - fz * 24,
        );
        this.vissionCustomEnd = new THREE.Vector3(
          this.playerPos.x + fx * 24,
          1.55,
          this.playerPos.z + fz * 24,
        );
      } else {
        this.vissionCustomStart = null;
        this.vissionCustomEnd = null;
      }
      rig.group.visible = false;
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.09);
      shaftAudio.playVissionWarning();
      this.showToast('제작자 소환: 비시온이 복도를 3회 왕복 질주합니다! 숨으세요!');
      this.emitHud();
      return;
    }

    if (kind === 'chaser_cutscene') {
      this.startMineChase70Cutscene();
      return;
    }

    // Immediate Slow Chaser spawn
    const chaser = this.ensureMineChaserRig();
    const wps = this.currentLayout?.mineWaypoints;
    if (wps && wps.length >= 4) {
      this.mineChaseFreePursuit = false;
      const startIdx = Math.max(0, this.minePlayerWpIdx - 4);
      this.mineChasePathIdx = startIdx;
      const p0 = wps[startIdx];
      chaser.group.position.set(p0.x, 0, p0.z);
    } else {
      this.mineChaseFreePursuit = true;
      const fx = Math.sin(this.lookYaw);
      const fz = Math.cos(this.lookYaw);
      chaser.group.position.set(this.playerPos.x - fx * 15, 0, this.playerPos.z - fz * 15);
    }
    this.mineChaseTriggered = true;
    this.mineChaseActive = true;
    this.mineChaseStepTimer = 0.25;
    chaser.group.visible = true;
    shaftAudio.playChaseStart();
    this.showToast('제작자 소환: 러스트가 뒤에서 쫓아옵니다!');
    this.emitHud();
  }

  public creatorGrantCh2Items(): void {
    if (!this.creatorVerified) return;
    this.crucifixCount = Math.min(9, this.crucifixCount + 3);
    this.bandageCount = Math.min(9, this.bandageCount + 3);
    if (this.equippedItem === 'none') {
      this.equippedItem = 'crucifix';
      setRigEquippedProp(this.player, 'crucifix');
    }
    shaftAudio.playUnlock();
    this.spawnBurst(this.playerPos.x, 1.3, this.playerPos.z, 0xfef08a, 24);
    this.showToast(`✝️ 십자가 +3 & 🩹 붕대 +3 즉시 지급! (십자가 ${this.crucifixCount} · 붕대 ${this.bandageCount})`);
    this.emitHud();
  }

  public creatorUnlockAllBadges(): void {
    if (!this.creatorVerified) return;
    for (let ch = 1; ch <= 8; ch++) {
      this.clearedChapters.add(ch);
    }
    this.saveClearedChapters();
    for (const def of BADGE_DEFS) {
      this.earnedBadges.add(def.id);
    }
    if (!this.featuredBadgeId) {
      this.featuredBadgeId = 'grand_conqueror';
      try {
        localStorage.setItem('deepshaft_featured_badge', 'grand_conqueror');
      } catch {
        // ignore
      }
    }
    this.saveEarnedBadges();
    this.refreshLocalNameTag();
    if (this.mp.isConnected()) {
      this.mp.updateLocalTransform(this.buildLocalTransformPayload(), true);
    }
    shaftAudio.playUnlock();
    this.showToast(`🏅 전체 챕터 1~8 클리어 & 배지 ${BADGE_DEFS.length}종 모두 해금 완료!`);
    this.emitHud();
  }

  public creatorResetBadges(): void {
    if (!this.creatorVerified) return;
    this.earnedBadges.clear();
    this.featuredBadgeId = null;
    this.saveEarnedBadges();
    try {
      localStorage.removeItem('deepshaft_featured_badge');
    } catch {
      // ignore
    }
    this.refreshLocalNameTag();
    if (this.mp.isConnected()) {
      this.mp.updateLocalTransform(this.buildLocalTransformPayload(), true);
    }
    shaftAudio.playUpgrade();
    this.showToast('모든 배지를 초기화했습니다');
    this.emitHud();
  }

  public creatorTestCrucifixSeal(): void {
    if (!this.creatorVerified) return;
    if (this.phase !== 'exploring' && this.phase !== 'lobby') {
      shaftAudio.playError();
      this.showToast('로비 또는 탐색 중에 봉인 모션을 테스트할 수 있습니다');
      return;
    }
    const sx = this.playerPos.x + Math.sin(this.lookYaw) * 3.6;
    const sz = this.playerPos.z + Math.cos(this.lookYaw) * 3.6;
    const sealRig = this.ensureCrucifixSealRig();
    sealRig.group.position.set(sx, 0, sz);
    sealRig.group.visible = true;
    this.crucifixSealState = {
      active: true,
      monster: 'chaser',
      timer: 0,
      duration: 2.15,
      x: sx,
      y: 0,
      z: sz,
      previewOnly: true,
    };
    this.triggerHandAction('crucifix_banish');
    this.cutsceneFovOffset = 6;
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.34);
    this.spawnBurst(sx, 1.4, sz, 0x38bdf8, 34);
    this.spawnBurst(sx, 1.8, sz, 0xfef08a, 24);
    shaftAudio.playCrucifixBlock();
    this.showToast('✝️ 성스러운 십자가 대봉인 모션 발동!');
  }

  public creatorTestJumpscare(kind: 'flyrus' | 'vission' | 'chaser'): void {
    if (!this.creatorVerified) return;
    const prevGod = this.creatorGodMode;
    this.creatorGodMode = false;
    this.reviveGraceTimer = 0;
    const label =
      kind === 'flyrus'
        ? '플라이러스에게 습격당했습니다 (제작자 테스트)'
        : kind === 'vission'
          ? '비시온의 질주에 휘말렸습니다 (제작자 테스트)'
          : '러스트에게 붙잡혔습니다 (제작자 테스트)';
    this.triggerDeathMotion(label, kind, true);
    this.creatorGodMode = prevGod;
  }

  public creatorClearEntities(): void {
    if (!this.creatorVerified) return;
    this.flyrusState = 'idle';
    this.flyrusCustomStart = null;
    this.flyrusCustomEnd = null;
    if (this.flyrusRig) this.flyrusRig.group.visible = false;
    this.vissionState = 'idle';
    this.vissionCustomStart = null;
    this.vissionCustomEnd = null;
    if (this.vissionRig) this.vissionRig.group.visible = false;
    this.mineChaseActive = false;
    if (this.mineChaserRig) this.mineChaserRig.group.visible = false;
    this.crucifixSealState = null;
    if (this.crucifixSealRig) this.crucifixSealRig.group.visible = false;
    this.player.flashlight.intensity = this.getFlashlightPower();
    shaftAudio.playUpgrade();
    this.showToast('소환된 모든 괴물을 제거했습니다');
    this.emitHud();
  }

  public buyReviveTicket(): void {
    if (this.classCoins < REVIVE_TICKET_COST) {
      shaftAudio.playError();
      this.showToast(`클래스코인이 부족합니다 (${this.classCoins}/${REVIVE_TICKET_COST})`);
      return;
    }
    this.classCoins -= REVIVE_TICKET_COST;
    this.reviveTickets += 1;
    this.saveClassState();
    shaftAudio.playUnlock();
    this.showToast(`부활권 1장을 구매했습니다! (보유 ${this.reviveTickets}장)`);
    this.emitHud();
  }

  public reviveFromGameOver(buyIfNeeded = false): void {
    if (this.phase !== 'gameover') return;
    if (this.reviveTickets > 0) {
      this.reviveTickets -= 1;
    } else if (buyIfNeeded && this.classCoins >= REVIVE_TICKET_COST) {
      this.classCoins -= REVIVE_TICKET_COST;
    } else {
      shaftAudio.playError();
      this.showToast(`부활권 또는 ${REVIVE_TICKET_COST} 클래스코인이 필요합니다`);
      return;
    }
    this.saveClassState();
    this.hideJumpscareRig();
    this.unlockBadge('phoenix_revive', true);

    this.phase = 'exploring';
    this.gameOverReason = null;
    this.cutsceneBlackout = 0;
    this.cutsceneInstantBlackout = false;
    this.deathEncroachProgress = 0;
    this.cutsceneCollapseEyeY = 1.56;
    this.cutsceneCollapseRoll = 0;
    this.cutsceneSubtitle = null;
    this.reviveGraceTimer = 3.5;
    this.stamina = this.getClassDef().staminaMax;
    this.player.bodyPivot.visible = this.cameraMode === 'tactical';
    this.player.flashlight.intensity = this.getFlashlightPower();

    if (this.chapter === 6) {
      this.rooftopWarmth = 100;
    } else if (this.chapter === 7) {
      this.sewerToxicity = 0;
    } else if (this.chapter === 8) {
      this.usedReviveInCore = true;
      this.coreStability = Math.max(60, this.coreStability);
      this.coreMinStability = Math.min(this.coreMinStability, this.coreStability);
    } else if (this.chapter === 3) {
      // Step clear of the lethal signpost if player died colliding with it
      if (Math.hypot(this.playerPos.x - 2.3, this.playerPos.z - 4.5) < 1.25) {
        this.playerPos.set(0, 0, 3.6);
        this.resolveCollisions(this.playerPos, 0.42);
      }
    } else if (this.chapter === 2) {
      this.flyrusKilledPlayer = false;
      if (this.flyrusState === 'rushing') {
        this.flyrusState = 'idle';
        if (this.flyrusRig) this.flyrusRig.group.visible = false;
      }
      this.vissionKilledPlayer = false;
      if (this.vissionState !== 'idle') {
        this.vissionState = 'idle';
        if (this.vissionRig) this.vissionRig.group.visible = false;
      }
      if (this.mineChaseTriggered && this.mineChaserRig) {
        this.mineChaseActive = true;
        this.mineChaserRig.group.visible = true;
        const wps = this.currentLayout?.mineWaypoints;
        if (wps && wps.length > 0 && !this.mineChaseFreePursuit) {
          this.mineChasePathIdx = Math.max(0, this.minePlayerWpIdx - 5);
          const p0 = wps[Math.floor(this.mineChasePathIdx)];
          this.mineChaserRig.group.position.set(p0.x, 0, p0.z);
        } else {
          const fx = Math.sin(this.lookYaw);
          const fz = Math.cos(this.lookYaw);
          this.mineChaserRig.group.position.set(
            this.playerPos.x - fx * 18,
            0,
            this.playerPos.z - fz * 18,
          );
        }
      }
    }

    this.player.group.position.copy(this.playerPos);
    this.playerVel.set(0, 0, 0);
    this.heldKeys.clear();
    this.renderer.domElement.focus({ preventScroll: true });
    shaftAudio.playUnlock();
    this.spawnBurst(this.playerPos.x, 1.2, this.playerPos.z, 0x4ade80, 26);
    this.spawnBurst(this.playerPos.x, 1.5, this.playerPos.z, 0xfacc15, 18);
    this.showToast('부활권을 사용하여 현장에서 부활했습니다! (3.5초간 무적)');
    this.emitHud();
  }

  private reviveFromTeammateBandage(fromName: string): void {
    if (this.chapter !== 2) return;
    if (this.phase !== 'gameover' && !(this.phase === 'cutscene' && this.cutsceneMode === 'death')) {
      return;
    }

    this.hideJumpscareRig();
    this.phase = 'exploring';
    this.gameOverReason = null;
    this.cutsceneBlackout = 0;
    this.cutsceneInstantBlackout = false;
    this.deathEncroachProgress = 0;
    this.cutsceneCollapseEyeY = 1.56;
    this.cutsceneCollapseRoll = 0;
    this.cutsceneFovOffset = 0;
    this.cutsceneVignette = 0;
    this.cutsceneImpactFlash = 0;
    this.cutsceneSubtitle = null;
    this.reviveGraceTimer = 4.0;
    this.stamina = this.getClassDef().staminaMax;
    this.player.bodyPivot.visible = this.cameraMode === 'tactical';
    this.player.flashlight.intensity = this.getFlashlightPower();

    this.flyrusKilledPlayer = false;
    if (this.flyrusState === 'rushing') {
      this.flyrusState = 'idle';
      if (this.flyrusRig) this.flyrusRig.group.visible = false;
    }
    this.vissionKilledPlayer = false;
    if (this.vissionState !== 'idle') {
      this.vissionState = 'idle';
      if (this.vissionRig) this.vissionRig.group.visible = false;
    }
    if (this.mineChaseTriggered && this.mineChaserRig) {
      this.mineChaseActive = true;
      this.mineChaserRig.group.visible = true;
      const wps = this.currentLayout?.mineWaypoints;
      if (wps && wps.length > 0 && !this.mineChaseFreePursuit) {
        this.mineChasePathIdx = Math.max(0, this.minePlayerWpIdx - 5);
        const p0 = wps[Math.floor(this.mineChasePathIdx)];
        this.mineChaserRig.group.position.set(p0.x, 0, p0.z);
      }
    }

    this.player.group.position.copy(this.playerPos);
    this.playerVel.set(0, 0, 0);
    this.heldKeys.clear();
    this.renderer.domElement.focus({ preventScroll: true });
    shaftAudio.playUnlock();
    this.spawnBurst(this.playerPos.x, 1.2, this.playerPos.z, 0x4ade80, 28);
    this.spawnBurst(this.playerPos.x, 1.5, this.playerPos.z, 0x86efac, 18);
    this.showToast(`🩹 ${fromName}님이 붕대로 당신을 부활시켰습니다! (4초간 무적)`);
    this.emitHud();
  }

  public setSplashActive(active: boolean): void {
    if (this.splashActive === active) return;
    this.splashActive = active;
    if (!active && this.phase === 'lobby') {
      this.heldKeys.clear();
      this.renderer.domElement.focus({ preventScroll: true });
      this.emitHud();
    }
  }

  public enterLobby(silent = false): void {
    shaftAudio.stopRainLoop();
    shaftAudio.stopBlizzardLoop();
    shaftAudio.stopCartLoop();
    shaftAudio.stopChopperLoop();
    this.releasePointerLock();
    this.hideJumpscareRig();
    this.endingTitle = null;
    this.endingVariantLabel = null;
    this.endingEpilogue = null;
    this.endingRank = null;
    this.phase = 'lobby';
    this.chapter = 1;
    this.floor = 1;
    this.crucifixCount = 0;
    this.bandageCount = 0;
    this.cartMounted = false;
    this.airfieldArrived = false;
    this.outCallerFound = false;
    this.cartSpeed = 0;
    this.cartDistanceKm = 0;
    this.wasInLobbyElevator = false;
    this.hidingCabinetId = null;
    this.cabinetMotion = null;
    this.stamina = this.getClassDef().staminaMax;
    this.floorBannerTimer = 0;
    this.cutsceneSubtitle = null;
    this.cutsceneTitleCard = false;
    this.cutsceneInteractive = false;
    this.cutsceneBlackout = 0;
    this.cutsceneInstantBlackout = false;
    this.cutsceneCollapseEyeY = 1.56;
    this.cutsceneCollapseRoll = 0;
    this.cutsceneFovOffset = 0;
    this.cutsceneVignette = 0.42;
    this.cutsceneImpactFlash = 0;
    this.deathEncroachProgress = 0;
    this.deathSkullProgress = 0;
    this.cutsceneHandMode = 'none';
    this.cutsceneHandProgress = 0;
    this.cutsceneStepCount = 0;
    this.cutsceneWalkSpeed = 0;
    this.gameOverReason = null;
    this.heldKeys.clear();
    this.clickTarget = null;

    this.elevator.group.visible = true;
    this.shaftGroup.visible = false;
    this.levelGroup.visible = true;
    this.player.bodyPivot.visible = this.cameraMode === 'tactical';
    this.refreshLocalNameTag();
    this.elevator.group.rotation.set(0, 0, 0);
    this.elevator.gateMesh.position.y = 3.08;
    this.elevator.beaconLight.color.setHex(0xffbe66);
    this.elevator.cables.forEach((c) => {
      c.visible = true;
      c.position.y = 12.6;
    });

    this.playerPos.set(0, 0, 5.4);
    this.playerVel.set(0, 0, 0);
    this.playerYaw = Math.PI;
    this.lookYaw = Math.PI;
    this.lookPitch = -0.02;
    this.player.group.position.copy(this.playerPos);
    this.player.group.rotation.y = this.playerYaw;
    this.player.flashlight.intensity = this.flashlightOn ? 42 : 0;
    this.setCameraFar(75);
    this.resetStandardLighting();

    this.buildLobby();
    if (!silent) {
      this.splashActive = false;
      this.renderer.domElement.focus({ preventScroll: true });
    }
    this.emitHud();
  }

  public startChapter(chapter: ChapterId): void {
    shaftAudio.stopRainLoop();
    shaftAudio.stopBlizzardLoop();
    shaftAudio.stopCartLoop();
    shaftAudio.stopChopperLoop();
    this.chapter = chapter;
    this.crucifixCount = 0;
    this.bandageCount = 0;
    this.equippedItem = 'none';
    setRigEquippedProp(this.player, 'none');
    this.runDeathCount = 0;
    this.runCrucifixDefenseCount = 0;
    this.endingTitle = null;
    this.endingVariantLabel = null;
    this.endingEpilogue = null;
    this.endingRank = null;
    this.deathEncroachProgress = 0;
    this.deathSkullProgress = 0;
    this.stamina = this.getClassDef().staminaMax;
    this.carryoverValue = 0;
    this.totalScore = 0;
    this.cartMounted = false;
    this.airfieldArrived = false;
    this.outCallerFound = false;
    this.cartSpeed = 0;
    this.cartDistanceKm = 0;
    this.leversPulled = 0;
    this.powerRestored = false;
    this.gearCollected = false;
    this.gearInstalled = false;
    this.fuelDelivered = 0;
    this.fuelCarried = 0;
    this.rooftopGeneratorsActive = 0;
    this.rooftopWarmth = 100;
    this.rooftopMinWarmth = 100;
    this.rooftopWindActive = false;
    this.sewerValvesActive = 0;
    this.sewerToxicity = 0;
    this.sewerMaxToxicity = 0;
    this.coreRodsCarried = 0;
    this.coreRodsInstalled = 0;
    this.coreStability = 100;
    this.coreMinStability = 100;
    this.usedReviveInCore = false;
    this.cutsceneSubtitle = null;
    this.cutsceneTitleCard = false;
    this.cutsceneInteractive = false;
    this.cutsceneBlackout = 0;
    this.cutsceneInstantBlackout = false;
    this.cutsceneCollapseEyeY = 1.56;
    this.cutsceneCollapseRoll = 0;
    this.gameOverReason = null;
    if (this.localNameTag) this.localNameTag.visible = false;

    if (chapter === 2) {
      this.enterMineAtDoor(MINE_START_FLOOR);
      return;
    }
    if (chapter === 3) {
      this.enterOutHotel(0);
      return;
    }
    if (chapter === 4) {
      this.enterBlackoutHotel(0);
      return;
    }
    if (chapter === 5) {
      this.enterAscentChapter(ASCENT_START_FLOOR, false);
      return;
    }
    if (chapter === 6) {
      this.enterRooftop(0);
      return;
    }
    if (chapter === 7) {
      this.enterSewer(0);
      return;
    }
    if (chapter === 8) {
      this.enterCore(0);
      return;
    }

    this.floor = 1;
    this.credits = 0;
    this.upgrades = {
      capacityLevel: 0,
      speedLevel: 0,
      scannerLevel: 0,
      staminaLevel: 0,
    };
    this.refreshCachedUpgrades();
    this.elevator.group.visible = true;
    this.elevator.group.rotation.set(0, 0, 0);
    this.elevator.beaconLight.color.setHex(0xffbe66);
    this.elevator.cables.forEach((c) => {
      c.visible = true;
      c.position.y = 12.6;
    });
    this.player.bodyPivot.visible = this.cameraMode === 'tactical';
    this.player.flashlight.intensity = this.getFlashlightPower();
    this.renderer.domElement.focus({ preventScroll: true });
    this.beginFloorDescent(1);
  }

  public enterAscentChapter(startFloor = ASCENT_START_FLOOR, forceGearInstalled = false): void {
    shaftAudio.stopRainLoop();
    shaftAudio.stopBlizzardLoop();
    shaftAudio.stopCartLoop();
    shaftAudio.stopChopperLoop();
    this.releasePointerLock();
    this.heldKeys.clear();
    this.isLookDragging = false;
    this.clickTarget = null;
    this.chapter = 5;
    this.runDeathCount = 0;
    this.runCrucifixDefenseCount = 0;
    this.endingTitle = null;
    const clampedFloor = Math.max(1, Math.min(ASCENT_START_FLOOR, Math.floor(startFloor)));
    this.floor = clampedFloor;
    this.credits = 0;
    this.carriedItems = [];
    this.carryoverValue = 0;
    this.hasHiddenKey = false;
    this.cartMounted = false;
    this.airfieldArrived = false;
    this.gameOverReason = null;
    this.cutsceneSubtitle = null;
    this.cutsceneTitleCard = false;
    this.cutsceneInteractive = false;
    this.cutsceneBlackout = 0;
    this.cutsceneInstantBlackout = false;
    this.cutsceneCollapseEyeY = 1.56;
    this.cutsceneCollapseRoll = 0;
    if (this.localNameTag) this.localNameTag.visible = false;
    this.stamina = this.getClassDef().staminaMax;
    this.upgrades = {
      capacityLevel: 2,
      speedLevel: 2,
      scannerLevel: 2,
      staminaLevel: 2,
    };
    this.refreshCachedUpgrades();
    this.gearCollected = forceGearInstalled || clampedFloor < ASCENT_START_FLOOR;
    this.gearInstalled = forceGearInstalled || clampedFloor < ASCENT_START_FLOOR;
    this.fuelDelivered = 0;
    this.fuelCarried = 0;

    this.elevator.group.visible = true;
    this.elevator.group.rotation.set(0, 0, 0);
    this.elevator.beaconLight.color.setHex(0x34d399);
    this.elevator.cables.forEach((c) => {
      c.visible = true;
      c.position.y = 12.6;
    });
    this.player.bodyPivot.visible = this.cameraMode === 'tactical';
    this.player.flashlight.intensity = this.getFlashlightPower();
    this.renderer.domElement.focus({ preventScroll: true });
    this.beginAscentFloorStep(clampedFloor);
  }

  private buildAscentLevel(floorNum: number): void {
    this.clearCurrentLevel();
    const layout = generateAscentFloorLayout(
      floorNum,
      this.getActiveMultiplayerSeed(5, floorNum),
    );
    this.chapter = 5;
    this.currentLayout = layout;
    this.fuelDelivered = 0;
    this.fuelCarried = 0;
    this.hasHiddenKey = false;
    this.carriedItems = [];
    this.syncCarriedCargoVisuals();

    this.resetStandardLighting();
    this.scene.background = new THREE.Color(0x040706);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(0x040706);
      this.scene.fog.density = 0.046;
    }

    this.setCameraFar(36);
    this.exploredCellKeys.add('0,0');
    this.exploredCellKeys.add('0,1');
    this.renderGridLayout(layout, false, true);
    this.updateInteriorVisibilityCulling(true);

    const beaconGeo = new THREE.OctahedronGeometry(0.18, 0);
    const fuelBeaconMat = new THREE.MeshBasicMaterial({
      color: 0x4ade80,
      transparent: true,
      opacity: 0.9,
      depthTest: false,
    });
    const gearBeaconMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.95,
      depthTest: false,
    });
    this.levelDisposables.push(beaconGeo, fuelBeaconMat, gearBeaconMat);

    // Spawn 50L Fuel Canisters + emerald scanner beacons
    (layout.fuelCans ?? []).forEach((can) => {
      this.fuelById.set(can.id, can);
      const rig = createFuelCanisterRig();
      rig.position.set(can.x, can.y, can.z);
      rig.rotation.y = (can.id * 1.45) % (Math.PI * 2);
      rig.userData.baseY = can.y;
      rig.visible = can.revealed && !can.collected;
      this.collectGroupDisposables(rig);
      this.levelGroup.add(rig);
      this.fuelMeshes.set(can.id, rig);

      const ping = new THREE.Mesh(beaconGeo, fuelBeaconMat);
      ping.position.set(can.x, can.y + 1.35, can.z);
      ping.renderOrder = 10;
      ping.visible = false;
      this.levelGroup.add(ping);
      this.fuelBeacons.set(can.id, ping);
    });

    // Spawn Hidden Elevator Gear on Floor 25 inside the locked hidden room
    if (layout.gearPos && !this.gearCollected) {
      const gear = createElevatorGearRig();
      gear.group.position.set(layout.gearPos.x, 0, layout.gearPos.z);
      this.collectGroupDisposables(gear.group);
      this.levelGroup.add(gear.group);
      this.gearRig = gear;

      const gPing = new THREE.Mesh(beaconGeo, gearBeaconMat);
      gPing.position.set(layout.gearPos.x, 1.55, layout.gearPos.z);
      gPing.scale.setScalar(1.3);
      gPing.renderOrder = 11;
      gPing.visible = false;
      this.levelGroup.add(gPing);
      this.gearBeacon = gPing;
    }

    this.updateAscentElevatorVisuals();
    this.updateHotelLightPool(0, 0, 2.5);
    this.flushPendingWorldEvents();
  }

  private beginAscentFloorStep(nextFloor: number): void {
    this.floor = Math.max(1, Math.min(ASCENT_START_FLOOR, nextFloor));
    this.chapter = 5;
    this.phase = 'descending';
    this.descentTimer = 0.65;
    this.floorBannerTimer = 2.6;
    this.playerPos.set(0, 0, 0.35);
    this.playerVel.set(0, 0, 0);
    this.playerYaw = 0;
    this.lookYaw = 0;
    this.lookPitch = -0.06;
    this.clickTarget = null;
    this.player.group.position.copy(this.playerPos);
    this.player.group.rotation.y = 0;

    this.buildAscentLevel(this.floor);
    this.levelGroup.visible = false;
    this.shaftGroup.visible = true;
    this.shaftMat.map = this.textures.wallPanelMap;
    this.shaftMat.color.setHex(0x1f362d);
    this.shaftMat.needsUpdate = true;
    this.elevator.gateMesh.position.y = 1.15;

    shaftAudio.playDescentStart();
    this.showToast(`THE ASCENT — FLOOR ${this.floor} 상승 중...`);
    this.emitHud();
  }

  public enterOutHotel(startMode = 0): void {
    shaftAudio.stopRainLoop();
    shaftAudio.stopBlizzardLoop();
    shaftAudio.stopCartLoop();
    shaftAudio.stopChopperLoop();
    this.releasePointerLock();
    this.heldKeys.clear();
    this.isLookDragging = false;
    this.clickTarget = null;
    this.chapter = 3;
    this.runDeathCount = 0;
    this.runCrucifixDefenseCount = 0;
    this.endingTitle = null;
    this.floor = 1;
    this.credits = 0;
    this.carriedItems = [];
    this.carryoverValue = 0;
    this.hasHiddenKey = false;
    this.gameOverReason = null;
    this.cutsceneSubtitle = null;
    this.cutsceneTitleCard = false;
    this.cutsceneInteractive = false;
    this.cutsceneBlackout = 0;
    this.cutsceneInstantBlackout = false;
    this.cutsceneCollapseEyeY = 1.56;
    this.cutsceneCollapseRoll = 0;
    this.stamina = this.getClassDef().staminaMax;
    if (this.localNameTag) this.localNameTag.visible = false;

    this.cartDistanceKm = 0;
    this.cartSpeed = 0;
    this.cartMounted = false;
    this.airfieldArrived = false;
    this.outCallerFound = false;
    this.outHotelElapsed = 0;

    this.elevator.group.visible = false;
    this.shaftGroup.visible = false;
    this.levelGroup.visible = true;
    this.phase = 'exploring';
    this.floorBannerTimer = 3.2;

    this.buildOutHotelWorld();

    if (startMode >= 90) {
      // Creator quick-jump right next to the Helicopter Caller in the forest clearing
      this.playerPos.set(this.outCallerPos.x, 0, this.outCallerPos.z + 3.2);
      this.playerYaw = Math.PI;
      this.lookYaw = Math.PI;
      this.lookPitch = -0.04;
      this.showToast('헬리콥터 호출기 앞 도착 — [E]를 눌러 구조 헬기를 호출하세요!');
    } else {
      this.playerPos.set(0, 0, 7.5);
      this.playerYaw = Math.PI;
      this.lookYaw = Math.PI;
      this.lookPitch = -0.04;
      this.showToast('THE OUT HOTEL — 어두운 숲을 헤쳐나가 헬리콥터 호출기를 찾으세요! ([Q] 스캐너)');
    }

    this.playerVel.set(0, 0, 0);
    this.player.bodyPivot.visible = this.cameraMode === 'tactical';
    this.player.flashlight.intensity = this.getFlashlightPower();
    this.player.group.position.copy(this.playerPos);
    this.player.group.rotation.y = this.playerYaw;
    this.markVisitedAroundPlayer();
    this.updateHotelLightPool(0, this.playerPos.x, this.playerPos.z);
    shaftAudio.startRainLoop();
    this.renderer.domElement.focus({ preventScroll: true });
    this.emitHud();
  }

  private buildOutHotelWorld(): void {
    this.clearCurrentLevel();
    this.setCameraFar(90);
    this.resetStandardLighting();
    this.hemiLight.intensity = 0.14;
    this.keyLight.intensity = 0.09;
    this.carriedItems = [];
    this.syncCarriedCargoVisuals();

    this.scene.background = new THREE.Color(0x030710);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(0x030710);
      this.scene.fog.density = 0.042;
    }

    // 1. Forest Floor & Winding Dirt Trails
    const floorGeo = new THREE.BoxGeometry(92, 0.25, 102);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x0b1610,
      roughness: 0.95,
      metalness: 0.04,
    });
    const trailMat = new THREE.MeshStandardMaterial({
      map: this.textures.mineFloorMap,
      color: 0x33271c,
      roughness: 0.92,
      metalness: 0.05,
    });
    this.levelDisposables.push(floorGeo, floorMat, trailMat);

    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.position.set(0, -0.125, -31);
    floorMesh.receiveShadow = true;
    this.levelGroup.add(floorMesh);

    // Choose 1 of 3 deep-forest clearings for the Helicopter Caller each run
    const callerSpots: Array<{ x: number; z: number }> = [
      { x: -23, z: -44 },
      { x: 2, z: -60 },
      { x: 23, z: -43 },
    ];
    const pickedSpot = callerSpots[Math.floor(Math.random() * callerSpots.length)];
    this.outCallerPos.set(pickedSpot.x, 0, pickedSpot.z);

    // Trail Spine Segments connecting Trailhead (0, 8) -> Crossroad (0, -20) -> 3 Forest Clearings
    const trailSegments: Array<{ ax: number; az: number; bx: number; bz: number; width: number }> = [
      { ax: 0, az: 9, bx: 0, bz: -20, width: 3.4 },
      { ax: 0, az: -20, bx: -14, bz: -31, width: 2.9 },
      { ax: -14, az: -31, bx: -23, bz: -44, width: 2.9 },
      { ax: 0, az: -20, bx: 2, bz: -60, width: 2.9 },
      { ax: 0, az: -20, bx: 14, bz: -31, width: 2.9 },
      { ax: 14, az: -31, bx: 23, bz: -43, width: 2.9 },
    ];
    trailSegments.forEach((seg) => {
      const dx = seg.bx - seg.ax;
      const dz = seg.bz - seg.az;
      const len = Math.hypot(dx, dz) + 1.5;
      const tGeo = new THREE.BoxGeometry(seg.width, 0.04, len);
      this.levelDisposables.push(tGeo);
      const tMesh = new THREE.Mesh(tGeo, trailMat);
      tMesh.position.set((seg.ax + seg.bx) * 0.5, 0.01, (seg.az + seg.bz) * 0.5);
      tMesh.rotation.y = Math.atan2(dx, dz);
      tMesh.receiveShadow = true;
      this.levelGroup.add(tMesh);
    });

    // Clearing gravel circles around the 3 clearings + Crossroad
    const clearingGeo = new THREE.CylinderGeometry(8.2, 8.2, 0.045, 22);
    this.levelDisposables.push(clearingGeo);
    [
      { x: 0, z: -20, sc: 0.72 },
      ...callerSpots.map((s) => ({ x: s.x, z: s.z, sc: 1.0 })),
    ].forEach((cl) => {
      const pad = new THREE.Mesh(clearingGeo, trailMat);
      pad.position.set(cl.x, 0.012, cl.z);
      pad.scale.set(cl.sc, 1, cl.sc);
      pad.receiveShadow = true;
      this.levelGroup.add(pad);
    });

    // Distant Night Moon & Starfield above the dark forest canopy
    const moonGeo = new THREE.SphereGeometry(2.8, 14, 12);
    const moonMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
    this.levelDisposables.push(moonGeo, moonMat);
    const moon = new THREE.Mesh(moonGeo, moonMat);
    moon.position.set(18, 36, -86);
    this.levelGroup.add(moon);

    // 2. Locked Back Gate behind Trailhead (z = 11.5)
    const colliders: AABB[] = [
      { minX: -37.5, maxX: 37.5, minZ: 10.6, maxZ: 12.2 },
      { minX: -37.5, maxX: 37.5, minZ: -74.5, maxZ: -72.5 },
      { minX: -37.5, maxX: -36.0, minZ: -74.0, maxZ: 12.0 },
      { minX: 36.0, maxX: 37.5, minZ: -74.0, maxZ: 12.0 },
    ];

    // Trailhead wooden signpost
    const postMat = new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.85 });
    const postGeo = new THREE.BoxGeometry(0.18, 2.1, 0.18);
    const signGeo = new THREE.PlaneGeometry(1.75, 0.65);
    const signTex = this.makeMarqueeTexture(
      'THE OUT HOTEL',
      'FOREST TRAIL',
      'FIND CALLER',
      '#14100d',
      '#38bdf8',
      '#e0f2fe',
    );
    const signMat = new THREE.MeshBasicMaterial({ map: signTex });
    this.levelDisposables.push(postMat, postGeo, signGeo, signMat);
    const signPost = new THREE.Mesh(postGeo, postMat);
    signPost.position.set(2.3, 1.05, 4.5);
    const signBoard = new THREE.Mesh(signGeo, signMat);
    signBoard.position.set(2.3, 1.8, 4.62);
    this.levelGroup.add(signPost, signBoard);
    colliders.push({ minX: 2.0, maxX: 2.6, minZ: 4.2, maxZ: 4.8 });

    // 3. Instanced Dense Dark Pine Forest + Mossy Boulders + Fallen Logs
    const distToSeg = (px: number, pz: number, ax: number, az: number, bx: number, bz: number) => {
      const vx = bx - ax;
      const vz = bz - az;
      const l2 = vx * vx + vz * vz || 1;
      const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / l2));
      return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
    };
    const isNearTrailOrClearing = (x: number, z: number, extraMargin = 0) => {
      if (Math.hypot(x, z - 7.5) < 4.5 + extraMargin) return true;
      if (Math.hypot(x, z - (-20)) < 6.4 + extraMargin) return true;
      for (const s of callerSpots) {
        if (Math.hypot(x - s.x, z - s.z) < 9.4 + extraMargin) return true;
      }
      for (const seg of trailSegments) {
        if (distToSeg(x, z, seg.ax, seg.az, seg.bx, seg.bz) < 2.6 + extraMargin) return true;
      }
      return false;
    };

    const treePositions: Array<{ x: number; z: number; sc: number }> = [];
    let seed = 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let gx = -34; gx <= 34; gx += 4.2) {
      for (let gz = -70; gz <= 9; gz += 4.2) {
        const tx = gx + (rand() - 0.5) * 2.4;
        const tz = gz + (rand() - 0.5) * 2.4;
        if (isNearTrailOrClearing(tx, tz)) continue;
        // Thin some outer groves slightly so players can weave off-trail through woods too
        if (rand() < 0.24) continue;
        treePositions.push({ x: tx, z: tz, sc: 0.92 + rand() * 0.45 });
      }
    }

    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.36, 2.8, 7);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x261810, roughness: 0.92 });
    const coneLowGeo = new THREE.ConeGeometry(1.65, 3.6, 7);
    const coneTopGeo = new THREE.ConeGeometry(1.22, 3.0, 7);
    const pineMat = new THREE.MeshStandardMaterial({ color: 0x0d261a, roughness: 0.88 });
    this.levelDisposables.push(trunkGeo, trunkMat, coneLowGeo, coneTopGeo, pineMat);

    if (treePositions.length > 0) {
      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
      const lowInst = new THREE.InstancedMesh(coneLowGeo, pineMat, treePositions.length);
      const topInst = new THREE.InstancedMesh(coneTopGeo, pineMat, treePositions.length);

      treePositions.forEach((tr, i) => {
        _dummy.position.set(tr.x, 1.4 * tr.sc, tr.z);
        _dummy.rotation.set(0, rand() * Math.PI * 2, 0);
        _dummy.scale.setScalar(tr.sc);
        _dummy.updateMatrix();
        trunkInst.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(tr.x, 3.6 * tr.sc, tr.z);
        _dummy.updateMatrix();
        lowInst.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(tr.x, 5.2 * tr.sc, tr.z);
        _dummy.updateMatrix();
        topInst.setMatrixAt(i, _dummy.matrix);

        colliders.push({
          minX: tr.x - 0.48,
          maxX: tr.x + 0.48,
          minZ: tr.z - 0.48,
          maxZ: tr.z + 0.48,
        });
      });
      trunkInst.instanceMatrix.needsUpdate = true;
      lowInst.instanceMatrix.needsUpdate = true;
      topInst.instanceMatrix.needsUpdate = true;
      trunkInst.computeBoundingSphere();
      lowInst.computeBoundingSphere();
      topInst.computeBoundingSphere();
      this.levelGroup.add(trunkInst, lowInst, topInst);
    }

    // Scattered Mossy Boulders & Fallen Logs across off-trail groves
    const boulderGeo = new THREE.DodecahedronGeometry(0.95, 0);
    const boulderMat = new THREE.MeshStandardMaterial({ color: 0x36413b, roughness: 0.92, metalness: 0.08 });
    const logGeo = new THREE.CylinderGeometry(0.28, 0.34, 3.2, 8);
    this.levelDisposables.push(boulderGeo, boulderMat, logGeo);

    const boulderPositions: Array<{ x: number; z: number; sc: number; rot: number }> = [];
    for (let i = 0; i < 32; i++) {
      const bx = (rand() - 0.5) * 62;
      const bz = -68 + rand() * 72;
      if (isNearTrailOrClearing(bx, bz, -0.4)) continue;
      boulderPositions.push({ x: bx, z: bz, sc: 0.75 + rand() * 0.55, rot: rand() * Math.PI });
    }
    if (boulderPositions.length > 0) {
      const bInst = new THREE.InstancedMesh(boulderGeo, boulderMat, boulderPositions.length);
      boulderPositions.forEach((b, i) => {
        _dummy.position.set(b.x, 0.45 * b.sc, b.z);
        _dummy.rotation.set(b.rot * 0.3, b.rot, 0);
        _dummy.scale.set(b.sc, b.sc * 0.75, b.sc);
        _dummy.updateMatrix();
        bInst.setMatrixAt(i, _dummy.matrix);
        colliders.push({
          minX: b.x - 0.72 * b.sc,
          maxX: b.x + 0.72 * b.sc,
          minZ: b.z - 0.72 * b.sc,
          maxZ: b.z + 0.72 * b.sc,
        });
      });
      bInst.instanceMatrix.needsUpdate = true;
      bInst.computeBoundingSphere();
      this.levelGroup.add(bInst);
    }

    // 4. Dim Trail Lanterns along forest forks (pooled lights)
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.72, roughness: 0.4 });
    const lanternGlobeMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.75,
    });
    const lPoleGeo = new THREE.CylinderGeometry(0.06, 0.09, 2.7, 8);
    const lGlobeGeo = new THREE.SphereGeometry(0.18, 8, 8);
    this.levelDisposables.push(ironMat, lanternGlobeMat, lPoleGeo, lGlobeGeo);

    const lampCoords: Array<{ x: number; z: number; color: number; intensity: number }> = [
      { x: -2.2, z: 4.5, color: 0xfbbf24, intensity: 11 },
      { x: 2.1, z: -7.5, color: 0xf59e0b, intensity: 10 },
      { x: -2.4, z: -19.5, color: 0xfbbf24, intensity: 12 },
      { x: -12.5, z: -30.5, color: 0x7dd3fc, intensity: 9 },
      { x: 12.5, z: -30.5, color: 0x7dd3fc, intensity: 9 },
      { x: 1.8, z: -42.0, color: 0xf59e0b, intensity: 9 },
      { x: this.outCallerPos.x + 2.2, z: this.outCallerPos.z + 2.4, color: 0x22d3ee, intensity: 12 },
    ];
    const lamps: GeneratedFloor['lamps'] = [];
    lampCoords.forEach((lp) => {
      const pole = new THREE.Mesh(lPoleGeo, ironMat);
      pole.position.set(lp.x, 1.35, lp.z);
      const globe = new THREE.Mesh(lGlobeGeo, lanternGlobeMat);
      globe.position.set(lp.x, 2.78, lp.z);
      this.levelGroup.add(pole, globe);
      colliders.push({ minX: lp.x - 0.2, maxX: lp.x + 0.2, minZ: lp.z - 0.2, maxZ: lp.z + 0.2 });
      lamps.push({
        x: lp.x,
        z: lp.z,
        warmColor: lp.color,
        baseIntensity: lp.intensity,
      });
    });

    // 5. Helicopter Caller Rig + Clearing Landing Flares + Scanner Beacon
    const callerRig = createHelicopterCallerRig();
    callerRig.group.position.copy(this.outCallerPos);
    this.collectGroupDisposables(callerRig.group);
    this.levelGroup.add(callerRig.group);
    this.outCallerRig = callerRig;
    colliders.push({
      minX: this.outCallerPos.x - 0.65,
      maxX: this.outCallerPos.x + 0.65,
      minZ: this.outCallerPos.z - 0.5,
      maxZ: this.outCallerPos.z + 0.5,
    });

    const flareGeo = new THREE.CylinderGeometry(0.08, 0.1, 0.28, 8);
    const flareBodyMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.6 });
    const tipGeo = new THREE.SphereGeometry(0.11, 8, 8);
    this.outFlareLitMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    this.outFlareDimMat = new THREE.MeshBasicMaterial({ color: 0x7f1d1d });
    this.outFlareGreenMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
    this.levelDisposables.push(
      flareGeo,
      flareBodyMat,
      tipGeo,
      this.outFlareLitMat,
      this.outFlareDimMat,
      this.outFlareGreenMat,
    );
    this.outFlareBeacons = [];
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const fx = this.outCallerPos.x + Math.cos(ang) * 6.4;
      const fz = this.outCallerPos.z + Math.sin(ang) * 6.4;
      const body = new THREE.Mesh(flareGeo, flareBodyMat);
      body.position.set(fx, 0.14, fz);
      const tip = new THREE.Mesh(tipGeo, this.outFlareDimMat);
      tip.position.set(fx, 0.34, fz);
      this.levelGroup.add(body, tip);
      this.outFlareBeacons.push(tip);
    }

    const callerBeaconGeo = new THREE.OctahedronGeometry(0.28, 0);
    const callerBeaconMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.92,
      depthTest: false,
    });
    this.levelDisposables.push(callerBeaconGeo, callerBeaconMat);
    const callerBeacon = new THREE.Mesh(callerBeaconGeo, callerBeaconMat);
    callerBeacon.position.set(this.outCallerPos.x, 3.2, this.outCallerPos.z);
    callerBeacon.renderOrder = 12;
    callerBeacon.visible = false;
    this.levelGroup.add(callerBeacon);
    this.outCallerBeacon = callerBeacon;

    // 6. 8 Collectible Class Coins hidden along trails and forest clearings
    const coinLocations: Array<{ x: number; z: number; val: number }> = [
      { x: -3.2, z: -6.0, val: 2 },
      { x: 2.8, z: -18.5, val: 2 },
      { x: -11.0, z: -27.5, val: 3 },
      { x: 11.5, z: -28.0, val: 3 },
      { x: -25.5, z: -41.5, val: 3 },
      { x: 25.5, z: -41.0, val: 3 },
      { x: 4.5, z: -57.5, val: 3 },
      { x: -1.5, z: -44.0, val: 2 },
    ];
    const coinBeaconGeo = new THREE.OctahedronGeometry(0.18, 0);
    const coinBeaconMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.9,
      depthTest: false,
    });
    this.levelDisposables.push(coinBeaconGeo, coinBeaconMat);
    this.outForestCoins = [];
    this.outCoinsCollected = 0;
    this.outCoinsTotal = coinLocations.length;
    coinLocations.forEach((cl, idx) => {
      const cMesh = this.hotelCache.spawnClassCoin(cl.val);
      cMesh.position.set(cl.x, 0.78, cl.z);
      this.levelGroup.add(cMesh);

      const bMesh = new THREE.Mesh(coinBeaconGeo, coinBeaconMat);
      bMesh.position.set(cl.x, 2.05, cl.z);
      bMesh.renderOrder = 10;
      bMesh.visible = false;
      this.levelGroup.add(bMesh);

      this.outForestCoins.push({
        id: idx + 1,
        mesh: cMesh,
        beacon: bMesh,
        x: cl.x,
        y: 0.78,
        z: cl.z,
        value: cl.val,
        collected: false,
      });
    });

    // 7. Continuous Forest Rain Particle Mesh
    const rainGeo = new THREE.BoxGeometry(0.022, 0.72, 0.022);
    const rainMat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.levelDisposables.push(rainGeo, rainMat);
    const rainCount = 120;
    const rainInst = new THREE.InstancedMesh(rainGeo, rainMat, rainCount);
    rainInst.frustumCulled = false;
    this.rainDrops = [];
    for (let i = 0; i < rainCount; i++) {
      const rx = (Math.random() - 0.5) * 24;
      const ry = 0.4 + Math.random() * 14;
      const rz = -12 + Math.random() * 24;
      this.rainDrops.push({ x: rx, y: ry, z: rz, speed: 19 + Math.random() * 8 });
      _dummy.position.set(rx, ry, rz);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      rainInst.setMatrixAt(i, _dummy.matrix);
    }
    rainInst.instanceMatrix.needsUpdate = true;
    this.levelGroup.add(rainInst);
    this.rainInst = rainInst;
    this.rainIntensity = 0.85;

    // 8. Spatial Hash Buckets for O(1) Forest Tree/Boulder Collisions
    const colliderBuckets = new Map<string, AABB[]>();
    for (const c of colliders) {
      const minGx = Math.floor(c.minX / CELL_SIZE) - 1;
      const maxGx = Math.floor(c.maxX / CELL_SIZE) + 1;
      const minGz = Math.floor(c.minZ / CELL_SIZE) - 1;
      const maxGz = Math.floor(c.maxZ / CELL_SIZE) + 1;
      for (let gx = minGx; gx <= maxGx; gx++) {
        for (let gz = minGz; gz <= maxGz; gz++) {
          const bk = `${gx},${gz}`;
          const arr = colliderBuckets.get(bk) ?? [];
          arr.push(c);
          colliderBuckets.set(bk, arr);
        }
      }
    }

    this.currentLayout = {
      floor: 1,
      theme: 'out_hotel',
      quota: 0,
      cells: [],
      cellSet: new Set<string>(),
      colliders,
      colliderBuckets,
      wallSegments: [],
      pillars: [],
      tables: [],
      grates: [],
      pipes: [],
      lamps,
      doors: [],
      drawers: [],
      loot: [],
      coins: [],
      ladderPos: null,
    };
    if (!this.isSoftwareGl) {
      this.keyLight.position.set(8, 22, 10);
      this.keyLight.target.position.set(0, 0, 0);
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.flushPendingWorldEvents();
  }

  public enterRooftop(initialGenerators = 0): void {
    shaftAudio.stopRainLoop();
    shaftAudio.stopBlizzardLoop();
    shaftAudio.stopCartLoop();
    shaftAudio.stopChopperLoop();
    this.releasePointerLock();
    this.heldKeys.clear();
    this.isLookDragging = false;
    this.clickTarget = null;
    this.chapter = 6;
    this.runDeathCount = 0;
    this.runCrucifixDefenseCount = 0;
    this.endingTitle = null;
    this.floor = 1;
    this.credits = 0;
    this.carriedItems = [];
    this.carryoverValue = 0;
    this.hasHiddenKey = false;
    this.cartMounted = false;
    this.airfieldArrived = false;
    this.outCallerFound = false;
    this.gameOverReason = null;
    this.cutsceneSubtitle = null;
    this.cutsceneTitleCard = false;
    this.cutsceneInteractive = false;
    this.cutsceneBlackout = 0;
    this.cutsceneInstantBlackout = false;
    this.cutsceneCollapseEyeY = 1.56;
    this.cutsceneCollapseRoll = 0;
    this.stamina = this.getClassDef().staminaMax;
    this.rooftopGeneratorsActive = 0;
    this.rooftopWarmth = 100;
    this.rooftopWindTimer = 5.5;
    this.rooftopWindActive = false;
    this.rooftopWindDirX = 1;
    if (this.localNameTag) this.localNameTag.visible = false;

    this.elevator.group.visible = false;
    this.shaftGroup.visible = false;
    this.levelGroup.visible = true;
    this.phase = 'exploring';
    this.floorBannerTimer = 3.2;

    this.buildRooftopWorld(initialGenerators);

    if (this.rooftopGeneratorsActive >= this.rooftopGeneratorsTotal) {
      this.playerPos.set(0, 0, -19.5);
      this.playerYaw = Math.PI;
      this.lookYaw = Math.PI;
      this.lookPitch = -0.02;
      this.showToast('THE ROOFTOP — 모든 발전기 가동 완료! 북쪽 산악 케이블카에 탑승하세요 ([E])');
    } else {
      this.playerPos.set(0, 0, 15.2);
      this.playerYaw = Math.PI;
      this.lookYaw = Math.PI;
      this.lookPitch = -0.02;
      this.showToast('THE ROOFTOP — 강풍과 빙판을 피해 보조 발전기 3기를 3단계 가동하세요! 체온 0% 시 동사 ([Q] 스캐너)');
    }

    this.playerVel.set(0, 0, 0);
    this.player.bodyPivot.visible = this.cameraMode === 'tactical';
    this.player.flashlight.intensity = this.getFlashlightPower();
    this.player.group.position.copy(this.playerPos);
    this.player.group.rotation.y = this.playerYaw;
    this.markVisitedAroundPlayer();
    this.updateHotelLightPool(0, this.playerPos.x, this.playerPos.z);
    shaftAudio.startBlizzardLoop();
    this.renderer.domElement.focus({ preventScroll: true });
    this.emitHud();
  }

  private buildRooftopWorld(initialGenerators = 0): void {
    this.clearCurrentLevel();
    this.rooftopMinWarmth = 100;
    this.setCameraFar(125);
    this.resetStandardLighting();
    this.hemiLight.intensity = 0.22;
    this.keyLight.color.setHex(0xbfe3ff);
    this.keyLight.intensity = 0.28;
    this.carriedItems = [];
    this.syncCarriedCargoVisuals();

    this.scene.background = new THREE.Color(0x050912);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(0x050912);
      this.scene.fog.density = 0.044;
    }

    // 1. Rooftop Concrete Deck & Frosted Snow Trim (56m x 46m: x -28..28, z -24..22)
    const deckGeo = new THREE.BoxGeometry(56, 0.4, 46);
    const deckMat = new THREE.MeshStandardMaterial({
      map: this.textures.mineFloorMap,
      color: 0x3b4859,
      roughness: 0.78,
      metalness: 0.14,
    });
    const snowMat = new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      roughness: 0.88,
      metalness: 0.04,
    });
    const parapetMat = new THREE.MeshStandardMaterial({
      color: 0x1f2937,
      roughness: 0.55,
      metalness: 0.48,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.44,
      metalness: 0.72,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd9a74a,
      roughness: 0.28,
      metalness: 0.84,
    });
    const frostGlassMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.72,
      roughness: 0.22,
    });
    this.levelDisposables.push(
      deckGeo,
      deckMat,
      snowMat,
      parapetMat,
      steelMat,
      brassMat,
      frostGlassMat,
    );

    const deckMesh = new THREE.Mesh(deckGeo, deckMat);
    deckMesh.position.set(0, -0.2, -1);
    deckMesh.receiveShadow = true;
    this.levelGroup.add(deckMesh);

    // Lower hotel tower body descending beneath the rooftop ledge (visible when cable car pulls away!)
    const towerBodyGeo = new THREE.BoxGeometry(56.4, 42, 46.4);
    const towerBodyMat = new THREE.MeshStandardMaterial({
      map: this.textures.wallPanelMap,
      color: 0x261512,
      roughness: 0.75,
    });
    this.levelDisposables.push(towerBodyGeo, towerBodyMat);
    const towerBody = new THREE.Mesh(towerBodyGeo, towerBodyMat);
    towerBody.position.set(0, -21.4, -1);
    this.levelGroup.add(towerBody);

    // Warm lit hotel windows on north facade below rooftop (instanced single draw call)
    const facadeWinGeo = new THREE.BoxGeometry(1.6, 2.0, 0.14);
    this.levelDisposables.push(facadeWinGeo);
    const winPositions: Array<[number, number]> = [];
    for (let row = 0; row < 4; row++) {
      for (let col = -5; col <= 5; col++) {
        if ((row + col) % 2 !== 0) continue;
        winPositions.push([col * 4.4, -3.5 - row * 4.5]);
      }
    }
    const facadeInst = new THREE.InstancedMesh(facadeWinGeo, frostGlassMat, winPositions.length);
    winPositions.forEach(([wx, wy], i) => {
      _dummy.position.set(wx, wy, -24.22);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      facadeInst.setMatrixAt(i, _dummy.matrix);
    });
    facadeInst.instanceMatrix.needsUpdate = true;
    facadeInst.computeBoundingSphere();
    this.levelGroup.add(facadeInst);

    // Crescent Full Winter Moon high above northern mountain peaks
    const moonGeo = new THREE.SphereGeometry(3.4, 16, 12);
    const moonMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
    this.levelDisposables.push(moonGeo, moonMat);
    const moon = new THREE.Mesh(moonGeo, moonMat);
    moon.position.set(-22, 44, -108);
    this.levelGroup.add(moon);

    // Distant Snow-Capped Mountain Ridge Silhouettes surrounding the Rooftop Abyss
    const peakGeo = new THREE.ConeGeometry(22, 46, 6);
    const peakMat = new THREE.MeshStandardMaterial({
      color: 0x162235,
      roughness: 0.92,
      metalness: 0.06,
    });
    const capGeo = new THREE.ConeGeometry(9.5, 16, 6);
    this.levelDisposables.push(peakGeo, peakMat, capGeo);

    const mountainCoords: Array<[number, number, number, number]> = [
      [-68, -82, 1.35, 0.4],
      [-34, -92, 1.55, 0.9],
      [6, -98, 1.75, 0.2],
      [44, -88, 1.45, 1.1],
      [74, -76, 1.25, 0.7],
      [-74, -32, 1.2, 0.5],
      [76, -28, 1.3, 1.3],
    ];
    const peakInst = new THREE.InstancedMesh(peakGeo, peakMat, mountainCoords.length);
    const capInst = new THREE.InstancedMesh(capGeo, snowMat, mountainCoords.length);
    mountainCoords.forEach(([mx, mz, sc, rot], i) => {
      const baseY = -12;
      _dummy.position.set(mx, baseY + 23 * sc, mz);
      _dummy.rotation.set(0, rot, 0);
      _dummy.scale.setScalar(sc);
      _dummy.updateMatrix();
      peakInst.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(mx, baseY + 38.2 * sc, mz);
      _dummy.scale.setScalar(sc);
      _dummy.updateMatrix();
      capInst.setMatrixAt(i, _dummy.matrix);
    });
    peakInst.instanceMatrix.needsUpdate = true;
    capInst.instanceMatrix.needsUpdate = true;
    peakInst.computeBoundingSphere();
    capInst.computeBoundingSphere();
    this.levelGroup.add(peakInst, capInst);

    // 2. Perimeter Rooftop Parapets + Snowdrifts + Colliders
    const colliders: AABB[] = [];
    const addParapet = (x: number, z: number, w: number, d: number, height = 1.15) => {
      const g = new THREE.BoxGeometry(w, height, d);
      const sg = new THREE.BoxGeometry(w + 0.08, 0.14, d + 0.08);
      this.levelDisposables.push(g, sg);
      const wall = new THREE.Mesh(g, parapetMat);
      wall.position.set(x, height / 2, z);
      wall.receiveShadow = true;
      const cap = new THREE.Mesh(sg, snowMat);
      cap.position.set(x, height + 0.06, z);
      this.levelGroup.add(wall, cap);
      colliders.push({
        minX: x - w / 2 - 0.1,
        maxX: x + w / 2 + 0.1,
        minZ: z - d / 2 - 0.1,
        maxZ: z + d / 2 + 0.1,
      });
    };

    // West, East, South parapets
    addParapet(-27.6, -1, 0.8, 46);
    addParapet(27.6, -1, 0.8, 46);
    addParapet(0, 21.6, 56, 0.8);
    // North parapet split around Cable Car boarding dock (x -2.4..2.4 open)
    addParapet(-15.2, -23.6, 25.6, 0.8);
    addParapet(15.2, -23.6, 25.6, 0.8);

    // 3. South Rooftop Elevator Penthouse (where player arrives on the roof at z=15.2)
    const pentGeo = new THREE.BoxGeometry(7.2, 4.0, 5.2);
    const pentRoofGeo = new THREE.BoxGeometry(7.8, 0.3, 5.8);
    const pentDoorGeo = new THREE.BoxGeometry(2.6, 2.9, 0.2);
    this.levelDisposables.push(pentGeo, pentRoofGeo, pentDoorGeo);
    const pent = new THREE.Mesh(pentGeo, parapetMat);
    pent.position.set(0, 2.0, 18.8);
    pent.castShadow = true;
    pent.receiveShadow = true;
    const pentRoof = new THREE.Mesh(pentRoofGeo, snowMat);
    pentRoof.position.set(0, 4.12, 18.8);
    const pentDoor = new THREE.Mesh(pentDoorGeo, brassMat);
    pentDoor.position.set(0, 1.45, 16.2);
    this.levelGroup.add(pent, pentRoof, pentDoor);
    colliders.push({ minX: -3.7, maxX: 3.7, minZ: 16.0, maxZ: 21.6 });

    const roofSignTex = this.makeMarqueeTexture(
      'CHAPTER 6 · BLIZZARD',
      'THE ROOFTOP',
      '3 GENERATORS -> CABLE CAR',
      '#0b1422',
      '#38bdf8',
      '#e0f2fe',
    );
    const roofSignMat = new THREE.MeshBasicMaterial({ map: roofSignTex });
    const roofSignGeo = new THREE.PlaneGeometry(4.4, 1.4);
    this.levelDisposables.push(roofSignMat, roofSignGeo);
    const roofSign = new THREE.Mesh(roofSignGeo, roofSignMat);
    roofSign.position.set(0, 3.35, 16.12);
    roofSign.rotation.y = Math.PI;
    this.levelGroup.add(roofSign);

    // 4. Central Glowing Skylight Atrium & Steel Catwalk Paths
    const curbGeo = new THREE.BoxGeometry(8.8, 0.55, 6.2);
    const skylightGeo = new THREE.BoxGeometry(8.2, 0.14, 5.6);
    this.levelDisposables.push(curbGeo, skylightGeo);
    const curb = new THREE.Mesh(curbGeo, parapetMat);
    curb.position.set(0, 0.275, 4.5);
    const skylight = new THREE.Mesh(skylightGeo, frostGlassMat);
    skylight.position.set(0, 0.58, 4.5);
    this.levelGroup.add(curb, skylight);
    colliders.push({ minX: -4.5, maxX: 4.5, minZ: 1.3, maxZ: 7.7 });

    // Snowdrifts & Industrial HVAC Chiller Units creating distinct Rooftop Zones
    const hvacGeo = new THREE.BoxGeometry(4.2, 2.2, 2.8);
    const hvacCapGeo = new THREE.BoxGeometry(4.3, 0.12, 2.9);
    this.levelDisposables.push(hvacGeo, hvacCapGeo);
    const hvacZones: Array<[number, number]> = [
      [-14.5, 8.5],
      [-14.5, -9.5],
      [-21.5, 10.0],
      [14.5, 8.5],
      [14.5, -9.5],
      [21.5, 10.0],
      [-8.5, -16.5],
      [8.5, -16.5],
    ];
    hvacZones.forEach(([hx, hz]) => {
      const unit = new THREE.Mesh(hvacGeo, steelMat);
      unit.position.set(hx, 1.1, hz);
      unit.receiveShadow = true;
      const cap = new THREE.Mesh(hvacCapGeo, snowMat);
      cap.position.set(hx, 2.25, hz);
      this.levelGroup.add(unit, cap);
      colliders.push({ minX: hx - 2.2, maxX: hx + 2.2, minZ: hz - 1.5, maxZ: hz + 1.5 });
    });

    // Extra frosted rooftop air ducts & crate clusters making blizzard navigation tighter
    const ductGeo = new THREE.BoxGeometry(2.6, 1.55, 2.2);
    const ductCapGeo = new THREE.BoxGeometry(2.7, 0.1, 2.3);
    this.levelDisposables.push(ductGeo, ductCapGeo);
    const extraDucts: Array<[number, number]> = [
      [-11.5, 2.0],
      [11.5, 2.0],
      [-7.5, -5.5],
      [7.5, -5.5],
    ];
    extraDucts.forEach(([dx, dz]) => {
      const duct = new THREE.Mesh(ductGeo, parapetMat);
      duct.position.set(dx, 0.78, dz);
      duct.receiveShadow = true;
      const cap = new THREE.Mesh(ductCapGeo, snowMat);
      cap.position.set(dx, 1.6, dz);
      this.levelGroup.add(duct, cap);
      colliders.push({ minX: dx - 1.4, maxX: dx + 1.4, minZ: dz - 1.2, maxZ: dz + 1.2 });
    });

    // Slick Black Ice Patches across rooftop walkways (low friction slide hazard)
    const iceGeo = new THREE.CylinderGeometry(1, 1, 0.03, 18);
    const iceMat = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: 0x0284c7,
      emissiveIntensity: 0.22,
      roughness: 0.08,
      metalness: 0.48,
    });
    this.levelDisposables.push(iceGeo, iceMat);
    this.rooftopIcePatches = [
      { x: -6.5, z: 6.5, rx: 3.4, rz: 2.2 },
      { x: 6.5, z: 6.5, rx: 3.4, rz: 2.2 },
      { x: -16.5, z: -1.5, rx: 3.2, rz: 3.0 },
      { x: 16.5, z: -1.5, rx: 3.2, rz: 3.0 },
      { x: 0, z: -2.5, rx: 3.8, rz: 2.0 },
      { x: 0, z: -14.0, rx: 3.4, rz: 2.8 },
      { x: -9.0, z: -11.5, rx: 3.0, rz: 2.4 },
      { x: 9.0, z: -11.5, rx: 3.0, rz: 2.4 },
    ];
    this.rooftopIcePatches.forEach((ip) => {
      const patch = new THREE.Mesh(iceGeo, iceMat);
      patch.position.set(ip.x, 0.016, ip.z);
      patch.scale.set(ip.rx, 1, ip.rz);
      patch.receiveShadow = true;
      this.levelGroup.add(patch);
    });

    // East Water Tower Monument near East Generator
    const wtLegGeo = new THREE.CylinderGeometry(0.14, 0.18, 3.2, 8);
    const wtTankGeo = new THREE.CylinderGeometry(2.1, 2.1, 2.9, 16);
    const wtRoofGeo = new THREE.ConeGeometry(2.3, 1.2, 16);
    this.levelDisposables.push(wtLegGeo, wtTankGeo, wtRoofGeo);
    [
      [-1.1, -1.1],
      [1.1, -1.1],
      [-1.1, 1.1],
      [1.1, 1.1],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(wtLegGeo, steelMat);
      leg.position.set(22 + lx, 1.6, 6.5 + lz);
      this.levelGroup.add(leg);
    });
    const wtTank = new THREE.Mesh(wtTankGeo, parapetMat);
    wtTank.position.set(22, 4.4, 6.5);
    const wtRoof = new THREE.Mesh(wtRoofGeo, snowMat);
    wtRoof.position.set(22, 6.45, 6.5);
    this.levelGroup.add(wtTank, wtRoof);
    colliders.push({ minX: 20.4, maxX: 23.6, minZ: 4.9, maxZ: 8.1 });

    // 5. 3 Frozen Auxiliary Rooftop Generators + Scanner Beacons (3-step manual cranking)
    const genDefs: Array<{ id: number; zoneName: string; x: number; z: number; rotY: number }> = [
      { id: 1, zoneName: '서쪽 공조실 발전기', x: -22, z: -2, rotY: Math.PI * 0.5 },
      { id: 2, zoneName: '중앙 보일러 발전기', x: 0, z: -8, rotY: 0 },
      { id: 3, zoneName: '동쪽 급수탑 발전기', x: 22, z: -1, rotY: -Math.PI * 0.5 },
    ];
    const genBeaconGeo = new THREE.OctahedronGeometry(0.24, 0);
    const genBeaconMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.92,
      depthTest: false,
    });
    this.levelDisposables.push(genBeaconGeo, genBeaconMat);

    this.rooftopGenerators = [];
    this.rooftopGeneratorsActive = 0;

    genDefs.forEach((gd, idx) => {
      const rig = createRooftopGeneratorRig();
      rig.group.position.set(gd.x, 0, gd.z);
      rig.group.rotation.y = gd.rotY;
      this.collectGroupDisposables(rig.group);
      this.levelGroup.add(rig.group);

      const beacon = new THREE.Mesh(genBeaconGeo, genBeaconMat);
      beacon.position.set(gd.x, 3.0, gd.z);
      beacon.renderOrder = 11;
      beacon.visible = false;
      this.levelGroup.add(beacon);

      const active = idx < initialGenerators;
      if (active) {
        this.rooftopGeneratorsActive += 1;
        rig.leverPivot.rotation.z = 0.65;
        rig.beaconMat.color.setHex(0x4ade80);
        rig.beaconMat.emissive.setHex(0x22c55e);
        rig.beaconLight.color.setHex(0x22c55e);
        rig.beaconLight.intensity = 9.0;
      }

      this.rooftopGenerators.push({
        id: gd.id,
        zoneName: gd.zoneName,
        x: gd.x,
        z: gd.z,
        rotY: gd.rotY,
        active,
        crankProgress: active ? 3 : 0,
        crankCooldown: 0,
        rig,
        beacon,
      });
      colliders.push({
        minX: gd.x - 1.05,
        maxX: gd.x + 1.05,
        minZ: gd.z - 0.85,
        maxZ: gd.z + 0.85,
      });
    });

    // 6. North Cable Car Terminal, Suspension Cables & Mountain Gondola Rig
    const dockGeo = new THREE.BoxGeometry(5.2, 0.36, 4.2);
    const dockCapGeo = new THREE.BoxGeometry(5.3, 0.08, 4.3);
    const gantryGeo = new THREE.BoxGeometry(0.45, 5.2, 0.45);
    const crossBarGeo = new THREE.BoxGeometry(5.6, 0.42, 0.45);
    const cableGeo = new THREE.CylinderGeometry(0.055, 0.055, 92, 8);
    this.levelDisposables.push(dockGeo, dockCapGeo, gantryGeo, crossBarGeo, cableGeo);

    const dock = new THREE.Mesh(dockGeo, steelMat);
    dock.position.set(0, -0.18, -25.4);
    dock.receiveShadow = true;
    const dockSnow = new THREE.Mesh(dockCapGeo, snowMat);
    dockSnow.position.set(0, 0.02, -25.4);
    this.levelGroup.add(dock, dockSnow);

    [-2.55, 2.55].forEach((gx) => {
      const post = new THREE.Mesh(gantryGeo, steelMat);
      post.position.set(gx, 2.6, -24.2);
      this.levelGroup.add(post);
      colliders.push({ minX: gx - 0.35, maxX: gx + 0.35, minZ: -27.4, maxZ: -23.8 });
    });
    const crossBar = new THREE.Mesh(crossBarGeo, steelMat);
    crossBar.position.set(0, 5.05, -24.2);
    this.levelGroup.add(crossBar);

    const stationSignTex = this.makeMarqueeTexture(
      'NORTH MOUNTAIN LINE',
      'CABLE CAR',
      'POWER ALL 3 GENERATORS',
      '#0b1422',
      '#f59e0b',
      '#fef3c7',
    );
    const stationSignMat = new THREE.MeshBasicMaterial({ map: stationSignTex });
    const stationSignGeo = new THREE.PlaneGeometry(3.8, 1.15);
    this.levelDisposables.push(stationSignMat, stationSignGeo);
    const stationSign = new THREE.Mesh(stationSignGeo, stationSignMat);
    stationSign.position.set(0, 4.15, -23.95);
    this.levelGroup.add(stationSign);

    // Dual Overhead Suspension Cables climbing softly out toward the northern mountain peak
    [-0.45, 0.45].forEach((cx) => {
      const cable = new THREE.Mesh(cableGeo, steelMat);
      cable.position.set(cx, 7.3, -69.5);
      cable.rotation.x = Math.PI / 2 - 0.06;
      this.levelGroup.add(cable);
    });

    // Cable Car Gondola moored at the terminal
    const cableCar = createCableCarRig();
    this.cableCarPos.set(0, 0, -29.0);
    cableCar.group.position.copy(this.cableCarPos);
    if (this.rooftopGeneratorsActive >= this.rooftopGeneratorsTotal) {
      cableCar.statusMat.color.setHex(0x4ade80);
      cableCar.statusMat.emissive.setHex(0x22c55e);
      cableCar.doorMesh.position.y = -0.75;
    }
    this.collectGroupDisposables(cableCar.group);
    this.levelGroup.add(cableCar.group);
    this.cableCarRig = cableCar;

    // Invisible guard rail at the end of the dock so player cannot fall into the chasm
    colliders.push({ minX: -2.6, maxX: 2.6, minZ: -27.8, maxZ: -27.1 });

    const ccBeaconGeo = new THREE.OctahedronGeometry(0.28, 0);
    const ccBeaconMat = new THREE.MeshBasicMaterial({
      color: 0x4ade80,
      transparent: true,
      opacity: 0.94,
      depthTest: false,
    });
    this.levelDisposables.push(ccBeaconGeo, ccBeaconMat);
    const ccBeacon = new THREE.Mesh(ccBeaconGeo, ccBeaconMat);
    ccBeacon.position.set(0, 3.6, -26.2);
    ccBeacon.renderOrder = 12;
    ccBeacon.visible = false;
    this.levelGroup.add(ccBeacon);
    this.cableCarStationBeacon = ccBeacon;

    // 7. Rooftop Mast Floodlights (pooled warm & cool winter beacons)
    const mastGeo = new THREE.CylinderGeometry(0.08, 0.12, 3.2, 8);
    const mastGlobeGeo = new THREE.SphereGeometry(0.2, 10, 8);
    const mastGlobeMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.5,
    });
    this.levelDisposables.push(mastGeo, mastGlobeGeo, mastGlobeMat);
    const lamps: GeneratedFloor['lamps'] = [
      { x: 0, z: 14.5, warmColor: 0xffd084, baseIntensity: 14 },
      { x: 0, z: 4.5, warmColor: 0xfbbf24, baseIntensity: 15 },
      {
        x: -20.5,
        z: -1.5,
        warmColor: initialGenerators >= 1 ? 0x22c55e : 0x7dd3fc,
        baseIntensity: initialGenerators >= 1 ? 16 : 13,
      },
      {
        x: 0,
        z: -9.5,
        warmColor: initialGenerators >= 2 ? 0x22c55e : 0x7dd3fc,
        baseIntensity: initialGenerators >= 2 ? 16 : 13,
      },
      {
        x: 20.5,
        z: -0.5,
        warmColor: initialGenerators >= 3 ? 0x22c55e : 0x7dd3fc,
        baseIntensity: initialGenerators >= 3 ? 16 : 13,
      },
      { x: 0, z: -23.5, warmColor: 0xfde68a, baseIntensity: 16 },
    ];
    lamps.forEach((lp) => {
      const m = new THREE.Mesh(mastGeo, steelMat);
      m.position.set(lp.x + 1.4, 1.6, lp.z);
      const gl = new THREE.Mesh(mastGlobeGeo, mastGlobeMat);
      gl.position.set(lp.x + 1.4, 3.25, lp.z);
      this.levelGroup.add(m, gl);
    });

    // 8. 8 Collectible Class Coins across the Snowy Rooftop
    const coinLocations: Array<{ x: number; z: number; val: number }> = [
      { x: -7.5, z: 10.5, val: 2 },
      { x: 7.5, z: 10.5, val: 2 },
      { x: -19.0, z: 6.5, val: 3 },
      { x: -24.5, z: -11.5, val: 3 },
      { x: -3.2, z: -14.5, val: 2 },
      { x: 3.2, z: -14.5, val: 2 },
      { x: 24.0, z: -10.5, val: 3 },
      { x: 18.5, z: 11.5, val: 3 },
    ];
    const coinBeaconGeo = new THREE.OctahedronGeometry(0.18, 0);
    const coinBeaconMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.9,
      depthTest: false,
    });
    this.levelDisposables.push(coinBeaconGeo, coinBeaconMat);
    this.rooftopCoins = [];
    this.rooftopCoinsCollected = 0;
    this.rooftopCoinsTotal = coinLocations.length;
    coinLocations.forEach((cl, idx) => {
      const cMesh = this.hotelCache.spawnClassCoin(cl.val);
      cMesh.position.set(cl.x, 0.78, cl.z);
      this.levelGroup.add(cMesh);

      const bMesh = new THREE.Mesh(coinBeaconGeo, coinBeaconMat);
      bMesh.position.set(cl.x, 2.05, cl.z);
      bMesh.renderOrder = 10;
      bMesh.visible = false;
      this.levelGroup.add(bMesh);

      this.rooftopCoins.push({
        id: idx + 1,
        mesh: cMesh,
        beacon: bMesh,
        x: cl.x,
        y: 0.78,
        z: cl.z,
        value: cl.val,
        collected: false,
      });
    });

    // 9. Swirling Heavy Blizzard Snowfall InstancedMesh
    const snowGeo = new THREE.OctahedronGeometry(0.078, 0);
    const snowDropMat = new THREE.MeshBasicMaterial({
      color: 0xf1f5f9,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    this.levelDisposables.push(snowGeo, snowDropMat);
    const snowCount = 180;
    const snowInst = new THREE.InstancedMesh(snowGeo, snowDropMat, snowCount);
    snowInst.frustumCulled = false;
    this.snowDrops = [];
    for (let i = 0; i < snowCount; i++) {
      const sx = (Math.random() - 0.5) * 34;
      const sy = 0.2 + Math.random() * 14;
      const sz = -10 + Math.random() * 34;
      this.snowDrops.push({
        x: sx,
        y: sy,
        z: sz,
        speed: 4.2 + Math.random() * 3.0,
        drift: 3.2 + Math.random() * 2.4,
        phase: Math.random() * Math.PI * 2,
      });
      _dummy.position.set(sx, sy, sz);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      snowInst.setMatrixAt(i, _dummy.matrix);
    }
    snowInst.instanceMatrix.needsUpdate = true;
    this.levelGroup.add(snowInst);
    this.snowInst = snowInst;
    this.snowIntensity = 1.25;

    // 10. O(1) Spatial Hash Buckets
    const colliderBuckets = new Map<string, AABB[]>();
    for (const c of colliders) {
      const minGx = Math.floor(c.minX / CELL_SIZE) - 1;
      const maxGx = Math.floor(c.maxX / CELL_SIZE) + 1;
      const minGz = Math.floor(c.minZ / CELL_SIZE) - 1;
      const maxGz = Math.floor(c.maxZ / CELL_SIZE) + 1;
      for (let gx = minGx; gx <= maxGx; gx++) {
        for (let gz = minGz; gz <= maxGz; gz++) {
          const bk = `${gx},${gz}`;
          const arr = colliderBuckets.get(bk) ?? [];
          arr.push(c);
          colliderBuckets.set(bk, arr);
        }
      }
    }

    this.currentLayout = {
      floor: 1,
      theme: 'rooftop',
      quota: 0,
      cells: [],
      cellSet: new Set<string>(),
      colliders,
      colliderBuckets,
      wallSegments: [],
      pillars: [],
      tables: [],
      grates: [],
      pipes: [],
      lamps,
      doors: [],
      drawers: [],
      loot: [],
      coins: [],
      ladderPos: null,
    };
    if (!this.isSoftwareGl) {
      this.keyLight.position.set(10, 22, 8);
      this.keyLight.target.position.set(0, 0, -2);
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.flushPendingWorldEvents();
  }

  public enterSewer(initialValves = 0): void {
    shaftAudio.stopRainLoop();
    shaftAudio.stopBlizzardLoop();
    shaftAudio.stopCartLoop();
    shaftAudio.stopChopperLoop();
    this.releasePointerLock();
    this.heldKeys.clear();
    this.isLookDragging = false;
    this.clickTarget = null;
    this.chapter = 7;
    this.runDeathCount = 0;
    this.runCrucifixDefenseCount = 0;
    this.endingTitle = null;
    this.floor = 1;
    this.credits = 0;
    this.carriedItems = [];
    this.carryoverValue = 0;
    this.hasHiddenKey = false;
    this.cartMounted = false;
    this.airfieldArrived = false;
    this.outCallerFound = false;
    this.gameOverReason = null;
    this.cutsceneSubtitle = null;
    this.cutsceneTitleCard = false;
    this.cutsceneInteractive = false;
    this.cutsceneBlackout = 0;
    this.cutsceneInstantBlackout = false;
    this.cutsceneCollapseEyeY = 1.56;
    this.cutsceneCollapseRoll = 0;
    this.stamina = this.getClassDef().staminaMax;
    this.sewerValvesActive = 0;
    this.sewerToxicity = 0;
    this.sewerMaxToxicity = 0;
    if (this.localNameTag) this.localNameTag.visible = false;

    this.elevator.group.visible = false;
    this.shaftGroup.visible = false;
    this.levelGroup.visible = true;
    this.phase = 'exploring';
    this.floorBannerTimer = 3.2;

    this.buildSewerWorld(initialValves);

    if (this.sewerValvesActive >= this.sewerValvesTotal) {
      this.playerPos.set(0, 0, -19.0);
      this.playerYaw = Math.PI;
      this.lookYaw = Math.PI;
      this.lookPitch = -0.02;
      this.showToast('THE SEWER — 배수 밸브 4개 모두 개방 완료! 북쪽 비상 배수구 해치로 탈출하세요 ([E])');
    } else {
      this.playerPos.set(0, 0, 16.5);
      this.playerYaw = Math.PI;
      this.lookYaw = Math.PI;
      this.lookPitch = -0.02;
      this.showToast('THE SEWER — 독성 폐수와 미로 격벽을 피해 배수 밸브 4개를 개방하세요! ([Q] 스캐너)');
    }

    this.playerVel.set(0, 0, 0);
    this.player.bodyPivot.visible = this.cameraMode === 'tactical';
    this.player.flashlight.intensity = this.getFlashlightPower();
    this.player.group.position.copy(this.playerPos);
    this.player.group.rotation.y = this.playerYaw;
    this.markVisitedAroundPlayer();
    this.updateHotelLightPool(0, this.playerPos.x, this.playerPos.z);
    this.renderer.domElement.focus({ preventScroll: true });
    this.emitHud();
  }

  private buildSewerWorld(initialValves = 0): void {
    this.clearCurrentLevel();
    this.setCameraFar(80);
    this.resetStandardLighting();
    this.hemiLight.intensity = 0.2;
    this.keyLight.color.setHex(0x86efac);
    this.keyLight.intensity = 0.22;
    this.carriedItems = [];
    this.syncCarriedCargoVisuals();

    this.scene.background = new THREE.Color(0x040b08);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(0x040b08);
      this.scene.fog.density = 0.052;
    }

    const colliders: AABB[] = [];
    const concreteMat = new THREE.MeshStandardMaterial({
      map: this.textures.mineFloorMap,
      color: 0x33413c,
      roughness: 0.88,
      metalness: 0.08,
    });
    const wallMat = new THREE.MeshStandardMaterial({
      map: this.textures.mineWallMap,
      color: 0x24332d,
      roughness: 0.9,
      metalness: 0.1,
    });
    const sludgeMat = new THREE.MeshStandardMaterial({
      color: 0x166534,
      emissive: 0x22c55e,
      emissiveIntensity: 0.72,
      roughness: 0.28,
      metalness: 0.2,
    });
    const rustPipeMat = new THREE.MeshStandardMaterial({
      color: 0x7c2d12,
      roughness: 0.62,
      metalness: 0.58,
    });
    const grateMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.45,
      metalness: 0.78,
    });

    const floorMainGeo = new THREE.BoxGeometry(44, 0.36, 44.2);
    const floorSideNorthGeo = new THREE.BoxGeometry(20.7, 0.36, 5.8);
    const floorBackNorthGeo = new THREE.BoxGeometry(2.6, 0.36, 3.2);
    const ceilGeo = new THREE.BoxGeometry(44, 0.4, 50);
    const sideWallGeo = new THREE.BoxGeometry(1.0, 5.2, 50);
    const endWallGeo = new THREE.BoxGeometry(44, 5.2, 1.0);
    const walkwayGeo = new THREE.BoxGeometry(14.5, 0.28, 48);
    const bridgeGeo = new THREE.BoxGeometry(11.0, 0.28, 3.6);
    const northApproachBridgeGeo = new THREE.BoxGeometry(11.0, 0.28, 2.2);
    const northCurbSideGeo = new THREE.BoxGeometry(4.2, 0.28, 2.6);
    const northCurbBackGeo = new THREE.BoxGeometry(11.0, 0.28, 1.6);
    const pillarGeo = new THREE.BoxGeometry(1.1, 4.8, 1.1);
    const pipeGeo = new THREE.CylinderGeometry(0.32, 0.32, 48, 10);
    const hatchFrameBarNSGeo = new THREE.BoxGeometry(3.6, 0.24, 0.5);
    const hatchFrameBarWEGeo = new THREE.BoxGeometry(0.5, 0.24, 2.6);
    const hatchDoorGeo = new THREE.BoxGeometry(2.6, 0.14, 2.6);
    const hatchSlatGeo = new THREE.BoxGeometry(2.2, 0.05, 0.14);

    this.levelDisposables.push(
      concreteMat,
      wallMat,
      sludgeMat,
      rustPipeMat,
      grateMat,
      floorMainGeo,
      floorSideNorthGeo,
      floorBackNorthGeo,
      ceilGeo,
      sideWallGeo,
      endWallGeo,
      walkwayGeo,
      bridgeGeo,
      northApproachBridgeGeo,
      northCurbSideGeo,
      northCurbBackGeo,
      pillarGeo,
      pipeGeo,
      hatchFrameBarNSGeo,
      hatchFrameBarWEGeo,
      hatchDoorGeo,
      hatchSlatGeo,
    );

    // Base pit floor + low toxic canal surface (with open vertical vent cutout around (0, -24.5)) + vaulted ceiling
    const baseFloorMain = new THREE.Mesh(floorMainGeo, sludgeMat);
    baseFloorMain.position.set(0, -0.28, -1.1);
    const baseFloorWest = new THREE.Mesh(floorSideNorthGeo, sludgeMat);
    baseFloorWest.position.set(-11.65, -0.28, -26.1);
    const baseFloorEast = new THREE.Mesh(floorSideNorthGeo, sludgeMat);
    baseFloorEast.position.set(11.65, -0.28, -26.1);
    const baseFloorBack = new THREE.Mesh(floorBackNorthGeo, sludgeMat);
    baseFloorBack.position.set(0, -0.28, -27.4);
    this.levelGroup.add(baseFloorMain, baseFloorWest, baseFloorEast, baseFloorBack);

    const ceilMesh = new THREE.Mesh(ceilGeo, wallMat);
    ceilMesh.position.set(0, 5.0, -4);
    this.levelGroup.add(ceilMesh);
    this.sewerCeilingMesh = ceilMesh;

    // Outer boundary walls (x -21.5..21.5, z -28..20)
    [-21.5, 21.5].forEach((wx) => {
      const sw = new THREE.Mesh(sideWallGeo, wallMat);
      sw.position.set(wx, 2.4, -4);
      this.levelGroup.add(sw);
    });
    [-28.0, 20.0].forEach((wz) => {
      const ew = new THREE.Mesh(endWallGeo, wallMat);
      ew.position.set(0, 2.4, wz);
      this.levelGroup.add(ew);
    });

    // Dry East & West elevated walkways + clean concrete bridges (safe route for 0% toxicity!)
    [-11.8, 11.8].forEach((cx) => {
      const walk = new THREE.Mesh(walkwayGeo, concreteMat);
      walk.position.set(cx, -0.08, -4);
      walk.receiveShadow = true;
      this.levelGroup.add(walk);
    });
    [14.5, 0.5, -14.0].forEach((bz) => {
      const bridge = new THREE.Mesh(bridgeGeo, concreteMat);
      bridge.position.set(0, -0.08, bz);
      bridge.receiveShadow = true;
      this.levelGroup.add(bridge);
    });
    const northApproach = new THREE.Mesh(northApproachBridgeGeo, concreteMat);
    northApproach.position.set(0, -0.08, -22.1);
    northApproach.receiveShadow = true;
    const northCurbW = new THREE.Mesh(northCurbSideGeo, concreteMat);
    northCurbW.position.set(-3.4, -0.08, -24.5);
    northCurbW.receiveShadow = true;
    const northCurbE = new THREE.Mesh(northCurbSideGeo, concreteMat);
    northCurbE.position.set(3.4, -0.08, -24.5);
    northCurbE.receiveShadow = true;
    const northCurbBack = new THREE.Mesh(northCurbBackGeo, concreteMat);
    northCurbBack.position.set(0, -0.08, -26.6);
    northCurbBack.receiveShadow = true;
    this.levelGroup.add(northApproach, northCurbW, northCurbE, northCurbBack);

    // Overhead rusted sewer mains running along ceiling sides
    [-17.2, -5.2, 5.2, 17.2].forEach((px) => {
      const pipe = new THREE.Mesh(pipeGeo, rustPipeMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(px, 4.15, -4);
      this.levelGroup.add(pipe);
    });

    // Structural concrete support pillars (with colliders)
    const pillarCoords: Array<[number, number]> = [
      [-6.5, 10],
      [6.5, 10],
      [-6.5, -4],
      [6.5, -4],
      [-6.5, -18],
      [6.5, -18],
    ];
    pillarCoords.forEach(([px, pz]) => {
      const p = new THREE.Mesh(pillarGeo, wallMat);
      p.position.set(px, 2.4, pz);
      this.levelGroup.add(p);
      colliders.push({ minX: px - 0.6, maxX: px + 0.6, minZ: pz - 0.6, maxZ: pz + 0.6 });
    });

    // Toxic sludge hazard zones (exposed canal gaps between bridges + side leaks)
    this.sewerSludgePools = [
      { x: 0, z: 7.5, rx: 4.3, rz: 4.9 },
      { x: 0, z: -6.8, rx: 4.3, rz: 5.2 },
      { x: 0, z: -18.8, rx: 4.3, rz: 2.8 },
      { x: -16.8, z: 2.5, rx: 2.4, rz: 2.4 },
      { x: 16.8, z: -6.5, rx: 2.4, rz: 2.4 },
    ];
    const leakGeo = new THREE.CylinderGeometry(2.3, 2.45, 0.08, 16);
    this.levelDisposables.push(leakGeo);
    for (let i = 3; i < this.sewerSludgePools.length; i++) {
      const sp = this.sewerSludgePools[i];
      const leak = new THREE.Mesh(leakGeo, sludgeMat);
      leak.position.set(sp.x, 0.05, sp.z);
      this.levelGroup.add(leak);
    }

    // 4 Drainage Valves
    const valveDefs = [
      { id: 1, zoneName: '남서 펌프실', x: -14.5, z: 10.5, rotY: Math.PI * 0.5 },
      { id: 2, zoneName: '남동 배수로', x: 14.5, z: 10.5, rotY: -Math.PI * 0.5 },
      { id: 3, zoneName: '북서 정화실', x: -14.5, z: -14.0, rotY: Math.PI * 0.5 },
      { id: 4, zoneName: '북동 집수조', x: 14.5, z: -14.0, rotY: -Math.PI * 0.5 },
    ];
    const beaconGeo = new THREE.OctahedronGeometry(0.24, 0);
    const valveBeaconMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.92,
      depthTest: false,
    });
    const hatchBeaconMat = new THREE.MeshBasicMaterial({
      color: 0x4ade80,
      transparent: true,
      opacity: 0.94,
      depthTest: false,
    });
    const coinBeaconMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.92,
      depthTest: false,
    });
    this.levelDisposables.push(beaconGeo, valveBeaconMat, hatchBeaconMat, coinBeaconMat);

    this.sewerValves = [];
    this.sewerValvesActive = 0;
    const clampedInit = Math.max(0, Math.min(this.sewerValvesTotal, Math.floor(initialValves)));
    valveDefs.forEach((vd, idx) => {
      const rig = createSewerValveRig();
      rig.group.position.set(vd.x, 0, vd.z);
      rig.group.rotation.y = vd.rotY;
      const turned = idx < clampedInit;
      if (turned) {
        this.sewerValvesActive += 1;
        rig.wheelPivot.rotation.z = Math.PI * 1.5;
        rig.statusMat.color.setHex(0x86efac);
        rig.statusMat.emissive.setHex(0x22c55e);
        rig.beaconLight.color.setHex(0x22c55e);
        rig.beaconLight.intensity = 7.5;
      }
      this.collectGroupDisposables(rig.group);
      this.levelGroup.add(rig.group);
      colliders.push({ minX: vd.x - 0.65, maxX: vd.x + 0.65, minZ: vd.z - 0.65, maxZ: vd.z + 0.65 });

      const beacon = new THREE.Mesh(beaconGeo, valveBeaconMat);
      beacon.position.set(vd.x, 2.5, vd.z);
      beacon.renderOrder = 11;
      beacon.visible = false;
      this.levelGroup.add(beacon);

      this.sewerValves.push({
        id: vd.id,
        zoneName: vd.zoneName,
        x: vd.x,
        z: vd.z,
        rotY: vd.rotY,
        turned,
        rig,
        beacon,
      });
    });

    // North Emergency Vent Hatch (z = -24.5) with deep vertical vent shaft descending toward THE CORE
    const frameNorth = new THREE.Mesh(hatchFrameBarNSGeo, grateMat);
    frameNorth.position.set(0, 0.08, -26.05);
    const frameSouth = new THREE.Mesh(hatchFrameBarNSGeo, grateMat);
    frameSouth.position.set(0, 0.08, -22.95);
    const frameWest = new THREE.Mesh(hatchFrameBarWEGeo, grateMat);
    frameWest.position.set(-1.55, 0.08, -24.5);
    const frameEast = new THREE.Mesh(hatchFrameBarWEGeo, grateMat);
    frameEast.position.set(1.55, 0.08, -24.5);
    this.levelGroup.add(frameNorth, frameSouth, frameWest, frameEast);

    const hatchDoorGroup = new THREE.Group();
    hatchDoorGroup.position.set(0, 0.22, -24.5);
    const hatchDoor = new THREE.Mesh(hatchDoorGeo, rustPipeMat);
    hatchDoorGroup.add(hatchDoor);
    for (let si = -3; si <= 3; si++) {
      const slat = new THREE.Mesh(hatchSlatGeo, grateMat);
      slat.position.set(0, 0.09, si * 0.3);
      hatchDoorGroup.add(slat);
    }
    const latchBarGeo = new THREE.BoxGeometry(0.75, 0.08, 0.1);
    const latchStemGeo = new THREE.BoxGeometry(0.1, 0.14, 0.1);
    const latchMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.35,
      metalness: 0.78,
    });
    const latchStemL = new THREE.Mesh(latchStemGeo, latchMat);
    latchStemL.position.set(-0.28, 0.12, 0.92);
    const latchStemR = new THREE.Mesh(latchStemGeo, latchMat);
    latchStemR.position.set(0.28, 0.12, 0.92);
    const latchHandle = new THREE.Mesh(latchBarGeo, latchMat);
    latchHandle.position.set(0, 0.19, 0.92);
    hatchDoorGroup.add(latchStemL, latchStemR, latchHandle);
    this.levelGroup.add(hatchDoorGroup);
    this.sewerHatchDoor = hatchDoorGroup as unknown as THREE.Mesh;

    // Deep 34m vertical industrial vent chute + corner conduits + hazard bulkheads + geothermal core glow below
    const ventChuteMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.52,
      metalness: 0.82,
    });
    const ventPipeMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.42,
      metalness: 0.85,
    });
    const ventHazardMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const ventCoreGlowMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.92,
    });
    const chuteWallNSGeo = new THREE.BoxGeometry(2.9, 35.0, 0.2);
    const chuteWallWEGeo = new THREE.BoxGeometry(0.2, 35.0, 2.9);
    const chuteCornerPipeGeo = new THREE.CylinderGeometry(0.11, 0.11, 35.0, 8);
    const chuteRibNSGeo = new THREE.BoxGeometry(2.54, 0.16, 0.2);
    const chuteRibWEGeo = new THREE.BoxGeometry(0.2, 0.16, 2.54);
    const chuteHazardStripGeo = new THREE.BoxGeometry(0.9, 0.12, 0.08);
    const chuteCoreDiscGeo = new THREE.PlaneGeometry(2.8, 2.8);
    this.levelDisposables.push(
      latchBarGeo,
      latchStemGeo,
      latchMat,
      ventChuteMat,
      ventPipeMat,
      ventHazardMat,
      ventCoreGlowMat,
      chuteWallNSGeo,
      chuteWallWEGeo,
      chuteCornerPipeGeo,
      chuteRibNSGeo,
      chuteRibWEGeo,
      chuteHazardStripGeo,
      chuteCoreDiscGeo,
    );

    const chuteN = new THREE.Mesh(chuteWallNSGeo, ventChuteMat);
    chuteN.position.set(0, -17.45, -25.9);
    const chuteS = new THREE.Mesh(chuteWallNSGeo, ventChuteMat);
    chuteS.position.set(0, -17.45, -23.1);
    const chuteW = new THREE.Mesh(chuteWallWEGeo, ventChuteMat);
    chuteW.position.set(-1.4, -17.45, -24.5);
    const chuteE = new THREE.Mesh(chuteWallWEGeo, ventChuteMat);
    chuteE.position.set(1.4, -17.45, -24.5);
    this.levelGroup.add(chuteN, chuteS, chuteW, chuteE);

    const cornerOffsets: Array<[number, number]> = [
      [-1.22, -25.72],
      [1.22, -25.72],
      [-1.22, -23.28],
      [1.22, -23.28],
    ];
    for (const [cx, cz] of cornerOffsets) {
      const cp = new THREE.Mesh(chuteCornerPipeGeo, ventPipeMat);
      cp.position.set(cx, -17.45, cz);
      this.levelGroup.add(cp);
    }

    const ribYs: number[] = [];
    for (let ry = -1.2; ry >= -30.5; ry -= 1.8) {
      ribYs.push(ry);
    }
    const chuteRibNSInst = new THREE.InstancedMesh(chuteRibNSGeo, grateMat, ribYs.length * 2);
    const chuteRibWEInst = new THREE.InstancedMesh(chuteRibWEGeo, grateMat, ribYs.length * 2);
    chuteRibNSInst.matrixAutoUpdate = false;
    chuteRibWEInst.matrixAutoUpdate = false;
    ribYs.forEach((ry, i) => {
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 1, 1);

      _dummy.position.set(0, ry, -25.72);
      _dummy.updateMatrix();
      chuteRibNSInst.setMatrixAt(i * 2, _dummy.matrix);

      _dummy.position.set(0, ry, -23.28);
      _dummy.updateMatrix();
      chuteRibNSInst.setMatrixAt(i * 2 + 1, _dummy.matrix);

      _dummy.position.set(-1.22, ry, -24.5);
      _dummy.updateMatrix();
      chuteRibWEInst.setMatrixAt(i * 2, _dummy.matrix);

      _dummy.position.set(1.22, ry, -24.5);
      _dummy.updateMatrix();
      chuteRibWEInst.setMatrixAt(i * 2 + 1, _dummy.matrix);
    });
    chuteRibNSInst.instanceMatrix.needsUpdate = true;
    chuteRibWEInst.instanceMatrix.needsUpdate = true;
    chuteRibNSInst.computeBoundingSphere();
    chuteRibWEInst.computeBoundingSphere();
    this.levelGroup.add(chuteRibNSInst, chuteRibWEInst);

    [-10.5, -21.5].forEach((hy) => {
      const haz = new THREE.Mesh(chuteHazardStripGeo, ventHazardMat);
      haz.position.set(0, hy, -25.76);
      this.levelGroup.add(haz);
    });

    const chuteBottomGlow = new THREE.Mesh(chuteCoreDiscGeo, ventCoreGlowMat);
    chuteBottomGlow.rotation.x = -Math.PI / 2;
    chuteBottomGlow.position.set(0, -33.6, -24.5);
    this.levelGroup.add(chuteBottomGlow);

    const hatchBeacon = new THREE.Mesh(beaconGeo, hatchBeaconMat);
    hatchBeacon.position.set(0, 2.6, -24.5);
    hatchBeacon.renderOrder = 12;
    hatchBeacon.visible = false;
    this.levelGroup.add(hatchBeacon);
    this.sewerHatchBeacon = hatchBeacon;

    // Instanced concrete maze baffle walls across East/West walkways for labyrinthine routing
    const sewerMazeWalls: Array<[number, number, number, number]> = [
      [-12.0, 13.8, 6.2, 0.9],
      [12.0, 13.8, 6.2, 0.9],
      [-9.8, 6.5, 0.9, 7.5],
      [9.8, 6.5, 0.9, 7.5],
      [-16.4, -1.8, 8.4, 0.9],
      [16.4, -1.8, 8.4, 0.9],
      [-10.5, -9.0, 0.9, 7.0],
      [10.5, -9.0, 0.9, 7.0],
      [-16.5, -17.2, 6.5, 0.9],
      [16.5, -17.2, 6.5, 0.9],
      [-7.5, -20.6, 5.2, 0.9],
      [7.5, -20.6, 5.2, 0.9],
    ];
    const sewerMazeGeo = new THREE.BoxGeometry(1, 3.8, 1);
    this.levelDisposables.push(sewerMazeGeo);
    const sewerMazeInst = new THREE.InstancedMesh(sewerMazeGeo, wallMat, sewerMazeWalls.length);
    sewerMazeInst.matrixAutoUpdate = false;
    sewerMazeWalls.forEach(([wx, wz, ww, wd], i) => {
      _dummy.position.set(wx, 1.9, wz);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(ww, 1, wd);
      _dummy.updateMatrix();
      sewerMazeInst.setMatrixAt(i, _dummy.matrix);
      colliders.push({
        minX: wx - ww * 0.5,
        maxX: wx + ww * 0.5,
        minZ: wz - wd * 0.5,
        maxZ: wz + wd * 0.5,
      });
    });
    sewerMazeInst.instanceMatrix.needsUpdate = true;
    sewerMazeInst.computeBoundingSphere();
    this.levelGroup.add(sewerMazeInst);

    // 8 Sewer Class Coins placed neatly along dry walkways & maze alcoves
    const coinCoords: Array<[number, number, number]> = [
      [-18.0, 15.0, 4],
      [18.0, 15.0, 4],
      [-9.0, 2.0, 5],
      [9.0, 2.0, 5],
      [-18.0, -7.0, 5],
      [18.5, -21.2, 5],
      [-9.5, -22.5, 6],
      [9.5, -22.5, 6],
    ];
    this.sewerCoins = [];
    this.sewerCoinsCollected = 0;
    this.sewerCoinsTotal = coinCoords.length;
    coinCoords.forEach(([cx, cz, val], idx) => {
      const cMesh = this.hotelCache.spawnClassCoin(val);
      cMesh.position.set(cx, 0.78, cz);
      this.levelGroup.add(cMesh);

      const bMesh = new THREE.Mesh(beaconGeo, coinBeaconMat);
      bMesh.position.set(cx, 2.1, cz);
      bMesh.renderOrder = 10;
      bMesh.visible = false;
      this.levelGroup.add(bMesh);

      this.sewerCoins.push({
        id: idx + 1,
        mesh: cMesh,
        beacon: bMesh,
        x: cx,
        y: 0.78,
        z: cz,
        value: val,
        collected: false,
      });
    });

    // Pooled sewer lights (turns green as drainage valves open)
    const lamps: GeneratedFloor['lamps'] = [
      { x: 0, z: 14.5, warmColor: 0x4ade80, baseIntensity: 13 },
      {
        x: -13,
        z: 10.5,
        warmColor: clampedInit >= 1 ? 0x22c55e : 0x38bdf8,
        baseIntensity: clampedInit >= 1 ? 15 : 12,
      },
      {
        x: 13,
        z: 10.5,
        warmColor: clampedInit >= 2 ? 0x22c55e : 0x38bdf8,
        baseIntensity: clampedInit >= 2 ? 15 : 12,
      },
      { x: 0, z: 0.5, warmColor: 0x4ade80, baseIntensity: 13 },
      {
        x: -13,
        z: -14.0,
        warmColor: clampedInit >= 3 ? 0x22c55e : 0x38bdf8,
        baseIntensity: clampedInit >= 3 ? 15 : 12,
      },
      {
        x: 13,
        z: -14.0,
        warmColor: clampedInit >= 4 ? 0x22c55e : 0x38bdf8,
        baseIntensity: clampedInit >= 4 ? 15 : 12,
      },
      { x: 0, z: -24.0, warmColor: 0x86efac, baseIntensity: 15 },
    ];

    const colliderBuckets = new Map<string, AABB[]>();
    for (const c of colliders) {
      const minGx = Math.floor(c.minX / CELL_SIZE) - 1;
      const maxGx = Math.floor(c.maxX / CELL_SIZE) + 1;
      const minGz = Math.floor(c.minZ / CELL_SIZE) - 1;
      const maxGz = Math.floor(c.maxZ / CELL_SIZE) + 1;
      for (let gx = minGx; gx <= maxGx; gx++) {
        for (let gz = minGz; gz <= maxGz; gz++) {
          const bk = `${gx},${gz}`;
          const arr = colliderBuckets.get(bk) ?? [];
          arr.push(c);
          colliderBuckets.set(bk, arr);
        }
      }
    }

    this.currentLayout = {
      floor: 1,
      theme: 'sewer',
      quota: 0,
      cells: [],
      cellSet: new Set<string>(),
      colliders,
      colliderBuckets,
      wallSegments: [],
      pillars: [],
      tables: [],
      grates: [],
      pipes: [],
      lamps,
      doors: [],
      drawers: [],
      loot: [],
      coins: [],
      ladderPos: null,
    };
    if (!this.isSoftwareGl) {
      this.keyLight.position.set(8, 18, 6);
      this.keyLight.target.position.set(0, 0, -4);
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.flushPendingWorldEvents();
  }

  public enterCore(initialInstalled = 0): void {
    shaftAudio.stopRainLoop();
    shaftAudio.stopBlizzardLoop();
    shaftAudio.stopCartLoop();
    shaftAudio.stopChopperLoop();
    this.releasePointerLock();
    this.heldKeys.clear();
    this.isLookDragging = false;
    this.clickTarget = null;
    this.chapter = 8;
    this.runDeathCount = 0;
    this.runCrucifixDefenseCount = 0;
    this.endingTitle = null;
    this.floor = 1;
    this.credits = 0;
    this.carriedItems = [];
    this.carryoverValue = 0;
    this.hasHiddenKey = false;
    this.cartMounted = false;
    this.airfieldArrived = false;
    this.outCallerFound = false;
    this.gameOverReason = null;
    this.cutsceneSubtitle = null;
    this.cutsceneTitleCard = false;
    this.cutsceneInteractive = false;
    this.cutsceneBlackout = 0;
    this.cutsceneInstantBlackout = false;
    this.cutsceneCollapseEyeY = 1.56;
    this.cutsceneCollapseRoll = 0;
    this.stamina = this.getClassDef().staminaMax;
    this.coreRodsCarried = 0;
    this.coreRodsInstalled = 0;
    this.coreStability = 100;
    this.coreMinStability = 100;
    this.usedReviveInCore = false;
    if (this.localNameTag) this.localNameTag.visible = false;

    this.elevator.group.visible = false;
    this.shaftGroup.visible = false;
    this.levelGroup.visible = true;
    this.phase = 'exploring';
    this.floorBannerTimer = 3.2;

    this.buildCoreWorld(initialInstalled);

    if (this.coreRodsInstalled >= this.coreRodsTotal) {
      this.playerPos.set(0, 0, -17.5);
      this.playerYaw = Math.PI;
      this.lookYaw = Math.PI;
      this.lookPitch = 0.04;
      this.showToast('THE MOON — 에너지 셀 3개 장착 완료! 북쪽 로켓에 탑승해 호텔로 복귀하세요 ([E])');
    } else {
      this.playerPos.set(0, 0, 18.0);
      this.playerYaw = Math.PI;
      this.lookYaw = Math.PI;
      this.lookPitch = 0.04;
      this.showToast('THE MOON — 산소가 고갈되기 전에 달 에너지 셀 3개를 모아 중앙에 장착하고 로켓으로 탈출하세요! ([Q] 스캐너)');
    }

    shaftAudio.playUfoWarpCue();
    this.playerVel.set(0, 0, 0);
    this.player.bodyPivot.visible = this.cameraMode === 'tactical';
    this.player.flashlight.intensity = this.getFlashlightPower();
    this.player.group.position.copy(this.playerPos);
    this.player.group.rotation.y = this.playerYaw;
    this.markVisitedAroundPlayer();
    this.updateHotelLightPool(0, this.playerPos.x, this.playerPos.z);
    this.renderer.domElement.focus({ preventScroll: true });
    this.emitHud();
  }

  private buildCoreWorld(initialInstalled = 0): void {
    this.clearCurrentLevel();
    this.setCameraFar(165);
    this.resetStandardLighting();
    this.hemiLight.intensity = 0.44;
    this.keyLight.color.setHex(0xcbd5e1);
    this.keyLight.intensity = 0.65;
    this.carriedItems = [];
    this.syncCarriedCargoVisuals();

    this.scene.background = new THREE.Color(0x02040b);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(0x02040b);
      this.scene.fog.density = 0.014;
    }

    const colliders: AABB[] = [];
    const regolithMat = new THREE.MeshStandardMaterial({
      map: this.textures.mineFloorMap,
      color: 0x64748b,
      roughness: 0.94,
      metalness: 0.06,
    });
    const moonRidgeMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.86,
      metalness: 0.16,
    });
    const baseMetalMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.36,
      metalness: 0.78,
    });
    const craterRimMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.92,
      metalness: 0.08,
    });
    const unlitPadMat = new THREE.MeshStandardMaterial({
      color: 0x0f766e,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.05,
      roughness: 0.3,
    });
    const plasmaMat = new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      emissive: 0x22d3ee,
      emissiveIntensity: 1.9,
      roughness: 0.18,
    });

    const deckGeo = new THREE.BoxGeometry(52, 0.38, 56);
    const ridgeSideGeo = new THREE.BoxGeometry(1.2, 2.4, 52);
    const ridgeEndGeo = new THREE.BoxGeometry(48, 2.4, 1.2);
    const lunarRingGeo = new THREE.RingGeometry(4.2, 5.2, 32);
    const spireColGeo = new THREE.CylinderGeometry(1.35, 1.85, 5.4, 12);
    const socketGeo = new THREE.CylinderGeometry(0.24, 0.28, 1.15, 10);
    const strutGeo = new THREE.BoxGeometry(1.15, 4.4, 1.15);
    const beaconGeo = new THREE.OctahedronGeometry(0.24, 0);
    const rodBeaconMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.94,
      depthTest: false,
    });
    const podBeaconMat = new THREE.MeshBasicMaterial({
      color: 0x4ade80,
      transparent: true,
      opacity: 0.94,
      depthTest: false,
    });
    const coinBeaconMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.92,
      depthTest: false,
    });

    this.levelDisposables.push(
      regolithMat,
      moonRidgeMat,
      baseMetalMat,
      craterRimMat,
      unlitPadMat,
      plasmaMat,
      deckGeo,
      ridgeSideGeo,
      ridgeEndGeo,
      lunarRingGeo,
      spireColGeo,
      socketGeo,
      strutGeo,
      beaconGeo,
      rodBeaconMat,
      podBeaconMat,
      coinBeaconMat,
    );

    const deck = new THREE.Mesh(deckGeo, regolithMat);
    deck.position.set(0, -0.19, -1);
    deck.receiveShadow = true;
    this.levelGroup.add(deck);

    // Cosmic starfield dome (220 twinkling star specks)
    const starGeo = new THREE.OctahedronGeometry(0.18, 0);
    const starMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    this.levelDisposables.push(starGeo, starMat);
    const starInst = new THREE.InstancedMesh(starGeo, starMat, 220);
    starInst.matrixAutoUpdate = false;
    for (let i = 0; i < 220; i++) {
      const th = (i * 2.39996) % (Math.PI * 2);
      const elev = 0.14 + ((i * 37) % 100) * 0.0085;
      const dist = 74 + (i % 5) * 6;
      const sy = Math.sin(elev) * dist;
      const horiz = Math.cos(elev) * dist;
      _dummy.position.set(Math.cos(th) * horiz, sy, Math.sin(th) * horiz);
      _dummy.rotation.set(i * 0.3, i * 0.7, 0);
      _dummy.scale.setScalar(0.6 + (i % 4) * 0.32);
      _dummy.updateMatrix();
      starInst.setMatrixAt(i, _dummy.matrix);
    }
    starInst.instanceMatrix.needsUpdate = true;
    starInst.computeBoundingSphere();
    this.levelGroup.add(starInst);

    // Giant Glowing Blue Earth suspended above THE MOON's northern horizon
    const earthGroup = new THREE.Group();
    earthGroup.position.set(-10, 24, -64);
    const earthOceanMat = new THREE.MeshStandardMaterial({
      color: 0x1d4ed8,
      emissive: 0x1e40af,
      emissiveIntensity: 0.72,
      roughness: 0.55,
    });
    const earthLandMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x15803d,
      emissiveIntensity: 0.45,
      roughness: 0.7,
    });
    const earthCloudMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.24,
    });
    const earthGeo = new THREE.SphereGeometry(9.6, 28, 22);
    const cloudGeo = new THREE.SphereGeometry(9.95, 24, 18);
    const landGeo = new THREE.SphereGeometry(3.2, 12, 10);
    this.levelDisposables.push(earthOceanMat, earthLandMat, earthCloudMat, earthGeo, cloudGeo, landGeo);

    const earthSphere = new THREE.Mesh(earthGeo, earthOceanMat);
    const earthClouds = new THREE.Mesh(cloudGeo, earthCloudMat);
    const continentA = new THREE.Mesh(landGeo, earthLandMat);
    continentA.scale.set(1.2, 0.85, 0.5);
    continentA.position.set(-2.4, 2.2, 7.6);
    const continentB = new THREE.Mesh(landGeo, earthLandMat);
    continentB.scale.set(0.9, 1.15, 0.45);
    continentB.position.set(3.2, -1.8, 7.2);
    earthGroup.add(earthSphere, continentA, continentB, earthClouds);
    this.levelGroup.add(earthGroup);
    this.moonEarthGroup = earthGroup;

    // Lunar crater rings scattered cleanly across the ground
    const craterRingGeo = new THREE.TorusGeometry(2.1, 0.22, 6, 18);
    this.levelDisposables.push(craterRingGeo);
    const craterCoords: Array<[number, number, number]> = [
      [-15.5, 19.0, 1.0],
      [15.5, 19.0, 1.1],
      [-7.0, 7.2, 0.75],
      [7.5, -6.5, 0.85],
      [-19.5, -14.5, 1.1],
      [19.5, -14.5, 0.95],
      [10.0, 18.0, 0.8],
      [-10.5, -20.0, 0.9],
    ];
    craterCoords.forEach(([cx, cz, sc]) => {
      const cr = new THREE.Mesh(craterRingGeo, craterRimMat);
      cr.rotation.x = Math.PI * 0.5;
      cr.scale.setScalar(sc);
      cr.position.set(cx, 0.04, cz);
      this.levelGroup.add(cr);
    });

    // Fallen arrival capsule/meteor lid near south landing spot (used by Ch7 -> Ch8 reveal)
    const fallenLidGroup = new THREE.Group();
    const fallenPlateGeo = new THREE.BoxGeometry(1.75, 0.1, 1.35);
    this.levelDisposables.push(fallenPlateGeo);
    const fallenPlate = new THREE.Mesh(fallenPlateGeo, baseMetalMat);
    fallenLidGroup.add(fallenPlate);
    fallenLidGroup.position.set(1.15, 0.08, 17.0);
    fallenLidGroup.rotation.set(0.06, 0.42, -0.08);
    this.levelGroup.add(fallenLidGroup);
    this.coreBrokenLidMesh = fallenLidGroup;

    // Perimeter low basalt moon ridges (no ceiling — open starry cosmos!)
    [-23.5, 23.5].forEach((wx) => {
      const sw = new THREE.Mesh(ridgeSideGeo, moonRidgeMat);
      sw.position.set(wx, 1.2, -1);
      this.levelGroup.add(sw);
      colliders.push({ minX: wx - 0.6, maxX: wx + 0.6, minZ: -27, maxZ: 25 });
    });
    [-25.5, 23.5].forEach((wz) => {
      const ew = new THREE.Mesh(ridgeEndGeo, moonRidgeMat);
      ew.position.set(0, 1.2, wz);
      this.levelGroup.add(ew);
      colliders.push({ minX: -24, maxX: 24, minZ: wz - 0.6, maxZ: wz + 0.6 });
    });

    // Glowing cyan energy ring around Central Lunar Beacon Spire
    const beaconRing = new THREE.Mesh(lunarRingGeo, unlitPadMat);
    beaconRing.rotation.x = -Math.PI / 2;
    beaconRing.position.set(0, 0.02, 0);
    this.levelGroup.add(beaconRing);

    // Central Lunar Fuel Beacon Spire at (0, 0)
    const spire = new THREE.Mesh(spireColGeo, baseMetalMat);
    spire.position.set(0, 2.7, 0);
    this.levelGroup.add(spire);
    colliders.push({ minX: -1.8, maxX: 1.8, minZ: -1.8, maxZ: 1.8 });

    // 4 Lunar Outpost Monolith Pillars around central ring
    const strutCoords: Array<[number, number]> = [
      [-9.5, 9.5],
      [9.5, 9.5],
      [-9.5, -9.5],
      [9.5, -9.5],
    ];
    strutCoords.forEach(([sx, sz]) => {
      const st = new THREE.Mesh(strutGeo, moonRidgeMat);
      st.position.set(sx, 2.2, sz);
      this.levelGroup.add(st);
      colliders.push({ minX: sx - 0.65, maxX: sx + 0.65, minZ: sz - 0.65, maxZ: sz + 0.65 });
    });

    // 3 Rocket Energy Cell Socket Pillars around Central Spire
    const clampedInit = Math.max(0, Math.min(this.coreRodsTotal, Math.floor(initialInstalled)));
    this.coreRodsInstalled = clampedInit;
    this.coreSocketMeshes = [];
    for (let i = 0; i < this.coreRodsTotal; i++) {
      const ang = (i / this.coreRodsTotal) * Math.PI * 2;
      const sx = Math.sin(ang) * 2.15;
      const sz = Math.cos(ang) * 2.15;
      const sock = new THREE.Mesh(socketGeo, i < clampedInit ? plasmaMat : unlitPadMat);
      sock.position.set(sx, 0.58, sz);
      this.levelGroup.add(sock);
      this.coreSocketMeshes.push(sock);
    }

    // 3 Lunar Energy Cells hidden across Moon perimeter sectors
    const rodCoords: Array<[number, number]> = [
      [-16.5, 4.0],
      [16.5, 4.0],
      [0.0, -14.5],
    ];
    this.coreRods = [];
    rodCoords.forEach(([rx, rz], idx) => {
      const collected = idx < clampedInit;
      const rodMesh = createCoreRodRig();
      rodMesh.position.set(rx, 0.85, rz);
      rodMesh.visible = !collected;
      this.collectGroupDisposables(rodMesh);
      this.levelGroup.add(rodMesh);

      const beacon = new THREE.Mesh(beaconGeo, rodBeaconMat);
      beacon.position.set(rx, 2.25, rz);
      beacon.renderOrder = 11;
      beacon.visible = false;
      this.levelGroup.add(beacon);

      this.coreRods.push({
        id: idx + 1,
        x: rx,
        y: 0.85,
        z: rz,
        collected,
        mesh: rodMesh,
        beacon,
      });
    });

    // North Lunar Escape Rocket at (0, 0, -22.2)
    const pod = createEscapePodRig();
    pod.group.position.set(0, 0, -22.2);
    if (this.coreRodsInstalled >= this.coreRodsTotal) {
      pod.statusMat.color.setHex(0x4ade80);
      pod.statusMat.emissive.setHex(0x22c55e);
      pod.doorMesh.position.y = 2.4;
    }
    this.collectGroupDisposables(pod.group);
    this.levelGroup.add(pod.group);
    this.coreEscapePodRig = pod;
    colliders.push({ minX: -1.65, maxX: 1.65, minZ: -24.2, maxZ: -22.6 });

    const podBeacon = new THREE.Mesh(beaconGeo, podBeaconMat);
    podBeacon.position.set(0, 4.2, -22.2);
    podBeacon.renderOrder = 12;
    podBeacon.visible = false;
    this.levelGroup.add(podBeacon);
    this.corePodBeacon = podBeacon;

    // Hidden THE HOTEL Landing Diorama (revealed in Stage 4 of Rocket-Back-to-Hotel ending!)
    const hotelDiorama = createMoonHotelDiorama();
    hotelDiorama.position.set(0, 0, -8.5);
    hotelDiorama.visible = false;
    this.collectGroupDisposables(hotelDiorama);
    this.levelGroup.add(hotelDiorama);
    this.moonHotelDiorama = hotelDiorama;

    // Instanced lunar crater barrier / moonbase outpost maze walls
    const coreMazeWalls: Array<[number, number, number, number]> = [
      [0, 12.8, 9.0, 1.0],
      [-13.5, 14.0, 0.9, 7.5],
      [13.5, 14.0, 0.9, 7.5],
      [-16.8, 7.8, 8.5, 0.9],
      [16.8, 7.8, 8.5, 0.9],
      [-12.8, -1.5, 0.9, 8.0],
      [12.8, -1.5, 0.9, 8.0],
      [-18.0, -8.5, 7.0, 0.9],
      [18.0, -8.5, 7.0, 0.9],
      [-6.4, -12.0, 0.9, 5.6],
      [6.4, -12.0, 0.9, 5.6],
      [-11.5, -17.5, 6.5, 0.9],
      [11.5, -17.5, 6.5, 0.9],
      [0, -18.0, 6.0, 0.9],
    ];
    const coreMazeGeo = new THREE.BoxGeometry(1, 2.8, 1);
    this.levelDisposables.push(coreMazeGeo);
    const coreMazeInst = new THREE.InstancedMesh(coreMazeGeo, moonRidgeMat, coreMazeWalls.length);
    coreMazeInst.matrixAutoUpdate = false;
    coreMazeWalls.forEach(([wx, wz, ww, wd], i) => {
      _dummy.position.set(wx, 1.4, wz);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(ww, 1, wd);
      _dummy.updateMatrix();
      coreMazeInst.setMatrixAt(i, _dummy.matrix);
      colliders.push({
        minX: wx - ww * 0.5,
        maxX: wx + ww * 0.5,
        minZ: wz - wd * 0.5,
        maxZ: wz + wd * 0.5,
      });
    });
    coreMazeInst.instanceMatrix.needsUpdate = true;
    coreMazeInst.computeBoundingSphere();
    this.levelGroup.add(coreMazeInst);

    // 8 Lunar Class Coins across Moon sectors
    const coreCoinCoords: Array<[number, number, number]> = [
      [-18.5, 16.5, 5],
      [18.5, 16.5, 5],
      [-19.5, -2.5, 6],
      [19.5, -2.5, 6],
      [-18.0, -18.0, 6],
      [18.0, -18.0, 6],
      [-5.8, -5.8, 7],
      [5.8, 5.8, 7],
    ];
    this.coreCoins = [];
    this.coreCoinsCollected = 0;
    this.coreCoinsTotal = coreCoinCoords.length;
    coreCoinCoords.forEach(([cx, cz, val], idx) => {
      const cMesh = this.hotelCache.spawnClassCoin(val);
      cMesh.position.set(cx, 0.78, cz);
      this.levelGroup.add(cMesh);

      const bMesh = new THREE.Mesh(beaconGeo, coinBeaconMat);
      bMesh.position.set(cx, 2.1, cz);
      bMesh.renderOrder = 10;
      bMesh.visible = false;
      this.levelGroup.add(bMesh);

      this.coreCoins.push({
        id: idx + 1,
        mesh: cMesh,
        beacon: bMesh,
        x: cx,
        y: 0.78,
        z: cz,
        value: val,
        collected: false,
      });
    });

    const lamps: GeneratedFloor['lamps'] = [
      { x: 0, z: 17.5, warmColor: 0x38bdf8, baseIntensity: 14 },
      { x: 0, z: 0, warmColor: 0x22d3ee, baseIntensity: 16 },
      { x: -16.5, z: 4.0, warmColor: 0x4ade80, baseIntensity: 13 },
      { x: 16.5, z: 4.0, warmColor: 0x4ade80, baseIntensity: 13 },
      { x: 0, z: -14.5, warmColor: 0x38bdf8, baseIntensity: 13 },
      { x: 0, z: -21.5, warmColor: 0x4ade80, baseIntensity: 16 },
    ];

    const colliderBuckets = new Map<string, AABB[]>();
    for (const c of colliders) {
      const minGx = Math.floor(c.minX / CELL_SIZE) - 1;
      const maxGx = Math.floor(c.maxX / CELL_SIZE) + 1;
      const minGz = Math.floor(c.minZ / CELL_SIZE) - 1;
      const maxGz = Math.floor(c.maxZ / CELL_SIZE) + 1;
      for (let gx = minGx; gx <= maxGx; gx++) {
        for (let gz = minGz; gz <= maxGz; gz++) {
          const bk = `${gx},${gz}`;
          const arr = colliderBuckets.get(bk) ?? [];
          arr.push(c);
          colliderBuckets.set(bk, arr);
        }
      }
    }

    this.currentLayout = {
      floor: 1,
      theme: 'core',
      quota: 0,
      cells: [],
      cellSet: new Set<string>(),
      colliders,
      colliderBuckets,
      wallSegments: [],
      pillars: [],
      tables: [],
      grates: [],
      pipes: [],
      lamps,
      doors: [],
      drawers: [],
      loot: [],
      coins: [],
      ladderPos: null,
    };
    if (!this.isSoftwareGl) {
      this.keyLight.position.set(12, 26, 12);
      this.keyLight.target.position.set(0, 0, -1);
      this.renderer.shadowMap.needsUpdate = true;
      this.renderer.compile(this.scene, this.camera);
    }
    this.flushPendingWorldEvents();
  }

  private enterMineAtDoor(doorFloor: number): void {
    const clampedDoor = Math.max(MINE_START_FLOOR, Math.min(FINAL_FLOOR, doorFloor));
    this.releasePointerLock();
    this.heldKeys.clear();
    this.isLookDragging = false;
    this.clickTarget = null;
    this.chapter = 2;
    this.runDeathCount = 0;
    this.runCrucifixDefenseCount = 0;
    this.endingTitle = null;
    this.floor = clampedDoor;
    this.credits = 0;
    this.upgrades = {
      capacityLevel: 0,
      speedLevel: 2,
      scannerLevel: 2,
      staminaLevel: 2,
    };
    this.refreshCachedUpgrades();
    if (this.floor > this.bestFloor) {
      this.bestFloor = this.floor;
      try {
        localStorage.setItem('deepshaft_best_floor', String(this.bestFloor));
      } catch {
        // ignore
      }
    }

    this.buildLevel(clampedDoor);
    const cp = this.currentLayout?.doorCheckpoints?.get(clampedDoor);
    if (cp) {
      this.playerPos.set(cp.x, 0, cp.z);
      this.playerYaw = cp.yaw;
      this.lookYaw = cp.yaw;
    } else {
      this.playerPos.set(0, 0, 4.8);
      this.playerYaw = 0;
      this.lookYaw = 0;
    }
    this.playerVel.set(0, 0, 0);
    this.lookPitch = -0.04;
    this.player.group.position.copy(this.playerPos);
    this.player.group.rotation.y = this.playerYaw;

    this.phase = 'exploring';
    this.floorBannerTimer = 3.2;
    this.cutsceneBlackout = 0;
    this.cutsceneInstantBlackout = false;
    this.cutsceneCollapseEyeY = 1.56;
    this.cutsceneCollapseRoll = 0;
    this.hidingCabinetId = null;
    this.flyrusState = 'idle';
    this.flyrusCooldown = 18 + Math.random() * 7.2;
    this.flyrusSpawnCount = 0;
    this.flyrusKilledPlayer = false;
    this.vissionState = 'idle';
    this.vissionWarningTimer = 0;
    this.vissionPassIdx = 0;
    this.vissionProgress = 0;
    this.vissionKilledPlayer = false;
    this.vissionCustomStart = null;
    this.vissionCustomEnd = null;
    this.vissionSpawnedThisRun = clampedDoor >= 70;
    this.minePlayerWpIdx = 0;
    this.mineChaseTriggered = false;
    this.mineChaseActive = false;
    this.mineChasePathIdx = 0;
    this.mineChaseStepTimer = 0;
    this.mineChaseCrucifixImmuneTimer = 0;
    this.ch2DrawersSinceCrucifix = 0;
    const wps = this.currentLayout?.mineWaypoints;
    this.vissionTriggerWp =
      wps && wps.length > 16
        ? Math.floor(wps.length * (0.35 + Math.random() * 0.34))
        : 9999;
    if (wps && wps.length > 0) {
      let bestIdx = 0;
      let bestDistSq = Infinity;
      for (let i = 0; i < wps.length; i++) {
        const dx = wps[i].x - this.playerPos.x;
        const dz = wps[i].z - this.playerPos.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = i;
        }
      }
      this.minePlayerWpIdx = bestIdx;
    }
    if (this.localNameTag) this.localNameTag.visible = false;
    this.levelGroup.visible = true;
    this.shaftGroup.visible = false;
    this.elevator.group.visible = clampedDoor === MINE_START_FLOOR;
    this.elevator.group.rotation.set(0, 0, 0);
    this.elevator.gateMesh.position.y = 3.08;
    this.elevator.beaconLight.color.setHex(0xff9b3d);
    this.player.bodyPivot.visible = this.cameraMode === 'tactical';
    this.player.flashlight.intensity = this.getFlashlightPower();
    this.renderer.domElement.focus({ preventScroll: true });
    shaftAudio.playElevatorArrive();
    if (clampedDoor === 70) {
      this.startMineChase70Cutscene();
    } else if (clampedDoor > 70 && clampedDoor < FINAL_FLOOR) {
      this.startMineSlowChase();
    } else {
      this.showToast(`THE MINE · 문 ${String(clampedDoor).padStart(3, '0')} — ${FINAL_FLOOR}번 문 너머 사다리로 탈출하세요!`);
    }
    this.emitHud();
  }

  public enterBlackoutHotel(initialPulled = 0): void {
    shaftAudio.stopRainLoop();
    shaftAudio.stopBlizzardLoop();
    shaftAudio.stopCartLoop();
    shaftAudio.stopChopperLoop();
    this.releasePointerLock();
    this.heldKeys.clear();
    this.isLookDragging = false;
    this.clickTarget = null;
    this.clearCurrentLevel();

    this.chapter = 4;
    this.runDeathCount = 0;
    this.runCrucifixDefenseCount = 0;
    this.endingTitle = null;
    this.floor = 1;
    this.credits = 0;
    this.carriedItems = [];
    this.carryoverValue = 0;
    this.hasHiddenKey = false;
    this.cartMounted = false;
    this.airfieldArrived = false;
    this.outCallerFound = false;
    this.gameOverReason = null;
    this.cutsceneSubtitle = null;
    this.cutsceneTitleCard = false;
    this.cutsceneInteractive = false;
    this.cutsceneBlackout = 0;
    this.cutsceneInstantBlackout = false;
    this.cutsceneCollapseEyeY = 1.56;
    this.cutsceneCollapseRoll = 0;
    if (this.localNameTag) this.localNameTag.visible = false;
    this.stamina = this.getClassDef().staminaMax;
    this.leversPulled = 0;
    this.powerRestored = false;
    this.blackoutElevatorHits = 0;
    this.blackoutElapsed = 0;
    this.syncCarriedCargoVisuals();

    const layout = generateBlackoutHotel(this.getActiveMultiplayerSeed(4, 1));
    this.currentLayout = layout;
    this.blackoutFlickerTimer = 6.5;
    if (this.hemiLight) this.hemiLight.intensity = 0.022;
    if (this.keyLight) this.keyLight.intensity = 0.015;
    this.scene.background = new THREE.Color(0x000102);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(0x000102);
      this.scene.fog.density = 0.148;
    }

    this.setCameraFar(42);
    this.exploredCellKeys.add('0,0');
    this.exploredCellKeys.add('0,1');
    this.renderGridLayout(layout, false, false);
    this.updateInteriorVisibilityCulling(true);

    // 1. Spawn the 3 Power Breaker Levers
    (layout.breakers ?? []).forEach((br) => {
      const rig = createBreakerLeverRig();
      rig.group.position.set(br.x, 0, br.z);
      rig.group.rotation.y = br.rotY;
      this.collectGroupDisposables(rig.group);
      this.levelGroup.add(rig.group);
      this.breakerRigs.set(br.id, { rig, inst: br });
    });

    // 2. Spawn the Familiar "THE HOTEL" Elevator in the recessed alcove (powered OFF during blackout)
    const bp = layout.banquetPos ?? { x: 0, z: 29.8 };
    const elevRig = createElevatorRig(this.textures);
    elevRig.group.position.set(bp.x, 0, bp.z);
    elevRig.group.rotation.y = Math.PI;
    elevRig.gateMesh.position.y = 1.15;
    elevRig.beaconLight.parent?.remove(elevRig.beaconLight);
    elevRig.beaconMat.emissiveIntensity = 0.08;
    elevRig.leverBulbMat.color.setHex(0x1f2937);
    elevRig.leverBulbMat.emissive.setHex(0x1f2937);
    elevRig.hopperPadMat.color.setHex(0x1f2937);
    this.collectGroupDisposables(elevRig.group);
    this.levelGroup.add(elevRig.group);
    this.blackoutElevatorRig = elevRig;

    // Optional Creator quick-jump pre-pulled levers
    if (initialPulled > 0) {
      const targetPull = Math.min(3, initialPulled);
      for (let i = 1; i <= targetPull; i++) {
        const entry = this.breakerRigs.get(i);
        if (entry) {
          entry.inst.pulled = true;
          entry.rig.handlePivot.rotation.x = 0.72;
          entry.rig.indicatorMat.color.setHex(0x86efac);
          entry.rig.indicatorMat.emissive.setHex(0x22c55e);
          entry.rig.beaconLight.color.setHex(0x22c55e);
          entry.rig.beaconLight.intensity = 9.5;
          if (layout.lamps[i - 1]) {
            layout.lamps[i - 1].baseIntensity = 14;
          }
          this.leversPulled += 1;
        }
      }
      if (this.leversPulled >= 3) {
        this.restoreBlackoutPower(false);
      }
    }

    this.elevator.group.visible = false;
    this.shaftGroup.visible = false;
    this.levelGroup.visible = true;
    this.phase = 'exploring';
    this.floorBannerTimer = 3.2;

    if (this.powerRestored) {
      this.playerPos.set(bp.x, 0, bp.z - 12.0);
      this.playerYaw = 0;
      this.lookYaw = 0;
    } else {
      this.playerPos.set(0, 0, 1.5);
      this.playerYaw = 0;
      this.lookYaw = 0;
    }
    this.playerVel.set(0, 0, 0);
    this.lookPitch = -0.02;
    this.player.group.position.copy(this.playerPos);
    this.player.group.rotation.y = this.playerYaw;
    this.player.bodyPivot.visible = this.cameraMode === 'tactical';
    this.player.flashlight.intensity = this.getFlashlightPower() * (this.powerRestored ? 1 : 0.65);
    this.updateHotelLightPool(0, this.playerPos.x, this.playerPos.z);
    this.markVisitedAroundPlayer();
    this.renderer.domElement.focus({ preventScroll: true });

    shaftAudio.playElevatorArrive();
    this.showToast(
      this.powerRestored
        ? '전력 복구! 아무도 없는 홀 안쪽의 익숙한 엘리베이터를 확인하세요'
        : 'THE BLACK OUT — 짙은 암흑 속 호텔 정전! 열쇠와 차단기 레버 3개를 찾으세요 (0/3)',
    );
    this.flushPendingWorldEvents();
    this.emitHud();
  }

  private restoreBlackoutPower(withAudio: boolean): void {
    this.powerRestored = true;
    this.setCameraFar(75);
    this.resetStandardLighting();
    this.scene.background = new THREE.Color(0x0f0907);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(0x0f0907);
      this.scene.fog.density = 0.028;
    }
    this.updateInteriorVisibilityCulling(true);
    if (this.currentLayout) {
      this.currentLayout.lamps.forEach((lp, idx) => {
        lp.baseIntensity = idx === 3 ? 22 : idx === 4 ? 20 : 16;
      });
    }
    if (this.blackoutElevatorRig) {
      this.blackoutElevatorRig.beaconMat.emissiveIntensity = 1.6;
      this.blackoutElevatorRig.beaconLight.color.setHex(0xffbe66);
      this.blackoutElevatorRig.beaconLight.intensity = 5.2;
      this.blackoutElevatorRig.leverBulbMat.color.setHex(0x10b981);
      this.blackoutElevatorRig.leverBulbMat.emissive.setHex(0x10b981);
      this.blackoutElevatorRig.hopperPadMat.color.setHex(0x10b981);
    }
    if (withAudio) {
      shaftAudio.playPowerRestore();
      shaftAudio.playElevatorArrive();
      const bp = this.currentLayout?.banquetPos ?? { x: 0, z: 29.8 };
      this.spawnBurst(bp.x, 2.2, bp.z - 1.8, 0xfbbf24, 28);
      this.shakeIntensity = 0.2;
      this.showToast('전력 복구 완료! 하지만 아무도 없습니다... 안쪽의 익숙한 호텔 엘리베이터를 확인하세요');
    }
  }

  public startNewGame(): void {
    this.startChapter(this.chapter);
  }

  public exitPointerLockForUi(): void {
    this.heldKeys.clear();
    this.isLookDragging = false;
    this.releasePointerLock();
  }

  public teleportToFloor(targetFloor: number): void {
    shaftAudio.stopRainLoop();
    shaftAudio.stopBlizzardLoop();
    shaftAudio.stopCartLoop();
    shaftAudio.stopChopperLoop();
    const clamped = Math.max(1, Math.min(FINAL_FLOOR, Math.floor(targetFloor)));
    this.releasePointerLock();
    this.heldKeys.clear();
    this.isLookDragging = false;
    this.clickTarget = null;
    this.carriedItems = [];
    this.carryoverValue = 0;
    this.hasHiddenKey = false;
    this.crucifixCount = 0;
    this.bandageCount = 0;
    this.equippedItem = 'none';
    setRigEquippedProp(this.player, 'none');
    this.deathEncroachProgress = 0;
    this.deathSkullProgress = 0;
    this.cartMounted = false;
    this.airfieldArrived = false;
    this.gameOverReason = null;
    this.cutsceneSubtitle = null;
    this.cutsceneTitleCard = false;
    this.cutsceneInteractive = false;
    this.cutsceneBlackout = 0;
    this.cutsceneInstantBlackout = false;
    this.cutsceneCollapseEyeY = 1.56;
    this.cutsceneCollapseRoll = 0;
    if (this.localNameTag) this.localNameTag.visible = false;
    this.stamina = this.getClassDef().staminaMax;

    if (clamped >= MINE_START_FLOOR) {
      this.enterMineAtDoor(clamped);
      return;
    }

    this.chapter = 1;
    if (
      clamped >= HOTEL_FINAL_FLOOR &&
      this.upgrades.capacityLevel === 0 &&
      this.upgrades.speedLevel === 0 &&
      this.upgrades.scannerLevel === 0 &&
      this.upgrades.staminaLevel === 0
    ) {
      this.upgrades = {
        capacityLevel: 3,
        speedLevel: 2,
        scannerLevel: 2,
        staminaLevel: 2,
      };
      this.refreshCachedUpgrades();
      this.credits = Math.max(this.credits, 350);
    }

    this.elevator.group.visible = true;
    this.elevator.group.rotation.set(0, 0, 0);
    this.elevator.beaconLight.color.setHex(0xffbe66);
    this.elevator.cables.forEach((c) => {
      c.visible = true;
      c.position.y = 12.6;
    });
    this.player.flashlight.intensity = this.getFlashlightPower();
    this.renderer.domElement.focus({ preventScroll: true });
    this.beginFloorDescent(clamped);
  }

  private beginFloorDescent(nextFloor: number): void {
    if (nextFloor === HOTEL_FINAL_FLOOR) {
      this.startFloor50CrashCutscene();
      return;
    }

    this.floor = nextFloor;
    this.chapter = nextFloor >= MINE_START_FLOOR ? 2 : 1;
    if (this.floor > this.bestFloor) {
      this.bestFloor = this.floor;
      try {
        localStorage.setItem('deepshaft_best_floor', String(this.bestFloor));
      } catch {
        // ignore
      }
    }
    this.phase = 'descending';
    this.descentTimer = 1.1;
    this.floorBannerTimer = 3.3;
    this.playerPos.set(0, 0, 0.35);
    this.playerVel.set(0, 0, 0);
    this.playerYaw = 0;
    this.lookYaw = 0;
    this.lookPitch = -0.06;
    this.clickTarget = null;
    this.player.group.position.copy(this.playerPos);
    this.player.group.rotation.y = 0;

    this.buildLevel(this.floor);
    this.levelGroup.visible = false;
    this.shaftGroup.visible = true;
    this.shaftMat.map = this.chapter === 2 ? this.textures.mineWallMap : this.textures.wallPanelMap;
    this.shaftMat.color.setHex(this.chapter === 2 ? 0x3a404c : 0x3b221a);
    this.shaftMat.needsUpdate = true;
    this.elevator.gateMesh.position.y = 1.15;

    shaftAudio.playDescentStart();
    this.showToast(
      this.chapter === 2
        ? `THE MINE — FLOOR ${this.floor} 이동 중...`
        : `THE HOTEL — FLOOR ${this.floor} 이동 중...`,
    );
    this.emitHud();
  }

  private resetCutsceneCapture(): void {
    this.cutsceneCaptureKey = '';
    this.cutsceneCapX = this.playerPos.x;
    this.cutsceneCapY = this.cutsceneCollapseEyeY;
    this.cutsceneCapZ = this.playerPos.z;
    this.cutsceneCapYaw = this.lookYaw;
    this.cutsceneCapPitch = this.lookPitch;
    this.cutsceneCapRoll = this.cutsceneCollapseRoll;
    this.cutsceneStepWeight = 0;
    this.cutsceneWalkPhase = 0;
    this.csArmsVisibleAlpha = 0;
  }

  private beginCutsceneStage(key: string): boolean {
    if (this.cutsceneCaptureKey === key) return false;
    this.cutsceneCaptureKey = key;
    this.cutsceneCapX = this.playerPos.x;
    this.cutsceneCapY = this.cutsceneCollapseEyeY;
    this.cutsceneCapZ = this.playerPos.z;
    this.cutsceneCapYaw = this.lookYaw;
    this.cutsceneCapPitch = this.lookPitch;
    this.cutsceneCapRoll = this.cutsceneCollapseRoll;
    return true;
  }

  private startFloor50CrashCutscene(): void {
    this.floor = HOTEL_FINAL_FLOOR;
    this.chapter = 1;
    if (this.floor > this.bestFloor) {
      this.bestFloor = this.floor;
      try {
        localStorage.setItem('deepshaft_best_floor', String(this.bestFloor));
      } catch {
        // ignore
      }
    }
    this.clearedChapters.add(1);
    this.saveClearedChapters();

    this.phase = 'cutscene';
    this.cutsceneMode = 'crash50';
    this.cutsceneElapsed = 0;
    this.cutsceneStage = 0;
    this.cutsceneSubtitle = null;
    this.cutsceneTitleCard = false;
    this.cutsceneCrashBuilt = false;
    this.cutsceneBlackout = 0;
    this.cutsceneInstantBlackout = false;
    this.cutsceneInteractive = false;
    this.cutsceneCollapseEyeY = 1.56;
    this.cutsceneCollapseRoll = 0;
    this.cutsceneFovOffset = 0;
    this.cutsceneVignette = 0.45;
    this.cutsceneImpactFlash = 0;
    this.cutsceneHandMode = 'none';
    this.cutsceneHandProgress = 0;
    this.cutsceneStepCount = 0;
    this.cutsceneWalkSpeed = 0;
    this.resetCutsceneCapture();
    this.floorBannerTimer = 0;
    this.heldKeys.clear();
    this.clickTarget = null;

    this.playerPos.set(0, 0, 0.35);
    this.playerVel.set(0, 0, 0);
    this.playerYaw = 0;
    this.lookYaw = 0.08;
    this.lookPitch = 0.05;
    this.player.group.position.copy(this.playerPos);
    this.player.group.rotation.y = 0;

    this.levelGroup.visible = false;
    this.shaftGroup.visible = true;
    this.shaftMat.map = this.textures.wallPanelMap;
    this.shaftMat.color.setHex(0x3b221a);
    this.shaftMat.needsUpdate = true;
    this.elevator.group.visible = true;
    this.elevator.gateMesh.position.y = 1.15;
    this.elevator.group.rotation.set(0, 0, 0);
    this.elevator.cables.forEach((c) => {
      c.visible = true;
      c.position.y = 12.6;
    });

    shaftAudio.playDescentStart();
    this.emitHud();
  }

  private startChapter2EscapeCutscene(): void {
    this.mineChaseActive = false;
    if (this.mineChaserRig) this.mineChaserRig.group.visible = false;
    const lp = this.currentLayout?.ladderPos;
    this.bestFloor = FINAL_FLOOR;
    try {
      localStorage.setItem('deepshaft_best_floor', String(this.bestFloor));
    } catch {
      // ignore
    }

    this.phase = 'cutscene';
    this.cutsceneMode = 'escape100';
    this.cutsceneElapsed = 0;
    this.cutsceneStage = 0;
    this.cutsceneSubtitle = null;
    this.cutsceneTitleCard = false;
    this.cutsceneCrashBuilt = false;
    this.cutsceneBlackout = 0;
    this.cutsceneInstantBlackout = false;
    this.cutsceneInteractive = false;
    this.cutsceneCollapseEyeY = 1.56;
    this.cutsceneCollapseRoll = 0;
    this.cutsceneFovOffset = 0;
    this.cutsceneVignette = 0.42;
    this.cutsceneImpactFlash = 0;
    this.cutsceneHandMode = 'none';
    this.cutsceneHandProgress = 0;
    this.cutsceneStepCount = 0;
    this.cutsceneWalkSpeed = 0;
    this.resetCutsceneCapture();
    this.ladderStepCount = 0;
    this.rainIntensity = 0;
    this.floorBannerTimer = 0;
    this.heldKeys.clear();
    this.isLookDragging = false;
    this.clickTarget = null;
    this.releasePointerLock();

    if (lp) {
      // Position player right in front of the Escape Ladder facing it
      const backX = Math.sin(lp.rotY);
      const backZ = Math.cos(lp.rotY);
      this.playerPos.set(lp.x + backX * 0.72, 0, lp.z + backZ * 0.72);
      this.lookYaw = lp.rotY + Math.PI;
    }
    this.playerVel.set(0, 0, 0);
    this.playerYaw = this.lookYaw;
    this.lookPitch = 0.35;
    this.player.group.position.copy(this.playerPos);
    this.player.group.rotation.y = this.playerYaw;
    this.emitHud();
  }

  private startChapter3HelicopterEndingCutscene(): void {
    shaftAudio.stopCartLoop();
    this.outCallerFound = true;
    this.phase = 'cutscene';
    this.cutsceneMode = 'plane3';
    this.cutsceneElapsed = 0;
    this.cutsceneStage = 0;
    this.cutsceneSubtitle = null;
    this.cutsceneTitleCard = false;
    this.cutsceneCrashBuilt = false;
    this.cutsceneBlackout = 0;
    this.cutsceneInstantBlackout = false;
    this.cutsceneInteractive = false;
    this.cutsceneCollapseEyeY = 1.56;
    this.cutsceneCollapseRoll = 0;
    this.cutsceneFovOffset = 0;
    this.cutsceneVignette = 0.42;
    this.cutsceneImpactFlash = 0;
    this.cutsceneHandMode = 'none';
    this.cutsceneHandProgress = 0;
    this.cutsceneStepCount = 0;
    this.cutsceneWalkSpeed = 0;
    this.resetCutsceneCapture();
    this.floorBannerTimer = 0;
    this.heldKeys.clear();
    this.isLookDragging = false;
    this.clickTarget = null;
    this.releasePointerLock();
    this.player.bodyPivot.visible = false;
    this.player.flashlight.intensity = this.flashlightOn ? 22 : 0;

    // Ignite the clearing perimeter flares & boost Caller beacon
    if (this.outFlareGreenMat) {
      for (let i = 0; i < this.outFlareBeacons.length; i++) {
        this.outFlareBeacons[i].material = this.outFlareGreenMat;
      }
    }
    if (this.outCallerRig) {
      this.outCallerRig.screenMat.color.setHex(0x4ade80);
      this.outCallerRig.screenMat.emissive.setHex(0x22c55e);
      this.outCallerRig.antennaBeaconMat.color.setHex(0xfef08a);
      this.outCallerRig.antennaBeaconMat.emissive.setHex(0xf59e0b);
      this.outCallerRig.beaconLight.color.setHex(0x22c55e);
      this.outCallerRig.beaconLight.intensity = 16;
    }
    if (this.currentLayout?.lamps[6]) {
      this.currentLayout.lamps[6].warmColor = 0x22c55e;
      this.currentLayout.lamps[6].baseIntensity = 16;
    }

    // Spawn Rescue Helicopter high in the rainy night sky ready to descend into the clearing
    const chopper = createRescueHelicopterRig();
    chopper.group.rotation.order = 'YXZ';
    chopper.group.position.set(this.outCallerPos.x - 10, 28, this.outCallerPos.z - 22);
    chopper.group.rotation.set(0.1, -Math.PI * 0.35, 0);
    this.collectGroupDisposables(chopper.group);
    this.levelGroup.add(chopper.group);
    this.rescueChopperRig = chopper;

    this.playerPos.set(this.outCallerPos.x + 0.95, 0, this.outCallerPos.z + 2.2);
    this.lookYaw = Math.PI - 0.18;
    this.lookPitch = 0.08;
    shaftAudio.playCallerSignal();
    shaftAudio.startChopperLoop();
    shaftAudio.updateChopperLoop(0.15);
    this.spawnBurst(this.outCallerPos.x, 2.38, this.outCallerPos.z - 0.14, 0x22d3ee, 28);
    this.spawnBurst(this.outCallerPos.x, 2.5, this.outCallerPos.z - 0.14, 0x4ade80, 18);
    this.emitHud();
  }

  private startChapter4BlackoutEndingCutscene(): void {
    this.phase = 'cutscene';
    this.cutsceneMode = 'blackout4';
    this.cutsceneElapsed = 0;
    this.cutsceneStage = 0;
    this.cutsceneSubtitle = null;
    this.cutsceneTitleCard = false;
    this.cutsceneCrashBuilt = false;
    this.cutsceneBlackout = 0;
    this.cutsceneInstantBlackout = false;
    this.cutsceneInteractive = false;
    this.cutsceneCollapseEyeY = 1.56;
    this.cutsceneCollapseRoll = 0;
    this.cutsceneFovOffset = 0;
    this.cutsceneVignette = 0.42;
    this.cutsceneImpactFlash = 0;
    this.cutsceneHandMode = 'none';
    this.cutsceneHandProgress = 0;
    this.cutsceneStepCount = 0;
    this.cutsceneWalkSpeed = 0;
    this.resetCutsceneCapture();
    this.floorBannerTimer = 0;
    this.heldKeys.clear();
    this.isLookDragging = false;
    this.clickTarget = null;
    this.releasePointerLock();
    this.player.bodyPivot.visible = false;
    this.player.flashlight.intensity = 0;
    this.playerPos.set(0, 0, 19.6);
    this.lookYaw = Math.PI;
    this.lookPitch = -0.02;
    if (this.blackoutElevatorRig) {
      this.blackoutElevatorRig.gateMesh.position.y = 1.15;
    }
    shaftAudio.playHeartbeat();
    this.emitHud();
  }

  private startChapter5AscentEndingCutscene(): void {
    this.phase = 'cutscene';
    this.cutsceneMode = 'ascent1';
    this.cutsceneElapsed = 0;
    this.cutsceneStage = 0;
    this.cutsceneSubtitle = null;
    this.cutsceneTitleCard = false;
    this.cutsceneCrashBuilt = false;
    this.cutsceneBlackout = 0;
    this.cutsceneInstantBlackout = false;
    this.cutsceneInteractive = false;
    this.cutsceneCollapseEyeY = 1.56;
    this.cutsceneCollapseRoll = 0;
    this.cutsceneFovOffset = 0;
    this.cutsceneVignette = 0.42;
    this.cutsceneImpactFlash = 0;
    this.cutsceneHandMode = 'none';
    this.cutsceneHandProgress = 0;
    this.cutsceneStepCount = 0;
    this.cutsceneWalkSpeed = 0;
    this.resetCutsceneCapture();
    this.floorBannerTimer = 0;
    this.floor = 1;
    this.heldKeys.clear();
    this.isLookDragging = false;
    this.clickTarget = null;
    this.releasePointerLock();
    this.player.bodyPivot.visible = false;
    this.player.flashlight.intensity = 0;

    this.playerPos.set(0, 0, 0.35);
    this.playerVel.set(0, 0, 0);
    this.lookYaw = 0;
    this.lookPitch = 0.02;

    this.levelGroup.visible = false;
    this.shaftGroup.visible = true;
    this.shaftMat.map = this.textures.wallPanelMap;
    this.shaftMat.color.setHex(0x1f362d);
    this.shaftMat.needsUpdate = true;
    this.elevator.group.visible = true;
    this.elevator.gateMesh.position.y = 1.15;
    this.elevator.beaconLight.color.setHex(0x34d399);

    shaftAudio.playDescentStart();
    this.emitHud();
  }

  private startChapter6RooftopEndingCutscene(): void {
    this.phase = 'cutscene';
    this.cutsceneMode = 'rooftop6';
    this.cutsceneElapsed = 0;
    this.cutsceneStage = 0;
    this.cutsceneSubtitle = null;
    this.cutsceneTitleCard = false;
    this.cutsceneCrashBuilt = false;
    this.cutsceneBlackout = 0;
    this.cutsceneInstantBlackout = false;
    this.cutsceneInteractive = false;
    this.cutsceneCollapseEyeY = 1.56;
    this.cutsceneCollapseRoll = 0;
    this.cutsceneFovOffset = 0;
    this.cutsceneVignette = 0.42;
    this.cutsceneImpactFlash = 0;
    this.cutsceneHandMode = 'none';
    this.cutsceneHandProgress = 0;
    this.cutsceneStepCount = 0;
    this.cutsceneWalkSpeed = 0;
    this.resetCutsceneCapture();
    this.floorBannerTimer = 0;
    this.heldKeys.clear();
    this.isLookDragging = false;
    this.clickTarget = null;
    this.releasePointerLock();
    this.player.bodyPivot.visible = false;
    this.player.flashlight.intensity = this.flashlightOn ? 18 : 0;

    this.playerPos.set(0, 0, -25.2);
    this.playerVel.set(0, 0, 0);
    this.lookYaw = Math.PI;
    this.lookPitch = 0.02;
    this.spawnBurst(0, 1.4, -27.2, 0x38bdf8, 18);
    shaftAudio.playDoorToggle(true);
    this.emitHud();
  }

  private startChapter7SewerEndingCutscene(): void {
    this.phase = 'cutscene';
    this.cutsceneMode = 'sewer7';
    this.cutsceneElapsed = 0;
    this.cutsceneStage = 0;
    this.cutsceneSubtitle = null;
    this.cutsceneTitleCard = false;
    this.cutsceneCrashBuilt = false;
    this.cutsceneBlackout = 0;
    this.cutsceneInstantBlackout = false;
    this.cutsceneInteractive = false;
    this.cutsceneCollapseEyeY = 1.44;
    this.cutsceneCollapseRoll = 0;
    this.cutsceneFovOffset = -2;
    this.cutsceneVignette = 0.46;
    this.cutsceneImpactFlash = 0;
    this.cutsceneHandMode = 'reach_hatch';
    this.cutsceneHandProgress = 0;
    this.cutsceneStepCount = 0;
    this.cutsceneWalkSpeed = 0;
    this.resetCutsceneCapture();
    this.floorBannerTimer = 0;
    this.heldKeys.clear();
    this.isLookDragging = false;
    this.clickTarget = null;
    this.releasePointerLock();
    this.player.bodyPivot.visible = false;
    this.player.flashlight.intensity = this.flashlightOn ? 24 : 0;

    this.playerPos.set(0, 0, -22.35);
    this.playerVel.set(0, 0, 0);
    this.playerYaw = Math.PI;
    this.lookYaw = Math.PI;
    this.lookPitch = -0.42;
    this.spawnBurst(0, 0.45, -24.2, 0x4ade80, 26);
    shaftAudio.playVentCreakSteam();
    this.emitHud();
  }

  private startChapter8CoreEndingCutscene(): void {
    this.phase = 'cutscene';
    this.cutsceneMode = 'core8';
    this.cutsceneElapsed = 0;
    this.cutsceneStage = 0;
    this.cutsceneSubtitle = null;
    this.cutsceneTitleCard = false;
    this.cutsceneCrashBuilt = false;
    this.cutsceneBlackout = 0;
    this.cutsceneInstantBlackout = false;
    this.cutsceneInteractive = false;
    this.cutsceneCollapseEyeY = 1.56;
    this.cutsceneCollapseRoll = 0;
    this.cutsceneFovOffset = 0;
    this.cutsceneVignette = 0.42;
    this.cutsceneImpactFlash = 0;
    this.cutsceneHandMode = 'walk';
    this.cutsceneHandProgress = 0;
    this.cutsceneStepCount = 0;
    this.cutsceneWalkSpeed = 4.2;
    this.floorBannerTimer = 0;
    this.heldKeys.clear();
    this.isLookDragging = false;
    this.clickTarget = null;
    this.releasePointerLock();
    this.player.bodyPivot.visible = false;
    this.player.flashlight.intensity = this.flashlightOn ? 16 : 0;

    this.playerPos.set(0, 0, -18.8);
    this.playerVel.set(0, 0, 0);
    this.lookYaw = Math.PI;
    this.lookPitch = 0.04;
    this.resetCutsceneCapture();
    this.spawnBurst(0, 1.4, -21.0, 0x38bdf8, 22);
    shaftAudio.playUnlock();
    this.emitHud();
  }

  private releasePointerLock(): void {
    if (document.pointerLockElement === this.renderer?.domElement) {
      try {
        document.exitPointerLock();
      } catch {
        // ignore
      }
    }
    this.isPointerLocked = false;
  }

  public pauseGame(): void {
    if (this.phase === 'exploring' || this.phase === 'descending') {
      shaftAudio.stopCartLoop();
      shaftAudio.stopChopperLoop();
      shaftAudio.stopBlizzardLoop();
      this.pausedFromPhase = this.phase;
      this.phase = 'paused';
      this.heldKeys.clear();
      this.isLookDragging = false;
      this.releasePointerLock();
      this.emitHud();
    }
  }

  public resumeGame(): void {
    if (this.phase === 'paused') {
      this.phase = this.pausedFromPhase === 'descending' && this.descentTimer > 0 ? 'descending' : 'exploring';
      this.clock.getDelta();
      this.renderer.domElement.focus({ preventScroll: true });
      this.emitHud();
    }
  }

  public toggleMute(): void {
    shaftAudio.toggleMute();
    this.emitHud();
  }

  public toggleCameraMode(): void {
    this.cameraMode = this.cameraMode === 'tactical' ? 'visor' : 'tactical';
    this.player.bodyPivot.visible = this.cameraMode === 'tactical';
    if (this.localNameTag) {
      this.localNameTag.visible = this.phase === 'lobby' && this.cameraMode === 'tactical';
    }
    this.clickTarget = null;
    if (this.cameraMode === 'tactical') {
      this.releasePointerLock();
      this.cameraSpringDist = (this.phase === 'descending' ? 9.8 : 13.6) * this.thirdPersonZoom;
    }
    this.showToast(
      this.cameraMode === 'visor'
        ? '1인칭 시점'
        : '3인칭 시점 (드래그: 회전·각도 / 휠·핀치: 줌)',
    );
    this.emitHud();
  }

  public toggleFlashlight(): void {
    this.flashlightOn = !this.flashlightOn;
    const blackMult = this.chapter === 4 && !this.powerRestored ? 0.65 : 1;
    this.player.flashlight.intensity =
      this.phase === 'lobby'
        ? this.flashlightOn
          ? 42
          : 0
        : this.getFlashlightPower() * blackMult;
    this.emitHud();
  }

  public triggerScannerPulse(): void {
    if (this.phase !== 'exploring') return;
    if (this.chapter === 2) {
      this.showToast(`THE MINE에서는 서랍장과 클래스코인 방을 수색하고 문 ${FINAL_FLOOR}으로 탈출하세요`);
      return;
    }
    if (this.chapter === 4) {
      this.showToast('THE BLACK OUT — 서쪽·동쪽·북쪽 방에서 차단기 레버 3개를 찾으세요');
      return;
    }
    if (this.scannerCooldown > 0) {
      shaftAudio.playError();
      return;
    }
    const baseCd = Math.max(1.8, 3.8 - this.upgrades.scannerLevel * 0.45);
    this.scannerCooldown = baseCd * this.getClassDef().scannerCooldownMult;
    this.scannerWaveTimer = 0.01;
    this.scannerRevealTimer = 3.8 + this.upgrades.scannerLevel * 0.9;
    this.scannerRing.position.set(this.playerPos.x, 0.06, this.playerPos.z);
    this.scannerRing.scale.setScalar(0.5);
    this.scannerRing.visible = true;
    shaftAudio.playScannerPing();
    this.unlockBadge('scanner_pro', true);
    this.showToast(
      this.chapter === 8
        ? '음파 스캐너 가동 — 에너지 셀·로켓·코인 위치 표시'
        : this.chapter === 7
          ? '음파 스캐너 가동 — 배수 밸브·탈출 해치·코인 위치 표시'
          : this.chapter === 6
            ? '음파 스캐너 가동 — 동결 발전기·케이블카 승강장·코인 위치 표시'
            : this.chapter === 3
              ? '음파 스캐너 가동 — 숲 속 헬리콥터 호출기와 코인 위치 표시'
              : this.chapter === 5
                ? '음파 스캐너 가동 — 주변 연료통과 숨겨진 기어 위치 표시'
                : '음파 스캐너 가동 — 주변 음식 위치 표시',
    );
    this.emitHud();
  }

  private findNearestBreaker(maxRadius: number): { rig: BreakerLeverRig; inst: BreakerLeverInstance } | null {
    let best: { rig: BreakerLeverRig; inst: BreakerLeverInstance } | null = null;
    let bestScore = Infinity;
    const fwdX = Math.sin(this.lookYaw);
    const fwdZ = Math.cos(this.lookYaw);

    this.breakerRigs.forEach((entry) => {
      if (entry.inst.pulled) return;
      const dx = entry.inst.x - this.playerPos.x;
      const dz = entry.inst.z - this.playerPos.z;
      const d = Math.hypot(dx, dz);
      if (d < maxRadius) {
        let score = d;
        if (this.cameraMode === 'visor' && d > 0.05) {
          const dot = (dx * fwdX + dz * fwdZ) / d;
          score -= dot * 0.8;
        }
        if (score < bestScore) {
          bestScore = score;
          best = entry;
        }
      }
    });
    return best;
  }

  public performContextAction(): void {
    if (this.phase === 'lobby') {
      return;
    }

    if (this.phase !== 'exploring' || !this.currentLayout) return;

    if (this.chapter === 4) {
      const bp = this.currentLayout.banquetPos;
      if (
        bp &&
        Math.abs(this.playerPos.x - bp.x) < 2.6 &&
        this.playerPos.z > bp.z - 5.2 &&
        this.playerPos.z < bp.z + 2.2
      ) {
        if (this.powerRestored) {
          this.startChapter4BlackoutEndingCutscene();
          return;
        }
        if (this.leversPulled === 0) {
          this.blackoutElevatorHits += 1;
          this.triggerHandAction('door');
          shaftAudio.playDoorToggle(false);
          this.spawnBurst(bp.x, 1.2, bp.z - 1.9, 0x64748b, 6);
          this.showToast('정전된 엘리베이터는 작동하지 않습니다');
          this.emitHud();
          return;
        }
      }

      const nearBreaker = this.findNearestBreaker(2.7);
      if (nearBreaker) {
        const { rig, inst } = nearBreaker;
        inst.pulled = true;
        this.leversPulled += 1;
        rig.indicatorMat.color.setHex(0x86efac);
        rig.indicatorMat.emissive.setHex(0x22c55e);
        rig.beaconLight.color.setHex(0x22c55e);
        rig.beaconLight.intensity = 9.5;
        if (this.currentLayout.lamps[inst.id - 1]) {
          this.currentLayout.lamps[inst.id - 1].baseIntensity = 14;
        }
        this.actionHop = 1.0;
        this.triggerHandAction('door');
        this.shakeIntensity = 0.16;
        this.spawnBurst(inst.x, 1.5, inst.z, 0x22c55e, 22);
        shaftAudio.playBreakerThrow(this.leversPulled);
        this.mp.sendWorldEvent('breaker', `breaker:${inst.id}`, this.chapter, this.floor, {
          id: inst.id,
        });
        if (this.leversPulled >= 3) {
          this.restoreBlackoutPower(true);
        } else {
          this.showToast(`${inst.zoneName} 전력 복구! (레버 ${this.leversPulled}/3)`);
        }
        this.emitHud();
        return;
      }

      const nearCoin = this.findNearestCoin(2.35);
      if (nearCoin) {
        this.pickupCoin(nearCoin);
        return;
      }
      const nearDrawer = this.findNearestDrawer(2.25);
      if (nearDrawer) {
        this.openDrawer(nearDrawer);
        return;
      }
      const nearDoor = this.findNearestDoor(2.55);
      if (nearDoor) {
        this.interactDoor(nearDoor);
      }
      return;
    }

    if (this.chapter === 3) {
      if (!this.outCallerFound && this.outCallerRig) {
        const distCaller = Math.hypot(
          this.playerPos.x - this.outCallerPos.x,
          this.playerPos.z - this.outCallerPos.z,
        );
        if (distCaller < 3.4) {
          this.actionHop = 1.0;
          this.triggerHandAction('pickup');
          this.startChapter3HelicopterEndingCutscene();
          return;
        }
      }

      let bestCoin: (typeof this.outForestCoins)[number] | null = null;
      let bestDist = Infinity;
      for (const fc of this.outForestCoins) {
        if (fc.collected) continue;
        const d = Math.hypot(fc.x - this.playerPos.x, fc.z - this.playerPos.z);
        if (d < 2.55 && d < bestDist) {
          bestDist = d;
          bestCoin = fc;
        }
      }
      if (bestCoin) {
        bestCoin.collected = true;
        bestCoin.mesh.visible = false;
        bestCoin.beacon.visible = false;
        this.outCoinsCollected += 1;
        if (this.outCoinsCollected >= 3) {
          this.unlockBadge('speed_driver', true);
        }
        this.actionHop = 1.0;
        this.triggerHandAction('pickup');
        const gained = this.awardClassCoins(bestCoin.value, bestCoin.x, bestCoin.y, bestCoin.z);
        this.showToast(`숲 클래스코인 +${gained} 획득! (${this.outCoinsCollected}/${this.outCoinsTotal})`);
        this.emitHud();
        return;
      }

      this.showToast('숲 속 어딘가의 헬리콥터 호출기를 찾아 [E]를 누르세요 ([Q] 스캐너)');
      return;
    }

    if (this.chapter === 6) {
      if (
        this.rooftopGeneratorsActive >= this.rooftopGeneratorsTotal &&
        Math.abs(this.playerPos.x) < 2.6 &&
        this.playerPos.z < -23.5
      ) {
        this.actionHop = 1.0;
        this.triggerHandAction('door');
        this.startChapter6RooftopEndingCutscene();
        return;
      }

      let bestGen: (typeof this.rooftopGenerators)[number] | null = null;
      let bestGenDist = Infinity;
      for (const gen of this.rooftopGenerators) {
        if (gen.active) continue;
        const d = Math.hypot(gen.x - this.playerPos.x, gen.z - this.playerPos.z);
        if (d < 3.1 && d < bestGenDist) {
          bestGenDist = d;
          bestGen = gen;
        }
      }
      if (bestGen) {
        if (bestGen.crankCooldown > 0) {
          shaftAudio.playError();
          this.showToast(`${bestGen.zoneName} 예열 중... (${bestGen.crankProgress}/3)`);
          return;
        }
        bestGen.crankProgress += 1;
        bestGen.crankCooldown = 0.65;
        bestGen.rig.leverPivot.rotation.z = -0.35 + (bestGen.crankProgress / 3) * 1.0;
        this.actionHop = 1.0;
        this.triggerHandAction('door');
        this.shakeIntensity = 0.14;
        this.spawnBurst(bestGen.x, 1.3, bestGen.z, 0x38bdf8, 18);

        if (bestGen.crankProgress < 3) {
          shaftAudio.playBreakerThrow(bestGen.crankProgress);
          this.showToast(
            `${bestGen.zoneName} 시동 크랭크 ${bestGen.crankProgress}/3 완료! 계속 가동하세요`,
          );
          this.emitHud();
          return;
        }

        bestGen.active = true;
        this.rooftopGeneratorsActive += 1;
        this.rooftopWarmth = Math.min(100, this.rooftopWarmth + 22);
        bestGen.rig.leverPivot.rotation.z = 0.65;
        bestGen.rig.beaconMat.color.setHex(0x4ade80);
        bestGen.rig.beaconMat.emissive.setHex(0x22c55e);
        bestGen.rig.beaconLight.color.setHex(0x22c55e);
        bestGen.rig.beaconLight.intensity = 9.0;
        const lamp = this.currentLayout?.lamps[bestGen.id + 1];
        if (lamp) {
          lamp.warmColor = 0x22c55e;
          lamp.baseIntensity = 16;
        }
        bestGen.beacon.visible = false;
        this.mp.sendWorldEvent('generator', `generator:${bestGen.id}`, this.chapter, this.floor, {
          id: bestGen.id,
        });
        this.shakeIntensity = 0.18;
        this.spawnBurst(bestGen.x, 1.3, bestGen.z, 0x4ade80, 26);
        shaftAudio.playGeneratorStart(this.rooftopGeneratorsActive);
        if (this.rooftopGeneratorsActive >= this.rooftopGeneratorsTotal) {
          if (this.cableCarRig) {
            this.cableCarRig.statusMat.color.setHex(0x4ade80);
            this.cableCarRig.statusMat.emissive.setHex(0x22c55e);
          }
          shaftAudio.playPowerRestore();
          this.showToast('모든 보조 발전기 가동 완료! 북쪽 산악 케이블카 승강장으로 이동하세요!');
        } else {
          this.showToast(
            `${bestGen.zoneName} 가동 완료! (${this.rooftopGeneratorsActive}/${this.rooftopGeneratorsTotal}) · 체온 +22%`,
          );
        }
        this.emitHud();
        return;
      }

      let bestRCoin: (typeof this.rooftopCoins)[number] | null = null;
      let bestRDist = Infinity;
      for (const rc of this.rooftopCoins) {
        if (rc.collected) continue;
        const d = Math.hypot(rc.x - this.playerPos.x, rc.z - this.playerPos.z);
        if (d < 2.55 && d < bestRDist) {
          bestRDist = d;
          bestRCoin = rc;
        }
      }
      if (bestRCoin) {
        bestRCoin.collected = true;
        bestRCoin.mesh.visible = false;
        bestRCoin.beacon.visible = false;
        this.rooftopCoinsCollected += 1;
        this.actionHop = 1.0;
        this.triggerHandAction('pickup');
        const gained = this.awardClassCoins(
          bestRCoin.value,
          bestRCoin.x,
          bestRCoin.y,
          bestRCoin.z,
        );
        this.showToast(
          `옥상 클래스코인 +${gained} 획득! (${this.rooftopCoinsCollected}/${this.rooftopCoinsTotal})`,
        );
        this.emitHud();
        return;
      }

      if (this.rooftopGeneratorsActive >= this.rooftopGeneratorsTotal) {
        this.showToast('북쪽 산악 케이블카 승강장으로 가서 [E]를 눌러 탑승하세요!');
      } else {
        this.showToast(
          `눈보라 속 보조 발전기 3기를 가동하세요 (${this.rooftopGeneratorsActive}/${this.rooftopGeneratorsTotal}) · [Q] 스캐너`,
        );
      }
      return;
    }

    if (this.chapter === 7) {
      if (
        this.sewerValvesActive >= this.sewerValvesTotal &&
        Math.abs(this.playerPos.x) < 2.6 &&
        this.playerPos.z < -22.2
      ) {
        this.actionHop = 1.0;
        this.triggerHandAction('door');
        this.startChapter7SewerEndingCutscene();
        return;
      }

      for (const v of this.sewerValves) {
        if (!v.turned && Math.hypot(v.x - this.playerPos.x, v.z - this.playerPos.z) < 2.8) {
          v.turned = true;
          this.sewerValvesActive += 1;
          v.rig.wheelPivot.rotation.z = Math.PI * 1.5;
          v.rig.statusMat.color.setHex(0x86efac);
          v.rig.statusMat.emissive.setHex(0x22c55e);
          v.rig.beaconLight.color.setHex(0x22c55e);
          v.rig.beaconLight.intensity = 7.5;
          const lampIdx = v.id <= 2 ? v.id : v.id + 1;
          const lamp = this.currentLayout?.lamps[lampIdx];
          if (lamp) {
            lamp.warmColor = 0x22c55e;
            lamp.baseIntensity = 15;
          }
          v.beacon.visible = false;
          this.mp.sendWorldEvent('valve', `valve:${v.id}`, this.chapter, this.floor, {
            id: v.id,
          });
          this.sewerToxicity = Math.max(0, this.sewerToxicity - 18);
          this.actionHop = 1.0;
          this.triggerHandAction('door');
          this.shakeIntensity = 0.16;
          this.spawnBurst(v.x, 1.3, v.z, 0x4ade80, 22);
          shaftAudio.playGeneratorStart(this.sewerValvesActive);
          if (this.sewerValvesActive >= this.sewerValvesTotal) {
            shaftAudio.playPowerRestore();
            this.showToast('배수 밸브 4개 모두 개방 완료! 북쪽 비상 벤트 뚜껑을 열어 탈출하세요!');
          } else {
            this.showToast(`${v.zoneName} 밸브 개방! (${this.sewerValvesActive}/${this.sewerValvesTotal})`);
          }
          this.emitHud();
          return;
        }
      }

      for (const sc of this.sewerCoins) {
        if (!sc.collected && Math.hypot(sc.x - this.playerPos.x, sc.z - this.playerPos.z) < 2.55) {
          sc.collected = true;
          sc.mesh.visible = false;
          sc.beacon.visible = false;
          this.sewerCoinsCollected += 1;
          this.actionHop = 1.0;
          this.triggerHandAction('pickup');
          const gained = this.awardClassCoins(sc.value, sc.x, sc.y, sc.z);
          this.showToast(`하수도 클래스코인 +${gained} 획득! (${this.sewerCoinsCollected}/${this.sewerCoinsTotal})`);
          if (this.sewerCoinsCollected >= this.sewerCoinsTotal) {
            const bonus = this.awardClassCoins(15, sc.x, sc.y, sc.z);
            this.showToast(`하수도 모든 클래스코인 수집 완료! 보너스 +${bonus} 코인!`);
          }
          this.emitHud();
          return;
        }
      }

      this.showToast(
        this.sewerValvesActive >= this.sewerValvesTotal
          ? '북쪽 비상 배수 해치로 이동해 [E]를 누르세요!'
          : `배수 밸브 4개를 개방하세요 (${this.sewerValvesActive}/${this.sewerValvesTotal}) · [Q] 스캐너`,
      );
      return;
    }

    if (this.chapter === 8) {
      if (
        this.coreRodsInstalled >= this.coreRodsTotal &&
        Math.hypot(this.playerPos.x, this.playerPos.z + 21.2) < 3.0
      ) {
        this.actionHop = 1.0;
        this.triggerHandAction('door');
        this.startChapter8CoreEndingCutscene();
        return;
      }

      // Install carried control rods into the Central Reactor Pedestal
      if (
        this.coreRodsCarried > 0 &&
        Math.hypot(this.playerPos.x, this.playerPos.z) < 3.6
      ) {
        const installedBefore = this.coreRodsInstalled;
        const addCount = Math.min(
          this.coreRodsCarried,
          this.coreRodsTotal - this.coreRodsInstalled,
        );
        this.coreRodsCarried -= addCount;
        this.coreRodsInstalled += addCount;
        this.coreStability = Math.min(100, this.coreStability + 30 * addCount);
        for (let i = installedBefore; i < this.coreRodsInstalled; i++) {
          const sock = this.coreSocketMeshes[i];
          if (sock && sock.material instanceof THREE.MeshStandardMaterial) {
            sock.material = new THREE.MeshStandardMaterial({
              color: 0x38bdf8,
              emissive: 0x0ea5e9,
              emissiveIntensity: 1.8,
              roughness: 0.2,
            });
            this.levelDisposables.push(sock.material);
          }
        }
        this.mp.sendWorldEvent('core_rod', `core_install:${this.coreRodsInstalled}`, this.chapter, this.floor, {
          action: 'install',
          installed: this.coreRodsInstalled,
        });
        this.actionHop = 1.0;
        this.triggerHandAction('door');
        this.shakeIntensity = 0.2;
        this.spawnBurst(0, 1.5, 0, 0x38bdf8, 28);
        shaftAudio.playGearInstall();
        if (this.coreRodsInstalled >= this.coreRodsTotal) {
          if (this.coreEscapePodRig) {
            this.coreEscapePodRig.statusMat.color.setHex(0x4ade80);
            this.coreEscapePodRig.statusMat.emissive.setHex(0x22c55e);
          }
          shaftAudio.playPowerRestore();
          this.showToast('에너지 셀 3개 장착 완료! 북쪽 로켓으로 이동해 탑승하세요!');
        } else {
          this.showToast(
            `에너지 셀 장착 완료! (${this.coreRodsInstalled}/${this.coreRodsTotal}) · 슈트 산소 보충`,
          );
        }
        this.emitHud();
        return;
      }

      for (const rod of this.coreRods) {
        if (!rod.collected && Math.hypot(rod.x - this.playerPos.x, rod.z - this.playerPos.z) < 2.75) {
          rod.collected = true;
          rod.mesh.visible = false;
          rod.beacon.visible = false;
          this.coreRodsCarried += 1;
          this.mp.sendWorldEvent('core_rod', `core_pickup:${rod.id}`, this.chapter, this.floor, {
            action: 'pickup',
            id: rod.id,
          });
          this.actionHop = 1.0;
          this.triggerHandAction('pickup');
          this.spawnBurst(rod.x, 1.1, rod.z, 0x22d3ee, 20);
          shaftAudio.playKeyFound();
          this.showToast(`달 에너지 셀 회수! 중앙 연료 비콘에 장착하세요 (소지 ${this.coreRodsCarried}개)`);
          this.emitHud();
          return;
        }
      }

      for (const cc of this.coreCoins) {
        if (!cc.collected && Math.hypot(cc.x - this.playerPos.x, cc.z - this.playerPos.z) < 2.55) {
          cc.collected = true;
          cc.mesh.visible = false;
          cc.beacon.visible = false;
          this.coreCoinsCollected += 1;
          this.actionHop = 1.0;
          this.triggerHandAction('pickup');
          const gained = this.awardClassCoins(cc.value, cc.x, cc.y, cc.z);
          this.showToast(`달 기지 클래스코인 +${gained} 획득! (${this.coreCoinsCollected}/${this.coreCoinsTotal})`);
          if (this.coreCoinsCollected >= this.coreCoinsTotal) {
            const bonus = this.awardClassCoins(15, cc.x, cc.y, cc.z);
            this.showToast(`THE MOON 모든 클래스코인 수집 완료! 보너스 +${bonus} 코인!`);
          }
          this.emitHud();
          return;
        }
      }

      this.showToast(
        this.coreRodsInstalled >= this.coreRodsTotal
          ? '북쪽 로켓으로 가서 [E]를 눌러 탑승하세요!'
          : this.coreRodsCarried > 0
            ? '중앙 연료 비콘으로 돌아가 [E]를 눌러 에너지 셀을 장착하세요!'
            : `달 에너지 셀 3개를 회수해 중앙에 장착하세요 (${this.coreRodsInstalled}/${this.coreRodsTotal}) · [Q] 스캐너`,
      );
      return;
    }

    if (this.chapter === 2) {
      if (this.cabinetMotion !== null) return;
      if (this.hidingCabinetId !== null) {
        this.exitHideCabinet();
        return;
      }
      const lp = this.currentLayout.ladderPos;
      if (lp && Math.hypot(lp.x - this.playerPos.x, lp.z - this.playerPos.z) < 2.55) {
        this.startChapter2EscapeCutscene();
        return;
      }
      const nearDowned = this.findNearestDownedTeammate(2.6);
      if (nearDowned && this.bandageCount > 0) {
        this.useBandage();
        return;
      }
      const nearHideCab = this.findNearestHideCabinet(2.4);
      const nearCoin = this.findNearestCoin(2.35);
      if (nearCoin && (!nearHideCab || Math.hypot(nearCoin.x - this.playerPos.x, nearCoin.z - this.playerPos.z) < 1.6)) {
        this.pickupCoin(nearCoin);
        return;
      }
      if (nearHideCab) {
        this.enterHideCabinet(nearHideCab);
        return;
      }
      const nearDrawer = this.findNearestDrawer(2.25);
      if (nearDrawer) {
        this.openDrawer(nearDrawer);
        return;
      }
      const nearDoor = this.findNearestDoor(2.55);
      if (nearDoor) {
        this.interactDoor(nearDoor);
      }
      return;
    }

    if (this.chapter === 5) {
      const inElevator = this.isPlayerInElevator();
      const fuelQuota = this.currentLayout.fuelQuota ?? this.currentLayout.quota;
      const fuelMet = this.fuelDelivered >= fuelQuota;

      if (inElevator) {
        if (this.gearCollected && !this.gearInstalled) {
          this.installElevatorGear();
          return;
        }
        if (this.fuelCarried > 0) {
          this.pourCarriedFuel();
          return;
        }
        if (this.gearInstalled && fuelMet) {
          this.pullAscentLever();
          return;
        }
      }

      if (this.isNearHiddenGear(2.45)) {
        this.pickupGear();
        return;
      }

      const nearFuel = this.findNearestFuelCan(2.4);
      const nearCoin = this.findNearestCoin(2.35);
      const nearDrawer = this.findNearestDrawer(2.25);
      const nearDoor = this.findNearestDoor(2.35);

      if (nearCoin && (!nearDrawer || Math.hypot(nearCoin.x - this.playerPos.x, nearCoin.z - this.playerPos.z) < 1.85)) {
        this.pickupCoin(nearCoin);
        return;
      }
      if (nearFuel && (!nearDrawer || Math.hypot(nearFuel.x - this.playerPos.x, nearFuel.z - this.playerPos.z) < 1.85)) {
        this.pickupFuelCan(nearFuel);
        return;
      }
      if (nearDrawer) {
        this.openDrawer(nearDrawer);
        return;
      }
      if (nearCoin) {
        this.pickupCoin(nearCoin);
        return;
      }
      if (nearFuel) {
        this.pickupFuelCan(nearFuel);
        return;
      }
      if (nearDoor) {
        this.interactDoor(nearDoor);
        return;
      }

      if (inElevator) {
        shaftAudio.playError();
        if (!this.gearInstalled) {
          this.showToast(`숨겨진 기어가 장착되지 않았습니다! ${ASCENT_START_FLOOR}층 잠긴 방을 탐색하세요`);
        } else {
          this.showToast(`연료 부족 (${this.fuelDelivered}/${fuelQuota}L) — 연료통을 더 모아오세요`);
        }
      }
      return;
    }

    const inElevator = this.isPlayerInElevator();
    const quotaMet = this.deliveredValue >= this.currentLayout.quota;

    if (inElevator) {
      if (this.carriedItems.length > 0) {
        this.depositCarriedItems();
        return;
      }
      if (quotaMet) {
        this.pullDescentLever();
        return;
      }
    }

    const nearCoin = this.findNearestCoin(2.35);
    const nearLoot = this.findNearestLoot(2.4);
    const nearDrawer = this.findNearestDrawer(2.25);
    const nearDoor = this.findNearestDoor(2.35);

    if (nearCoin && (!nearDrawer || Math.hypot(nearCoin.x - this.playerPos.x, nearCoin.z - this.playerPos.z) < 1.85)) {
      this.pickupCoin(nearCoin);
      return;
    }

    // Prioritize visible food directly in reach, otherwise interact with drawer or door
    if (nearLoot && (!nearDrawer || Math.hypot(nearLoot.x - this.playerPos.x, nearLoot.z - this.playerPos.z) < 1.85)) {
      this.pickupLoot(nearLoot);
      return;
    }

    if (nearDrawer) {
      this.openDrawer(nearDrawer);
      return;
    }

    if (nearCoin) {
      this.pickupCoin(nearCoin);
      return;
    }

    if (nearLoot) {
      this.pickupLoot(nearLoot);
      return;
    }

    if (nearDoor) {
      this.interactDoor(nearDoor);
      return;
    }

    if (inElevator && !quotaMet) {
      shaftAudio.playError();
      this.showToast(
        `목표 금액 부족 ($${this.deliveredValue}/$${this.currentLayout.quota}) — 음식을 더 가져오세요`,
      );
    }
  }

  public buyUpgrade(id: UpgradeId): void {
    const costs = this.getUpgradeCosts();
    const cost = costs[id];
    if (this.credits < cost) {
      shaftAudio.playError();
      this.showToast('보유 자금($)이 부족합니다');
      return;
    }

    this.credits -= cost;
    switch (id) {
      case 'capacity':
        this.upgrades.capacityLevel += 1;
        this.showToast(`배달 가방 확장! 최대 ${this.getMaxCarry()}개`);
        break;
      case 'speed':
        this.upgrades.speedLevel += 1;
        this.showToast('이동 속도 부스터 강화!');
        break;
      case 'scanner':
        this.upgrades.scannerLevel += 1;
        this.player.flashlight.intensity = this.getFlashlightPower();
        this.showToast('스캐너·손전등 출력 강화!');
        break;
      case 'stamina':
        this.upgrades.staminaLevel += 1;
        this.stamina = this.getClassDef().staminaMax;
        this.showToast('체력 강화! 질주 지구력 및 회복 속도 증가');
        break;
    }
    this.refreshCachedUpgrades();
    this.syncMilestoneBadges(true);
    shaftAudio.playUpgrade();
    this.emitHud();
  }

  private isPlayerInElevator(): boolean {
    if (this.phase === 'lobby') {
      for (const pos of this.lobbyElevatorPositions) {
        if (
          Math.abs(this.playerPos.x - pos.x) < 1.98 &&
          this.playerPos.z > pos.z - 2.05 &&
          this.playerPos.z < pos.z + 2.25
        ) {
          return true;
        }
      }
      return false;
    }
    const ex = this.elevator.group.position.x;
    const ez = this.elevator.group.position.z;
    return (
      Math.abs(this.playerPos.x - ex) < 2.05 &&
      this.playerPos.z > ez - 2.05 &&
      this.playerPos.z < ez + 2.05
    );
  }

  private findNearestLoot(maxRadius: number): LootInstance | null {
    if (!this.currentLayout) return null;
    let best: LootInstance | null = null;
    let bestScore = Infinity;
    const fwdX = Math.sin(this.lookYaw);
    const fwdZ = Math.cos(this.lookYaw);

    for (const item of this.currentLayout.loot) {
      if (!item.revealed || item.collected || item.deposited) continue;
      const dx = item.x - this.playerPos.x;
      const dz = item.z - this.playerPos.z;
      const d = Math.hypot(dx, dz);
      const limit = this.cameraMode === 'visor' ? maxRadius + 0.45 : maxRadius;
      if (d < limit) {
        let score = d;
        if (this.cameraMode === 'visor' && d > 0.05) {
          const dot = (dx * fwdX + dz * fwdZ) / d;
          score -= dot * 0.85;
        }
        if (score < bestScore) {
          bestScore = score;
          best = item;
        }
      }
    }
    return best;
  }

  private findNearestDrawer(maxRadius: number): DrawerInstance | null {
    if (!this.currentLayout) return null;
    let best: DrawerInstance | null = null;
    let bestScore = Infinity;
    const fwdX = Math.sin(this.lookYaw);
    const fwdZ = Math.cos(this.lookYaw);

    for (const dr of this.currentLayout.drawers) {
      if (dr.opened) continue;
      const dx = dr.x - this.playerPos.x;
      const dz = dr.z - this.playerPos.z;
      const d = Math.hypot(dx, dz);
      if (d < maxRadius) {
        let score = d;
        if (this.cameraMode === 'visor' && d > 0.05) {
          const dot = (dx * fwdX + dz * fwdZ) / d;
          score -= dot * 0.85;
        }
        if (score < bestScore) {
          bestScore = score;
          best = dr;
        }
      }
    }
    return best;
  }

  private findNearestDoor(maxRadius: number): DoorInstance | null {
    if (!this.currentLayout) return null;
    let best: DoorInstance | null = null;
    let bestScore = Infinity;
    const fwdX = Math.sin(this.lookYaw);
    const fwdZ = Math.cos(this.lookYaw);

    for (const door of this.currentLayout.doors) {
      const dx = door.x - this.playerPos.x;
      const dz = door.z - this.playerPos.z;
      const d = Math.hypot(dx, dz);
      if (d < maxRadius) {
        let score = d;
        if (this.cameraMode === 'visor' && d > 0.05) {
          const dot = (dx * fwdX + dz * fwdZ) / d;
          score -= dot * 0.85;
        }
        if (score < bestScore) {
          bestScore = score;
          best = door;
        }
      }
    }
    return best;
  }

  private findNearestCoin(maxRadius: number): ClassCoinInstance | null {
    if (!this.currentLayout) return null;
    let best: ClassCoinInstance | null = null;
    let bestScore = Infinity;
    const fwdX = Math.sin(this.lookYaw);
    const fwdZ = Math.cos(this.lookYaw);

    for (const coin of this.currentLayout.coins) {
      if (!coin.revealed || coin.collected) continue;
      const dx = coin.x - this.playerPos.x;
      const dz = coin.z - this.playerPos.z;
      const d = Math.hypot(dx, dz);
      const limit = this.cameraMode === 'visor' ? maxRadius + 0.4 : maxRadius;
      if (d < limit) {
        let score = d;
        if (this.cameraMode === 'visor' && d > 0.05) {
          const dot = (dx * fwdX + dz * fwdZ) / d;
          score -= dot * 0.85;
        }
        if (score < bestScore) {
          bestScore = score;
          best = coin;
        }
      }
    }
    return best;
  }

  private pickupCoin(coin: ClassCoinInstance): void {
    coin.collected = true;
    const mesh = this.coinMeshes.get(coin.id);
    if (mesh) mesh.visible = false;
    this.actionHop = 0.85;
    this.triggerHandAction('pickup');
    const gained = this.awardClassCoins(coin.value, coin.x, coin.y + 0.15, coin.z);
    this.mp.sendWorldEvent('coin', `coin:${coin.id}`, this.chapter, this.floor, {
      id: coin.id,
    });
    this.showToast(`클래스코인 +${gained}개 획득! (보유 ${this.classCoins}개)`);
    this.emitHud();
  }

  private findNearestHideCabinet(maxRadius: number): HideCabinetInstance | null {
    if (!this.currentLayout?.hideCabinets) return null;
    let best: HideCabinetInstance | null = null;
    let bestScore = Infinity;
    const fwdX = Math.sin(this.lookYaw);
    const fwdZ = Math.cos(this.lookYaw);

    for (const hc of this.currentLayout.hideCabinets) {
      const dx = hc.x - this.playerPos.x;
      const dz = hc.z - this.playerPos.z;
      const d = Math.hypot(dx, dz);
      if (d < maxRadius) {
        let score = d;
        if (this.cameraMode === 'visor' && d > 0.05) {
          const dot = (dx * fwdX + dz * fwdZ) / d;
          score -= dot * 0.85;
        }
        if (score < bestScore) {
          bestScore = score;
          best = hc;
        }
      }
    }
    return best;
  }

  private enterHideCabinet(hc: HideCabinetInstance): void {
    if (this.cabinetMotion || this.hidingCabinetId !== null) return;
    this.hidingCabinetId = hc.id;
    this.activeAnimatingCabinets.delete(hc.id);
    this.playerVel.set(0, 0, 0);
    this.clickTarget = null;
    const fwdX = Math.sin(hc.rotY);
    const fwdZ = Math.cos(hc.rotY);
    this.cabinetMotion = {
      mode: 'enter',
      cabId: hc.id,
      timer: 0,
      duration: 0.32,
      closedAtDoor: false,
      startX: this.playerPos.x,
      startZ: this.playerPos.z,
      startYaw: this.lookYaw,
      midYaw: this.lerpAngle(this.lookYaw, hc.rotY + Math.PI, 0.55),
      threshX: hc.x + fwdX * 0.72,
      threshZ: hc.z + fwdZ * 0.72,
      targetX: hc.x,
      targetZ: hc.z,
      targetYaw: hc.rotY,
    };
    shaftAudio.playDoorToggle(true);
    this.emitHud();
  }

  private exitHideCabinet(): void {
    if (this.hidingCabinetId === null || this.cabinetMotion) return;
    const prevId = this.hidingCabinetId;
    const entry = this.hideCabinetRigs.get(prevId);
    if (!entry) {
      this.hidingCabinetId = null;
      this.emitHud();
      return;
    }
    const { inst } = entry;
    this.activeAnimatingCabinets.delete(prevId);
    _vec3.set(
      inst.x + Math.sin(inst.rotY) * 0.96,
      0,
      inst.z + Math.cos(inst.rotY) * 0.96,
    );
    this.resolveCollisions(_vec3, 0.42);
    this.playerVel.set(0, 0, 0);
    this.cabinetMotion = {
      mode: 'exit',
      cabId: prevId,
      timer: 0,
      duration: 0.26,
      closedAtDoor: false,
      startX: this.playerPos.x,
      startZ: this.playerPos.z,
      startYaw: this.lookYaw,
      midYaw: this.lookYaw,
      threshX: _vec3.x,
      threshZ: _vec3.z,
      targetX: _vec3.x,
      targetZ: _vec3.z,
      targetYaw: this.lookYaw,
    };
    shaftAudio.playDoorToggle(true);
    this.emitHud();
  }

  private updateCabinetMotion(dt: number): void {
    const m = this.cabinetMotion;
    if (!m) return;
    m.timer += dt;
    const t = m.timer;
    const entry = this.hideCabinetRigs.get(m.cabId);

    if (m.mode === 'enter') {
      // Fast 0.32s sequence: open wide (0..0.11s) -> slip inside & turn (0.09..0.22s) -> pull shut (0.21..0.32s)
      let doorAngle = -1.42;
      if (t < 0.11) {
        doorAngle = -1.42 * this.smootherstep(t / 0.11);
      } else if (t >= 0.21) {
        if (!m.closedAtDoor) {
          m.closedAtDoor = true;
          shaftAudio.playHideCabinet(true);
        }
        doorAngle = THREE.MathUtils.lerp(-1.42, -0.06, this.smootherstep((t - 0.21) / 0.11));
      }
      if (entry) {
        entry.rig.doorPivot.rotation.y = doorAngle;
      }

      if (t < 0.09) {
        const s1 = this.smootherstep(t / 0.09);
        this.playerPos.x = THREE.MathUtils.lerp(m.startX, m.threshX, s1);
        this.playerPos.z = THREE.MathUtils.lerp(m.startZ, m.threshZ, s1);
        this.lookYaw = this.lerpAngle(m.startYaw, m.midYaw, s1);
      } else if (t < 0.22) {
        const s2 = this.smootherstep((t - 0.09) / 0.13);
        this.playerPos.x = THREE.MathUtils.lerp(m.threshX, m.targetX, s2);
        this.playerPos.z = THREE.MathUtils.lerp(m.threshZ, m.targetZ, s2);
        this.lookYaw = this.lerpAngle(m.midYaw, m.targetYaw, s2);
        this.headBobPhase += dt * 16;
      } else {
        this.playerPos.set(m.targetX, 0, m.targetZ);
        this.lookYaw = m.targetYaw;
      }
      this.lookPitch = THREE.MathUtils.damp(this.lookPitch, 0, 18, dt);
      this.playerYaw = this.lookYaw;

      if (t >= m.duration) {
        this.playerPos.set(m.targetX, 0, m.targetZ);
        this.lookYaw = m.targetYaw;
        this.playerYaw = m.targetYaw;
        if (entry) entry.rig.doorPivot.rotation.y = -0.06;
        this.cabinetMotion = null;
        this.emitHud();
      }
    } else {
      // Fast 0.26s exit sequence: swing open (0..0.10s) -> step out (0.07..0.18s) -> shut (0.16..0.26s)
      let doorAngle = -1.42;
      if (t < 0.1) {
        doorAngle = THREE.MathUtils.lerp(-0.06, -1.42, this.smootherstep(t / 0.1));
      } else if (t >= 0.16) {
        if (!m.closedAtDoor) {
          m.closedAtDoor = true;
          shaftAudio.playHideCabinet(false);
        }
        doorAngle = THREE.MathUtils.lerp(-1.42, 0, this.smootherstep((t - 0.16) / 0.1));
      }
      if (entry) {
        entry.rig.doorPivot.rotation.y = doorAngle;
      }

      if (t >= 0.07 && t < 0.18) {
        const s2 = this.smootherstep((t - 0.07) / 0.11);
        this.playerPos.x = THREE.MathUtils.lerp(m.startX, m.targetX, s2);
        this.playerPos.z = THREE.MathUtils.lerp(m.startZ, m.targetZ, s2);
        this.headBobPhase += dt * 16;
        if (t >= 0.12 && this.hidingCabinetId === m.cabId) {
          this.hidingCabinetId = null;
        }
      } else if (t >= 0.18) {
        this.playerPos.set(m.targetX, 0, m.targetZ);
        this.hidingCabinetId = null;
      }
      this.playerYaw = this.lookYaw;

      if (t >= m.duration) {
        this.playerPos.set(m.targetX, 0, m.targetZ);
        this.resolveCollisions(this.playerPos, 0.42);
        this.hidingCabinetId = null;
        if (entry) entry.rig.doorPivot.rotation.y = 0;
        this.cabinetMotion = null;
        this.emitHud();
      }
    }

    this.playerVel.set(0, 0, 0);
    this.fpWalkBlend = 0;
    this.player.flashlightTarget.position.set(
      0,
      1.48 + Math.sin(this.lookPitch) * 10,
      Math.cos(this.lookPitch) * 10,
    );
    this.player.group.position.copy(this.playerPos);
    this.player.group.rotation.y = this.playerYaw;
    this.updateFirstPersonArms();
  }

  private openDrawer(drawer: DrawerInstance): void {
    drawer.opened = true;
    this.openedDrawersTotal += 1;
    try {
      localStorage.setItem('deepshaft_opened_drawers_total', String(this.openedDrawersTotal));
    } catch {
      // ignore
    }
    if (this.openedDrawersTotal >= 15) {
      this.unlockBadge('drawer_looter', true);
    }
    this.activeAnimatingDrawers.add(drawer.id);
    this.triggerHandAction('drawer');
    shaftAudio.playDrawerOpen();
    this.mp.sendWorldEvent('drawer', `drawer:${drawer.id}`, this.chapter, this.floor, {
      id: drawer.id,
      hadKey: drawer.hasKey,
    });

    const tryRollCh2CrucifixBonus = (drawerHasOtherReward: boolean): boolean => {
      if (this.chapter !== 2) return false;
      this.ch2DrawersSinceCrucifix += 1;
      const pityTriggered =
        (this.ch2DrawersSinceCrucifix >= 5 && !drawerHasOtherReward) ||
        (this.ch2DrawersSinceCrucifix >= 6 && this.crucifixCount === 0);
      const crucifixChance = drawerHasOtherReward ? 0.16 : 0.34;
      if (this.crucifixCount < 3 && (pityTriggered || Math.random() < crucifixChance)) {
        this.crucifixCount += 1;
        this.ch2DrawersSinceCrucifix = 0;
        this.spawnBurst(drawer.x, 0.9, drawer.z, 0xfef08a, 24);
        shaftAudio.playKeyFound();
        this.showToast(
          `✝️ 서랍장 안에서 십자가를 발견했습니다! ([1] 키로 들었다 놨다 · 괴물 방어 · ${this.crucifixCount}/3)`,
        );
        return true;
      }
      if (!drawerHasOtherReward && this.bandageCount < 3 && Math.random() < 0.28) {
        this.bandageCount += 1;
        this.spawnBurst(drawer.x, 0.9, drawer.z, 0x4ade80, 18);
        shaftAudio.playPickup(45);
        this.showToast(
          `🩹 서랍장 안에서 붕대를 발견했습니다! ([2] 키로 장착 · [X] 사용 · ${this.bandageCount}/3)`,
        );
        return true;
      }
      return false;
    };

    const rigEntry = this.drawerRigs.get(drawer.id);
    if (drawer.hasKey && !drawer.keyTaken) {
      drawer.keyTaken = true;
      this.hasHiddenKey = true;
      if (rigEntry) rigEntry.rig.keyMesh.visible = false;
      this.spawnBurst(drawer.x, 0.85, drawer.z, 0xfacc15, 18);
      shaftAudio.playKeyFound();
      this.showToast(
        this.chapter === 4
          ? '서랍장에서 잠긴 차단기실 열쇠를 발견했습니다!'
          : this.chapter === 2
            ? '서랍장에서 클래스코인 금고 열쇠를 발견했습니다!'
            : '서랍장에서 히든방 열쇠를 발견했습니다!',
      );
      this.emitHud();
      return;
    }

    if (drawer.containedCoins > 0) {
      const baseCoins = drawer.containedCoins;
      drawer.containedCoins = 0;
      if (rigEntry) rigEntry.rig.coinMesh.visible = false;
      const gained = this.awardClassCoins(baseCoins, drawer.x, 0.85, drawer.z);
      const foundCrucifix = tryRollCh2CrucifixBonus(true);
      if (!foundCrucifix) {
        this.showToast(`서랍장 안에서 클래스코인 +${gained}개 획득! (보유 ${this.classCoins}개)`);
      }
      this.emitHud();
      return;
    }

    if ((drawer.containedFuel ?? 0) > 0) {
      const amt = drawer.containedFuel ?? 50;
      drawer.containedFuel = 0;
      if (this.fuelCarried < this.getMaxCarry()) {
        this.fuelCarried += 1;
        this.actionHop = 0.85;
        this.syncCarriedCargoVisuals();
        this.spawnBurst(drawer.x, 0.85, drawer.z, 0x4ade80, 16);
        shaftAudio.playPickup(50);
        this.showToast(`서랍장 안에서 연료통 (+${amt}L) 발견!`);
      } else if (this.currentLayout) {
        const fuelList = this.currentLayout.fuelCans ?? [];
        const newId = fuelList.reduce((mx, f) => Math.max(mx, f.id), 0) + 1;
        const can: FuelCanInstance = {
          id: newId,
          amount: amt,
          x: drawer.x,
          y: 0.98,
          z: drawer.z,
          collected: false,
          revealed: true,
        };
        fuelList.push(can);
        this.currentLayout.fuelCans = fuelList;
        this.fuelById.set(can.id, can);
        const rig = createFuelCanisterRig();
        rig.position.set(can.x, can.y, can.z);
        rig.userData.baseY = can.y;
        this.collectGroupDisposables(rig);
        this.levelGroup.add(rig);
        this.fuelMeshes.set(can.id, rig);
        this.spawnBurst(drawer.x, 1.0, drawer.z, 0x4ade80, 12);
        this.showToast(`서랍장 위에서 연료통 (+${amt}L) 발견! (가방 가득 참)`);
      }
      this.emitHud();
      return;
    }

    if (drawer.containedLootId !== null) {
      const item = this.lootById.get(drawer.containedLootId);
      if (item && !item.collected) {
        item.revealed = true;
        const mesh = this.lootMeshes.get(item.id);
        if (mesh) mesh.visible = true;
        this.spawnBurst(item.x, 0.85, item.z, 0xf59e0b, 10);
        const foundCrucifix = tryRollCh2CrucifixBonus(true);
        if (!foundCrucifix) {
          this.showToast(`서랍장 안에서 ${item.name} (+$${item.value}) 발견!`);
        }
        this.emitHud();
        return;
      }
    }

    if (tryRollCh2CrucifixBonus(false)) {
      this.emitHud();
      return;
    }

    if (this.creatorLuckBoost >= 5 && Math.random() < 0.65) {
      const luckCoins = this.awardClassCoins(
        this.creatorLuckBoost >= 20 ? 3 : 1,
        drawer.x,
        0.85,
        drawer.z,
      );
      this.showToast(`✨ 행운 발동! 서랍장에서 추가 클래스코인 +${luckCoins}개!`);
      this.emitHud();
      return;
    }

    this.showToast('빈 서랍장입니다');
    this.emitHud();
  }

  private interactDoor(door: DoorInstance): void {
    const cls = this.getClassDef();
    if (door.locked) {
      if (this.hasHiddenKey || cls.masterKey) {
        door.locked = false;
        door.isOpen = true;
        const usedMaster = cls.masterKey && !this.hasHiddenKey;
        if (!cls.masterKey) {
          this.hasHiddenKey = false;
        }
        const rigEntry = this.doorRigs.get(door.id);
        if (rigEntry?.rig.lockMesh) {
          rigEntry.rig.lockMesh.visible = false;
        }
        this.activeAnimatingDoors.add(door.id);
        this.spawnBurst(door.x, 1.15, door.z, 0xfacc15, 22);
        this.triggerHandAction('door');
        shaftAudio.playUnlock();
        this.mp.sendWorldEvent('door', `door:${door.id}`, this.chapter, this.floor, {
          id: door.id,
          isOpen: true,
          locked: false,
        });
        if (this.chapter === 4) {
          this.showToast(
            usedMaster
              ? '마스터키 특전으로 잠긴 차단기실 문을 열었습니다!'
              : '열쇠로 잠긴 차단기실 문을 열었습니다!',
          );
        } else if (door.isCoinRoom) {
          this.showToast(
            usedMaster
              ? '마스터키 특전으로 클래스코인 금고 문을 열었습니다!'
              : '열쇠로 클래스코인 금고 방을 열었습니다!',
          );
        } else {
          this.showToast(
            usedMaster ? '마스터키 특전으로 히든방 문을 열었습니다!' : '히든방 열쇠로 잠긴 문을 열었습니다!',
          );
        }
        this.unlockBadge('treasure_key', true);
        this.emitHud();
      } else {
        shaftAudio.playError();
        this.showToast(
          this.chapter === 4
            ? '잠긴 차단기실입니다! 호텔 객실 서랍장에서 열쇠를 찾으세요'
            : door.isCoinRoom
              ? '잠긴 클래스코인 금고! 광산 복도 서랍장에서 열쇠를 찾으세요'
              : '잠긴 히든방입니다! 객실 서랍장에서 열쇠를 찾으세요',
        );
      }
      return;
    }

    if (door.isOpen) {
      const dist = Math.hypot(door.x - this.playerPos.x, door.z - this.playerPos.z);
      if (dist < 0.78) {
        this.showToast('문 앞이 막혀 닫을 수 없습니다');
        return;
      }
    }

    door.isOpen = !door.isOpen;
    this.activeAnimatingDoors.add(door.id);
    if (door.isOpen && door.doorNumber !== undefined && door.doorNumber > this.floor) {
      this.floor = door.doorNumber;
      if (this.floor > this.bestFloor) {
        this.bestFloor = this.floor;
        try {
          localStorage.setItem('deepshaft_best_floor', String(this.bestFloor));
        } catch {
          // ignore
        }
        this.syncMilestoneBadges(true);
      }
    }
    this.triggerHandAction('door');
    shaftAudio.playDoorToggle(door.isOpen);
    if (
      door.isOpen &&
      door.isGreenDoor &&
      this.chapter === 5 &&
      this.floor === ASCENT_START_FLOOR
    ) {
      this.spawnBurst(door.x, 1.25, door.z, 0x22c55e, 18);
    }
    if (
      door.isOpen &&
      this.chapter === 2 &&
      door.doorNumber === 70 &&
      !this.mineChaseTriggered
    ) {
      this.startMineChase70Cutscene();
    }
    this.mp.sendWorldEvent('door', `door:${door.id}`, this.chapter, this.floor, {
      id: door.id,
      isOpen: door.isOpen,
      locked: false,
    });
    this.emitHud();
  }

  private pickupLoot(item: LootInstance): void {
    if (this.carriedItems.length >= this.getMaxCarry()) {
      shaftAudio.playError();
      this.showToast('배달 가방이 가득 찼습니다! 엘리베이터로 돌아가세요');
      return;
    }
    item.collected = true;
    this.carriedItems.push(item);
    const mesh = this.lootMeshes.get(item.id);
    if (mesh) mesh.visible = false;
    const beacon = this.pingBeacons.get(item.id);
    if (beacon) beacon.visible = false;
    this.mp.sendWorldEvent('loot', `loot:${item.id}`, this.chapter, this.floor, {
      id: item.id,
    });

    this.actionHop = 1.0;
    this.triggerHandAction('pickup');
    this.syncCarriedCargoVisuals();
    this.spawnBurst(
      item.x,
      0.4,
      item.z,
      new THREE.Color(LOOT_DEFS[item.type].color).getHex(),
      12,
    );
    if (item.mutation !== 'normal') {
      this.unlockBadge('mutant_gourmet', true);
    }
    shaftAudio.playPickup(item.value);
    this.showToast(`${item.name} (+$${item.value}) 담았습니다!`);
    this.emitHud();
  }

  private depositCarriedItems(): void {
    if (!this.currentLayout || this.carriedItems.length === 0) return;

    const prevMet = this.deliveredValue >= this.currentLayout.quota;
    const valMult =
      this.getClassDef().valueMult * (this.creatorLuckBoost > 1 ? 1 + (this.creatorLuckBoost - 1) * 0.25 : 1);
    let gained = 0;
    for (const item of this.carriedItems) {
      item.deposited = true;
      gained += Math.round(item.value * valMult);
    }
    this.carriedItems = [];
    this.deliveredValue += gained;
    this.credits += gained;
    this.totalScore += gained;

    const nowMet = this.deliveredValue >= this.currentLayout.quota;
    this.unlockBadge('first_delivery', true);
    this.syncMilestoneBadges(true);
    this.syncCarriedCargoVisuals();
    this.updateElevatorVisuals();
    this.actionHop = 1.0;
    this.spawnBurst(-1.1, 0.9, -0.75, nowMet ? 0x10b981 : 0xf59e0b, 18);
    shaftAudio.playDeposit(!prevMet && nowMet);

    if (!prevMet && nowMet) {
      this.showToast(
        `목표 금액 초과 달성 ($${this.deliveredValue}/$${this.currentLayout.quota})! E키로 내려가세요!`,
      );
    } else {
      this.showToast(
        `음식 정산 +$${gained} (모은 돈 $${this.deliveredValue}/$${this.currentLayout.quota})`,
      );
    }
    this.emitHud();
  }

  private pullDescentLever(): void {
    if (!this.currentLayout) return;
    if (this.deliveredValue < this.currentLayout.quota) return;

    const excess = Math.max(0, this.deliveredValue - this.currentLayout.quota);
    this.carryoverValue = excess;
    const floorBonus = 80 + this.floor * 35;
    this.credits += floorBonus;
    this.totalScore += floorBonus;

    this.hitstopTimer = 0.045;
    this.shakeIntensity = 0.28;
    this.elevator.leverPivot.rotation.x = 0.55;
    this.spawnBurst(1.48, 1.2, -1.52, 0x34d399, 20);

    if (this.floor >= FINAL_FLOOR) {
      this.triggerVictory(floorBonus);
      return;
    }

    this.showToast(
      excess > 0
        ? `FLOOR ${this.floor} 돌파! 초과분 $${excess} 이월 · 보너스 +$${floorBonus}`
        : `FLOOR ${this.floor} 돌파! 보너스 +$${floorBonus}`,
    );

    this.beginFloorDescent(this.floor + 1);
  }

  private triggerVictory(floorBonus: number): void {
    this.bestFloor = Math.max(this.bestFloor, FINAL_FLOOR);
    try {
      localStorage.setItem('deepshaft_best_floor', String(this.bestFloor));
    } catch {
      // ignore
    }
    this.phase = 'victory';
    this.heldKeys.clear();
    this.isLookDragging = false;
    this.releasePointerLock();
    this.spawnBurst(0, 1.5, 0, 0xfacc15, 42);
    this.spawnBurst(0, 1.8, -0.5, 0x34d399, 32);
    shaftAudio.playVictory();
    this.showToast(`FLOOR ${FINAL_FLOOR} 돌파! THE HOTEL 엔딩 달성 (+$${floorBonus})`);
    this.emitHud();
  }

  private isNearHiddenGear(maxRadius: number): boolean {
    if (this.chapter !== 5 || this.gearCollected || !this.currentLayout?.gearPos) return false;
    const gp = this.currentLayout.gearPos;
    return Math.hypot(gp.x - this.playerPos.x, gp.z - this.playerPos.z) < maxRadius;
  }

  private findNearestFuelCan(maxRadius: number): FuelCanInstance | null {
    if (!this.currentLayout?.fuelCans) return null;
    let best: FuelCanInstance | null = null;
    let bestScore = Infinity;
    const fwdX = Math.sin(this.lookYaw);
    const fwdZ = Math.cos(this.lookYaw);

    for (const can of this.currentLayout.fuelCans) {
      if (!can.revealed || can.collected) continue;
      const dx = can.x - this.playerPos.x;
      const dz = can.z - this.playerPos.z;
      const d = Math.hypot(dx, dz);
      const limit = this.cameraMode === 'visor' ? maxRadius + 0.45 : maxRadius;
      if (d < limit) {
        let score = d;
        if (this.cameraMode === 'visor' && d > 0.05) {
          const dot = (dx * fwdX + dz * fwdZ) / d;
          score -= dot * 0.85;
        }
        if (score < bestScore) {
          bestScore = score;
          best = can;
        }
      }
    }
    return best;
  }

  private pickupGear(): void {
    if (!this.currentLayout?.gearPos || this.gearCollected) return;
    const gp = this.currentLayout.gearPos;
    this.gearCollected = true;
    if (this.gearRig) this.gearRig.group.visible = false;
    if (this.gearBeacon) this.gearBeacon.visible = false;
    this.mp.sendWorldEvent('gear', `gear:${ASCENT_START_FLOOR}`, this.chapter, this.floor, {});
    this.actionHop = 1.0;
    this.triggerHandAction('pickup');
    this.spawnBurst(gp.x, 0.8, gp.z, 0xfacc15, 26);
    shaftAudio.playKeyFound();
    this.showToast('숨겨진 기어를 획득했습니다! 엘리베이터로 돌아가 장착하세요');
    this.emitHud();
  }

  private installElevatorGear(): void {
    if (!this.gearCollected || this.gearInstalled) return;
    this.gearInstalled = true;
    this.actionHop = 1.0;
    this.triggerHandAction('door');
    this.shakeIntensity = 0.22;
    this.spawnBurst(1.48, 1.2, -1.52, 0xfacc15, 28);
    shaftAudio.playGearInstall();
    this.updateAscentElevatorVisuals();
    this.showToast('엘리베이터 기어 장착 완료! 연료를 채워 1층까지 상승하세요');
    this.emitHud();
  }

  private pickupFuelCan(can: FuelCanInstance): void {
    if (this.fuelCarried >= this.getMaxCarry()) {
      shaftAudio.playError();
      this.showToast('가방이 가득 찼습니다! 엘리베이터로 돌아가 연료를 주유하세요');
      return;
    }
    can.collected = true;
    this.fuelCarried += 1;
    const mesh = this.fuelMeshes.get(can.id);
    if (mesh) mesh.visible = false;
    const beacon = this.fuelBeacons.get(can.id);
    if (beacon) beacon.visible = false;
    this.mp.sendWorldEvent('fuel', `fuel:${can.id}`, this.chapter, this.floor, {
      id: can.id,
    });

    this.actionHop = 1.0;
    this.triggerHandAction('pickup');
    this.syncCarriedCargoVisuals();
    this.spawnBurst(can.x, can.y + 0.3, can.z, 0x4ade80, 14);
    shaftAudio.playPickup(50);
    this.showToast(`연료통 (+${can.amount}L) 담았습니다! (${this.fuelCarried}/${this.getMaxCarry()})`);
    this.emitHud();
  }

  private pourCarriedFuel(): void {
    if (!this.currentLayout || this.fuelCarried <= 0) return;
    const fuelQuota = this.currentLayout.fuelQuota ?? this.currentLayout.quota;
    const prevMet = this.fuelDelivered >= fuelQuota;
    const liters = this.fuelCarried * 50;
    const bonusCredits = this.fuelCarried * 55;
    this.fuelCarried = 0;
    this.fuelDelivered += liters;
    this.credits += bonusCredits;
    this.totalScore += liters;

    const nowMet = this.fuelDelivered >= fuelQuota;
    this.syncCarriedCargoVisuals();
    this.updateAscentElevatorVisuals();
    this.actionHop = 1.0;
    this.spawnBurst(-1.1, 0.9, -0.75, nowMet ? 0x10b981 : 0x4ade80, 20);
    shaftAudio.playFuelPour();

    if (!prevMet && nowMet && this.gearInstalled) {
      this.showToast(
        `연료 충전 완료 (${this.fuelDelivered}/${fuelQuota}L)! [E]로 상승 레버를 당기세요!`,
      );
    } else if (!this.gearInstalled) {
      this.showToast(
        `연료 +${liters}L 주유 완료 (${this.fuelDelivered}/${fuelQuota}L) · 기어도 장착하세요!`,
      );
    } else {
      this.showToast(`연료 +${liters}L 주유 완료 (${this.fuelDelivered}/${fuelQuota}L)`);
    }
    this.emitHud();
  }

  private pullAscentLever(): void {
    if (!this.currentLayout || this.chapter !== 5) return;
    const fuelQuota = this.currentLayout.fuelQuota ?? this.currentLayout.quota;
    if (!this.gearInstalled || this.fuelDelivered < fuelQuota) return;

    const floorBonus = 70 + (ASCENT_START_FLOOR + 1 - this.floor) * 20;
    this.credits += floorBonus;
    this.totalScore += floorBonus;

    this.hitstopTimer = 0.045;
    this.shakeIntensity = 0.28;
    this.elevator.leverPivot.rotation.x = 0.55;
    this.spawnBurst(1.48, 1.2, -1.52, 0x34d399, 22);

    if (this.floor <= 2) {
      this.startChapter5AscentEndingCutscene();
      return;
    }

    this.showToast(`FLOOR ${this.floor} 돌파! 보너스 +$${floorBonus} · ${this.floor - 1}층으로 상승`);
    this.beginAscentFloorStep(this.floor - 1);
  }

  private syncCarriedCargoVisuals(): void {
    if (this.chapter === 5) {
      this.player.cargoSlots.forEach((slot, idx) => {
        if (idx < this.fuelCarried) {
          slot.visible = true;
          const mat = slot.material as THREE.MeshStandardMaterial;
          mat.color.setHex(0xdc2626);
          mat.emissive.setHex(0x991b1b);
        } else {
          slot.visible = false;
        }
      });
      return;
    }
    this.player.cargoSlots.forEach((slot, idx) => {
      if (idx < this.carriedItems.length) {
        slot.visible = true;
        const mat = slot.material as THREE.MeshStandardMaterial;
        const col = LOOT_DEFS[this.carriedItems[idx].type].color;
        mat.color.set(col);
        mat.emissive.set(col);
      } else {
        slot.visible = false;
      }
    });
  }

  private updateAscentElevatorVisuals(): void {
    if (!this.currentLayout) return;
    const fuelQuota = this.currentLayout.fuelQuota ?? this.currentLayout.quota;
    const ratio = Math.min(1, this.fuelDelivered / Math.max(1, fuelQuota));
    const met = this.gearInstalled && ratio >= 1;

    this.elevator.hopperFillMesh.scale.y = Math.max(0.08, ratio);
    this.elevator.hopperFillMesh.position.y = 0.17 + ratio * 0.28;
    const hMat = this.elevator.hopperFillMesh.material as THREE.MeshStandardMaterial;
    hMat.color.setHex(met ? 0x10b981 : 0x4ade80);
    hMat.emissive.setHex(met ? 0x10b981 : 0x16a34a);

    this.elevator.hopperPadMat.color.setHex(met ? 0x10b981 : 0x4ade80);
    this.elevator.leverBulbMat.color.setHex(met ? 0x10b981 : this.gearInstalled ? 0xfbbf24 : 0xef4444);
    this.elevator.leverBulbMat.emissive.setHex(
      met ? 0x10b981 : this.gearInstalled ? 0xd97706 : 0xdc2626,
    );
    this.elevator.leverPivot.rotation.x = met ? 0.15 : -0.45;
  }

  private updateElevatorVisuals(): void {
    if (this.chapter === 5) {
      this.updateAscentElevatorVisuals();
      return;
    }
    if (!this.currentLayout) return;
    const ratio = Math.min(1, this.deliveredValue / Math.max(1, this.currentLayout.quota));
    const met = ratio >= 1;

    this.elevator.hopperFillMesh.scale.y = Math.max(0.08, ratio);
    this.elevator.hopperFillMesh.position.y = 0.17 + ratio * 0.28;
    const hMat = this.elevator.hopperFillMesh.material as THREE.MeshStandardMaterial;
    hMat.color.setHex(met ? 0x10b981 : 0xf59e0b);
    hMat.emissive.setHex(met ? 0x10b981 : 0xd97706);

    this.elevator.hopperPadMat.color.setHex(met ? 0x10b981 : 0xf59e0b);
    this.elevator.leverBulbMat.color.setHex(met ? 0x10b981 : 0xef4444);
    this.elevator.leverBulbMat.emissive.setHex(met ? 0x10b981 : 0xdc2626);
    this.elevator.leverPivot.rotation.x = met ? 0.15 : -0.45;
  }

  private findNearestDownedTeammate(maxDist = 2.6): { id: string; name: string; x: number; z: number } | null {
    if (this.chapter !== 2) return null;
    const peers = this.mp.getRemotePlayers();
    let best: { id: string; name: string; x: number; z: number } | null = null;
    let bestDist = maxDist;
    for (const p of peers) {
      if (p.chapter !== 2 || p.phase !== 'gameover') continue;
      const d = Math.hypot(p.x - this.playerPos.x, p.z - this.playerPos.z);
      if (d < bestDist) {
        bestDist = d;
        best = { id: p.id, name: p.name, x: p.x, z: p.z };
      }
    }
    return best;
  }

  public exitLobbyElevator(): void {
    if (this.phase !== 'lobby') return;
    if (this.isPlayerInElevator()) {
      this.playerPos.set(0, 0, 2.2);
      this.playerVel.set(0, 0, 0);
      this.clickTarget = null;
      this.wasInLobbyElevator = false;
      this.emitHud();
    }
  }

  private ensureCrucifixSealRig(): CrucifixSealRig {
    if (!this.crucifixSealRig) {
      const rig = createCrucifixSealRig();
      rig.group.visible = false;
      this.collectGroupDisposables(rig.group);
      this.levelGroup.add(rig.group);
      this.crucifixSealRig = rig;
    }
    return this.crucifixSealRig;
  }

  private hideJumpscareRig(): void {
    this.activeJumpscareKind = null;
    if (!this.monsterJumpscareRig) return;
    this.monsterJumpscareRig.group.visible = false;
    this.monsterJumpscareRig.flyrusSprite.visible = false;
    this.monsterJumpscareRig.vissionSprite.visible = false;
    this.monsterJumpscareRig.chaserSprite.visible = false;
    this.monsterJumpscareRig.clawLeft.visible = false;
    this.monsterJumpscareRig.clawRight.visible = false;
  }

  private updateCrucifixSeal(dt: number, elapsed: number): void {
    const s = this.crucifixSealState;
    const rig = this.crucifixSealRig;
    if (!s || !s.active || !rig) return;

    s.timer += dt;
    const u = Math.min(1, s.timer / s.duration);
    const isChaserStun = s.monster === 'chaser' && !s.previewOnly;
    rig.group.visible = true;
    rig.group.position.set(s.x, 0, s.z);
    rig.group.updateMatrixWorld(true);

    // Phase timing:
    // - For chaser (Rust): 6 light chains burst out & bind Rust IN PLACE for 3s, then ONLY the crucifix disappears and Rust continues!
    // - For flyrus / vission: light chains reel in and drag the monster straight down into the floor portal.
    const reach = Math.min(1, u / (isChaserStun ? 0.14 : 0.17));
    const dragRaw = isChaserStun ? 0 : u <= 0.24 ? 0 : Math.min(1, (u - 0.24) / 0.62);
    const pull = isChaserStun ? 0 : Math.pow(dragRaw, 1.48);
    const closeU = u <= 0.86 ? 0 : Math.min(1, (u - 0.86) / 0.14);
    const flashOut = u > 0.84 ? Math.max(0, 1 - (u - 0.84) / 0.16) : 1;

    // 1. Expanding floor shockwave + sealing portal (hidden for stun) + pulsing sacred rune sigil
    const shockP = Math.min(1, u / 0.42);
    const shockEase = 1 - Math.pow(1 - shockP, 3);
    rig.shockRing.scale.setScalar(0.65 + shockEase * 2.55);
    rig.shockMat.opacity = Math.max(0, (1 - shockP) * 0.95);

    const spinBoost = 1 + u * 4.2;
    rig.floorSigil.rotation.z += dt * 2.6 * spinBoost;
    const sigilScale =
      (0.75 + Math.sin(Math.min(1, u * 1.8) * Math.PI * 0.5) * 0.65) * (1 - closeU * 0.85);
    rig.floorSigil.scale.setScalar(Math.max(0.08, sigilScale));

    if (isChaserStun) {
      rig.portalDisc.visible = false;
    } else {
      rig.portalDisc.visible = true;
      const portalOpen = Math.min(1, u / 0.2);
      const portalScale = Math.max(
        0.04,
        portalOpen * (1.12 + Math.sin(elapsed * 22) * 0.04) * (1 - closeU * 0.96),
      );
      rig.portalDisc.scale.setScalar(portalScale);
      rig.portalMat.opacity = 0.92 * portalOpen * (1 - closeU);
    }

    // 2. Monster violent thrashing & vertical position
    const resist = (1 - pull * 0.72) * (1 - closeU);
    const shakeAmp = resist * (isChaserStun ? 0.055 : 0.24);
    const shakeX = Math.sin(elapsed * (isChaserStun ? 52 : 74)) * shakeAmp;
    const shakeZ = Math.cos(elapsed * (isChaserStun ? 46 : 65)) * shakeAmp;

    const startCenterY = s.monster === 'chaser' ? 1.25 : 1.56;
    const monsterCenterY = isChaserStun
      ? 1.25
      : startCenterY + Math.sin(Math.min(1, u / 0.24) * Math.PI) * 0.24 - pull * 3.85;
    const monsterOriginY = isChaserStun
      ? 0
      : s.monster === 'flyrus'
        ? monsterCenterY - 0.08
        : s.monster === 'vission'
          ? monsterCenterY - 0.02
          : monsterCenterY - 1.25;
    const sinkScale = isChaserStun
      ? 1
      : monsterCenterY < 0.35
        ? Math.max(0.04, 1 - (0.35 - monsterCenterY) * 0.36)
        : 1;

    // 3. Containment rings clamp around the bound/dragged monster
    const cageY = Math.max(0.14, monsterCenterY);
    const clampIn = isChaserStun
      ? (0.88 + Math.sin(elapsed * 18) * 0.03) * (1 - closeU * 0.85)
      : Math.max(0.18, 1.05 - pull * 0.72) * (1 - closeU * 0.85);
    rig.outerRing.rotation.z += dt * 6.2 * spinBoost;
    rig.outerRing.position.y = Math.max(0.08, cageY * 0.82);
    rig.outerRing.scale.setScalar(clampIn);

    rig.midRing.rotation.y += dt * 7.8 * spinBoost;
    rig.midRing.rotation.x += dt * 4.8 * spinBoost;
    rig.midRing.position.y = Math.max(0.12, cageY);
    rig.midRing.scale.setScalar(clampIn);

    rig.innerRing.rotation.z -= dt * 8.9 * spinBoost;
    rig.innerRing.position.y = Math.max(0.16, cageY * 1.16);
    rig.innerRing.scale.setScalar(clampIn);

    // 4. Celestial beam pillar + 6 articulated light chains tracking from floor anchors to monster
    const apexBoost = u > 0.78 && u < 0.9 ? 1.8 : 1;
    rig.beamMat.opacity = (0.32 + Math.sin(elapsed * 24) * 0.08) * flashOut * apexBoost;
    const beamWidth = Math.max(
      0.14,
      (1.0 - pull * 0.65) * (u < 0.18 ? 0.4 + u * 3.2 : 1) * (1 - closeU * 0.8),
    );
    rig.beamPillar.scale.set(beamWidth, 1, beamWidth);

    const latchWorldX = s.x + shakeX * 0.75;
    const latchWorldZ = s.z + shakeZ * 0.75;
    const latchWorldY = Math.max(0.07, monsterCenterY);

    for (let i = 0; i < rig.chainTethers.length; i++) {
      const tether = rig.chainTethers[i];
      const ax = s.x + tether.anchorX;
      const ay = 0.06;
      const az = s.z + tether.anchorZ;

      const curX = THREE.MathUtils.lerp(ax, latchWorldX, reach);
      const curY = THREE.MathUtils.lerp(ay, latchWorldY, reach);
      const curZ = THREE.MathUtils.lerp(az, latchWorldZ, reach);
      const dist = Math.hypot(curX - ax, curY - ay, curZ - az);

      tether.linksGroup.visible = u < 0.96 && dist > 0.04;
      if (tether.linksGroup.visible) {
        tether.linksGroup.lookAt(curX, curY, curZ);
        tether.linksGroup.scale.set(
          1 - closeU * 0.5,
          1 - closeU * 0.5,
          Math.max(0.05, dist),
        );
      }
      tether.shackleRing.rotation.z += dt * 4.5;
      tether.shackleRing.scale.setScalar(Math.max(0.1, (1 - closeU * 0.9) * (0.9 + reach * 0.25)));
    }

    if ((isChaserStun ? u < 0.88 : dragRaw > 0.05 && dragRaw < 0.95) && Math.random() < 0.4) {
      this.spawnBurst(latchWorldX, Math.max(0.12, latchWorldY), latchWorldZ, 0x7dd3fc, 2);
    }

    // 5. Majestic floating Crucifix hovering above the bound monster
    const crossEnter = Math.min(1, u / 0.22);
    const crossScale =
      (0.72 + (1 - Math.pow(1 - crossEnter, 3)) * 0.54 + (u > 0.76 ? (u - 0.76) * 0.85 : 0)) *
      (1 - closeU * 0.55);
    rig.crossGroup.position.set(0, isChaserStun ? 2.65 : 2.25 - pull * 0.45, 0);
    rig.crossGroup.scale.setScalar(Math.max(0.1, crossScale));
    rig.crossGroup.rotation.y =
      Math.atan2(this.playerPos.x - s.x, this.playerPos.z - s.z) + Math.sin(elapsed * 9) * 0.1;
    rig.flareGroup.rotation.z += dt * 3.8 * spinBoost;
    rig.flareMat.opacity = (0.68 + (u > 0.68 ? 0.28 : 0)) * flashOut;

    rig.ringMat.opacity = 0.95 * flashOut;
    rig.haloMat.opacity = 0.92 * flashOut;
    rig.sigilMat.opacity = 0.96 * flashOut;
    rig.chainMat.opacity = 0.96 * flashOut;
    rig.crossMat.emissiveIntensity = 2.2 + Math.sin(elapsed * 32) * 0.75 + u * 2.5;

    if (this.entityGlowLight) {
      this.entityGlowLight.position.set(s.x, Math.max(0.6, latchWorldY + 0.4), s.z);
      this.entityGlowLight.color.setHex(u > 0.74 ? 0xfef08a : 0x38bdf8);
      this.entityGlowLight.distance = 22;
      this.entityGlowLight.intensity = (19 + Math.sin(elapsed * 28) * 5) * flashOut;
    }

    if (!s.previewOnly) {
      const tiltX = isChaserStun ? 0 : Math.sin(elapsed * 42) * 0.22 * resist + pull * 0.32;
      const tiltZ = Math.cos(elapsed * (isChaserStun ? 28 : 37)) * (isChaserStun ? 0.045 : 0.24) * resist;
      const visibleBelow = u < 0.87 && sinkScale > 0.05;
      if (s.monster === 'flyrus' && this.flyrusRig) {
        this.flyrusRig.group.visible = visibleBelow;
        this.flyrusRig.group.position.set(s.x + shakeX, monsterOriginY, s.z + shakeZ);
        this.flyrusRig.group.rotation.set(tiltX, this.flyrusRig.group.rotation.y, tiltZ);
        this.flyrusRig.group.scale.setScalar(sinkScale);
      } else if (s.monster === 'vission' && this.vissionRig) {
        this.vissionRig.group.visible = visibleBelow;
        this.vissionRig.group.position.set(s.x + shakeX, monsterOriginY, s.z + shakeZ);
        this.vissionRig.group.rotation.set(tiltX, this.vissionRig.group.rotation.y, tiltZ);
        this.vissionRig.group.scale.setScalar(sinkScale);
      } else if (s.monster === 'chaser' && this.mineChaserRig) {
        // Rust stays completely visible & full-sized right where it was caught
        this.mineChaserRig.group.visible = true;
        this.mineChaserRig.group.position.set(s.x + shakeX, 0, s.z + shakeZ);
        this.mineChaserRig.group.rotation.set(0, this.mineChaserRig.group.rotation.y, tiltZ);
        this.mineChaserRig.group.scale.setScalar(1);
        this.mineChaserRig.leftLeg.rotation.x = 0;
        this.mineChaserRig.rightLeg.rotation.x = 0;
        this.mineChaserRig.leftArm.rotation.x = -0.68 + Math.sin(elapsed * 22) * 0.06;
        this.mineChaserRig.rightArm.rotation.x = -0.68 - Math.sin(elapsed * 22) * 0.06;
        this.mineChaserRig.torsoGroup.position.y = 1.05;
        this.mineChaserRig.torsoGroup.rotation.z = Math.sin(elapsed * 26) * 0.045 * resist;
        this.mineChaserRig.crimsonLight.intensity = 4.6 + Math.sin(elapsed * 16) * 1.4;
      }
    }

    if (s.timer >= s.duration) {
      rig.group.visible = false;
      rig.portalDisc.visible = true;
      rig.crossGroup.scale.setScalar(1);
      rig.outerRing.scale.setScalar(1);
      rig.midRing.scale.setScalar(1);
      rig.innerRing.scale.setScalar(1);
      rig.floorSigil.scale.setScalar(1);
      rig.portalDisc.scale.setScalar(1);
      for (const tether of rig.chainTethers) {
        tether.linksGroup.scale.set(1, 1, 1);
        tether.shackleRing.scale.setScalar(1);
      }
      this.spawnBurst(s.x, 0.35, s.z, 0xfef08a, 34);
      this.spawnBurst(s.x, 0.75, s.z, 0x38bdf8, 28);
      shaftAudio.playPowerRestore();

      if (!s.previewOnly) {
        if (s.monster === 'flyrus' && this.flyrusRig) {
          this.flyrusRig.group.visible = false;
          this.flyrusRig.group.rotation.set(0, 0, 0);
          this.flyrusRig.group.scale.setScalar(1);
        } else if (s.monster === 'vission' && this.vissionRig) {
          this.vissionRig.group.visible = false;
          this.vissionRig.group.rotation.set(0, 0, 0);
          this.vissionRig.group.scale.setScalar(1);
        } else if (s.monster === 'chaser' && this.mineChaserRig) {
          // Only the crucifix disappears; Rust stays right here and resumes chasing!
          this.mineChaserRig.group.visible = true;
          this.mineChaserRig.group.position.set(s.x, 0, s.z);
          this.mineChaserRig.group.rotation.set(0, this.mineChaserRig.group.rotation.y, 0);
          this.mineChaserRig.group.scale.setScalar(1);
          this.mineChaseActive = true;
          this.mineChaseStepTimer = 0.2;
          this.mineChaseCrucifixImmuneTimer = 1.8;
          this.showToast('⚡ 십자가 속박이 풀렸습니다! 러스트가 다시 추격을 이어갑니다!');
        }
      }
      this.crucifixSealState = null;
    }
  }

  private tryConsumeCrucifixDefense(monster: 'flyrus' | 'vission' | 'chaser'): boolean {
    const freeAura = this.creatorCrucifixAura;
    if (!freeAura && this.crucifixCount <= 0) return false;
    if (
      monster === 'chaser' &&
      this.crucifixSealState?.active &&
      this.crucifixSealState.monster === 'chaser'
    ) {
      return false;
    }
    if (!freeAura) {
      this.crucifixCount -= 1;
      if (this.crucifixCount <= 0 && this.equippedItem === 'crucifix') {
        this.equippedItem = 'none';
        setRigEquippedProp(this.player, 'none');
      }
    }
    this.runCrucifixDefenseCount += 1;
    this.unlockBadge('crucifix_exorcist', true);
    this.reviveGraceTimer = monster === 'chaser' ? 4.4 : 4.2;
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.36);
    this.cutsceneFovOffset = 6;
    this.triggerHandAction('crucifix_banish');

    let sx = this.playerPos.x + Math.sin(this.lookYaw) * 3.4;
    let sz = this.playerPos.z + Math.cos(this.lookYaw) * 3.4;

    if (monster === 'flyrus') {
      if (this.flyrusRig && this.flyrusRig.group.visible) {
        sx = this.flyrusRig.group.position.x;
        sz = this.flyrusRig.group.position.z;
      }
      this.flyrusState = 'idle';
      this.flyrusKilledPlayer = false;
      this.flyrusCooldown = 30 + Math.random() * 14;
      this.flyrusCustomStart = null;
      this.flyrusCustomEnd = null;
      this.player.flashlight.intensity = this.getFlashlightPower();
      this.showToast(
        freeAura
          ? '✝️ 성역 오라 자동 봉인! 플라이러스를 하늘의 사슬로 속박했습니다!'
          : `✝️ 십자가 봉인 발동! 플라이러스를 빛의 기둥으로 제압합니다! (남은 십자가 ${this.crucifixCount}개)`,
      );
    } else if (monster === 'vission') {
      if (this.vissionRig && this.vissionRig.group.visible) {
        sx = this.vissionRig.group.position.x;
        sz = this.vissionRig.group.position.z;
      }
      this.vissionState = 'idle';
      this.vissionKilledPlayer = false;
      this.vissionCustomStart = null;
      this.vissionCustomEnd = null;
      this.player.flashlight.intensity = this.getFlashlightPower();
      this.showToast(
        freeAura
          ? '✝️ 성역 오라 자동 봉인! 비시온을 빛의 결계로 속박했습니다!'
          : `✝️ 십자가 봉인 발동! 비시온을 성스러운 사슬로 봉인합니다! (남은 십자가 ${this.crucifixCount}개)`,
      );
    } else {
      if (this.mineChaserRig) {
        this.mineChaserRig.group.visible = true;
        sx = this.mineChaserRig.group.position.x;
        sz = this.mineChaserRig.group.position.z;
      }
      this.mineChaseActive = false;
      this.showToast(
        freeAura
          ? '✝️ 성역 오라 발동! 러스트가 빛의 사슬에 묶여 3초 동안 속박됩니다!'
          : `✝️ 십자가 속박 발동! 러스트가 3초 동안 그 자리에 멈춥니다! (남은 십자가 ${this.crucifixCount}개)`,
      );
    }

    const sealRig = this.ensureCrucifixSealRig();
    sealRig.group.position.set(sx, 0, sz);
    sealRig.group.visible = true;
    this.crucifixSealState = {
      active: true,
      monster,
      timer: 0,
      duration: monster === 'chaser' ? 3.0 : 2.15,
      x: sx,
      y: 0,
      z: sz,
      previewOnly: false,
    };

    this.spawnBurst(sx, 1.5, sz, 0xfef08a, 38);
    this.spawnBurst(sx, 1.85, sz, 0x38bdf8, 28);
    shaftAudio.playCrucifixBlock();
    this.emitHud();
    return true;
  }

  private triggerDeathMotion(
    reason: string,
    jumpscareKind: 'flyrus' | 'vission' | 'chaser' | null = null,
    bypassGodMode = false,
  ): void {
    if (!bypassGodMode && this.phase !== 'exploring' && this.phase !== 'descending' && this.phase !== 'lobby') return;
    if (!bypassGodMode && (this.creatorGodMode || this.reviveGraceTimer > 0)) return;
    if (!bypassGodMode && (this.crucifixCount > 0 || this.creatorCrucifixAura)) {
      const monsterKind: 'flyrus' | 'vission' | 'chaser' = jumpscareKind ?? (reason.includes('플라이러스')
        ? 'flyrus'
        : reason.includes('비시온')
          ? 'vission'
          : 'chaser');
      if (this.tryConsumeCrucifixDefense(monsterKind)) {
        return;
      }
    }
    this.hidingCabinetId = null;
    this.cabinetMotion = null;
    this.crucifixSealState = null;
    if (this.crucifixSealRig) this.crucifixSealRig.group.visible = false;
    shaftAudio.stopRainLoop();
    shaftAudio.stopBlizzardLoop();
    shaftAudio.stopCartLoop();
    shaftAudio.stopChopperLoop();
    this.phase = 'cutscene';
    this.cutsceneMode = 'death';
    this.cutsceneElapsed = 0;
    this.cutsceneStage = 0;
    this.cutsceneSubtitle = null;
    this.cutsceneTitleCard = false;
    this.cutsceneInteractive = false;
    this.cutsceneBlackout = 0;
    this.cutsceneInstantBlackout = false;
    this.cutsceneCollapseEyeY = 1.56;
    this.cutsceneCollapseRoll = 0;
    this.cutsceneFovOffset = jumpscareKind ? 12 : 0;
    this.cutsceneVignette = jumpscareKind ? 0.85 : 0.55;
    this.cutsceneImpactFlash = jumpscareKind ? 0.78 : 0.42;
    this.deathEncroachProgress = 0;
    this.deathSkullProgress = 0;
    this.cutsceneHandMode = 'none';
    this.cutsceneHandProgress = 0;
    this.cutsceneWalkSpeed = 0;
    this.resetCutsceneCapture();
    this.pendingDeathReason = reason;
    this.heldKeys.clear();
    this.isLookDragging = false;
    this.clickTarget = null;
    this.releasePointerLock();
    this.player.bodyPivot.visible = false;
    if (this.localNameTag) this.localNameTag.visible = false;
    this.shakeIntensity = jumpscareKind ? 0.44 : 0.22;

    this.hideJumpscareRig();
    this.activeJumpscareKind = jumpscareKind;
    if (jumpscareKind && this.monsterJumpscareRig) {
      const jr = this.monsterJumpscareRig;
      jr.group.visible = true;
      jr.group.position.set(0, 0, -0.78);
      jr.flyrusSprite.visible = jumpscareKind === 'flyrus';
      jr.vissionSprite.visible = jumpscareKind === 'vission';
      jr.chaserSprite.visible = jumpscareKind === 'chaser';
      jr.clawLeft.visible = jumpscareKind === 'chaser';
      jr.clawRight.visible = jumpscareKind === 'chaser';
      shaftAudio.playJumpscare(jumpscareKind);
    } else {
      shaftAudio.playDeathEncroach();
    }
    this.emitHud();
  }

  private triggerGameOver(reason: string): void {
    this.hideJumpscareRig();
    this.runDeathCount += 1;
    this.phase = 'gameover';
    this.gameOverReason = reason;
    this.cutsceneBlackout = 0;
    this.cutsceneInstantBlackout = false;
    this.deathEncroachProgress = 0;
    this.deathSkullProgress = 0;
    this.cutsceneCollapseEyeY = 1.56;
    this.cutsceneCollapseRoll = 0;
    this.cutsceneFovOffset = 0;
    this.cutsceneVignette = 0;
    this.cutsceneImpactFlash = 0;
    this.cutsceneHandMode = 'none';
    this.cutsceneWalkSpeed = 0;
    this.heldKeys.clear();
    this.isLookDragging = false;
    this.releasePointerLock();
    shaftAudio.playGameOver();
    this.emitHud();
  }

  private showToast(msg: string): void {
    this.toastMessage = msg;
    this.toastTimer = 2.8;
  }

  private spawnBurst(x: number, y: number, z: number, colorHex: number, count: number): void {
    let spawned = 0;
    let colorDirty = false;
    _color.setHex(colorHex);
    for (let i = 0; i < this.maxParticles && spawned < count; i++) {
      const p = this.particles[i];
      if (!p.active) {
        p.active = true;
        this.activeParticleCount++;
        p.x = x + (Math.random() - 0.5) * 0.35;
        p.y = y + (Math.random() - 0.5) * 0.25;
        p.z = z + (Math.random() - 0.5) * 0.35;
        const a = Math.random() * Math.PI * 2;
        const spd = 1.4 + Math.random() * 3.4;
        p.vx = Math.cos(a) * spd;
        p.vy = 1.6 + Math.random() * 3.2;
        p.vz = Math.sin(a) * spd;
        p.maxLife = 0.4 + Math.random() * 0.35;
        p.life = p.maxLife;
        p.scale = 0.8 + Math.random() * 0.9;
        p.colorHex = colorHex;
        this.particleMesh.setColorAt(i, _color);
        colorDirty = true;
        spawned++;
      }
    }
    if (colorDirty && this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  // === O(1) Spatial Collision Helper ===
  private resolveCollisions(pos: THREE.Vector3, radius: number): void {
    if (!this.currentLayout) return;

    if (this.phase === 'descending' || (this.phase === 'cutscene' && !this.cutsceneInteractive)) {
      pos.x = THREE.MathUtils.clamp(pos.x, -1.7, 1.7);
      pos.z = THREE.MathUtils.clamp(pos.z, -1.7, 1.7);
      return;
    }

    if (this.chapter === 3 && this.phase === 'exploring') {
      pos.x = THREE.MathUtils.clamp(pos.x, -35.5, 35.5);
      pos.z = THREE.MathUtils.clamp(pos.z, -72.0, 10.2);
    }

    if (this.chapter === 6 && this.phase === 'exploring') {
      pos.x = THREE.MathUtils.clamp(pos.x, -26.8, 26.8);
      pos.z = THREE.MathUtils.clamp(pos.z, -26.9, 20.8);
    }

    if (this.chapter === 7 && this.phase === 'exploring') {
      pos.x = THREE.MathUtils.clamp(pos.x, -20.4, 20.4);
      pos.z = THREE.MathUtils.clamp(pos.z, -26.8, 18.8);
    }

    if (this.chapter === 8 && this.phase === 'exploring') {
      pos.x = THREE.MathUtils.clamp(pos.x, -22.2, 22.2);
      pos.z = THREE.MathUtils.clamp(pos.z, -24.2, 22.2);
    }

    if (
      this.phase !== 'lobby' &&
      this.elevator.group.visible &&
      pos.z < 2.35 &&
      pos.z > -2.5 &&
      Math.abs(pos.x) < 2.45
    ) {
      pos.x = THREE.MathUtils.clamp(pos.x, -1.85, 1.85);
      pos.z = Math.max(-1.75, pos.z);
    }

    if (this.creatorNoclip && this.phase === 'exploring') {
      pos.x = THREE.MathUtils.clamp(pos.x, -160, 160);
      pos.z = THREE.MathUtils.clamp(pos.z, -240, 160);
      return;
    }

    const resolveBox = (b: AABB) => {
      const cx = THREE.MathUtils.clamp(pos.x, b.minX, b.maxX);
      const cz = THREE.MathUtils.clamp(pos.z, b.minZ, b.maxZ);
      const dx = pos.x - cx;
      const dz = pos.z - cz;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = radius - dist;
          pos.x += (dx / dist) * push;
          pos.z += (dz / dist) * push;
        } else {
          const left = Math.abs(pos.x - b.minX);
          const right = Math.abs(b.maxX - pos.x);
          const top = Math.abs(pos.z - b.minZ);
          const bot = Math.abs(b.maxZ - pos.z);
          const minSide = Math.min(left, right, top, bot);
          if (minSide === left) pos.x = b.minX - radius;
          else if (minSide === right) pos.x = b.maxX + radius;
          else if (minSide === top) pos.z = b.minZ - radius;
          else pos.z = b.maxZ + radius;
        }
      }
    };

    const doors = this.currentLayout.doors;
    for (let pass = 0; pass < 2; pass++) {
      if (
        this.phase !== 'lobby' &&
        this.elevator.group.visible &&
        pos.z < 0.2 &&
        Math.abs(pos.x) < 2.3
      ) {
        resolveBox({ minX: -2.05, maxX: -0.8, minZ: -2.0, maxZ: -1.0 });
        resolveBox({ minX: 1.05, maxX: 1.95, minZ: -1.9, maxZ: -1.1 });
      }

      const gx = Math.round(pos.x / CELL_SIZE);
      const gz = Math.round(pos.z / CELL_SIZE);
      const bucket: AABB[] | undefined = this.currentLayout.colliderBuckets.get(`${gx},${gz}`);
      if (bucket) {
        for (let i = 0; i < bucket.length; i++) {
          resolveBox(bucket[i]);
        }
      }

      // Closed hotel doors block movement until opened (quick distance reject avoids 80+ AABB tests per frame)
      for (let i = 0; i < doors.length; i++) {
        const door = doors[i];
        if (!door.isOpen && Math.abs(door.x - pos.x) < 1.8 && Math.abs(door.z - pos.z) < 1.8) {
          resolveBox(door.collider);
        }
      }
    }
  }

  private markVisitedAroundPlayer(): void {
    if (!this.currentLayout) return;
    const pgx = Math.round(this.playerPos.x / CELL_SIZE);
    const pgz = Math.round(this.playerPos.z / CELL_SIZE);
    if (pgx === this.lastVisitedGx && pgz === this.lastVisitedGz) return;
    this.lastVisitedGx = pgx;
    this.lastVisitedGz = pgz;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const k = `${pgx + dx},${pgz + dz}`;
        if (this.currentLayout.cellSet.has(k)) {
          this.exploredCellKeys.add(k);
        }
      }
    }
  }

  // === Events ===
  private resolveEventCode(e: KeyboardEvent): string {
    if (e.code && e.code !== 'Unidentified' && e.code !== '') {
      return e.code;
    }
    switch (e.key.toLowerCase()) {
      case 'w':
      case 'ㅈ':
        return 'KeyW';
      case 's':
      case 'ㄴ':
        return 'KeyS';
      case 'a':
      case 'ㅁ':
        return 'KeyA';
      case 'd':
      case 'ㅇ':
        return 'KeyD';
      case 'e':
      case 'ㄷ':
      case 'ㄸ':
        return 'KeyE';
      case 'q':
      case 'ㅂ':
      case 'ㅃ':
        return 'KeyQ';
      case 'f':
      case 'ㄹ':
        return 'KeyF';
      case 'v':
      case 'ㅍ':
        return 'KeyV';
      case 'z':
      case 'ㅋ':
        return 'KeyZ';
      case 'c':
      case 'ㅊ':
        return 'KeyC';
      default:
        return e.key;
    }
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable)
    ) {
      return;
    }

    const code = this.resolveEventCode(e);
    if (
      this.phase === 'exploring' ||
      this.phase === 'descending' ||
      this.phase === 'lobby' ||
      (this.phase === 'cutscene' && this.cutsceneInteractive)
    ) {
      if (
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'Space'
      ) {
        e.preventDefault();
        if (code === 'Space' && target && target.tagName === 'BUTTON') {
          target.blur();
        }
      }
    }

    if (e.repeat) {
      this.heldKeys.add(code);
      return;
    }
    this.heldKeys.add(code);

    if (this.splashActive || this.uiModalOpen) {
      return;
    }

    if (this.phase === 'title') {
      if (code === 'Enter' || code === 'Space') {
        e.preventDefault();
        this.enterLobby();
      }
      return;
    }

    if (code === 'Escape') {
      e.preventDefault();
      if (this.phase === 'exploring' || this.phase === 'descending') {
        this.pauseGame();
      } else if (this.phase === 'paused') {
        this.resumeGame();
      }
      return;
    }

    if (this.phase === 'lobby') {
      if (code === 'Space') {
        this.triggerJump();
      } else if (code === 'KeyE') {
        e.preventDefault();
        this.performContextAction();
      } else if (this.isPlayerInElevator() && code === 'Digit1') {
        this.startChapter(1);
      } else if (this.isPlayerInElevator() && code === 'Digit2') {
        this.startChapter(2);
      } else if (this.isPlayerInElevator() && code === 'Digit3') {
        this.startChapter(3);
      } else if (this.isPlayerInElevator() && code === 'Digit4') {
        this.startChapter(4);
      } else if (this.isPlayerInElevator() && code === 'Digit5') {
        this.startChapter(5);
      } else if (this.isPlayerInElevator() && code === 'Digit6') {
        this.startChapter(6);
      } else if (this.isPlayerInElevator() && code === 'Digit7') {
        this.startChapter(7);
      } else if (this.isPlayerInElevator() && code === 'Digit8') {
        this.startChapter(8);
      } else if (code === 'KeyF') {
        this.toggleFlashlight();
      } else if (code === 'KeyV') {
        this.toggleCameraMode();
      } else if (this.cameraMode === 'tactical' && (code === 'Equal' || code === 'BracketRight')) {
        this.adjustThirdPersonZoom(-0.12);
      } else if (this.cameraMode === 'tactical' && (code === 'Minus' || code === 'BracketLeft')) {
        this.adjustThirdPersonZoom(0.12);
      }
      return;
    }

    if (this.phase === 'descending') {
      if (code === 'Space') {
        this.triggerJump();
      } else if (code === 'KeyV') {
        this.toggleCameraMode();
      } else if (this.cameraMode === 'tactical' && (code === 'Equal' || code === 'BracketRight')) {
        this.adjustThirdPersonZoom(-0.12);
      } else if (this.cameraMode === 'tactical' && (code === 'Minus' || code === 'BracketLeft')) {
        this.adjustThirdPersonZoom(0.12);
      }
      return;
    }

    if (this.phase === 'cutscene' && this.cutsceneInteractive) {
      if (code === 'Space') {
        this.triggerJump();
      } else if (code === 'KeyF') {
        this.toggleFlashlight();
      }
      return;
    }

    if (this.phase === 'exploring') {
      if (code === 'Space') {
        this.triggerJump();
      } else if (code === 'KeyE') {
        e.preventDefault();
        this.performContextAction();
      } else if (code === 'Digit1') {
        this.equipInventoryItem('crucifix');
      } else if (code === 'Digit2') {
        this.equipInventoryItem('bandage');
      } else if (code === 'KeyX') {
        this.useBandage();
      } else if (code === 'KeyQ') {
        this.triggerScannerPulse();
      } else if (code === 'KeyF') {
        this.toggleFlashlight();
      } else if (code === 'KeyV') {
        this.toggleCameraMode();
      } else if (this.cameraMode === 'tactical' && (code === 'Equal' || code === 'BracketRight')) {
        this.adjustThirdPersonZoom(-0.12);
      } else if (this.cameraMode === 'tactical' && (code === 'Minus' || code === 'BracketLeft')) {
        this.adjustThirdPersonZoom(0.12);
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    const code = this.resolveEventCode(e);
    this.heldKeys.delete(code);
  };

  private onWindowBlur = () => {
    this.heldKeys.clear();
    this.isLookDragging = false;
  };

  private onPointerLockChange = () => {
    this.isPointerLocked =
      document.pointerLockElement === this.renderer.domElement;
  };

  private onPointerDown = (e: PointerEvent) => {
    shaftAudio.unlock();
    const allowLook =
      this.phase === 'exploring' ||
      this.phase === 'descending' ||
      this.phase === 'lobby' ||
      (this.phase === 'cutscene' && this.cutsceneInteractive);
    if (!allowLook) return;
    this.renderer.domElement.focus({ preventScroll: true });
    if (e.button === 2) {
      this.isLookDragging = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      try {
        this.renderer.domElement.setPointerCapture?.(e.pointerId);
      } catch {
        // ignore
      }
      return;
    }
    if (e.button === 0) {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      if (!this.isPointerLocked && (this.cameraMode === 'visor' || this.cameraMode === 'tactical')) {
        this.isLookDragging = true;
        try {
          this.renderer.domElement.setPointerCapture?.(e.pointerId);
        } catch {
          // ignore
        }
      }
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    const allowLook =
      this.phase === 'exploring' ||
      this.phase === 'descending' ||
      this.phase === 'lobby' ||
      (this.phase === 'cutscene' && this.cutsceneInteractive);
    if (!allowLook) return;
    const sens = this.cameraSensitivity;
    if (this.isPointerLocked) {
      this.lookYaw -= e.movementX * 0.0022 * sens;
      if (this.cameraMode === 'visor') {
        this.lookPitch = THREE.MathUtils.clamp(
          this.lookPitch - e.movementY * 0.0018 * sens,
          -1.05,
          1.05,
        );
      } else {
        this.thirdPersonPitch = THREE.MathUtils.clamp(
          this.thirdPersonPitch + e.movementY * 0.0018 * sens,
          0.18,
          1.24,
        );
      }
      return;
    }
    if (this.isLookDragging) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.lookYaw -= dx * 0.0036 * sens;
      if (this.cameraMode === 'visor') {
        this.lookPitch = THREE.MathUtils.clamp(
          this.lookPitch - dy * 0.0028 * sens,
          -1.05,
          1.05,
        );
      } else {
        this.thirdPersonPitch = THREE.MathUtils.clamp(
          this.thirdPersonPitch + dy * 0.0028 * sens,
          0.18,
          1.24,
        );
      }
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    try {
      if (this.renderer.domElement.hasPointerCapture?.(e.pointerId)) {
        this.renderer.domElement.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    if (e.button === 2) {
      this.isLookDragging = false;
      return;
    }
    if (e.button !== 0) return;
    this.isLookDragging = false;

    const allowLock =
      this.phase === 'exploring' ||
      this.phase === 'lobby' ||
      (this.phase === 'cutscene' && this.cutsceneInteractive);
    if (!allowLock) return;
    if (!this.isPointerLocked && e.target !== this.renderer.domElement) return;
    if (Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y) > 8) {
      return;
    }

    if (this.cameraMode === 'visor') {
      if (e.pointerType !== 'touch' && !this.isPointerLocked) {
        try {
          Promise.resolve(this.renderer.domElement.requestPointerLock?.()).catch(() => {});
        } catch {
          // ignore if sandbox blocks pointer lock; drag-look remains active
        }
      }
      return;
    }

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    if (this.raycaster.ray.intersectPlane(this.floorPlane, _vec3)) {
      this.clickTarget = _vec3.clone();
    }
  };

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private onWheel = (e: WheelEvent) => {
    if (this.cameraMode !== 'tactical' || this.uiModalOpen || this.splashActive) return;
    const allowZoom =
      this.phase === 'exploring' ||
      this.phase === 'descending' ||
      this.phase === 'lobby' ||
      (this.phase === 'cutscene' && this.cutsceneInteractive);
    if (!allowZoom) return;
    e.preventDefault();
    const step =
      Math.sign(e.deltaY) *
      Math.min(0.16, Math.max(0.05, Math.abs(e.deltaY) * 0.0011));
    this.adjustThirdPersonZoom(step);
  };

  private onResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    const isCoarsePointer =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(pointer: coarse)')?.matches ||
        window.matchMedia?.('(any-pointer: coarse)')?.matches);
    const maxDpr = this.isSoftwareGl || isCoarsePointer ? 1 : 1.15;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
  };

  private bindEvents(): void {
    document.addEventListener('keydown', this.onKeyDown, { capture: true });
    document.addEventListener('keyup', this.onKeyUp, { capture: true });
    window.addEventListener('blur', this.onWindowBlur);
    window.addEventListener('resize', this.onResize);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    canvas.addEventListener('contextmenu', this.onContextMenu);
  }

  // === Main Simulation & Render Loop ===
  private startLoop(): void {
    this.clock.start();
    const tick = () => {
      if (this.disposed) return;
      const rawDt = this.clock.getDelta();
      const dt = Math.min(rawDt, 0.05);

      this.update(dt);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };
    this.frameId = requestAnimationFrame(tick);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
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

  private updateInteriorVisibilityCulling(force = false): void {
    if (this.chapter === 3 || this.chapter === 6 || this.chapter === 7 || this.chapter === 8) return;
    const px = this.playerPos.x;
    const pz = this.playerPos.z;
    const movedSq = (px - this.lastCullX) * (px - this.lastCullX) + (pz - this.lastCullZ) * (pz - this.lastCullZ);
    if (!force && movedSq < 1.44 && this.cullTimer < 0.22) return;

    this.lastCullX = px;
    this.lastCullZ = pz;
    this.cullTimer = 0;

    // Match interior cull radius to chapter fog density (reveals full hall once Chapter 4 power is restored)
    const maxDistSq =
      this.chapter === 4 && this.powerRestored
        ? 1e8
        : this.chapter === 5
          ? 24 * 24
          : 18 * 18;

    for (const { rig, inst } of this.doorRigs.values()) {
      const dx = inst.x - px;
      const dz = inst.z - pz;
      const animating = this.activeAnimatingDoors.has(inst.id);
      rig.group.visible = animating || dx * dx + dz * dz <= maxDistSq;
    }

    for (const { rig, inst } of this.drawerRigs.values()) {
      const dx = inst.x - px;
      const dz = inst.z - pz;
      const animating = this.activeAnimatingDrawers.has(inst.id);
      rig.group.visible = animating || dx * dx + dz * dz <= maxDistSq;
    }

    for (const { rig, inst } of this.hideCabinetRigs.values()) {
      const dx = inst.x - px;
      const dz = inst.z - pz;
      const animating = this.activeAnimatingCabinets.has(inst.id) || this.cabinetMotion?.cabId === inst.id;
      rig.group.visible = animating || this.hidingCabinetId === inst.id || dx * dx + dz * dz <= maxDistSq;
    }

    for (const [id, mesh] of this.lootMeshes) {
      const item = this.lootById.get(id);
      if (!item || !item.revealed || item.collected || item.deposited) continue;
      if (mesh.parent !== this.levelGroup) continue;
      const dx = item.x - px;
      const dz = item.z - pz;
      mesh.visible = dx * dx + dz * dz <= maxDistSq;
    }

    for (const [id, mesh] of this.coinMeshes) {
      const coin = this.coinById.get(id);
      if (!coin || !coin.revealed || coin.collected) continue;
      const dx = coin.x - px;
      const dz = coin.z - pz;
      mesh.visible = dx * dx + dz * dz <= maxDistSq;
    }

    for (const [id, mesh] of this.fuelMeshes) {
      const can = this.fuelById.get(id);
      if (!can || !can.revealed || can.collected) continue;
      const dx = can.x - px;
      const dz = can.z - pz;
      mesh.visible = dx * dx + dz * dz <= maxDistSq;
    }
  }

  private update(dt: number): void {
    const elapsed = this.clock.elapsedTime;

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.toastMessage = null;
        this.emitHud();
      }
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 1.4);
    this.scannerCooldown = Math.max(0, this.scannerCooldown - dt);

    if (this.phase === 'title') {
      if (this.firstPersonArms) this.firstPersonArms.group.visible = false;
      this.titleOrbitAngle += dt * 0.22;
      _camDesired.set(
        Math.sin(this.titleOrbitAngle) * 10.5,
        6.8,
        Math.cos(this.titleOrbitAngle) * 9.5 + 1.5,
      );
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-3 * dt));
      this.camera.lookAt(0, 1.8, -1.2);
      if (this.entityGlowLight) this.entityGlowLight.intensity = 0;
      this.updateHotelLightPool(elapsed, 0, 1.5);
      return;
    }

    if (this.phase === 'lobby') {
      if (this.entityGlowLight) this.entityGlowLight.intensity = 0;
      if (!this.splashActive) {
        if (this.heldKeys.has('KeyZ')) this.lookYaw += dt * 1.85;
        if (this.heldKeys.has('KeyC')) this.lookYaw -= dt * 1.85;
        this.updatePlayer(dt);
        const inElevNow = this.isPlayerInElevator();
        if (inElevNow !== this.wasInLobbyElevator) {
          this.wasInLobbyElevator = inElevNow;
          if (inElevNow) {
            this.exitPointerLockForUi();
            shaftAudio.playElevatorArrive();
          }
          this.emitHud();
        }
      }
      this.elevator.beaconLight.intensity = 4.9 + Math.sin(elapsed * 3.5) * 0.35;
      if (this.mp.isConnected()) {
        this.mp.updateLocalTransform(this.buildLocalTransformPayload());
      }
      this.updateRemotePlayers(dt);
      this.updateHotelLightPool(elapsed, this.playerPos.x, this.playerPos.z);
      this.updateParticles(dt);
      this.updateCamera(dt);
      this.hudEmitTimer += dt;
      if (this.hudEmitTimer >= 0.1) {
        this.hudEmitTimer = 0;
        this.emitHud();
      }
      return;
    }

    if (this.phase === 'victory') {
      if (this.entityGlowLight) this.entityGlowLight.intensity = 0;
      if (this.firstPersonArms) this.firstPersonArms.group.visible = false;
      this.updateParticles(dt);
      return;
    }

    if (this.phase === 'paused' || this.phase === 'gameover') {
      if (this.entityGlowLight) this.entityGlowLight.intensity = 0;
      if (this.firstPersonArms) this.firstPersonArms.group.visible = false;
      if (this.mp.isConnected()) {
        this.mp.updateLocalTransform(this.buildLocalTransformPayload());
        this.updateRemotePlayers(dt);
        this.updateParticles(dt);
        if (this.phase === 'gameover' && this.chapter === 2) {
          this.updateCamera(dt);
        }
      }
      return;
    }

    if (this.reviveGraceTimer > 0) {
      this.reviveGraceTimer = Math.max(0, this.reviveGraceTimer - dt);
    }

    if (this.floorBannerTimer > 0) {
      this.floorBannerTimer = Math.max(0, this.floorBannerTimer - dt);
      if (this.floorBannerTimer === 0) {
        this.emitHud();
      }
    }

    if (this.phase === 'cutscene') {
      this.updateCutscene(dt, elapsed);
      return;
    }

    if (this.phase === 'descending') {
      if (this.entityGlowLight) this.entityGlowLight.intensity = 0;
      for (let i = 0; i < this.hotelLightPool.length; i++) {
        this.hotelLightPool[i].intensity = 0;
      }
      this.descentTimer -= dt;
      if (this.chapter === 5) {
        // Rings move downward as the elevator ascends upward
        this.shaftScroll = (this.shaftScroll - dt * 15 + 4.2) % 4.2;
      } else {
        this.shaftScroll = (this.shaftScroll + dt * 15) % 4.2;
      }
      this.shaftRings.forEach((rg, i) => {
        rg.position.y = -12 + i * 4.2 + this.shaftScroll;
      });
      this.elevator.beaconLight.intensity = 2.6 + Math.sin(elapsed * 12) * 1.1;
      this.shakeIntensity = 0.04;

      if (this.heldKeys.has('KeyZ')) this.lookYaw += dt * 1.85;
      if (this.heldKeys.has('KeyC')) this.lookYaw -= dt * 1.85;
      this.updatePlayer(dt);

      if (this.descentTimer <= 0) {
        this.phase = 'exploring';
        this.levelGroup.visible = true;
        this.shaftGroup.visible = false;
        this.shakeIntensity = 0.24;
        shaftAudio.playElevatorArrive();
        this.applyPendingWarpCoords();
        if (this.chapter === 5) {
          const fuelQ = this.currentLayout?.fuelQuota ?? 100;
          if (this.floor === ASCENT_START_FLOOR && !this.gearInstalled) {
            this.showToast(`THE ASCENT · FLOOR ${ASCENT_START_FLOOR} 도착 — 잠긴 방에서 숨겨진 기어와 연료를 찾으세요!`);
          } else {
            this.showToast(`THE ASCENT · FLOOR ${this.floor} 도착 — 연료통을 모아 ${fuelQ}L를 채우세요!`);
          }
        } else {
          const placeLabel = this.chapter === 2 ? 'THE MINE' : 'THE HOTEL';
          if (this.deliveredValue > 0) {
            this.showToast(
              `${placeLabel} · FLOOR ${this.floor} 도착! 이월 $${this.deliveredValue} 반영 (목표 $${this.currentLayout?.quota})`,
            );
          } else {
            this.showToast(
              `${placeLabel} · FLOOR ${this.floor} 도착! 음식을 모아 $${this.currentLayout?.quota}를 넘기세요`,
            );
          }
        }
        this.emitHud();
      }
      this.updateCamera(dt);
      return;
    }

    // Exploring Phase
    if (this.chapter === 4) {
      this.blackoutElapsed += dt;
    }
    if (this.chapter === 3) {
      this.updateOutHotel(dt, elapsed);
      return;
    }
    if (this.chapter === 6) {
      this.updateRooftop(dt, elapsed);
      return;
    }
    if (this.chapter === 7) {
      this.updateSewer(dt, elapsed);
      return;
    }
    if (this.chapter === 8) {
      this.updateCore(dt, elapsed);
      return;
    }

    if (this.elevator.group.visible) {
      this.elevator.gateMesh.position.y = THREE.MathUtils.damp(
        this.elevator.gateMesh.position.y,
        3.08,
        7,
        dt,
      );
      this.elevator.beaconLight.intensity = 4.6 + Math.sin(elapsed * 4.2) * 0.45;
    }

    if (this.heldKeys.has('KeyZ')) this.lookYaw += dt * 1.85;
    if (this.heldKeys.has('KeyC')) this.lookYaw -= dt * 1.85;

    this.updatePlayer(dt);

    // Auto cash-in when bringing carried food back inside the elevator (Chapter 1)
    if (this.chapter === 1 && this.isPlayerInElevator() && this.carriedItems.length > 0) {
      this.depositCarriedItems();
    }

    // Chapter 5: Auto-install collected Hidden Gear & Auto-pour carried Fuel inside elevator + Spin animations
    if (this.chapter === 5) {
      if (this.gearRig && this.gearRig.group.visible) {
        this.gearRig.wheelPivot.rotation.z += dt * 1.4;
        this.gearRig.beaconLight.intensity = 2.6 + Math.sin(elapsed * 4.5) * 0.7;
      }
      for (const [id, mesh] of this.fuelMeshes) {
        if (!mesh.visible) continue;
        const baseY = typeof mesh.userData.baseY === 'number' ? mesh.userData.baseY : mesh.position.y;
        mesh.position.y = baseY + Math.sin(elapsed * 2.6 + id) * 0.03;
      }
      if (this.isPlayerInElevator()) {
        if (this.gearCollected && !this.gearInstalled) {
          this.installElevatorGear();
        }
        if (this.fuelCarried > 0) {
          this.pourCarriedFuel();
        }
      }
    }

    // Animate ONLY doors, drawers & hiding cabinets currently moving (zero per-frame scan for idle props)
    this.activeAnimatingDoors.forEach((doorId) => {
      const entry = this.doorRigs.get(doorId);
      if (!entry) {
        this.activeAnimatingDoors.delete(doorId);
        return;
      }
      const { rig, inst } = entry;
      const targetAngle = inst.isOpen ? inst.swingDir * (Math.PI * 0.52) : 0;
      if (!rig.group.visible || Math.abs(rig.doorPivot.rotation.y - targetAngle) <= 0.004) {
        rig.doorPivot.rotation.y = targetAngle;
        this.activeAnimatingDoors.delete(doorId);
        return;
      }
      rig.doorPivot.rotation.y = THREE.MathUtils.damp(
        rig.doorPivot.rotation.y,
        targetAngle,
        10,
        dt,
      );
    });

    this.activeAnimatingDrawers.forEach((drawerId) => {
      const entry = this.drawerRigs.get(drawerId);
      if (!entry) {
        this.activeAnimatingDrawers.delete(drawerId);
        return;
      }
      const { rig, inst } = entry;
      const targetZ = inst.opened ? 0.46 : 0.05;
      if (!rig.group.visible || Math.abs(rig.slideGroup.position.z - targetZ) <= 0.002) {
        rig.slideGroup.position.z = targetZ;
        this.activeAnimatingDrawers.delete(drawerId);
        return;
      }
      rig.slideGroup.position.z = THREE.MathUtils.damp(
        rig.slideGroup.position.z,
        targetZ,
        12,
        dt,
      );
    });

    this.activeAnimatingCabinets.forEach((cabId) => {
      const entry = this.hideCabinetRigs.get(cabId);
      if (!entry) {
        this.activeAnimatingCabinets.delete(cabId);
        return;
      }
      const { rig } = entry;
      // Slightly ajar (-0.06 rad) while player peeks out from inside; closed (0) otherwise
      const targetAngle = this.hidingCabinetId === cabId ? -0.06 : 0;
      if (!rig.group.visible || Math.abs(rig.doorPivot.rotation.y - targetAngle) <= 0.004) {
        rig.doorPivot.rotation.y = targetAngle;
        this.activeAnimatingCabinets.delete(cabId);
        return;
      }
      rig.doorPivot.rotation.y = THREE.MathUtils.damp(
        rig.doorPivot.rotation.y,
        targetAngle,
        14,
        dt,
      );
    });

    if (this.entityGlowLight) this.entityGlowLight.intensity = 0;
    this.updateSharedExploringAssists(dt, elapsed);
    if (this.chapter === 2 || this.flyrusState !== 'idle') {
      this.updateMineFlyrus(dt, elapsed);
    }
    if (this.chapter === 2 || this.vissionState !== 'idle') {
      this.updateMineVission(dt, elapsed);
    }
    if (this.mineChaseActive) {
      this.updateMineChase(dt, elapsed);
    }

    for (const [id, mesh] of this.coinMeshes) {
      if (!mesh.visible) continue;
      mesh.rotation.y += dt * 2.2;
      const baseY = typeof mesh.userData.baseY === 'number' ? mesh.userData.baseY : mesh.position.y;
      mesh.position.y = baseY + Math.sin(elapsed * 3.1 + id * 0.7) * 0.055;
    }

    // Animate Chapter 4 breaker levers, blackout flashlight voltage flicker, and familiar elevator
    for (const { rig, inst } of this.breakerRigs.values()) {
      const targetRot = inst.pulled ? 0.72 : -0.58;
      if (Math.abs(rig.handlePivot.rotation.x - targetRot) > 0.005) {
        rig.handlePivot.rotation.x = THREE.MathUtils.damp(
          rig.handlePivot.rotation.x,
          targetRot,
          12,
          dt,
        );
      }
    }
    if (this.chapter === 4) {
      if (!this.powerRestored) {
        this.blackoutFlickerTimer -= dt;
        const baseFlash = this.getFlashlightPower() * 0.65;
        if (this.blackoutFlickerTimer <= 0) {
          if (this.blackoutFlickerTimer > -0.42) {
            const pulse = Math.sin(elapsed * 48) > 0.2 ? 0.16 : 0.72;
            this.player.flashlight.intensity = baseFlash * pulse;
          } else {
            this.blackoutFlickerTimer = 6.5 + Math.random() * 4.5;
            this.player.flashlight.intensity = baseFlash;
          }
        } else {
          this.player.flashlight.intensity = baseFlash;
        }
      } else {
        this.player.flashlight.intensity = this.getFlashlightPower();
      }
    }
    if (this.blackoutElevatorRig) {
      // Keep the elevator gate CLOSED until knocked on & opened during the Chapter 4 ending cutscene
      this.blackoutElevatorRig.gateMesh.position.y = THREE.MathUtils.damp(
        this.blackoutElevatorRig.gateMesh.position.y,
        1.15,
        6,
        dt,
      );
      this.blackoutElevatorRig.beaconLight.intensity = this.powerRestored
        ? 4.8 + Math.sin(elapsed * 4.2) * 0.55
        : 0;
    }

    this.cullTimer += dt;
    this.updateInteriorVisibilityCulling();
    if (this.mp.isConnected()) {
      this.mp.updateLocalTransform(this.buildLocalTransformPayload());
    }
    this.updateRemotePlayers(dt);
    this.updateHotelLightPool(elapsed, this.playerPos.x, this.playerPos.z);
    this.markVisitedAroundPlayer();
    this.updateScannerEffects(dt);
    this.updateParticles(dt);
    this.updateCamera(dt);

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.1) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  }

  private updateSharedExploringAssists(dt: number, elapsed: number): void {
    if (this.crucifixSealState?.active) {
      this.updateCrucifixSeal(dt, elapsed);
    }
    if (this.creatorXray) {
      this.scannerRevealTimer = Math.max(this.scannerRevealTimer, 2.0);
    }
    if (this.creatorAutoMagnet) {
      this.updateCreatorAutoMagnet();
    }
  }

  private updateMineFlyrus(dt: number, elapsed: number): void {
    if (!this.flyrusRig) return;
    if (this.creatorTimeFreeze && this.flyrusState === 'rushing') {
      if (this.flyrusRig.group.visible) {
        const d = Math.hypot(
          this.flyrusRig.group.position.x - this.playerPos.x,
          this.flyrusRig.group.position.z - this.playerPos.z,
        );
        if (this.creatorCrucifixAura && d < 5.5) {
          this.tryConsumeCrucifixDefense('flyrus');
        }
      }
      return;
    }
    const wps = this.currentLayout?.mineWaypoints;
    const useCustomPath = this.flyrusCustomStart !== null && this.flyrusCustomEnd !== null;

    if (!useCustomPath && (!wps || wps.length < 4)) return;

    if (wps && wps.length >= 4) {
      // Incrementally track player's closest waypoint along the main Mine corridor
      const minSearch = Math.max(0, this.minePlayerWpIdx - 4);
      const maxSearch = Math.min(wps.length - 1, this.minePlayerWpIdx + 8);
      let bestIdx = this.minePlayerWpIdx;
      let bestDistSq = Infinity;
      for (let i = minSearch; i <= maxSearch; i++) {
        const dx = wps[i].x - this.playerPos.x;
        const dz = wps[i].z - this.playerPos.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = i;
        }
      }
      this.minePlayerWpIdx = bestIdx;
    }

    if (this.flyrusState === 'idle') {
      if (
        this.chapter !== 2 ||
        this.minePlayerWpIdx < 5 ||
        this.flyrusSpawnCount >= 4 ||
        this.floor >= 70 ||
        this.mineChaseTriggered ||
        this.vissionState !== 'idle'
      ) {
        return;
      }
      this.flyrusCooldown -= dt;
      if (this.flyrusCooldown <= 0) {
        this.flyrusState = 'warning';
        this.flyrusWarningTimer = 2.385;
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.05);
        shaftAudio.playLightFlicker();
      }
      return;
    }

    if (this.flyrusState === 'warning') {
      this.flyrusWarningTimer -= dt;
      const pulse = Math.sin(elapsed * 56) > 0.12 ? 0.1 : 1.08;
      this.player.flashlight.intensity = this.getFlashlightPower() * pulse;
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.032);

      if (this.flyrusWarningTimer <= 0) {
        this.player.flashlight.intensity = this.getFlashlightPower();
        this.flyrusState = 'rushing';
        this.flyrusKilledPlayer = false;
        this.flyrusSpawnCount += 1;
        if (useCustomPath && this.flyrusCustomStart) {
          this.flyrusCustomProgress = 0;
          this.flyrusRig.group.position.copy(this.flyrusCustomStart);
        } else if (wps) {
          const startIdx = Math.max(0, this.minePlayerWpIdx - 8);
          const endIdx = Math.min(wps.length - 1, this.minePlayerWpIdx + 8);
          this.flyrusPathIdx = startIdx;
          this.flyrusEndIdx = endIdx;
          const p0 = wps[startIdx];
          this.flyrusRig.group.position.set(p0.x, 1.48, p0.z);
        }
        this.flyrusRig.group.visible = true;
        shaftAudio.playFlyrusRush();
      }
      return;
    }

    // State: 'rushing' (~27 m/s ultra-fast rush)
    let fx = 0;
    let fz = 0;
    if (useCustomPath && this.flyrusCustomStart && this.flyrusCustomEnd) {
      const distTotal = Math.max(8, this.flyrusCustomStart.distanceTo(this.flyrusCustomEnd));
      this.flyrusCustomProgress += (27.0 * dt) / distTotal;
      if (this.flyrusCustomProgress >= 1) {
        this.flyrusRig.group.visible = false;
        this.flyrusState = 'idle';
        this.flyrusCustomStart = null;
        this.flyrusCustomEnd = null;
        if (this.hidingCabinetId !== null && !this.flyrusKilledPlayer) {
          this.unlockBadge('cabinet_ghost', true);
        }
        return;
      }
      fx = THREE.MathUtils.lerp(
        this.flyrusCustomStart.x,
        this.flyrusCustomEnd.x,
        this.flyrusCustomProgress,
      );
      fz = THREE.MathUtils.lerp(
        this.flyrusCustomStart.z,
        this.flyrusCustomEnd.z,
        this.flyrusCustomProgress,
      );
    } else if (wps) {
      const speedMps = 27.0;
      this.flyrusPathIdx += (speedMps * dt) / CELL_SIZE;

      if (this.flyrusPathIdx >= this.flyrusEndIdx) {
        this.flyrusRig.group.visible = false;
        this.flyrusState = 'idle';
        this.flyrusCooldown = (38 + Math.random() * 18) * 0.9;
        if (this.hidingCabinetId !== null && !this.flyrusKilledPlayer) {
          this.unlockBadge('cabinet_ghost', true);
        }
        return;
      }

      const i0 = Math.min(wps.length - 1, Math.floor(this.flyrusPathIdx));
      const i1 = Math.min(wps.length - 1, i0 + 1);
      const frac = this.flyrusPathIdx - i0;
      const pA = wps[i0];
      const pB = wps[i1];
      fx = pA.x + (pB.x - pA.x) * frac;
      fz = pA.z + (pB.z - pA.z) * frac;
    }

    const fy = 1.48 + Math.sin(elapsed * 18) * 0.14;
    this.flyrusRig.group.position.set(fx, fy, fz);

    // Animate 2D skull illustration sprite (glitchy shudder + tilt + crimson pulse)
    const scalePulse = Math.sin(elapsed * 32) * 0.14;
    this.flyrusRig.sprite.scale.set(2.65 + scalePulse, 2.65 - scalePulse * 0.65, 1);
    this.flyrusRig.spriteMat.rotation = Math.sin(elapsed * 26) * 0.14;
    this.flyrusRig.crimsonLight.intensity = 10 + Math.sin(elapsed * 30) * 4;
    if (this.entityGlowLight) {
      this.entityGlowLight.position.set(fx, fy, fz);
      this.entityGlowLight.color.setHex(0xdc2626);
      this.entityGlowLight.distance = 15;
      this.entityGlowLight.intensity = 11 + Math.sin(elapsed * 30) * 4;
    }

    // Burst open closed unlocked main doors (< 70) as Flyrus blasts down the corridor
    if (this.currentLayout) {
      for (let i = 0; i < this.currentLayout.doors.length; i++) {
        const d = this.currentLayout.doors[i];
        if (!d.locked && !d.isOpen && d.doorNumber !== undefined && d.doorNumber < 70) {
          if (Math.abs(d.x - fx) < 2.6 && Math.abs(d.z - fz) < 2.6) {
            d.isOpen = true;
            this.activeAnimatingDoors.add(d.id);
            this.spawnBurst(d.x, 1.3, d.z, 0xf97316, 10);
            shaftAudio.playDoorToggle(true);
          }
        }
      }
    }

    const distToPlayer = Math.hypot(fx - this.playerPos.x, fz - this.playerPos.z);
    if (distToPlayer < 22) {
      this.shakeIntensity = Math.max(this.shakeIntensity, (1 - distToPlayer / 22) * 0.22);
    }

    if (this.creatorCrucifixAura && distToPlayer < 5.6) {
      if (this.tryConsumeCrucifixDefense('flyrus')) {
        return;
      }
    }

    if (
      distToPlayer < 3.1 &&
      this.hidingCabinetId === null &&
      !this.flyrusKilledPlayer &&
      !this.creatorGodMode &&
      this.reviveGraceTimer <= 0
    ) {
      if (this.tryConsumeCrucifixDefense('flyrus')) {
        return;
      }
      this.flyrusKilledPlayer = true;
      this.flyrusRig.group.visible = false;
      this.triggerDeathMotion('플라이러스에게 습격당했습니다', 'flyrus');
    }
  }

  private updateMineVission(dt: number, elapsed: number): void {
    const rig = this.vissionRig;
    if (!rig) return;
    if (this.creatorTimeFreeze && this.vissionState === 'rushing') {
      if (rig.group.visible) {
        const d = Math.hypot(
          rig.group.position.x - this.playerPos.x,
          rig.group.position.z - this.playerPos.z,
        );
        if (this.creatorCrucifixAura && d < 5.6) {
          this.tryConsumeCrucifixDefense('vission');
        }
      }
      return;
    }
    const wps = this.currentLayout?.mineWaypoints;
    const useCustomPath = this.vissionCustomStart !== null && this.vissionCustomEnd !== null;
    if (!useCustomPath && (!wps || wps.length < 4)) return;

    if (this.vissionState === 'idle') {
      if (
        this.chapter !== 2 ||
        this.vissionSpawnedThisRun ||
        this.floor >= 70 ||
        this.mineChaseTriggered ||
        this.flyrusState !== 'idle' ||
        this.minePlayerWpIdx < this.vissionTriggerWp
      ) {
        return;
      }
      this.vissionSpawnedThisRun = true;
      this.vissionKilledPlayer = false;
      this.vissionState = 'warning';
      this.vissionWarningTimer = 4.2;
      this.vissionPassIdx = 0;
      this.vissionProgress = 0;
      this.vissionCustomStart = null;
      this.vissionCustomEnd = null;
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.09);
      shaftAudio.playVissionWarning();
      this.showToast('⚠️ 복도 전방에서 비시온의 푸른 잔상이 진동합니다! 서둘러 캐비넷에 숨으세요!');
      return;
    }

    if (this.vissionState === 'warning') {
      this.vissionWarningTimer -= dt;
      const pulse = Math.sin(elapsed * 64) > 0.05 ? 0.12 : 1.15;
      this.player.flashlight.intensity = this.getFlashlightPower() * pulse;
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.048);

      if (this.vissionWarningTimer <= 0) {
        this.player.flashlight.intensity = this.getFlashlightPower();
        this.vissionState = 'rushing';
        this.vissionKilledPlayer = false;
        this.vissionPassIdx = 0;
        this.vissionProgress = 0;
        if (useCustomPath && this.vissionCustomStart) {
          rig.group.position.copy(this.vissionCustomStart);
        } else if (wps) {
          this.vissionStartIdx = Math.max(0, this.minePlayerWpIdx - 8);
          this.vissionEndIdx = Math.min(wps.length - 1, this.minePlayerWpIdx + 8);
          if (this.vissionEndIdx - this.vissionStartIdx < 4) {
            this.vissionStartIdx = 0;
            this.vissionEndIdx = wps.length - 1;
          }
          const p0 = wps[this.vissionStartIdx];
          rig.group.position.set(p0.x, 1.54, p0.z);
        }
        rig.group.visible = true;
        shaftAudio.playVissionPass(0);
      }
      return;
    }

    // State: 'rushing' — sweeps back and forth 3 times (pass 0: 0->1, pass 1: 1->0, pass 2: 0->1)
    const passSpeeds = [33, 36, 39];
    const speedMps = passSpeeds[this.vissionPassIdx] ?? 39;
    const totalDist =
      useCustomPath && this.vissionCustomStart && this.vissionCustomEnd
        ? Math.max(10, this.vissionCustomStart.distanceTo(this.vissionCustomEnd))
        : Math.max(1, this.vissionEndIdx - this.vissionStartIdx) * CELL_SIZE;

    this.vissionProgress += (speedMps * dt) / totalDist;
    if (this.vissionProgress >= 1) {
      if (this.vissionPassIdx < 2) {
        this.vissionPassIdx += 1;
        this.vissionProgress = 0;
        shaftAudio.playVissionPass(this.vissionPassIdx);
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.14);
      } else {
        rig.group.visible = false;
        this.vissionState = 'idle';
        this.vissionCustomStart = null;
        this.vissionCustomEnd = null;
        if (this.hidingCabinetId !== null && !this.vissionKilledPlayer) {
          this.showToast('비시온의 3회 왕복 질주를 캐비넷에서 무사히 버텼습니다!');
          this.unlockBadge('cabinet_ghost', true);
        }
        return;
      }
    }

    const u = Math.max(
      0,
      Math.min(1, this.vissionPassIdx % 2 === 0 ? this.vissionProgress : 1 - this.vissionProgress),
    );
    let vx = 0;
    let vz = 0;
    if (useCustomPath && this.vissionCustomStart && this.vissionCustomEnd) {
      vx = THREE.MathUtils.lerp(this.vissionCustomStart.x, this.vissionCustomEnd.x, u);
      vz = THREE.MathUtils.lerp(this.vissionCustomStart.z, this.vissionCustomEnd.z, u);
    } else if (wps) {
      const fIdx = this.vissionStartIdx + u * (this.vissionEndIdx - this.vissionStartIdx);
      const i0 = Math.min(wps.length - 1, Math.floor(fIdx));
      const i1 = Math.min(wps.length - 1, i0 + 1);
      const frac = fIdx - i0;
      const pA = wps[i0];
      const pB = wps[i1];
      vx = pA.x + (pB.x - pA.x) * frac;
      vz = pA.z + (pB.z - pA.z) * frac;
    }

    const vy = 1.54 + Math.sin(elapsed * 24) * 0.16;
    const jitterX = (Math.sin(elapsed * 95) > 0.72 ? 0.11 : 0) * Math.sin(elapsed * 42);
    rig.group.position.set(vx + jitterX, vy, vz);
    const sPulse = Math.sin(elapsed * 38) * 0.18;
    rig.sprite.scale.set(2.65 + sPulse, 2.95 - sPulse * 0.65, 1);
    rig.spriteMat.rotation = Math.sin(elapsed * 34) * 0.16;
    rig.outerRing.rotation.z += dt * 11.5;
    rig.outerRing.rotation.x = Math.sin(elapsed * 16) * 0.55;
    rig.innerRing.rotation.z -= dt * 15.0;
    rig.innerRing.rotation.y = Math.cos(elapsed * 19) * 0.55;
    rig.auraLight.intensity = 14 + Math.sin(elapsed * 34) * 5;
    if (this.entityGlowLight) {
      this.entityGlowLight.position.set(vx, vy, vz);
      this.entityGlowLight.color.setHex(0x6d28d9);
      this.entityGlowLight.distance = 16;
      this.entityGlowLight.intensity = 12 + Math.sin(elapsed * 34) * 4;
    }

    if (this.currentLayout) {
      for (let i = 0; i < this.currentLayout.doors.length; i++) {
        const d = this.currentLayout.doors[i];
        if (!d.locked && !d.isOpen && d.doorNumber !== undefined && d.doorNumber < 70) {
          if (Math.abs(d.x - vx) < 2.6 && Math.abs(d.z - vz) < 2.6) {
            d.isOpen = true;
            this.activeAnimatingDoors.add(d.id);
            this.spawnBurst(d.x, 1.3, d.z, 0x22d3ee, 10);
            shaftAudio.playDoorToggle(true);
          }
        }
      }
    }

    const distToPlayer = Math.hypot(vx - this.playerPos.x, vz - this.playerPos.z);
    if (distToPlayer < 24) {
      this.shakeIntensity = Math.max(this.shakeIntensity, (1 - distToPlayer / 24) * 0.25);
    }

    if (this.creatorCrucifixAura && distToPlayer < 5.8) {
      if (this.tryConsumeCrucifixDefense('vission')) {
        return;
      }
    }

    if (
      distToPlayer < 3.1 &&
      this.hidingCabinetId === null &&
      !this.vissionKilledPlayer &&
      !this.creatorGodMode &&
      this.reviveGraceTimer <= 0
    ) {
      if (this.tryConsumeCrucifixDefense('vission')) {
        return;
      }
      this.vissionKilledPlayer = true;
      rig.group.visible = false;
      this.vissionState = 'idle';
      this.triggerDeathMotion('비시온의 3회 왕복 질주에 휘말렸습니다', 'vission');
    }
  }

  private startMineChase70Cutscene(): void {
    const chaser = this.ensureMineChaserRig();
    const wps = this.currentLayout?.mineWaypoints;
    this.mineChaseTriggered = true;
    this.mineChaseActive = false;
    if (this.flyrusState !== 'rushing') {
      this.flyrusState = 'idle';
      this.player.flashlight.intensity = this.getFlashlightPower();
    }

    if (wps && wps.length >= 4) {
      this.mineChaseFreePursuit = false;
      const startIdx = Math.max(0, this.minePlayerWpIdx - 3);
      this.mineChasePathIdx = startIdx;
      const p0 = wps[startIdx];
      this.chaseCutsceneChaserX = p0.x;
      this.chaseCutsceneChaserZ = p0.z;
      const fwdIdx = Math.min(wps.length - 1, this.minePlayerWpIdx + 2);
      const pFwd = wps[fwdIdx];
      this.chaseCutsceneReturnYaw = Math.atan2(
        pFwd.x - this.playerPos.x,
        pFwd.z - this.playerPos.z,
      );
    } else {
      this.mineChaseFreePursuit = true;
      const fx = Math.sin(this.lookYaw);
      const fz = Math.cos(this.lookYaw);
      this.chaseCutsceneChaserX = this.playerPos.x - fx * 14;
      this.chaseCutsceneChaserZ = this.playerPos.z - fz * 14;
      this.chaseCutsceneReturnYaw = this.lookYaw;
    }

    this.chaseCutsceneLookAtChaserYaw = Math.atan2(
      this.chaseCutsceneChaserX - this.playerPos.x,
      this.chaseCutsceneChaserZ - this.playerPos.z,
    );

    chaser.group.position.set(this.chaseCutsceneChaserX, 0, this.chaseCutsceneChaserZ);
    chaser.group.rotation.y = Math.atan2(
      this.playerPos.x - this.chaseCutsceneChaserX,
      this.playerPos.z - this.chaseCutsceneChaserZ,
    );
    chaser.crimsonLight.intensity = 3.5;
    chaser.group.visible = true;

    this.phase = 'cutscene';
    this.cutsceneMode = 'mineChase70';
    this.cutsceneElapsed = 0;
    this.cutsceneStage = 0;
    this.cutsceneSubtitle = null;
    this.cutsceneTitleCard = false;
    this.cutsceneInteractive = false;
    this.cutsceneBlackout = 0;
    this.cutsceneInstantBlackout = false;
    this.cutsceneCollapseEyeY = 1.56;
    this.cutsceneCollapseRoll = 0;
    this.cutsceneFovOffset = -4;
    this.cutsceneVignette = 0.56;
    this.cutsceneImpactFlash = 0;
    this.cutsceneHandMode = 'none';
    this.cutsceneHandProgress = 0;
    this.cutsceneWalkSpeed = 0;
    this.resetCutsceneCapture();
    this.heldKeys.clear();
    this.isLookDragging = false;
    this.clickTarget = null;
    this.releasePointerLock();
    this.shakeIntensity = 0.08;
    shaftAudio.playLightFlicker();
    this.emitHud();
  }

  private startMineSlowChase(): void {
    const chaser = this.ensureMineChaserRig();
    const wps = this.currentLayout?.mineWaypoints;
    if (!wps || wps.length < 4) return;
    this.mineChaseTriggered = true;
    this.mineChaseActive = true;
    this.mineChaseFreePursuit = false;
    if (this.flyrusState !== 'rushing') {
      this.flyrusState = 'idle';
      this.player.flashlight.intensity = this.getFlashlightPower();
    }
    const startIdx = Math.max(0, this.minePlayerWpIdx - 4);
    this.mineChasePathIdx = startIdx;
    this.mineChaseStepTimer = 0.25;
    const p0 = wps[startIdx];
    chaser.group.position.set(p0.x, 0, p0.z);
    chaser.group.visible = true;
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.12);
    shaftAudio.playChaseStart();
    this.showToast('문 070 너머에서 러스트가 다가옵니다! 80번 문 사다리까지 달아나세요!');
  }

  private updateMineChase(dt: number, elapsed: number): void {
    if (!this.mineChaseActive || !this.mineChaserRig) return;
    if (this.mineChaseCrucifixImmuneTimer > 0) {
      this.mineChaseCrucifixImmuneTimer = Math.max(0, this.mineChaseCrucifixImmuneTimer - dt);
    }
    if (this.creatorTimeFreeze) {
      const d = Math.hypot(
        this.mineChaserRig.group.position.x - this.playerPos.x,
        this.mineChaserRig.group.position.z - this.playerPos.z,
      );
      if (this.creatorCrucifixAura && this.mineChaseCrucifixImmuneTimer <= 0 && d < 5.4) {
        this.tryConsumeCrucifixDefense('chaser');
      }
      return;
    }
    const wps = this.currentLayout?.mineWaypoints;
    const speedMps = 4.1;
    let cx = this.mineChaserRig.group.position.x;
    let cz = this.mineChaserRig.group.position.z;
    let dirX = this.playerPos.x - cx;
    let dirZ = this.playerPos.z - cz;

    if (!this.mineChaseFreePursuit && wps && wps.length >= 2) {
      this.mineChasePathIdx = Math.min(
        wps.length - 1,
        this.mineChasePathIdx + (speedMps * dt) / CELL_SIZE,
      );
      const i0 = Math.min(wps.length - 1, Math.floor(this.mineChasePathIdx));
      const i1 = Math.min(wps.length - 1, i0 + 1);
      const frac = this.mineChasePathIdx - i0;
      const pA = wps[i0];
      const pB = wps[i1];
      cx = pA.x + (pB.x - pA.x) * frac;
      cz = pA.z + (pB.z - pA.z) * frac;
      dirX = pB.x - pA.x;
      dirZ = pB.z - pA.z;
    } else {
      const len = Math.hypot(dirX, dirZ) || 1;
      cx += (dirX / len) * speedMps * dt;
      cz += (dirZ / len) * speedMps * dt;
    }

    this.mineChaserRig.group.position.set(cx, 0, cz);
    if (dirX !== 0 || dirZ !== 0) {
      this.mineChaserRig.group.rotation.y = Math.atan2(dirX, dirZ);
    }

    // Stalker stride + eerie hunched torso twitch animation
    const stride = Math.sin(elapsed * 8.2);
    this.mineChaserRig.leftLeg.rotation.x = stride * 0.55;
    this.mineChaserRig.rightLeg.rotation.x = -stride * 0.55;
    this.mineChaserRig.leftArm.rotation.x = -stride * 0.45 - 0.35;
    this.mineChaserRig.rightArm.rotation.x = stride * 0.45 - 0.35;
    this.mineChaserRig.torsoGroup.position.y = 1.05 + Math.abs(stride) * 0.06;
    this.mineChaserRig.torsoGroup.rotation.z = Math.sin(elapsed * 16) * 0.055;
    this.mineChaserRig.crimsonLight.intensity = 6.5 + Math.sin(elapsed * 12) * 1.8;
    if (this.entityGlowLight) {
      this.entityGlowLight.position.set(cx, 1.85, cz);
      this.entityGlowLight.color.setHex(0xea3815);
      this.entityGlowLight.distance = 13;
      this.entityGlowLight.intensity = 7.5 + Math.sin(elapsed * 12) * 1.8;
    }

    // Bust open closed unlocked doors in the pursuer's path
    if (this.currentLayout) {
      for (let i = 0; i < this.currentLayout.doors.length; i++) {
        const d = this.currentLayout.doors[i];
        if (!d.locked && !d.isOpen && d.doorNumber !== undefined) {
          if (Math.abs(d.x - cx) < 2.35 && Math.abs(d.z - cz) < 2.35) {
            d.isOpen = true;
            this.activeAnimatingDoors.add(d.id);
            this.spawnBurst(d.x, 1.25, d.z, 0xdc2626, 8);
            shaftAudio.playDoorToggle(true);
          }
        }
      }
    }

    const dist = Math.hypot(cx - this.playerPos.x, cz - this.playerPos.z);
    if (dist < 14) {
      this.shakeIntensity = Math.max(this.shakeIntensity, (1 - dist / 14) * 0.085);
    }

    if (
      this.creatorCrucifixAura &&
      this.mineChaseCrucifixImmuneTimer <= 0 &&
      dist < 5.4 &&
      this.phase === 'exploring'
    ) {
      if (this.tryConsumeCrucifixDefense('chaser')) {
        return;
      }
    }

    if (
      this.equippedItem === 'crucifix' &&
      this.crucifixCount > 0 &&
      this.mineChaseCrucifixImmuneTimer <= 0 &&
      dist < 3.1 &&
      this.phase === 'exploring'
    ) {
      if (this.tryConsumeCrucifixDefense('chaser')) {
        return;
      }
    }

    this.mineChaseStepTimer -= dt;
    if (this.mineChaseStepTimer <= 0) {
      this.mineChaseStepTimer = 0.56;
      if (dist < 32) {
        shaftAudio.playChaseStep(1 - dist / 32);
      }
    }

    if (
      dist < 2.05 &&
      this.phase === 'exploring' &&
      !this.creatorGodMode &&
      this.reviveGraceTimer <= 0
    ) {
      if (this.tryConsumeCrucifixDefense('chaser')) {
        return;
      }
      this.mineChaseActive = false;
      this.mineChaserRig.group.visible = false;
      this.triggerDeathMotion('러스트에게 붙잡혔습니다', 'chaser');
    }
  }

  private smootherstep(x: number): number {
    const t = Math.max(0, Math.min(1, x));
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  private updateOutHotel(dt: number, elapsed: number): void {
    this.outHotelElapsed += dt;
    if (this.heldKeys.has('KeyZ')) this.lookYaw += dt * 1.85;
    if (this.heldKeys.has('KeyC')) this.lookYaw -= dt * 1.85;
    this.updatePlayer(dt);

    // Trailhead wooden signpost collision -> death motion (dimming then sudden pitch black)
    if (
      !this.creatorGodMode &&
      this.reviveGraceTimer <= 0 &&
      Math.abs(this.playerPos.x - 2.3) < 0.78 &&
      Math.abs(this.playerPos.z - 4.5) < 0.78
    ) {
      this.spawnBurst(2.3, 1.35, 4.5, 0xf59e0b, 18);
      this.triggerDeathMotion('어두운 숲의 나무 표지판에 강하게 부딪혔습니다');
      return;
    }

    // Animate pulsing Helicopter Caller beacon & Forest Class Coins
    if (this.outCallerRig) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 4.2);
      this.outCallerRig.antennaBeaconMat.emissiveIntensity = 1.6 + pulse * 1.8;
      this.outCallerRig.beaconLight.intensity = 6.0 + pulse * 5.0;
    }
    if (this.outFlareLitMat && this.outFlareDimMat) {
      for (let i = 0; i < this.outFlareBeacons.length; i++) {
        const fl = this.outFlareBeacons[i];
        const targetMat =
          Math.sin(elapsed * 3.2 + i * 1.1) > 0 ? this.outFlareLitMat : this.outFlareDimMat;
        if (fl.material !== targetMat) {
          fl.material = targetMat;
        }
      }
    }
    for (let i = 0; i < this.outForestCoins.length; i++) {
      const fc = this.outForestCoins[i];
      if (fc.collected) continue;
      fc.mesh.rotation.y += dt * 2.4;
      fc.mesh.position.y = fc.y + Math.sin(elapsed * 3.1 + i * 0.8) * 0.06;
    }

    this.keyLight.position.set(this.playerPos.x + 8, 22, this.playerPos.z + 10);
    this.keyLight.target.position.set(this.playerPos.x, 0, this.playerPos.z);

    this.updateSharedExploringAssists(dt, elapsed);
    if (this.flyrusState !== 'idle') {
      this.updateMineFlyrus(dt, elapsed);
    }
    if (this.vissionState !== 'idle') {
      this.updateMineVission(dt, elapsed);
    }
    if (this.mineChaseActive) {
      this.updateMineChase(dt, elapsed);
    }

    this.updateRain(dt);
    this.updateHotelLightPool(elapsed, this.playerPos.x, this.playerPos.z);
    this.markVisitedAroundPlayer();
    this.updateScannerEffects(dt);
    if (this.mp.isConnected()) {
      this.mp.updateLocalTransform(this.buildLocalTransformPayload());
    }
    this.updateRemotePlayers(dt);
    this.updateParticles(dt);
    this.updateCamera(dt);

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.1) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  }

  private updateHotelLightPool(elapsed: number, refX: number, refZ: number): void {
    const lamps = this.currentLayout?.lamps;
    if (!lamps || lamps.length === 0) {
      for (let i = 0; i < this.hotelLightPool.length; i++) {
        this.hotelLightPool[i].intensity = 0;
      }
      this.lastLightPoolLampsRef = null;
      return;
    }

    const kCount = this.maxHotelLights;
    const dxRef = refX - this.lastLightPoolRefX;
    const dzRef = refZ - this.lastLightPoolRefZ;
    const needRescan =
      lamps !== this.lastLightPoolLampsRef || dxRef * dxRef + dzRef * dzRef >= 0.16;

    if (needRescan) {
      this.lastLightPoolLampsRef = lamps;
      this.lastLightPoolRefX = refX;
      this.lastLightPoolRefZ = refZ;
      for (let k = 0; k < kCount; k++) {
        this.nearestLampIdx[k] = -1;
        this.nearestLampDist[k] = 1e9;
      }

      for (let i = 0; i < lamps.length; i++) {
        const lamp = lamps[i];
        const dx = lamp.x - refX;
        const dz = lamp.z - refZ;
        const dSq = dx * dx + dz * dz;
        if (dSq >= 26 * 26) continue;

        if (dSq < this.nearestLampDist[kCount - 1]) {
          let pos = kCount - 1;
          while (pos > 0 && dSq < this.nearestLampDist[pos - 1]) {
            this.nearestLampDist[pos] = this.nearestLampDist[pos - 1];
            this.nearestLampIdx[pos] = this.nearestLampIdx[pos - 1];
            pos--;
          }
          this.nearestLampDist[pos] = dSq;
          this.nearestLampIdx[pos] = i;
        }
      }
    }

    for (let k = 0; k < kCount; k++) {
      const pt = this.hotelLightPool[k];
      const idx = this.nearestLampIdx[k];
      if (idx < 0 || idx >= lamps.length) {
        pt.intensity = 0;
        continue;
      }
      const lamp = lamps[idx];
      const dSq = needRescan
        ? this.nearestLampDist[k]
        : (lamp.x - refX) * (lamp.x - refX) + (lamp.z - refZ) * (lamp.z - refZ);
      const dist = Math.sqrt(dSq);
      const fade = THREE.MathUtils.clamp(1 - Math.max(0, dist - 14) / 11, 0, 1);
      const flicker = 1 + Math.sin(elapsed * 3.1 + idx * 1.9) * 0.045;
      if (needRescan) {
        pt.position.set(lamp.x, 2.95, lamp.z);
        pt.color.setHex(lamp.warmColor);
      }
      pt.intensity = lamp.baseIntensity * fade * flicker;
    }
  }

  private updateRain(dt: number): void {
    if (!this.rainInst || this.rainIntensity <= 0.001) return;
    const count = this.rainDrops.length;
    const px = this.playerPos.x;
    const pz = this.playerPos.z;
    _dummy.rotation.set(0, 0, 0.06);
    _dummy.scale.set(1, this.rainIntensity, 1);
    _dummy.position.set(0, 0, 0);
    _dummy.updateMatrix();
    const m = _dummy.matrix.elements;
    for (let i = 0; i < count; i++) {
      const r = this.rainDrops[i];
      r.y -= r.speed * dt;
      if (r.y < 0) {
        r.y = 12 + Math.random() * 3.5;
        r.x = px + (Math.random() - 0.5) * 20;
        r.z = pz + (Math.random() - 0.5) * 20;
      }
      m[12] = r.x;
      m[13] = r.y;
      m[14] = r.z;
      this.rainInst.setMatrixAt(i, _dummy.matrix);
    }
    this.rainInst.instanceMatrix.needsUpdate = true;
  }

  private updateRooftop(dt: number, elapsed: number): void {
    if (this.heldKeys.has('KeyZ')) this.lookYaw += dt * 1.85;
    if (this.heldKeys.has('KeyC')) this.lookYaw -= dt * 1.85;
    this.updatePlayer(dt);

    for (const gen of this.rooftopGenerators) {
      if (gen.crankCooldown > 0) {
        gen.crankCooldown = Math.max(0, gen.crankCooldown - dt);
      }
      if (gen.active) {
        gen.rig.fanPivot.rotation.z += dt * 14.5;
        gen.rig.beaconLight.intensity = 7.5 + Math.sin(elapsed * 5.2 + gen.id) * 1.8;
      } else {
        gen.rig.beaconLight.intensity = 3.2 + Math.sin(elapsed * 2.8 + gen.id) * 1.1;
      }
    }

    // Periodic Blizzard Wind Gust cycle pushing exposed players sideways
    this.rooftopWindTimer -= dt;
    if (this.rooftopWindTimer <= 0) {
      if (!this.rooftopWindActive) {
        this.rooftopWindActive = true;
        this.rooftopWindTimer = 4.2 + Math.random() * 1.6;
        this.rooftopWindDirX = Math.random() < 0.5 ? -1 : 1;
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.08);
        this.showToast(
          this.rooftopWindDirX > 0
            ? '강풍 주의! 동쪽으로 눈보라가 몰아칩니다'
            : '강풍 주의! 서쪽으로 눈보라가 몰아칩니다',
        );
      } else {
        this.rooftopWindActive = false;
        this.rooftopWindTimer = 6.2 + Math.random() * 2.2;
      }
    }

    const px = this.playerPos.x;
    const pz = this.playerPos.z;
    const sheltered =
      (Math.abs(px) < 4.2 && pz > 13.5) ||
      (Math.abs(px) < 4.9 && pz > 0.6 && pz < 8.4) ||
      (Math.abs(px - -14.5) < 2.6 && Math.abs(pz - 8.5) < 2.1) ||
      (Math.abs(px - 14.5) < 2.6 && Math.abs(pz - 8.5) < 2.1) ||
      (Math.abs(px - -14.5) < 2.6 && Math.abs(pz - -9.5) < 2.1) ||
      (Math.abs(px - 14.5) < 2.6 && Math.abs(pz - -9.5) < 2.1);

    if (this.rooftopWindActive && !sheltered) {
      this.playerPos.x += this.rooftopWindDirX * 2.35 * dt;
      this.resolveCollisions(this.playerPos, 0.42);
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.032);
    }

    // Body Warmth system: warm up near Penthouse, Skylight, Cable Car Dock, or running Generators
    const nearPenthouse = Math.hypot(px, pz - 15.6) < 2.9;
    const nearSkylight = Math.abs(px) < 5.3 && Math.abs(pz - 4.5) < 4.1;
    const nearDock = Math.abs(px) < 3.0 && pz < -22.2;
    let nearActiveGen = false;
    for (const gen of this.rooftopGenerators) {
      if (gen.active && Math.hypot(px - gen.x, pz - gen.z) < 3.6) {
        nearActiveGen = true;
        break;
      }
    }
    if (nearPenthouse || nearSkylight || nearDock || nearActiveGen || this.creatorGodMode || this.reviveGraceTimer > 0) {
      this.rooftopWarmth = Math.min(100, this.rooftopWarmth + 18 * dt);
    } else {
      const drainRate = this.rooftopWindActive ? 7.6 : 4.2;
      this.rooftopWarmth = Math.max(0, this.rooftopWarmth - drainRate * dt);
    }
    this.rooftopMinWarmth = Math.min(this.rooftopMinWarmth, this.rooftopWarmth);

    if (this.rooftopWarmth <= 0 && !this.creatorGodMode && this.reviveGraceTimer <= 0) {
      this.triggerDeathMotion('눈보라 속에서 체온이 0%까지 떨어져 동사했습니다');
      return;
    }

    if (this.cableCarRig) {
      const targetDoorY =
        this.rooftopGeneratorsActive >= this.rooftopGeneratorsTotal ? -0.75 : -2.85;
      this.cableCarRig.doorMesh.position.y = THREE.MathUtils.damp(
        this.cableCarRig.doorMesh.position.y,
        targetDoorY,
        6.5,
        dt,
      );
      this.cableCarRig.cabinPivot.rotation.z = Math.sin(elapsed * 1.45) * 0.028;
      this.cableCarRig.cabinPivot.rotation.x = Math.cos(elapsed * 1.1) * 0.015;
    }

    for (let i = 0; i < this.rooftopCoins.length; i++) {
      const rc = this.rooftopCoins[i];
      if (rc.collected) continue;
      rc.mesh.rotation.y += dt * 2.4;
      rc.mesh.position.y = rc.y + Math.sin(elapsed * 3.1 + i * 0.8) * 0.06;
    }

    this.keyLight.position.set(this.playerPos.x + 8, 24, this.playerPos.z + 10);
    this.keyLight.target.position.set(this.playerPos.x, 0, this.playerPos.z);

    this.updateSharedExploringAssists(dt, elapsed);
    if (this.flyrusState !== 'idle') {
      this.updateMineFlyrus(dt, elapsed);
    }
    if (this.vissionState !== 'idle') {
      this.updateMineVission(dt, elapsed);
    }
    if (this.mineChaseActive) {
      this.updateMineChase(dt, elapsed);
    }

    this.updateSnow(dt, elapsed);
    this.updateHotelLightPool(elapsed, this.playerPos.x, this.playerPos.z);
    this.markVisitedAroundPlayer();
    this.updateScannerEffects(dt);
    if (this.mp.isConnected()) {
      this.mp.updateLocalTransform(this.buildLocalTransformPayload());
    }
    this.updateRemotePlayers(dt);
    this.updateParticles(dt);
    this.updateCamera(dt);

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.1) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  }

  private updateSewer(dt: number, elapsed: number): void {
    if (this.heldKeys.has('KeyZ')) this.lookYaw += dt * 1.85;
    if (this.heldKeys.has('KeyC')) this.lookYaw -= dt * 1.85;
    this.updatePlayer(dt);

    const px = this.playerPos.x;
    const pz = this.playerPos.z;
    let inSludge = false;
    for (const sp of this.sewerSludgePools) {
      if (Math.abs(px - sp.x) < sp.rx && Math.abs(pz - sp.z) < sp.rz) {
        inSludge = true;
        break;
      }
    }

    if (this.entityGlowLight) {
      this.entityGlowLight.intensity = 0;
    }

    if (!this.creatorGodMode && this.reviveGraceTimer <= 0 && inSludge) {
      this.sewerToxicity = Math.min(100, this.sewerToxicity + 18 * dt);
    } else {
      this.sewerToxicity = Math.max(0, this.sewerToxicity - 7.5 * dt);
    }
    this.sewerMaxToxicity = Math.max(this.sewerMaxToxicity, this.sewerToxicity);

    if (this.sewerToxicity >= 100 && !this.creatorGodMode && this.reviveGraceTimer <= 0) {
      this.triggerDeathMotion('맹독성 하수 가스에 중독되어 쓰러졌습니다');
      return;
    }

    if (this.sewerHatchDoor) {
      this.sewerHatchDoor.position.x = THREE.MathUtils.damp(
        this.sewerHatchDoor.position.x,
        0,
        6,
        dt,
      );
    }

    for (let i = 0; i < this.sewerCoins.length; i++) {
      const sc = this.sewerCoins[i];
      if (sc.collected) continue;
      sc.mesh.rotation.y += dt * 2.4;
      sc.mesh.position.y = sc.y + Math.sin(elapsed * 3.1 + i * 0.8) * 0.06;
    }

    this.updateSharedExploringAssists(dt, elapsed);
    if (this.flyrusState !== 'idle') {
      this.updateMineFlyrus(dt, elapsed);
    }
    if (this.vissionState !== 'idle') {
      this.updateMineVission(dt, elapsed);
    }
    if (this.mineChaseActive) {
      this.updateMineChase(dt, elapsed);
    }

    this.updateHotelLightPool(elapsed, px, pz);
    this.markVisitedAroundPlayer();
    this.updateScannerEffects(dt);
    if (this.mp.isConnected()) {
      this.mp.updateLocalTransform(this.buildLocalTransformPayload());
    }
    this.updateRemotePlayers(dt);
    this.updateParticles(dt);
    this.updateCamera(dt);

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.1) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  }

  private updateCore(dt: number, elapsed: number): void {
    if (this.heldKeys.has('KeyZ')) this.lookYaw += dt * 1.85;
    if (this.heldKeys.has('KeyC')) this.lookYaw -= dt * 1.85;
    this.updatePlayer(dt);

    const px = this.playerPos.x;
    const pz = this.playerPos.z;

    for (let i = 0; i < this.coreRods.length; i++) {
      const rod = this.coreRods[i];
      if (rod.collected) continue;
      rod.mesh.rotation.y += dt * 1.9;
      rod.mesh.position.y = rod.y + Math.sin(elapsed * 3.0 + i) * 0.1;
    }

    if (this.moonEarthGroup) {
      this.moonEarthGroup.rotation.y += dt * 0.04;
    }

    if (this.entityGlowLight) {
      this.entityGlowLight.intensity = 0;
    }

    if (!this.creatorGodMode && this.reviveGraceTimer <= 0) {
      const drainRate = this.coreRodsInstalled >= this.coreRodsTotal ? 0.32 : 0.72;
      this.coreStability = Math.max(0, this.coreStability - drainRate * dt);
    } else if (this.creatorGodMode) {
      this.coreStability = 100;
    }
    this.coreMinStability = Math.min(this.coreMinStability, this.coreStability);

    if (this.coreStability <= 0 && !this.creatorGodMode && this.reviveGraceTimer <= 0) {
      this.triggerDeathMotion('산소가 0%까지 고갈되어 달 표면에 쓰러졌습니다');
      return;
    }

    if (this.coreEscapePodRig) {
      const doorY = this.coreRodsInstalled >= this.coreRodsTotal ? 2.4 : 1.05;
      this.coreEscapePodRig.doorMesh.position.y = THREE.MathUtils.damp(
        this.coreEscapePodRig.doorMesh.position.y,
        doorY,
        6.5,
        dt,
      );
      this.coreEscapePodRig.rimGroup.rotation.y += dt * (this.coreRodsInstalled >= this.coreRodsTotal ? 2.4 : 0.85);
    }

    for (let i = 0; i < this.coreCoins.length; i++) {
      const cc = this.coreCoins[i];
      if (cc.collected) continue;
      cc.mesh.rotation.y += dt * 2.4;
      cc.mesh.position.y = cc.y + Math.sin(elapsed * 3.1 + i * 0.8) * 0.06;
    }

    this.updateSharedExploringAssists(dt, elapsed);
    if (this.flyrusState !== 'idle') {
      this.updateMineFlyrus(dt, elapsed);
    }
    if (this.vissionState !== 'idle') {
      this.updateMineVission(dt, elapsed);
    }
    if (this.mineChaseActive) {
      this.updateMineChase(dt, elapsed);
    }

    this.updateHotelLightPool(elapsed, px, pz);
    this.markVisitedAroundPlayer();
    this.updateScannerEffects(dt);
    if (this.mp.isConnected()) {
      this.mp.updateLocalTransform(this.buildLocalTransformPayload());
    }
    this.updateRemotePlayers(dt);
    this.updateParticles(dt);
    this.updateCamera(dt);

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.1) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  }

  private updateSnow(dt: number, elapsed: number): void {
    if (!this.snowInst || this.snowIntensity <= 0.001) return;
    const count = this.snowDrops.length;
    const b = this.snowBounds;

    if (b) {
      for (let k = 0; k < 8; k++) {
        const ph = k * 0.785398;
        _snowSinLut[k] = Math.sin(elapsed * 2.1 + ph) * 1.4;
        _snowCosLut[k] = Math.cos(elapsed * 1.6 + ph) * 0.85;
      }
      _dummy.rotation.set(elapsed * 0.8, elapsed * 0.9, -0.32);
      _dummy.scale.set(1.4 * this.snowIntensity, 0.85 * this.snowIntensity, this.snowIntensity);
      _dummy.position.set(0, 0, 0);
      _dummy.updateMatrix();
      const m = _dummy.matrix.elements;

      for (let i = 0; i < count; i++) {
        const s = this.snowDrops[i];
        const lutIdx = i & 7;
        s.y -= s.speed * dt;
        s.x += (s.drift + _snowSinLut[lutIdx]) * dt;
        s.z += (1.1 + _snowCosLut[lutIdx]) * dt;
        if (
          s.y < 0.05 ||
          s.x < b.minX ||
          s.x > b.maxX ||
          s.z < b.minZ ||
          s.z > b.maxZ ||
          (s.x < b.excludeMaxX && s.z < b.excludeMaxZ)
        ) {
          let nx = b.minX + Math.random() * (b.maxX - b.minX);
          let nz = b.minZ + Math.random() * (b.maxZ - b.minZ);
          if (nx < b.excludeMaxX && nz < b.excludeMaxZ) {
            if (Math.random() < 0.65) {
              nz = b.excludeMaxZ + 0.1 + Math.random() * (b.maxZ - b.excludeMaxZ - 0.1);
            } else {
              nx = b.excludeMaxX + 0.1 + Math.random() * (b.maxX - b.excludeMaxX - 0.1);
            }
          }
          s.x = nx;
          s.y = 6.5 + Math.random() * 2.5;
          s.z = nz;
        }
        m[12] = s.x;
        m[13] = s.y;
        m[14] = s.z;
        this.snowInst.setMatrixAt(i, _dummy.matrix);
      }
      this.snowInst.instanceMatrix.needsUpdate = true;
      return;
    }

    const px = this.playerPos.x;
    const py = this.playerPos.y;
    const pz = this.playerPos.z;
    const windShift = this.chapter === 6 && this.rooftopWindActive ? this.rooftopWindDirX * 10.5 : 0;
    for (let k = 0; k < 8; k++) {
      const ph = k * 0.785398;
      _snowSinLut[k] = Math.sin(elapsed * 1.6 + ph) * 1.1;
      _snowCosLut[k] = Math.cos(elapsed * 1.3 + ph) * 0.65;
    }
    _dummy.rotation.set(elapsed * 0.7, elapsed * 0.7, 0);
    _dummy.scale.setScalar(this.snowIntensity);
    _dummy.position.set(0, 0, 0);
    _dummy.updateMatrix();
    const m = _dummy.matrix.elements;

    for (let i = 0; i < count; i++) {
      const s = this.snowDrops[i];
      const lutIdx = i & 7;
      s.y -= s.speed * dt;
      s.x += (windShift + s.drift + _snowSinLut[lutIdx]) * dt;
      s.z += _snowCosLut[lutIdx] * dt;
      if (s.y < py - 1.5 || Math.abs(s.x - px) > 19 || Math.abs(s.z - pz) > 19) {
        s.y = py + 11 + Math.random() * 4;
        s.x = px + (Math.random() - 0.5) * 34;
        s.z = pz + (Math.random() - 0.5) * 34;
      }
      m[12] = s.x;
      m[13] = s.y;
      m[14] = s.z;
      this.snowInst.setMatrixAt(i, _dummy.matrix);
    }
    this.snowInst.instanceMatrix.needsUpdate = true;
  }

  private triggerChapterEnding(chapterNum: ChapterId, bonusCoins: number, toastMsg: string): void {
    shaftAudio.stopRainLoop();
    shaftAudio.stopBlizzardLoop();
    shaftAudio.stopCartLoop();
    shaftAudio.stopChopperLoop();
    this.releasePointerLock();
    this.hideJumpscareRig();

    if (bonusCoins > 0) {
      this.awardClassCoins(bonusCoins, this.playerPos.x, 1.0, this.playerPos.z);
    }
    this.markChapterCleared(chapterNum);

    const noDeath = this.runDeathCount === 0;
    const usedCrucifix = this.runCrucifixDefenseCount > 0;
    let title = `CHAPTER ${chapterNum} CLEAR`;
    let variant = '표준 탈출 엔딩';
    let epilogue = '심층 구역의 위협을 뚫고 안전 구역으로 빠져나왔습니다.';
    let rank: 'S+' | 'S' | 'A' | 'B' = noDeath ? 'S' : 'A';

    if (chapterNum === 1) {
      title = 'THE HOTEL · 30F 추락 엔딩';
      variant = noDeath ? '완벽한 벨보이 · 무피해 강하' : '끊어진 케이블 · 심층 추락';
      epilogue = noDeath
        ? '단 한 번의 실수도 없이 30층까지의 룸서비스 목표를 완수했습니다. 비명처럼 끊어진 와이어가 엘리베이터를 어두운 지하 광산으로 끌어내립니다.'
        : '치열한 수색 끝에 30층에 도달했으나, 승강기 케이블이 굉음과 함께 끊어지며 지하 깊은 THE MINE으로 추락했습니다.';
      rank = noDeath ? 'S+' : 'A';
    } else if (chapterNum === 2) {
      title = 'THE MINE · 80번 문 탈출 엔딩';
      if (usedCrucifix) {
        variant = '성스러운 기적 · 십자가 생환 엔딩';
        epilogue = `어둠 속 괴물의 습격을 십자가로 ${this.runCrucifixDefenseCount}회 봉인하며 사다리를 타고 지상으로 올라왔습니다. 잠긴 호텔 뒤편 폭우 속으로 이어집니다.`;
        rank = 'S+';
      } else if (noDeath) {
        variant = '유령 생존자 · 무사망 광산 탈출';
        epilogue = '플라이러스와 비시온, 러스트의 추격을 한 번도 쓰러지지 않고 따돌려 비상 사다리로 지상에 탈출했습니다.';
        rank = 'S';
      } else {
        variant = '필사의 사다리 탈출';
        epilogue = '폐광의 끔찍한 어둠을 헤치고 마침내 80번 문 사다리에 도달해 바깥 폭우 속으로 탈출했습니다.';
        rank = 'A';
      }
    } else if (chapterNum === 3) {
      title = 'THE OUT HOTEL · 야간 헬기 구조 엔딩';
      const allForestCoins = this.outCoinsCollected >= this.outCoinsTotal;
      variant = allForestCoins ? '완벽한 수색자 · 올코인 헬기 귀환' : '폭우 속 구조 신호 생환';
      epilogue = allForestCoins
        ? '빗속 숲 구석구석의 코인을 모두 모은 채 구조 헬기에 탑승해 호텔 뒤편 착륙장에 무사히 내렸습니다.'
        : '폭풍우 치는 숲길을 돌파해 구조 신호를 발신하고, 도착한 구조 헬기를 타고 정전된 호텔 뒤편으로 복귀했습니다.';
      rank = allForestCoins && noDeath ? 'S+' : noDeath ? 'S' : 'A';
    } else if (chapterNum === 4) {
      title = 'THE BLACK OUT · 전력 복구 엔딩';
      const speedClear = this.blackoutElapsed > 0 && this.blackoutElapsed < 150;
      variant = speedClear ? '신속한 복구 · 번개 전력 재가동' : '암흑 호텔 점등 · 승강기 귀환';
      epilogue = speedClear
        ? '정전된 호텔의 차단기 3기를 눈 깜짝할 새에 복구해 샹들리에 불빛과 함께 익숙한 승강기에 탑승했습니다.'
        : '완전한 암흑 속 잠긴 방들을 열어 차단기를 올리고, 다시 켜진 호텔의 익숙한 승강기를 가동시켰습니다.';
      rank = speedClear && noDeath ? 'S+' : noDeath ? 'S' : 'A';
    } else if (chapterNum === 5) {
      title = 'THE ASCENT · 1F 정상 귀환 엔딩';
      variant = noDeath ? '완벽한 정비공 · 무결점 상승' : '수리 완료 · 눈보라 1F 도착';
      epilogue = '25층 잠긴 히든방의 기어를 장착하고 연료를 채워 마침내 1층 리셉션 로비까지 승강기를 끌어올렸습니다.';
      rank = noDeath ? 'S+' : 'S';
    } else if (chapterNum === 6) {
      title = 'THE ROOFTOP · 산악 케이블카 탈출';
      const warmKeep = this.rooftopMinWarmth >= 55;
      const allRoofCoins = this.rooftopCoinsCollected >= this.rooftopCoinsTotal;
      variant = warmKeep && allRoofCoins ? '설산의 개척자 · 진 엔딩' : '강풍 돌파 · 케이블카 활공';
      epilogue = warmKeep
        ? '혹한의 눈보라 속에서도 체온을 지켜내며 발전기 3기를 모두 가동하고 케이블카로 절벽을 건넜습니다.'
        : '얼어붙는 칼바람을 버텨내며 보조 발전기를 기동해 케이블카를 타고 설산 너머 하수도 구역으로 이동했습니다.';
      rank = warmKeep && allRoofCoins ? 'S+' : warmKeep ? 'S' : 'A';
    } else if (chapterNum === 7) {
      title = 'THE SEWER · 심층 정화 및 달 전송';
      const cleanRun = this.sewerMaxToxicity < 35;
      variant = cleanRun ? '무오염 정화 마스터' : '독성 돌파 · 달 기지 전송';
      epilogue = cleanRun
        ? '맹독성 폐수에 거의 노출되지 않은 채 배수 밸브 4개를 완벽히 개방하고 비상 해치를 통해 달 표면 기지로 전송되었습니다.'
        : '미로 같은 수로 격벽을 헤치고 배수 밸브를 모두 열어 수문을 개방한 뒤 우주 공간의 THE MOON으로 떨어졌습니다.';
      rank = cleanRun && noDeath ? 'S+' : noDeath ? 'S' : 'A';
    } else if (chapterNum === 8) {
      const hasAllBadges = this.earnedBadges.has('grand_conqueror');
      title = hasAllBadges ? 'TRUE ENDING · 달에서 로켓 타고 호텔 귀환' : 'THE MOON · 로켓 호텔 귀환 엔딩';
      if (hasAllBadges && noDeath && !this.usedReviveInCore && this.coreMinStability >= 50) {
        variant = '전설의 벨보이 · 로켓 노피격 호텔 귀환';
        epilogue =
          '1~8챕터를 모두 정복하고 산소까지 여유롭게 유지한 채 로켓을 타고 날아올라... 어째서인지 다시 THE HOTEL 정문 앞으로 복귀했습니다!';
        rank = 'S+';
      } else {
        variant = this.usedReviveInCore ? '필사의 로켓 발사 · 호텔 불시착' : '달 탈출 성공 · 다시 호텔로!';
        epilogue =
          '달 기지에서 에너지 셀 3개를 모아 로켓을 이륙시켰습니다! 지구로 돌아왔는데 내린 곳이 하필이면 다시 THE HOTEL 앞이네요?!';
        rank = noDeath && !this.usedReviveInCore ? 'S' : 'A';
      }
    }

    this.phase = 'victory';
    this.cutsceneSubtitle = null;
    this.cutsceneTitleCard = false;
    this.cutsceneInteractive = false;
    this.cutsceneBlackout = 0;
    this.cutsceneInstantBlackout = false;
    this.cutsceneFovOffset = 0;
    this.cutsceneCollapseRoll = 0;
    this.cutsceneVignette = 0.25;
    this.cutsceneImpactFlash = 0;
    this.cutsceneHandMode = 'none';
    this.player.bodyPivot.visible = false;
    this.endingTitle = title;
    this.endingVariantLabel = variant;
    this.endingEpilogue = epilogue;
    this.endingRank = rank;

    shaftAudio.playElevatorArrive();
    shaftAudio.playUnlock();
    this.showToast(toastMsg);
    this.emitHud();
  }

  private updateDeathCutscene(dt: number, t: number): void {
    const hasJumpscare = this.activeJumpscareKind !== null;

    if (hasJumpscare && t < 0.68) {
      // Phase 0 (0..0.68s): Full-screen 3D close-up jumpscare lunging directly at camera
      const p = t / 0.68;
      const lungeEase = 1 - Math.pow(1 - Math.min(1, p * 1.9), 3);
      if (this.monsterJumpscareRig) {
        const jr = this.monsterJumpscareRig;
        jr.group.visible = true;
        jr.group.position.set(
          Math.sin(t * 78) * 0.042,
          Math.cos(t * 64) * 0.036,
          THREE.MathUtils.lerp(-0.92, -0.44, lungeEase),
        );
        jr.group.rotation.z = Math.sin(t * 52) * 0.12;
        const faceScale = 0.62 + lungeEase * 0.42 + Math.sin(t * 90) * 0.04;
        jr.flyrusSprite.scale.set(faceScale, faceScale, 1);
        jr.vissionSprite.scale.set(faceScale * 0.94, faceScale * 1.06, 1);
        jr.chaserSprite.scale.set(faceScale, faceScale, 1);
        if (this.activeJumpscareKind === 'chaser') {
          const slash = this.smootherstep(Math.min(1, p * 1.6));
          jr.clawLeft.position.set(-0.48 + slash * 0.34, -0.36 + slash * 0.3, -0.05);
          jr.clawRight.position.set(0.48 - slash * 0.34, -0.36 + slash * 0.3, -0.05);
        }
      }
      this.cutsceneBlackout = p > 0.65 ? this.smootherstep((p - 0.65) / 0.35) * 0.94 : 0;
      this.cutsceneImpactFlash = Math.max(0, 0.78 * (1 - t / 0.28));
      this.cutsceneFovOffset = THREE.MathUtils.lerp(12, -4, lungeEase);
      this.cutsceneCollapseRoll = Math.sin(t * 36) * 0.14;
      this.shakeIntensity = 0.36 * (1 - p * 0.4);
      this.deathEncroachProgress = 0;
      this.deathSkullProgress = 0;
    } else if (t < (hasJumpscare ? 1.42 : 0.85)) {
      if (hasJumpscare && this.cutsceneStage < 0.5) {
        this.cutsceneStage = 0.5;
        this.hideJumpscareRig();
        shaftAudio.playDeathEncroach();
      }
      const phaseStart = hasJumpscare ? 0.68 : 0;
      const phaseLen = hasJumpscare ? 0.74 : 0.85;
      const blackP = this.smootherstep((t - phaseStart) / phaseLen);
      this.cutsceneBlackout = THREE.MathUtils.lerp(hasJumpscare ? 0.94 : 0, 0.97, blackP);
      this.cutsceneCollapseEyeY = THREE.MathUtils.lerp(1.56, 1.12, blackP);
      this.cutsceneCollapseRoll = THREE.MathUtils.damp(this.cutsceneCollapseRoll, 0.14, 7.5, dt);
      this.lookPitch = THREE.MathUtils.damp(this.lookPitch, -0.22, 4.0, dt);
      this.cutsceneVignette = THREE.MathUtils.lerp(0.55, 0.96, blackP);
      this.cutsceneImpactFlash = 0;
      this.cutsceneFovOffset = THREE.MathUtils.lerp(hasJumpscare ? -4 : 0, -8, blackP);
      this.player.flashlight.intensity = this.getFlashlightPower() * Math.max(0, 1 - blackP * 1.4);
      const encStart = hasJumpscare ? 1.13 : 0.45;
      const encEnd = hasJumpscare ? 2.42 : 1.92;
      this.deathEncroachProgress =
        t > encStart
          ? Math.max(this.deathEncroachProgress, this.smootherstep((t - encStart) / (encEnd - encStart)))
          : 0;
      this.deathSkullProgress = 0;
    } else if (t < (hasJumpscare ? 2.42 : 1.92)) {
      const encroachEnd = hasJumpscare ? 2.42 : 1.92;
      const encroachStart = hasJumpscare ? 1.13 : 0.45;
      if (this.cutsceneStage < 1) {
        this.cutsceneStage = 1;
        this.hideJumpscareRig();
        this.cutsceneInstantBlackout = true;
        this.cutsceneBlackout = 0.98;
        this.player.flashlight.intensity = 0;
      }
      this.cutsceneBlackout = 0.98;
      const encP = this.smootherstep((t - encroachStart) / (encroachEnd - encroachStart));
      this.deathEncroachProgress = Math.max(this.deathEncroachProgress, Math.min(1, encP));
      this.deathSkullProgress = 0;
      this.cutsceneCollapseEyeY = THREE.MathUtils.lerp(1.12, 0.84, encP);
      this.cutsceneFovOffset = THREE.MathUtils.lerp(-8, -14, encP);
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.04 + this.deathEncroachProgress * 0.09);
    } else {
      const skullStart = hasJumpscare ? 2.42 : 1.92;
      if (this.cutsceneStage < 2) {
        this.cutsceneStage = 2;
        this.hideJumpscareRig();
        this.cutsceneBlackout = 1;
        this.deathEncroachProgress = 1;
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.14);
        shaftAudio.playDoorsSkullReveal();
      }
      this.cutsceneBlackout = 1;
      this.deathEncroachProgress = 1;
      this.deathSkullProgress = this.smootherstep(Math.min(1, (t - skullStart) / 0.36));
    }

    this.updateCamera(dt);
    this.updateParticles(dt);
    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.04) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }

    if (t >= (hasJumpscare ? 3.72 : 3.32)) {
      this.triggerGameOver(this.pendingDeathReason);
    }
  }

  private lerpAngle(a: number, b: number, alpha: number): number {
    let diff = b - a;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * alpha;
  }

  private updateMineChase70Cutscene(dt: number, elapsed: number, t: number): void {
    const chaser = this.mineChaserRig;
    if (!chaser) {
      this.phase = 'exploring';
      this.cutsceneSubtitle = null;
      this.emitHud();
      return;
    }

    // Stage 0 (0..0.85s): Player hears heavy thud behind & whips camera toward chaser
    if (t < 0.85) {
      this.lookYaw = this.lerpAngle(this.lookYaw, this.chaseCutsceneLookAtChaserYaw, 1 - Math.exp(-7.5 * dt));
      this.lookPitch = THREE.MathUtils.damp(this.lookPitch, -0.02, 6, dt);
      const pulse = Math.sin(elapsed * 46) > 0.1 ? 0.14 : 1.0;
      this.player.flashlight.intensity = this.getFlashlightPower() * pulse;
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.055);
    }

    // Stage 1 (0.85s): Reveal Slow Chaser looming in crimson fog
    if (t >= 0.85 && this.cutsceneStage < 1) {
      this.cutsceneStage = 1;
      this.shakeIntensity = 0.22;
      shaftAudio.playChaseStart();
      this.emitHud();
    }

    if (t >= 0.85 && t < 2.4) {
      const p = (t - 0.85) / 1.55;
      this.lookYaw = this.lerpAngle(this.lookYaw, this.chaseCutsceneLookAtChaserYaw, 1 - Math.exp(-10 * dt));
      this.lookPitch = THREE.MathUtils.damp(this.lookPitch, 0.04, 6, dt);
      this.player.flashlight.intensity = this.getFlashlightPower() * 1.15;

      // Stalk menacingly forward ~3.5m toward the player during reveal
      const moveDist = p * 3.5;
      const toPX = this.playerPos.x - this.chaseCutsceneChaserX;
      const toPZ = this.playerPos.z - this.chaseCutsceneChaserZ;
      const len = Math.hypot(toPX, toPZ) || 1;
      const cx = this.chaseCutsceneChaserX + (toPX / len) * moveDist;
      const cz = this.chaseCutsceneChaserZ + (toPZ / len) * moveDist;
      chaser.group.position.set(cx, 0, cz);
      chaser.group.rotation.y = Math.atan2(toPX, toPZ);
      chaser.crimsonLight.intensity = THREE.MathUtils.lerp(4, 16, p);
      if (this.entityGlowLight) {
        this.entityGlowLight.position.set(cx, 1.85, cz);
        this.entityGlowLight.color.setHex(0xea3815);
        this.entityGlowLight.distance = 13;
        this.entityGlowLight.intensity = THREE.MathUtils.lerp(4, 12, p);
      }

      const stride = Math.sin(elapsed * 7.5);
      chaser.leftLeg.rotation.x = stride * 0.55;
      chaser.rightLeg.rotation.x = -stride * 0.55;
      chaser.leftArm.rotation.x = -stride * 0.45 - 0.55;
      chaser.rightArm.rotation.x = stride * 0.45 - 0.55;
      chaser.torsoGroup.position.y = 1.05 + Math.abs(stride) * 0.06;

      if (t >= 1.25 && this.cutsceneStage < 2) {
        this.cutsceneStage = 2;
        shaftAudio.playChaseStep(0.85);
      }
      if (t >= 1.85 && this.cutsceneStage < 3) {
        this.cutsceneStage = 3;
        shaftAudio.playChaseStep(0.95);
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.14);
      }
    }

    // Stage 2 (2.4s..3.45s): Spin back toward escape corridor ahead
    if (t >= 2.4 && this.cutsceneStage < 4) {
      this.cutsceneStage = 4;
      this.emitHud();
    }

    if (t >= 2.4) {
      this.lookYaw = this.lerpAngle(this.lookYaw, this.chaseCutsceneReturnYaw, 1 - Math.exp(-8.5 * dt));
      this.lookPitch = THREE.MathUtils.damp(this.lookPitch, -0.02, 6, dt);
      chaser.crimsonLight.intensity = THREE.MathUtils.damp(chaser.crimsonLight.intensity, 7.5, 6, dt);
      if (this.entityGlowLight) {
        this.entityGlowLight.position.set(
          chaser.group.position.x,
          1.85,
          chaser.group.position.z,
        );
        this.entityGlowLight.intensity = 7.5;
      }
    }

    this.updateParticles(dt);
    this.updateCamera(dt);
    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.08) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }

    if (t >= 3.45) {
      this.phase = 'exploring';
      this.cutsceneSubtitle = null;
      this.cutsceneFovOffset = 0;
      this.cutsceneVignette = 0;
      this.cutsceneImpactFlash = 0;
      this.cutsceneHandMode = 'none';
      this.mineChaseActive = true;
      this.mineChaseStepTimer = 0.2;
      this.player.flashlight.intensity = this.getFlashlightPower();
      chaser.crimsonLight.intensity = 7.5;
      this.showToast('러스트가 뒤쫓아옵니다! 80번 문 사다리까지 달아나세요!');
      this.emitHud();
    }
  }

  private updateCutscene(dt: number, elapsed: number): void {
    this.cutsceneElapsed += dt;
    const t = this.cutsceneElapsed;

    if (this.cutsceneMode === 'death') {
      this.updateDeathCutscene(dt, t);
      return;
    }
    if (this.cutsceneMode === 'escape100') {
      this.updateEscape100Cutscene(dt, elapsed, t);
      return;
    }
    if (this.cutsceneMode === 'plane3') {
      this.updatePlane3Cutscene(dt, elapsed, t);
      return;
    }
    if (this.cutsceneMode === 'blackout4') {
      this.updateBlackout4Cutscene(dt, elapsed, t);
      return;
    }
    if (this.cutsceneMode === 'ascent1') {
      this.updateAscent1Cutscene(dt, elapsed, t);
      return;
    }
    if (this.cutsceneMode === 'rooftop6') {
      this.updateRooftop6Cutscene(dt, elapsed, t);
      return;
    }
    if (this.cutsceneMode === 'sewer7') {
      this.updateSewer7Cutscene(dt, elapsed, t);
      return;
    }
    if (this.cutsceneMode === 'core8') {
      this.updateCore8Cutscene(dt, elapsed, t);
      return;
    }
    if (this.cutsceneMode === 'mineChase70') {
      this.updateMineChase70Cutscene(dt, elapsed, t);
      return;
    }

    for (let i = 0; i < this.hotelLightPool.length; i++) {
      this.hotelLightPool[i].intensity = 0;
    }

    // Stage 1 (0.35s): Floor 50 malfunction warning + alarm strobe (NO text)
    if (t >= 0.35 && this.cutsceneStage < 1) {
      this.cutsceneStage = 1;
      shaftAudio.playAlarmBeep();
      this.spawnBurst(0, 3.2, 0, 0xfbbf24, 24);
      this.emitHud();
    }
    if (t >= 1.1 && this.cutsceneStage < 2) {
      this.cutsceneStage = 2;
      shaftAudio.playAlarmBeep();
      this.spawnBurst(1.2, 3.1, -1.2, 0xf59e0b, 22);
    }

    // Stage 2 (1.75s): Cable snap & violent plunge down into the mine shaft
    if (t >= 1.75 && this.cutsceneStage < 3) {
      this.cutsceneStage = 3;
      shaftAudio.playCableSnap();
      this.spawnBurst(-1.3, 3.3, -1.3, 0xfef08a, 34);
      this.spawnBurst(1.3, 3.3, 1.3, 0xf59e0b, 34);
      this.emitHud();
    }

    // Morph shaft walls to rocky Mine cavern mid-fall (2.8s)
    if (t >= 2.8 && this.cutsceneStage < 4) {
      this.cutsceneStage = 4;
      this.shaftMat.map = this.textures.mineWallMap;
      this.shaftMat.color.setHex(0x3a404c);
      this.shaftMat.needsUpdate = true;
      this.scene.background = new THREE.Color(0x030508);
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.setHex(0x030508);
      }
    }

    // Stage 3 (4.5s): Heavy Crash Impact & build Mine Floor 51 wreckage
    if (t >= 4.5 && this.cutsceneStage < 5) {
      this.cutsceneStage = 5;
      this.cutsceneBlackout = 0.92;
      this.shakeIntensity = 0.78;
      shaftAudio.playElevatorCrash();
      this.spawnBurst(0, 0.3, 0, 0x94a3b8, 45);
      this.spawnBurst(0, 2.8, 0, 0xf59e0b, 35);

      if (!this.cutsceneCrashBuilt) {
        this.cutsceneCrashBuilt = true;
        this.floor = MINE_START_FLOOR;
        this.chapter = 2;
        if (this.floor > this.bestFloor) {
          this.bestFloor = this.floor;
          try {
            localStorage.setItem('deepshaft_best_floor', String(this.bestFloor));
          } catch {
            // ignore
          }
        }
        this.buildLevel(MINE_START_FLOOR);
      }
      this.levelGroup.visible = true;
      this.shaftGroup.visible = false;
      this.elevator.beaconLight.color.setHex(0xff9b3d);
      this.elevator.beaconLight.intensity = 2.8;
      this.player.flashlight.intensity = this.getFlashlightPower();
      this.lookYaw = 0;
      this.lookPitch = -0.05;
      if (!this.isSoftwareGl) {
        this.renderer.compile(this.scene, this.camera);
      }
      this.emitHud();
    }

    // Stage 4 (5.2s ~ 12.2s): Player recovers briefly & looks/walks around nearby wreckage
    if (t >= 5.2 && this.cutsceneStage < 6) {
      this.cutsceneStage = 6;
      this.cutsceneInteractive = true;
      this.cutsceneStepCount = 0;
      this.emitHud();
    }

    if (t >= 9.6 && this.cutsceneStage < 7) {
      this.cutsceneStage = 7;
      shaftAudio.playHeartbeat();
      this.emitHud();
    }
    if (t >= 10.9 && this.cutsceneStage < 8) {
      this.cutsceneStage = 8;
      shaftAudio.playHeartbeat();
    }

    // Stage 5 (12.2s ~ 14.5s): Player collapses onto the ground & loses consciousness
    if (t >= 12.2 && this.cutsceneStage < 9) {
      this.cutsceneStage = 9;
      this.cutsceneInteractive = false;
      this.heldKeys.clear();
      this.isLookDragging = false;
      this.releasePointerLock();
      this.shakeIntensity = 0.36;
      shaftAudio.playBodyCollapse();
      this.emitHud();
    }

    // Stage 6 (14.5s ~ 16.2s): Complete unconscious blackout -> return to Lobby
    if (t >= 14.5 && this.cutsceneStage < 10) {
      this.cutsceneStage = 10;
      this.cutsceneBlackout = 1;
      this.emitHud();
    }

    // Continuous animations per phase
    if (t < 1.75) {
      const slowFactor = Math.max(0.08, 1 - t / 1.4);
      this.shaftScroll = (this.shaftScroll + dt * 13 * slowFactor) % 4.2;
      this.shakeIntensity = t > 0.35 ? 0.14 : 0.03;
      this.elevator.beaconLight.color.setHex(t > 0.35 ? 0xef4444 : 0xffbe66);
      this.elevator.beaconLight.intensity =
        t > 0.35 ? (Math.sin(elapsed * 22) > 0 ? 7.5 : 0.6) : 3.2;
      if (t > 0.4) {
        this.elevator.group.rotation.z = Math.sin(elapsed * 32) * 0.015;
      }
      if (t < 0.65) {
        this.lookYaw = Math.sin(t * 2.1) * 0.14;
        this.lookPitch = 0.06;
        this.cutsceneHandMode = 'none';
      } else if (t < 1.4) {
        // Grab out toward the shaking elevator handrail/gate as alarms ring
        this.lookYaw = THREE.MathUtils.damp(this.lookYaw, 0.06, 6, dt);
        this.lookPitch = THREE.MathUtils.damp(this.lookPitch, -0.04, 6, dt);
        this.cutsceneHandMode = 'reach_hatch';
        this.cutsceneHandProgress = Math.min(1, (t - 0.65) / 0.72);
      } else {
        // Glance sharply upward as cables snap overhead
        this.lookYaw = THREE.MathUtils.damp(this.lookYaw, 0, 7, dt);
        this.lookPitch = THREE.MathUtils.damp(this.lookPitch, 0.54, 7, dt);
        this.cutsceneHandMode = 'brace_impact';
      }
    } else if (t < 4.5) {
      this.beginCutsceneStage('crash_fall');
      const fallProgress = (t - 1.75) / 2.75;
      const fallSpeed = 24 + fallProgress * 28;
      this.shaftScroll = (this.shaftScroll + dt * fallSpeed) % 4.2;
      this.shakeIntensity = 0.24 + fallProgress * 0.14;
      this.elevator.group.rotation.z = Math.sin(elapsed * 26) * 0.048;
      this.elevator.group.rotation.x = Math.cos(elapsed * 21) * 0.034;
      this.elevator.beaconLight.color.setHex(0xef4444);
      this.elevator.beaconLight.intensity = Math.sin(elapsed * 28) > 0 ? 6.5 : 1.0;
      this.elevator.cables.forEach((c) => {
        c.position.y += dt * 32;
        if (c.position.y > 22) c.visible = false;
      });
      if (Math.random() < 0.45) {
        this.spawnBurst(
          (Math.random() - 0.5) * 3.2,
          3.2,
          (Math.random() - 0.5) * 3.2,
          0xfbbf24,
          4,
        );
      }
      const swayBlend = this.smootherstep(Math.min(1, (t - 1.75) / 0.55));
      this.lookYaw = this.lerpAngle(this.cutsceneCapYaw, Math.sin(t * 2.0) * 0.16, swayBlend);
      this.lookPitch = THREE.MathUtils.lerp(this.cutsceneCapPitch, 0.10, this.smootherstep(fallProgress));
      this.cutsceneFovOffset = THREE.MathUtils.lerp(0, 14, fallProgress);
      this.cutsceneVignette = THREE.MathUtils.lerp(0.45, 0.78, fallProgress);
      this.cutsceneHandMode = t >= 4.0 ? 'brace_impact' : 'fall_flail';
      this.cutsceneHandProgress = (t - 1.75) * 1.6;
    } else if (t < 5.2) {
      this.cutsceneBlackout = THREE.MathUtils.damp(this.cutsceneBlackout, 0.18, 6, dt);
      this.cutsceneImpactFlash = Math.max(0, 0.75 * (1 - (t - 4.5) / 0.7));
      this.cutsceneFovOffset = THREE.MathUtils.damp(this.cutsceneFovOffset, 0, 6, dt);
      this.cutsceneVignette = THREE.MathUtils.damp(this.cutsceneVignette, 0.48, 5, dt);
      this.cutsceneHandMode = 'get_up';
      this.cutsceneHandProgress = (t - 4.5) / 0.7;
      this.elevator.group.rotation.z = THREE.MathUtils.damp(this.elevator.group.rotation.z, 0.035, 6, dt);
      this.elevator.group.rotation.x = THREE.MathUtils.damp(this.elevator.group.rotation.x, 0, 6, dt);
      this.elevator.gateMesh.position.y = THREE.MathUtils.damp(this.elevator.gateMesh.position.y, 2.75, 4, dt);
    } else if (t < 12.2) {
      this.cutsceneImpactFlash = 0;
      this.cutsceneFovOffset = THREE.MathUtils.damp(this.cutsceneFovOffset, 0, 6, dt);
      // Interactive look-around + slow limping movement with real 1st-person arms & heavy boots
      if (this.heldKeys.has('KeyZ')) this.lookYaw += dt * 1.85;
      if (this.heldKeys.has('KeyC')) this.lookYaw -= dt * 1.85;
      this.updatePlayer(dt, 0.52);
      const speed = this.playerVel.length();
      if (speed > 0.12) {
        this.cutsceneHandMode = 'walk';
        this.cutsceneWalkSpeed = 2.6;
        const stepIdx = Math.floor(this.walkCycle / Math.PI);
        if (stepIdx > this.cutsceneStepCount) {
          this.cutsceneStepCount = stepIdx;
          shaftAudio.playFootstep(true);
        }
      } else {
        this.cutsceneHandMode = 'none';
      }
      this.keyLight.position.set(this.playerPos.x + 8, 18, this.playerPos.z + 10);
      this.keyLight.target.position.set(this.playerPos.x, 0, this.playerPos.z);

      this.elevator.gateMesh.position.y = THREE.MathUtils.damp(this.elevator.gateMesh.position.y, 2.78, 5, dt);
      this.elevator.beaconLight.intensity = 3.8 + Math.sin(elapsed * 5.5) * 0.8;

      if (t >= 9.6) {
        const dizzy = Math.min(1, (t - 9.6) / 2.6);
        this.cutsceneBlackout = dizzy * 0.42;
        this.cutsceneVignette = 0.48 + dizzy * 0.36;
        this.cutsceneCollapseRoll = Math.sin(t * 4.2) * 0.09 * dizzy;
        this.cutsceneCollapseEyeY = 1.56 - dizzy * 0.14;
      } else {
        this.cutsceneBlackout = THREE.MathUtils.damp(this.cutsceneBlackout, 0, 8, dt);
        this.cutsceneVignette = THREE.MathUtils.damp(this.cutsceneVignette, 0.46, 6, dt);
        this.cutsceneCollapseRoll = THREE.MathUtils.damp(this.cutsceneCollapseRoll, 0, 8, dt);
        this.cutsceneCollapseEyeY = THREE.MathUtils.damp(this.cutsceneCollapseEyeY, 1.56, 8, dt);
      }
    } else {
      // Collapse onto the floor & black out completely
      this.beginCutsceneStage('crash_collapse');
      const fall = Math.min(1, (t - 12.2) / 1.05);
      const easedFall = fall * fall;
      this.cutsceneCollapseEyeY = THREE.MathUtils.lerp(this.cutsceneCapY, 0.24, easedFall);
      this.cutsceneCollapseRoll = THREE.MathUtils.lerp(this.cutsceneCapRoll, 0.68, easedFall);
      this.lookPitch = THREE.MathUtils.lerp(this.cutsceneCapPitch, -0.32, easedFall);
      this.cutsceneBlackout = Math.min(1, 0.42 + ((t - 12.2) / 1.45) * 0.58);
      this.cutsceneHandMode = 'brace_impact';
      this.cutsceneHandProgress = fall;
      this.player.flashlight.intensity = this.flashlightOn
        ? Math.max(0, (1 - fall) * 40)
        : 0;
    }

    this.shaftRings.forEach((rg, i) => {
      rg.position.y = -12 + i * 4.2 + this.shaftScroll;
    });

    this.updateParticles(dt);
    this.updateCamera(dt);

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.08) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }

    // Chapter 1 complete -> Chapter Ending Screen
    if (t >= 16.2) {
      this.triggerChapterEnding(
        1,
        8,
        'CHAPTER 1 클리어 · 배지 [호텔격] 획득! 깊은 광산(CHAPTER 2 · THE MINE)으로 추락했습니다',
      );
    }
  }

  private updateEscape100Cutscene(dt: number, elapsed: number, t: number): void {
    // Stage 1 (0..2.75s): Physical rung-by-rung escape ladder climb + shove open surface hatch
    if (t < 2.75) {
      if (t < 2.1) {
        const climbP = t / 2.1;
        const rungCadence = Math.abs(Math.sin(t * 4.5)) * 0.065;
        this.cutsceneCollapseEyeY = 1.56 + this.smootherstep(climbP) * 4.05 + rungCadence;
        this.cutsceneCollapseRoll = Math.sin(t * 4.5) * 0.032;
        this.lookPitch = THREE.MathUtils.damp(this.lookPitch, 0.56, 5, dt);
        this.cutsceneHandMode = 'climb_ladder';
        const stepIdx = Math.floor(t / 0.34);
        if (stepIdx > this.ladderStepCount) {
          this.ladderStepCount = stepIdx;
          shaftAudio.playLadderRung(stepIdx);
        }
      } else {
        // Push open the skylight hatch at the top of the ladder
        if (this.cutsceneStage < 1) {
          this.cutsceneStage = 1;
          shaftAudio.playDoorToggle(true);
          this.shakeIntensity = 0.07;
        }
        this.cutsceneCollapseEyeY = 5.65;
        this.cutsceneCollapseRoll = 0;
        this.lookPitch = THREE.MathUtils.damp(this.lookPitch, 0.72, 6, dt);
        this.cutsceneHandMode = 'reach_hatch';
        this.cutsceneHandProgress = Math.min(1, (t - 2.1) / 0.62);
        this.cutsceneBlackout = this.smootherstep((t - 2.2) / 0.52);
      }
      this.updateHotelLightPool(elapsed, this.playerPos.x, this.playerPos.z);
    }

    // Stage 2 (2.75s): Emerge outside THE HOTEL at night (Front door locked; dark forest trail ahead)
    if (t >= 2.75 && this.cutsceneStage < 2) {
      this.cutsceneStage = 2;
      this.cutsceneBlackout = 1;
      this.cutsceneCollapseEyeY = 1.56;
      this.cutsceneCollapseRoll = 0;
      this.cutsceneFovOffset = 0;
      this.cutsceneInteractive = false;
      this.cutsceneSubtitle = null;
      this.cutsceneHandMode = 'none';
      this.cutsceneStepCount = 0;
      this.elevator.group.visible = false;
      this.shaftGroup.visible = false;
      this.levelGroup.visible = true;
      this.buildHotelExterior(true);

      this.playerPos.set(0, 0, 4.2);
      this.playerVel.set(0, 0, 0);
      this.playerYaw = Math.PI;
      this.lookYaw = Math.PI;
      this.lookPitch = 0.08;
      this.player.group.position.copy(this.playerPos);
      this.player.group.rotation.y = this.playerYaw;
      this.player.flashlight.intensity = this.flashlightOn ? 24 : 0;
      if (!this.isSoftwareGl) {
        this.renderer.compile(this.scene, this.camera);
      }
      this.emitHud();
    }

    if (t >= 2.75) {
      if (t < 3.45) {
        this.cutsceneBlackout = 1 - this.smootherstep((t - 2.75) / 0.7);
      } else if (t < 12.1) {
        this.cutsceneBlackout = 0;
      } else {
        this.cutsceneBlackout = this.smootherstep((t - 12.1) / 1.55);
      }

      if (t < 5.75) {
        // Walk briskly across cobblestones & step up to the locked hotel front doors (within arm's reach of padlock!)
        const walkP = Math.max(0, Math.min(1, (t - 3.3) / 2.4));
        const ease = this.smootherstep(walkP);
        const curZ = THREE.MathUtils.lerp(4.2, -3.22, ease);
        const stepHeight = curZ < -2.4 ? this.smootherstep((-2.4 - curZ) / 0.5) * 0.24 : 0;
        this.playerPos.set(0, stepHeight, curZ);
        this.lookYaw = Math.PI;
        this.lookPitch = THREE.MathUtils.lerp(0.08, -0.08, ease);
        this.cutsceneCollapseEyeY = 1.56 + stepHeight;
        this.cutsceneHandMode = walkP > 0.04 && walkP < 0.95 ? 'walk' : 'none';
        this.cutsceneWalkSpeed = 4.5;
        const stepIdx = Math.floor(Math.max(0, t - 3.3) / 0.38);
        if (walkP > 0.04 && walkP < 0.95 && stepIdx > this.cutsceneStepCount) {
          this.cutsceneStepCount = stepIdx;
          shaftAudio.playFootstep(false);
        }
      } else if (t < 7.65) {
        // Reach out with 1st-person hands and yank the heavy brass padlock twice -> LOCKED! Thunder & rain erupt
        this.beginCutsceneStage('esc_lock');
        const tugCycle = Math.min(1, ((t - 5.75) % 0.92) / 0.85);
        this.cutsceneHandMode = 'reach_hatch';
        this.cutsceneHandProgress = tugCycle;

        const recoilP = t > 6.85 ? this.smootherstep((t - 6.85) / 0.75) : 0;
        const curZ = THREE.MathUtils.lerp(-3.22, -2.78, recoilP);
        this.playerPos.set(0, 0.24, curZ);
        const targetYaw = Math.PI + Math.sin((t - 5.75) * 6.0) * 0.04;
        this.lookYaw = this.lerpAngle(this.lookYaw, targetYaw, 1 - Math.exp(-9 * dt));
        this.lookPitch = THREE.MathUtils.damp(this.lookPitch, t > 6.85 ? -0.02 : -0.10, 8, dt);
        this.cutsceneCollapseEyeY = THREE.MathUtils.damp(
          this.cutsceneCollapseEyeY,
          1.80 + (t < 6.7 ? Math.sin(t * 28) * 0.012 : 0),
          14,
          dt,
        );

        if (this.cutsceneStage < 3) {
          this.cutsceneStage = 3;
          shaftAudio.playError();
          this.shakeIntensity = 0.1;
          this.spawnBurst(0, 1.48, -4.35, 0xfbbf24, 12);
          this.emitHud();
        }
        if (t >= 6.55 && this.cutsceneStage < 4) {
          this.cutsceneStage = 4;
          shaftAudio.playError();
          shaftAudio.playDistantThunder();
          shaftAudio.startRainLoop();
          this.shakeIntensity = 0.11;
          this.spawnBurst(0, 1.48, -4.35, 0xf59e0b, 14);
          if (this.scene.fog instanceof THREE.FogExp2) {
            this.scene.fog.density = 0.04;
          }
        }
        if (this.exteriorDoorLockGroup) {
          if (t < 6.95) {
            this.exteriorDoorLockGroup.rotation.z = Math.sin(t * 40) * 0.08;
          } else {
            this.exteriorDoorLockGroup.rotation.z = THREE.MathUtils.damp(this.exteriorDoorLockGroup.rotation.z, 0, 12, dt);
          }
        }
      } else if (t < 11.8) {
        // Turn smoothly away from locked entrance toward the dark rainy pine trailhead and walk down path
        this.beginCutsceneStage('esc_forest');
        if (this.exteriorDoorLockGroup) {
          this.exteriorDoorLockGroup.rotation.z = THREE.MathUtils.damp(this.exteriorDoorLockGroup.rotation.z, 0, 12, dt);
        }
        if (this.cutsceneStage < 5) {
          this.cutsceneStage = 5;
          this.cutsceneStepCount = 0;
          this.emitHud();
        }
        const turnEase = this.smootherstep((t - 7.65) / 1.25);
        this.lookYaw = this.lerpAngle(this.cutsceneCapYaw, 0, turnEase);
        this.lookPitch = THREE.MathUtils.lerp(this.cutsceneCapPitch, 0.03, turnEase);

        const stepP = Math.max(0, Math.min(1, (t - 8.35) / 3.3));
        const stepEase = this.smootherstep(stepP);
        const curZ = THREE.MathUtils.lerp(-2.78, 9.6, stepEase);
        const stepHeight = curZ < -2.2 ? (1 - this.smootherstep((curZ - -2.78) / 0.58)) * 0.24 : 0;
        this.playerPos.set(0, stepHeight, curZ);
        this.cutsceneCollapseEyeY = 1.56 + stepHeight;
        this.cutsceneHandMode = stepP > 0.03 && stepP < 0.96 ? 'walk' : 'none';
        this.cutsceneWalkSpeed = 4.3;
        const trailStepIdx = Math.floor(Math.max(0, t - 8.35) / 0.39);
        if (stepP > 0.03 && stepP < 0.96 && trailStepIdx > this.cutsceneStepCount) {
          this.cutsceneStepCount = trailStepIdx;
          shaftAudio.playFootstep(false);
        }
      } else {
        // Hold atmospheric gaze down the misty rainy forest trail ahead
        this.cutsceneHandMode = 'none';
        this.lookYaw = this.lerpAngle(this.lookYaw, 0, 1 - Math.exp(-5 * dt));
        this.lookPitch = THREE.MathUtils.damp(this.lookPitch, 0.03, 5, dt);
        this.cutsceneCollapseEyeY = THREE.MathUtils.damp(this.cutsceneCollapseEyeY, 1.56, 8, dt);
        this.cutsceneFovOffset = THREE.MathUtils.damp(this.cutsceneFovOffset, 4.0, 4, dt);
      }

      this.player.group.position.copy(this.playerPos);
      this.player.group.rotation.y = this.lookYaw;
      this.keyLight.position.set(this.playerPos.x + 8, 18, this.playerPos.z + 10);
      this.keyLight.target.position.set(this.playerPos.x, 0, this.playerPos.z);

      if (t >= 6.55) {
        this.rainIntensity = Math.min(1, (t - 6.55) / 1.5);
        this.updateRain(dt);
        if (this.scene.background instanceof THREE.Color) {
          if (t < 6.87) {
            const flash = Math.sin(((t - 6.55) / 0.32) * Math.PI);
            this.scene.background.setHex(0x050912).lerp(
              _color.setHex(0x1f2f4d),
              Math.max(0, flash * 0.75),
            );
          } else {
            this.scene.background.setHex(0x050912);
          }
        }
      }

      this.updateHotelLightPool(elapsed, this.playerPos.x, this.playerPos.z);
      this.updateParticles(dt);
      this.updateCamera(dt);
    } else {
      this.updateParticles(dt);
      this.updateCamera(dt);
    }

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.08) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }

    // Chapter 2 Escape & Forest Trail Vista Ending
    if (t >= 13.8) {
      this.triggerChapterEnding(
        2,
        10,
        'CHAPTER 2 탈출 · 배지 [탈출] 획득! 잠긴 호텔 앞 어두운 숲길(CHAPTER 3)로 향합니다 (+10 클래스코인)',
      );
    }
  }

  private updatePlane3Cutscene(dt: number, elapsed: number, t: number): void {
    const cx = this.outCallerPos.x;
    const cz = this.outCallerPos.z;
    const lx = cx - 1.2;
    const lz = cz - 5.2;
    const forestYaw = -Math.PI * 0.35;

    if (t < 12.7 && this.rescueChopperRig) {
      const ch = this.rescueChopperRig;
      ch.mainRotor.rotation.y += dt * 30;
      ch.tailRotor.rotation.x += dt * 38;
      ch.beaconLight.intensity = 7.5 + Math.sin(elapsed * 12) * 3.0;
      ch.cockpitLight.intensity = 2.6 + Math.sin(elapsed * 18) * 0.2;
      this.updateRain(dt);

      if (t < 1.6) {
        // Stage 0 (0.0..1.6s): Watch approaching helicopter above treetops
        this.cutsceneHandMode = 'none';
        ch.doorPivot.rotation.y = 0;
        ch.group.position.set(cx - 10, 28, cz - 24);
        ch.group.rotation.set(0.12, forestYaw, -0.06);

        const lookUp = this.smootherstep(t / 1.5);
        this.playerPos.set(cx + 0.95, 0, cz + 2.2);
        this.cutsceneCollapseEyeY = 1.56;
        this.cutsceneCollapseRoll = 0;
        _camTarget.set(
          THREE.MathUtils.lerp(cx, lx - 6, lookUp),
          THREE.MathUtils.lerp(1.7, 16, lookUp),
          THREE.MathUtils.lerp(cz - 1, lz - 10, lookUp),
        );
        const dx = _camTarget.x - this.playerPos.x;
        const dy = _camTarget.y - this.cutsceneCollapseEyeY;
        const dz = _camTarget.z - this.playerPos.z;
        this.lookYaw = this.lerpAngle(this.lookYaw, Math.atan2(dx, dz), 1 - Math.exp(-8.5 * dt));
        this.lookPitch = THREE.MathUtils.damp(this.lookPitch, Math.atan2(dy, Math.hypot(dx, dz)), 8.5, dt);
        this.updateCamera(dt);
        shaftAudio.updateChopperLoop(0.2 + lookUp * 0.25);
      } else if (t < 5.2) {
        // Stage 1 (1.6..5.2s): Helicopter swoops down & lands in the forest clearing
        if (this.cutsceneStage < 1) {
          this.cutsceneStage = 1;
          this.spawnBurst(cx, 2.5, cz, 0x4ade80, 20);
        }
        this.cutsceneHandMode = 'none';
        ch.doorPivot.rotation.y = 0;

        const desc = this.smootherstep((t - 1.6) / 3.5);
        const hx = THREE.MathUtils.lerp(cx - 10, lx, desc);
        const hy = THREE.MathUtils.lerp(28, 0.06, desc);
        const hz = THREE.MathUtils.lerp(cz - 24, lz, desc);
        const pitch = THREE.MathUtils.lerp(0.14, 0, desc);
        const roll = Math.sin(desc * Math.PI) * -0.14;
        ch.group.position.set(hx, hy, hz);
        ch.group.rotation.set(pitch, forestYaw, roll);

        this.playerPos.set(cx + 0.95, 0, cz + 2.2);
        this.cutsceneCollapseEyeY = 1.56;
        const dx = hx - this.playerPos.x;
        const dy = Math.max(1.4, hy + 1.35) - this.cutsceneCollapseEyeY;
        const dz = hz - this.playerPos.z;
        this.lookYaw = this.lerpAngle(this.lookYaw, Math.atan2(dx, dz), 1 - Math.exp(-9 * dt));
        this.lookPitch = THREE.MathUtils.damp(this.lookPitch, Math.atan2(dy, Math.hypot(dx, dz)), 9, dt);
        this.updateCamera(dt);
        shaftAudio.updateChopperLoop(0.45 + Math.sin(desc * Math.PI * 0.5) * 0.5);
      } else if (t < 7.1) {
        // Stage 2 (5.2..7.1s): Helicopter landed -> Protagonist walks around caller toward starboard door
        if (this.cutsceneStage < 2) {
          this.cutsceneStage = 2;
          this.shakeIntensity = 0.14;
          this.heliFootstepTimer = 0.15;
          this.spawnBurst(lx, 0.25, lz, 0x94a3b8, 16);
        }
        const skidSettle = t < 5.7 ? Math.sin(((t - 5.2) / 0.5) * Math.PI) * -0.045 : 0;
        ch.group.position.set(lx, 0.06 + skidSettle, lz);
        ch.group.rotation.set(0, forestYaw, 0);
        ch.doorPivot.rotation.y = 0;
        ch.group.updateMatrixWorld(true);

        _heliDoorPos.set(2.35, 0, -0.05);
        ch.group.localToWorld(_heliDoorPos);
        _heliLook.set(1.18, 1.32, -0.12);
        ch.group.localToWorld(_heliLook);

        const walkP = this.smootherstep((t - 5.2) / 1.85);
        // Gentle S-curve outward around the caller beacon so we don't clip through it
        const curveOut = Math.sin(walkP * Math.PI) * 0.85;
        this.playerPos.set(
          THREE.MathUtils.lerp(cx + 0.95, _heliDoorPos.x, walkP) + curveOut,
          0,
          THREE.MathUtils.lerp(cz + 2.2, _heliDoorPos.z, walkP),
        );
        this.cutsceneCollapseEyeY = 1.56;
        this.cutsceneHandMode = 'walk';
        this.cutsceneWalkSpeed = 4.6;
        this.heliFootstepTimer -= dt;
        if (this.heliFootstepTimer <= 0) {
          this.heliFootstepTimer = 0.34;
          shaftAudio.playFootstep(true);
        }

        const dx = _heliLook.x - this.playerPos.x;
        const dy = _heliLook.y - this.cutsceneCollapseEyeY;
        const dz = _heliLook.z - this.playerPos.z;
        this.lookYaw = this.lerpAngle(this.lookYaw, Math.atan2(dx, dz), 1 - Math.exp(-9 * dt));
        this.lookPitch = THREE.MathUtils.damp(this.lookPitch, Math.atan2(dy, Math.hypot(dx, dz)), 9, dt);
        this.updateCamera(dt);
        shaftAudio.updateChopperLoop(0.6);
      } else if (t < 8.3) {
        // Stage 3 (7.1..8.3s): Reach out with 1st-person hand and swing open helicopter door
        if (this.cutsceneStage < 3) {
          this.cutsceneStage = 3;
          shaftAudio.playDoorToggle(true);
        }
        ch.group.position.set(lx, 0.06, lz);
        ch.group.rotation.set(0, forestYaw, 0);
        ch.group.updateMatrixWorld(true);

        const reachP = Math.max(0, Math.min(1, (t - 7.1) / 1.15));
        const openP = this.smootherstep((t - 7.32) / 0.85);
        ch.doorPivot.rotation.y = openP * (Math.PI * 0.54);

        const stepInP = this.smootherstep((t - 7.45) / 0.8);
        _heliDoorPos.set(
          THREE.MathUtils.lerp(2.35, 1.72, stepInP),
          THREE.MathUtils.lerp(0, 0.14, stepInP),
          THREE.MathUtils.lerp(-0.05, -0.1, stepInP),
        );
        ch.group.localToWorld(_heliDoorPos);
        _heliLook.set(0.58, 1.46, -0.34);
        ch.group.localToWorld(_heliLook);

        this.playerPos.set(_heliDoorPos.x, 0, _heliDoorPos.z);
        this.cutsceneCollapseEyeY = 1.56 + _heliDoorPos.y;
        this.cutsceneHandMode = 'reach_hatch';
        this.cutsceneHandProgress = reachP;

        const dx = _heliLook.x - this.playerPos.x;
        const dy = _heliLook.y - this.cutsceneCollapseEyeY;
        const dz = _heliLook.z - this.playerPos.z;
        this.lookYaw = this.lerpAngle(this.lookYaw, Math.atan2(dx, dz), 1 - Math.exp(-9 * dt));
        this.lookPitch = THREE.MathUtils.damp(this.lookPitch, Math.atan2(dy, Math.hypot(dx, dz)), 9, dt);
        this.updateCamera(dt);
        shaftAudio.updateChopperLoop(0.68);
      } else if (t < 10.3) {
        // Stage 4 (8.3..10.3s): Step inside cabin, turn toward cockpit windshield & sit in seat -> close door
        if (this.cutsceneStage < 4) {
          this.cutsceneStage = 4;
          shaftAudio.playFootstep(true);
        }
        ch.group.position.set(lx, 0.06, lz);
        ch.group.rotation.set(0, forestYaw, 0);
        ch.group.updateMatrixWorld(true);

        if (t < 9.15) {
          const climbP = this.smootherstep((t - 8.3) / 0.82);
          _heliEye.set(
            THREE.MathUtils.lerp(1.72, 0.5, climbP),
            THREE.MathUtils.lerp(1.7, 2.02, climbP),
            THREE.MathUtils.lerp(-0.1, -0.34, climbP),
          );
          ch.group.localToWorld(_heliEye);
          _heliLook.set(
            THREE.MathUtils.lerp(0.58, 0.46, climbP),
            THREE.MathUtils.lerp(1.46, 1.88, climbP),
            THREE.MathUtils.lerp(-0.34, -10.0, climbP),
          );
          ch.group.localToWorld(_heliLook);
          ch.doorPivot.rotation.y = Math.PI * 0.54;
          this.cutsceneHandMode = 'walk';
          this.cutsceneWalkSpeed = 3.6;
        } else {
          if (this.cutsceneStage < 5) {
            this.cutsceneStage = 5;
            shaftAudio.playDoorToggle(false);
          }
          const sitP = this.smootherstep((t - 9.15) / 0.85);
          const closeP = this.smootherstep((t - 9.35) / 0.78);
          ch.doorPivot.rotation.y = (1 - closeP) * (Math.PI * 0.54);
          if (closeP >= 0.98 && this.cutsceneStage < 6) {
            this.cutsceneStage = 6;
            this.shakeIntensity = 0.06;
          }
          _heliEye.set(
            THREE.MathUtils.lerp(0.5, 0.46, sitP),
            THREE.MathUtils.lerp(2.02, 1.91, sitP),
            THREE.MathUtils.lerp(-0.34, -0.44, sitP),
          );
          ch.group.localToWorld(_heliEye);
          _heliLook.set(0.46, 1.88, -10.0);
          ch.group.localToWorld(_heliLook);
          this.cutsceneHandMode = 'none';
        }

        this.playerPos.set(_heliEye.x, 0, _heliEye.z);
        this.cutsceneCollapseEyeY = _heliEye.y;
        const dx = _heliLook.x - _heliEye.x;
        const dy = _heliLook.y - _heliEye.y;
        const dz = _heliLook.z - _heliEye.z;
        this.lookYaw = this.lerpAngle(this.lookYaw, Math.atan2(dx, dz), 1 - Math.exp(-8.5 * dt));
        this.lookPitch = THREE.MathUtils.damp(this.lookPitch, Math.atan2(dy, Math.hypot(dx, dz)), 8.5, dt);
        this.updateCamera(dt);
        shaftAudio.updateChopperLoop(0.75);
      } else {
        // Stage 5 (10.3..12.7s): Seated 1st-person takeoff through cockpit windshield over pine treetops!
        if (this.cutsceneStage < 7) {
          this.cutsceneStage = 7;
          this.shakeIntensity = 0.14;
        }
        this.cutsceneHandMode = 'none';
        ch.doorPivot.rotation.y = 0;

        const climb = this.smootherstep((t - 10.3) / 2.35);
        const hy = 0.06 + climb * 25;
        const fwdX = -Math.sin(forestYaw);
        const fwdZ = -Math.cos(forestYaw);
        ch.group.position.set(lx + fwdX * climb * 16, hy, lz + fwdZ * climb * 16);
        ch.group.rotation.set(-0.16 * Math.sin(climb * Math.PI * 0.75), forestYaw, 0.06 * climb);
        ch.group.updateMatrixWorld(true);

        _heliEye.set(0.46, 1.91, -0.44);
        ch.group.localToWorld(_heliEye);
        _heliLook.set(0.46, 1.88, -10.0);
        ch.group.localToWorld(_heliLook);

        this.playerPos.set(_heliEye.x, 0, _heliEye.z);
        this.cutsceneCollapseEyeY = _heliEye.y;
        this.cutsceneFovOffset = climb * 7;
        this.cutsceneCollapseRoll = -ch.group.rotation.z * 0.55;
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.018);

        const dx = _heliLook.x - _heliEye.x;
        const dy = _heliLook.y - _heliEye.y;
        const dz = _heliLook.z - _heliEye.z;
        this.lookYaw = this.lerpAngle(this.lookYaw, Math.atan2(dx, dz), 1 - Math.exp(-12 * dt));
        this.lookPitch = THREE.MathUtils.damp(this.lookPitch, Math.atan2(dy, Math.hypot(dx, dz)), 12, dt);
        this.updateCamera(dt);
        shaftAudio.updateChopperLoop(0.95);
        if (t >= 11.8) {
          this.cutsceneBlackout = this.smootherstep((t - 11.8) / 0.85);
        }
      }
      this.updateHotelLightPool(elapsed, ch.group.position.x, ch.group.position.z);
    }

    // Stage 6 (12.7s): Transition to Rear Helipad behind THE HOTEL (seated cockpit landing -> door exit -> rear entrance)
    if (t >= 12.7 && this.cutsceneStage < 8) {
      this.cutsceneStage = 8;
      this.cutsceneBlackout = 1;
      shaftAudio.stopRainLoop();
      this.buildHotelRearArrival();

      const chopper = createRescueHelicopterRig();
      chopper.group.rotation.order = 'YXZ';
      chopper.group.position.set(-14, 19, -22);
      chopper.group.rotation.set(-0.12, -2.25, 0.12);
      this.collectGroupDisposables(chopper.group);
      this.levelGroup.add(chopper.group);
      this.rescueChopperRig = chopper;

      chopper.group.updateMatrixWorld(true);
      _heliEye.set(0.46, 1.91, -0.44);
      chopper.group.localToWorld(_heliEye);
      _heliLook.set(0.46, 1.88, -10.0);
      chopper.group.localToWorld(_heliLook);
      this.playerPos.set(_heliEye.x, 0, _heliEye.z);
      this.cutsceneCollapseEyeY = _heliEye.y;
      const dx = _heliLook.x - _heliEye.x;
      const dy = _heliLook.y - _heliEye.y;
      const dz = _heliLook.z - _heliEye.z;
      this.lookYaw = Math.atan2(dx, dz);
      this.lookPitch = Math.atan2(dy, Math.hypot(dx, dz));
      this.cutsceneCollapseRoll = -0.12 * 0.5;

      this.player.bodyPivot.visible = false;
      this.player.flashlight.intensity = 0;
      this.cutsceneFovOffset = 6;
      if (!this.isSoftwareGl) {
        this.renderer.compile(this.scene, this.camera);
      }
      this.emitHud();
    }

    if (t >= 12.7) {
      const ch = this.rescueChopperRig;
      if (ch) {
        ch.mainRotor.rotation.y += dt * (t < 15.3 ? 28 : THREE.MathUtils.lerp(28, 7, Math.min(1, (t - 15.3) / 4.2)));
        ch.tailRotor.rotation.x += dt * (t < 15.3 ? 36 : THREE.MathUtils.lerp(36, 9, Math.min(1, (t - 15.3) / 4.2)));
        ch.beaconLight.intensity = 7.5 + Math.sin(elapsed * 12) * 2.5;
        ch.cockpitLight.intensity = 2.4;
      }

      if (t < 15.3 && ch) {
        // Seated 1st-person cockpit final approach & landing onto 'H' helipad behind THE HOTEL
        this.cutsceneBlackout = t < 13.4 ? 1 - this.smootherstep((t - 12.7) / 0.7) : 0;
        this.cutsceneHandMode = 'none';

        const landP = this.smootherstep((t - 12.7) / 2.55);
        const hx = THREE.MathUtils.lerp(-14, 0, landP);
        const hy = THREE.MathUtils.lerp(19, 0.08, landP);
        const hz = THREE.MathUtils.lerp(-22, -5.5, landP);
        const pitch = THREE.MathUtils.lerp(-0.12, 0.02, landP);
        const yaw = THREE.MathUtils.lerp(-2.25, forestYaw, landP);
        const roll = 0.12 * (1 - landP);
        ch.group.position.set(hx, hy, hz);
        ch.group.rotation.set(pitch, yaw, roll);
        ch.doorPivot.rotation.y = 0;
        ch.group.updateMatrixWorld(true);

        _heliEye.set(0.46, 1.91, -0.44);
        ch.group.localToWorld(_heliEye);
        _heliLook.set(0.46, 1.88, -10.0);
        ch.group.localToWorld(_heliLook);

        this.playerPos.set(_heliEye.x, 0, _heliEye.z);
        this.cutsceneCollapseEyeY = _heliEye.y;
        this.cutsceneFovOffset = THREE.MathUtils.lerp(6, 1.5, landP);
        this.cutsceneCollapseRoll = -roll * 0.5;
        const dx = _heliLook.x - _heliEye.x;
        const dy = _heliLook.y - _heliEye.y;
        const dz = _heliLook.z - _heliEye.z;
        this.lookYaw = this.lerpAngle(this.lookYaw, Math.atan2(dx, dz), 1 - Math.exp(-12 * dt));
        this.lookPitch = THREE.MathUtils.damp(this.lookPitch, Math.atan2(dy, Math.hypot(dx, dz)), 12, dt);
        this.updateCamera(dt);
        shaftAudio.updateChopperLoop(THREE.MathUtils.lerp(0.92, 0.35, landP));
      } else if (t < 16.6 && ch) {
        // Open chopper door, stand up from seat & step out onto rear courtyard
        if (this.cutsceneStage < 9) {
          this.cutsceneStage = 9;
          this.shakeIntensity = 0.12;
          shaftAudio.playDoorToggle(true);
        }
        this.cutsceneBlackout = 0;
        const rearSettle = t < 15.75 ? Math.sin(((t - 15.3) / 0.45) * Math.PI) * -0.04 : 0;
        ch.group.position.set(0, 0.08 + rearSettle, -5.5);
        ch.group.rotation.set(0, forestYaw, 0);
        ch.group.updateMatrixWorld(true);

        const openP = this.smootherstep((t - 15.32) / 0.5);
        ch.doorPivot.rotation.y = openP * (Math.PI * 0.54);
        const exitP = this.smootherstep((t - 15.48) / 1.05);

        _heliEye.set(
          THREE.MathUtils.lerp(0.46, 2.35, exitP),
          THREE.MathUtils.lerp(1.91, 1.56, exitP),
          THREE.MathUtils.lerp(-0.44, -0.05, exitP),
        );
        ch.group.localToWorld(_heliEye);
        _heliLook.set(0, 1.65, 6.86);

        this.playerPos.set(_heliEye.x, 0, _heliEye.z);
        this.cutsceneCollapseEyeY = _heliEye.y;
        this.cutsceneCollapseRoll = THREE.MathUtils.damp(this.cutsceneCollapseRoll, 0, 8, dt);
        this.cutsceneFovOffset = THREE.MathUtils.lerp(1.5, 0, exitP);
        this.cutsceneHandMode = exitP > 0.35 ? 'walk' : 'none';
        this.cutsceneWalkSpeed = 3.8;

        const dx = _heliLook.x - this.playerPos.x;
        const dy = _heliLook.y - this.cutsceneCollapseEyeY;
        const dz = _heliLook.z - this.playerPos.z;
        this.lookYaw = this.lerpAngle(this.lookYaw, Math.atan2(dx, dz), 1 - Math.exp(-7.5 * dt));
        this.lookPitch = THREE.MathUtils.damp(this.lookPitch, Math.atan2(dy, Math.hypot(dx, dz)), 7.5, dt);
        this.updateCamera(dt);
        shaftAudio.updateChopperLoop(THREE.MathUtils.lerp(0.35, 0.22, exitP));
      } else if (t < 18.25) {
        // Walk across illuminated rear courtyard to THE HOTEL Rear Entrance door
        if (this.cutsceneStage < 10 && ch) {
          this.cutsceneStage = 10;
          _heliDoorPos.set(2.35, 0, -0.05);
          ch.group.localToWorld(_heliDoorPos);
          this.heliFootstepTimer = 0.1;
        }
        const walkP = this.smootherstep((t - 16.6) / 1.6);
        this.cutsceneCollapseRoll = THREE.MathUtils.damp(this.cutsceneCollapseRoll, 0, 10, dt);
        this.cutsceneFovOffset = THREE.MathUtils.damp(this.cutsceneFovOffset, 0, 6, dt);
        this.playerPos.set(
          THREE.MathUtils.lerp(_heliDoorPos.x, 0, walkP),
          0,
          THREE.MathUtils.lerp(_heliDoorPos.z, 5.25, walkP),
        );
        this.cutsceneCollapseEyeY = 1.56;
        this.cutsceneHandMode = 'walk';
        this.cutsceneWalkSpeed = 4.8;
        this.heliFootstepTimer -= dt;
        if (this.heliFootstepTimer <= 0) {
          this.heliFootstepTimer = 0.34;
          shaftAudio.playFootstep(true);
        }
        const dx = 0.65 - this.playerPos.x;
        const dy = 1.25 - this.cutsceneCollapseEyeY;
        const dz = 6.86 - this.playerPos.z;
        this.lookYaw = this.lerpAngle(this.lookYaw, Math.atan2(dx, dz), 1 - Math.exp(-9 * dt));
        this.lookPitch = THREE.MathUtils.damp(this.lookPitch, Math.atan2(dy, Math.hypot(dx, dz)), 9, dt);
        this.updateCamera(dt);
        shaftAudio.updateChopperLoop(0.18);
      } else if (t < 19.2) {
        // Reach out & push open Hotel Rear Door -> golden hotel interior light spills out
        if (this.cutsceneStage < 11) {
          this.cutsceneStage = 11;
          shaftAudio.playDoorToggle(true);
        }
        this.playerPos.set(0, 0, THREE.MathUtils.lerp(5.25, 5.55, this.smootherstep((t - 18.25) / 0.9)));
        this.cutsceneCollapseEyeY = 1.56;
        this.cutsceneHandMode = 'reach_hatch';
        this.cutsceneHandProgress = Math.max(0, Math.min(1, (t - 18.25) / 0.92));

        if (this.hotelRearDoorPivot) {
          const openDoor = this.smootherstep((t - 18.42) / 0.72);
          this.hotelRearDoorPivot.rotation.y = -openDoor * (Math.PI * 0.54);
        }
        const dx = 0;
        const dy = 1.55 - this.cutsceneCollapseEyeY;
        const dz = 10.5 - this.playerPos.z;
        this.lookYaw = this.lerpAngle(this.lookYaw, Math.atan2(dx, dz), 1 - Math.exp(-8 * dt));
        this.lookPitch = THREE.MathUtils.damp(this.lookPitch, Math.atan2(dy, Math.hypot(dx, dz)), 8, dt);
        this.updateCamera(dt);
        shaftAudio.updateChopperLoop(0.12);
      } else {
        // Step through open doorway right inside the rear of THE HOTEL
        if (this.cutsceneStage < 12) {
          this.cutsceneStage = 12;
          shaftAudio.playFootstep(false);
        }
        if (this.hotelRearDoorPivot) {
          this.hotelRearDoorPivot.rotation.y = -Math.PI * 0.54;
        }
        const enterP = this.smootherstep((t - 19.2) / 0.9);
        this.playerPos.set(0, 0, THREE.MathUtils.lerp(5.55, 8.2, enterP));
        this.cutsceneCollapseEyeY = 1.56;
        this.cutsceneHandMode = 'walk';
        this.cutsceneWalkSpeed = 4.2;
        this.lookYaw = this.lerpAngle(this.lookYaw, 0, 1 - Math.exp(-8 * dt));
        this.lookPitch = THREE.MathUtils.damp(this.lookPitch, 0.02, 8, dt);
        this.updateCamera(dt);
        if (t >= 19.45) {
          this.cutsceneBlackout = this.smootherstep((t - 19.45) / 0.65);
        }
      }

      this.updateHotelLightPool(elapsed, this.playerPos.x, this.playerPos.z);
    }

    this.updateParticles(dt);
    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.08) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }

    if (t >= 20.15) {
      shaftAudio.stopChopperLoop();
      shaftAudio.stopRainLoop();
      this.triggerChapterEnding(
        3,
        15,
        'CHAPTER 3 클리어 · 배지 [구조 신호] 획득! 정전된 호텔 뒤편(CHAPTER 4 · THE BLACK OUT)으로 돌아왔습니다 (+15 클래스코인)',
      );
    }
  }

  private updateBlackout4Cutscene(dt: number, elapsed: number, t: number): void {
    const bp = this.currentLayout?.banquetPos ?? { x: 0, z: 29.8 };

    // Stage 0 (0.0s .. 3.1s): Glance left & right around the newly lit Grand Hall
    if (t < 3.1) {
      if (t >= 1.3 && this.cutsceneStage < 1) {
        this.cutsceneStage = 1;
        shaftAudio.playHeartbeat();
      }
      const p = t / 3.1;
      const env = Math.sin(p * Math.PI);
      const lookSweep = Math.sin(p * Math.PI * 2) * 0.85 * env;
      this.playerPos.set(0, 0, 19.6);
      this.lookYaw = this.lerpAngle(this.lookYaw, Math.PI - lookSweep, 1 - Math.exp(-6.5 * dt));
      this.lookPitch = THREE.MathUtils.damp(this.lookPitch, -0.02 + Math.sin(elapsed * 1.4) * 0.012, 6.5, dt);
      this.cutsceneCollapseEyeY = 1.56;
      this.cutsceneHandMode = 'none';
      this.updateCamera(dt);
    } else if (t < 6.0) {
      // Stage 1 (3.1s .. 6.0s): Turn toward the elevator, walk across carpet & knock firmly on the brass gate
      this.beginCutsceneStage('blk_approach');
      const turnEase = this.smootherstep((t - 3.1) / 1.15);
      const targetYaw = this.lerpAngle(this.cutsceneCapYaw, 0, turnEase);
      this.lookYaw = this.lerpAngle(this.lookYaw, targetYaw, 1 - Math.exp(-8.5 * dt));
      this.lookPitch = THREE.MathUtils.damp(this.lookPitch, THREE.MathUtils.lerp(this.cutsceneCapPitch, 0.02, turnEase), 8.5, dt);

      const walkP = Math.max(0, Math.min(1, (t - 3.4) / 1.7));
      const walkEase = this.smootherstep(walkP);
      const curZ = THREE.MathUtils.lerp(19.6, bp.z - 2.9, walkEase);
      this.playerPos.set(0, 0, curZ);
      this.cutsceneCollapseEyeY = 1.56;

      if (t < 5.15) {
        this.cutsceneHandMode = walkP > 0.05 ? 'walk' : 'none';
        this.cutsceneWalkSpeed = 4.2;
        const stepIdx = Math.floor(Math.max(0, t - 3.4) / 0.42);
        if (walkP > 0.05 && stepIdx > this.cutsceneStepCount) {
          this.cutsceneStepCount = stepIdx;
          shaftAudio.playFootstep(false);
        }
      } else {
        this.cutsceneHandMode = 'reach_hatch';
        this.cutsceneHandProgress = Math.min(1, (t - 5.15) / 0.78);
        if (t >= 5.38 && this.cutsceneStage < 2) {
          this.cutsceneStage = 2;
          shaftAudio.playElevatorKnock();
          this.shakeIntensity = 0.06;
          this.spawnBurst(bp.x, 1.45, bp.z - 2.15, 0xfbbf24, 10);
        }
      }
      this.updateCamera(dt);
    } else if (t < 8.55) {
      // Stage 2 (6.0s .. 8.55s): Elevator arrives, gate glides open, protagonist steps inside cab
      if (this.cutsceneStage < 3) {
        this.cutsceneStage = 3;
        this.cutsceneStepCount = 0;
        shaftAudio.playElevatorArrive();
        shaftAudio.playDoorToggle(true);
        this.spawnBurst(bp.x, 2.0, bp.z - 2.1, 0xfbbf24, 18);
      }
      this.lookYaw = this.lerpAngle(this.lookYaw, 0, 1 - Math.exp(-7 * dt));
      this.lookPitch = THREE.MathUtils.damp(this.lookPitch, 0.02, 6.0, dt);

      const walkInP = Math.max(0, Math.min(1, (t - 6.45) / 2.0));
      const walkEase = this.smootherstep(walkInP);
      const curZ = THREE.MathUtils.lerp(bp.z - 2.9, bp.z - 0.12, walkEase);
      this.playerPos.set(0, 0, curZ);
      this.cutsceneCollapseEyeY = 1.56;
      this.cutsceneHandMode = walkInP > 0.04 && walkInP < 0.94 ? 'walk' : 'none';
      this.cutsceneWalkSpeed = 3.8;
      const inStepIdx = Math.floor(Math.max(0, t - 6.45) / 0.44);
      if (walkInP > 0.04 && walkInP < 0.94 && inStepIdx > this.cutsceneStepCount) {
        this.cutsceneStepCount = inStepIdx;
        shaftAudio.playFootstep(false);
      }
      this.updateCamera(dt);
    } else if (t < 10.35) {
      // Stage 3 (8.55s .. 10.35s): Turn toward brass elevator lever console & pull it down with 1st-person hand
      this.beginCutsceneStage('blk_lever');
      const stepX = this.smootherstep((t - 8.55) / 0.55);
      this.playerPos.set(THREE.MathUtils.lerp(this.cutsceneCapX, -0.22, stepX), 0, bp.z - 0.12);
      const leverWorldX = bp.x - 1.48;
      const leverWorldZ = bp.z + 1.52;
      const leverYaw = Math.atan2(leverWorldX - this.playerPos.x, leverWorldZ - this.playerPos.z);
      const turnLever = this.smootherstep((t - 8.55) / 0.72);
      this.lookYaw = this.lerpAngle(this.cutsceneCapYaw, leverYaw, turnLever);
      this.lookPitch = THREE.MathUtils.lerp(this.cutsceneCapPitch, -0.14, turnLever);
      this.cutsceneCollapseEyeY = THREE.MathUtils.damp(this.cutsceneCollapseEyeY, 1.56, 8, dt);

      if (t >= 8.95) {
        this.cutsceneHandMode = 'pull_lever';
        this.cutsceneHandProgress = Math.min(1, (t - 8.95) / 1.15);
        if (t >= 9.45 && this.cutsceneStage < 4) {
          this.cutsceneStage = 4;
          shaftAudio.playUnlock();
          shaftAudio.playGearInstall();
          this.shakeIntensity = 0.06;
          this.spawnBurst(leverWorldX, 1.45, leverWorldZ, 0x34d399, 14);
        }
        if (this.blackoutElevatorRig) {
          const pullAnim = this.smootherstep((t - 9.35) / 0.6);
          this.blackoutElevatorRig.leverPivot.rotation.x = THREE.MathUtils.lerp(-0.45, 0.52, pullAnim);
          if (t >= 9.45) {
            this.blackoutElevatorRig.leverBulbMat.color.setHex(0x34d399);
            this.blackoutElevatorRig.leverBulbMat.emissive.setHex(0x10b981);
          }
        }
      } else {
        this.cutsceneHandMode = 'none';
      }
      this.updateCamera(dt);
    } else {
      // Stage 4 (10.35s+): Turn to face closing wrought-iron gate as elevator ascends out of Blackout 4
      this.beginCutsceneStage('blk_turn_gate');
      this.cutsceneHandMode = 'none';
      if (this.cutsceneStage < 5) {
        this.cutsceneStage = 5;
        shaftAudio.playDoorToggle(false);
        shaftAudio.playDescentStart();
      }
      this.playerPos.set(THREE.MathUtils.damp(this.playerPos.x, 0, 5, dt), 0, bp.z - 0.12);
      const turnBackEase = this.smootherstep((t - 10.35) / 1.05);
      this.lookYaw = this.lerpAngle(this.cutsceneCapYaw, -Math.PI, turnBackEase);
      this.lookPitch = THREE.MathUtils.damp(this.lookPitch, -0.02, 5, dt);
      this.cutsceneCollapseEyeY = THREE.MathUtils.damp(this.cutsceneCollapseEyeY, 1.56, 8, dt);
      if (t >= 11.15) {
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.042);
      }
      this.updateCamera(dt);
      this.cutsceneBlackout = this.smootherstep((t - 11.2) / 1.8);
    }

    if (this.blackoutElevatorRig) {
      const gateTarget = t >= 6.0 && t < 10.35 ? 3.08 : 1.15;
      this.blackoutElevatorRig.gateMesh.position.y = THREE.MathUtils.damp(
        this.blackoutElevatorRig.gateMesh.position.y,
        gateTarget,
        5.8,
        dt,
      );
      const cabGlow = 4.8 + Math.sin(elapsed * 4.5) * 0.55;
      this.blackoutElevatorRig.beaconLight.intensity = cabGlow;
      if (this.entityGlowLight) {
        this.entityGlowLight.position.set(bp.x, 2.7, bp.z - 0.5);
        this.entityGlowLight.color.setHex(0xffbe66);
        this.entityGlowLight.distance = 12;
        this.entityGlowLight.intensity = cabGlow;
      }
    }

    this.updateHotelLightPool(elapsed, this.playerPos.x, this.playerPos.z);
    this.updateParticles(dt);
    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.08) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }

    if (t >= 13.2) {
      this.triggerChapterEnding(
        4,
        25,
        'CHAPTER 4 클리어 · 배지 [전력 복구] 획득! 문이 닫힌 엘리베이터가 CHAPTER 5로 이어집니다 (+25 클래스코인)',
      );
    }
  }

  private updateAscent1Cutscene(dt: number, elapsed: number, t: number): void {
    // Stage 0 (0.0s .. 2.7s): Rapid upward elevator ride decelerating cleanly into 1F Lobby
    if (t < 2.7) {
      for (let i = 0; i < this.hotelLightPool.length; i++) {
        this.hotelLightPool[i].intensity = 0;
      }
      const brake = t > 1.7 ? Math.max(0.08, 1 - this.smootherstep((t - 1.7) / 0.85)) : 1;
      this.shaftScroll = (this.shaftScroll - dt * 19 * brake + 4.2) % 4.2;
      this.shaftRings.forEach((rg, i) => {
        rg.position.y = -12 + i * 4.2 + this.shaftScroll;
      });
      this.elevator.beaconLight.intensity = 3.2 + Math.sin(elapsed * 14) * 1.1;
      this.shakeIntensity = 0.065 * brake;
      this.lookYaw = Math.sin(t * 1.2) * 0.14;
      this.lookPitch = 0.03;
      this.cutsceneHandMode = t < 1.9 ? 'pull_lever' : 'none';
      this.cutsceneHandProgress = 0.45;
      this.updateCamera(dt);
      if (t >= 2.15) {
        this.cutsceneBlackout = this.smootherstep((t - 2.15) / 0.5);
      }
    }

    // Stage 1 (2.7s): Arrive at 1F Hotel Reception Hall with snowy blizzard raging outside panoramic windows
    if (t >= 2.7 && this.cutsceneStage < 1) {
      this.cutsceneStage = 1;
      this.cutsceneBlackout = 1;
      this.cutsceneCollapseRoll = 0;
      this.cutsceneFovOffset = 0;
      this.cutsceneStepCount = 0;
      this.cutsceneHandMode = 'none';
      this.buildFirstFloorServiceLobby();
      this.cutsceneSubtitle = null;

      this.elevator.group.visible = true;
      this.elevator.group.position.set(0, 0, -5.2);
      this.elevator.gateMesh.position.y = 1.15;
      this.elevator.beaconLight.color.setHex(0xffbe66);
      this.elevator.cables.forEach((c) => {
        c.visible = false;
      });
      this.shaftGroup.visible = false;
      this.levelGroup.visible = true;

      this.playerPos.set(0, 0, -5.0);
      this.lookYaw = 0;
      this.lookPitch = 0.02;
      shaftAudio.playElevatorArrive();
      shaftAudio.playDoorToggle(true);
      shaftAudio.startBlizzardLoop();
      this.emitHud();
    }

    if (t >= 2.7) {
      if (t < 3.45) {
        this.cutsceneBlackout = 1 - this.smootherstep((t - 2.7) / 0.72);
      } else if (t < 10.6) {
        this.cutsceneBlackout = 0;
      } else {
        this.cutsceneBlackout = this.smootherstep((t - 10.6) / 1.5);
      }

      // Slide ornate elevator gate open cleanly
      this.elevator.gateMesh.position.y = THREE.MathUtils.damp(
        this.elevator.gateMesh.position.y,
        3.08,
        6.5,
        dt,
      );
      this.elevator.beaconLight.intensity = 4.8 + Math.sin(elapsed * 4.2) * 0.5;

      if (t < 6.35) {
        // Walk off elevator down the golden carpet runner into 1F Reception Hall
        const walkP = Math.max(0, Math.min(1, (t - 3.25) / 2.95));
        const walkEase = this.smootherstep(walkP);
        this.playerPos.set(0, 0, THREE.MathUtils.lerp(-5.0, 1.35, walkEase));
        this.cutsceneCollapseEyeY = 1.56;
        this.cutsceneHandMode = walkP > 0.03 && walkP < 0.96 ? 'walk' : 'none';
        this.cutsceneWalkSpeed = 4.1;
        const stepIdx = Math.floor(Math.max(0, t - 3.25) / 0.43);
        if (walkP > 0.03 && walkP < 0.96 && stepIdx > this.cutsceneStepCount) {
          this.cutsceneStepCount = stepIdx;
          shaftAudio.playFootstep(false);
        }
        this.lookYaw = this.lerpAngle(this.lookYaw, Math.sin(walkP * Math.PI * 1.35) * 0.36, 1 - Math.exp(-7 * dt));
        this.lookPitch = THREE.MathUtils.damp(this.lookPitch, 0.02, 7, dt);
      } else if (t < 7.9) {
        // Step beside the Golden Room-Service Trolley & tap service bell / grip push handle
        this.beginCutsceneStage('asc_trolley');
        const approachP = Math.max(0, Math.min(1, (t - 6.35) / 0.78));
        const easeA = this.smootherstep(approachP);
        this.playerPos.set(
          THREE.MathUtils.lerp(this.cutsceneCapX, 0.95, easeA),
          0,
          THREE.MathUtils.lerp(this.cutsceneCapZ, 1.65, easeA),
        );
        const dx = 1.9 - this.playerPos.x;
        const dz = 1.6 - this.playerPos.z;
        const trolleyYaw = Math.atan2(dx, dz);
        this.lookYaw = this.lerpAngle(this.lookYaw, trolleyYaw, 1 - Math.exp(-6.5 * dt));
        this.lookPitch = THREE.MathUtils.damp(this.lookPitch, -0.18, 6.5, dt);
        this.cutsceneCollapseEyeY = 1.56;

        if (t >= 6.85) {
          this.cutsceneHandMode = 'pull_lever';
          this.cutsceneHandProgress = Math.min(1, (t - 6.85) / 0.9);
          if (t >= 7.15 && this.cutsceneStage < 2) {
            this.cutsceneStage = 2;
            shaftAudio.playDeposit(true);
            this.spawnBurst(1.9, 1.15, 1.6, 0xfacc15, 18);
          }
        } else {
          this.cutsceneHandMode = 'walk';
          this.cutsceneWalkSpeed = 3.5;
        }
      } else if (t < 10.65) {
        // Walk up to the South Panoramic Window & gaze out into the howling blizzard & snow-laden pines
        this.beginCutsceneStage('asc_window');
        if (this.cutsceneStage < 3) {
          this.cutsceneStage = 3;
          this.cutsceneStepCount = 0;
        }
        const winWalkP = Math.max(0, Math.min(1, (t - 7.9) / 2.45));
        const easeW = this.smootherstep(winWalkP);
        this.playerPos.set(
          THREE.MathUtils.lerp(this.cutsceneCapX, 0.1, easeW),
          0,
          THREE.MathUtils.lerp(this.cutsceneCapZ, 8.2, easeW),
        );
        this.cutsceneHandMode = winWalkP > 0.03 && winWalkP < 0.94 ? 'walk' : 'none';
        this.cutsceneWalkSpeed = 4.0;
        const stepIdx = Math.floor(Math.max(0, t - 7.9) / 0.42);
        if (winWalkP > 0.03 && winWalkP < 0.94 && stepIdx > this.cutsceneStepCount) {
          this.cutsceneStepCount = stepIdx;
          shaftAudio.playFootstep(false);
        }
        this.cutsceneCollapseEyeY = 1.56;
        this.lookYaw = this.lerpAngle(this.lookYaw, 0.08 * Math.sin((t - 8.5) * 0.9), 1 - Math.exp(-4.5 * dt));
        this.lookPitch = THREE.MathUtils.damp(this.lookPitch, 0.04, 4.5, dt);
      } else {
        this.cutsceneHandMode = 'none';
        this.cutsceneCollapseEyeY = 1.56;
        this.lookYaw = this.lerpAngle(this.lookYaw, -0.18, 1 - Math.exp(-3.2 * dt));
        this.lookPitch = THREE.MathUtils.damp(this.lookPitch, 0.04, 3.2, dt);
      }

      this.updateSnow(dt, elapsed);
      this.updateHotelLightPool(elapsed, this.playerPos.x, this.playerPos.z);
      this.updateCamera(dt);
    }

    this.updateParticles(dt);
    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.08) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }

    if (t >= 12.2) {
      shaftAudio.stopBlizzardLoop();
      this.keyLight.color.setHex(0xc49c74);
      this.keyLight.intensity = 0.12;
      this.triggerChapterEnding(
        5,
        35,
        'CHAPTER 5 클리어 · 배지 [정상 복귀] 획득! 옥상(CHAPTER 6 · THE ROOFTOP)으로 향합니다 (+35 클래스코인)',
      );
    }
  }

  private updateRooftop6Cutscene(dt: number, elapsed: number, t: number): void {
    const cc = this.cableCarRig;

    if (t < 2.25) {
      // Stage 0: Walk across snow dock & step into the warm-lit Mountain Cable Car cabin
      const walkEase = this.smootherstep(t / 2.15);
      const curZ = THREE.MathUtils.lerp(-25.2, -28.95, walkEase);
      const stepInY = curZ < -27.2 ? this.smootherstep((-27.2 - curZ) / 0.8) * 0.4 : 0;
      this.playerPos.set(0, stepInY, curZ);
      this.lookYaw = Math.PI;
      this.lookPitch = THREE.MathUtils.lerp(0.02, -0.02, walkEase);
      this.cutsceneCollapseEyeY = 1.56 + stepInY;
      this.cutsceneHandMode = walkEase > 0.04 && walkEase < 0.94 ? 'walk' : 'none';
      this.cutsceneWalkSpeed = 4.2;
      const stepIdx = Math.floor(t / 0.42);
      if (walkEase > 0.04 && walkEase < 0.94 && stepIdx > this.cutsceneStepCount) {
        this.cutsceneStepCount = stepIdx;
        shaftAudio.playFootstep(true);
      }
      if (cc) {
        cc.doorMesh.position.y = THREE.MathUtils.damp(cc.doorMesh.position.y, -0.75, 6, dt);
      }
      this.updateCamera(dt);
    } else if (t < 3.65) {
      // Stage 1: Step inside toward departure lever, reach hand & pull lever -> close boarding door
      const reachLeverP = this.smootherstep((t - 2.25) / 0.65);
      this.playerPos.set(THREE.MathUtils.lerp(0, 0.34, reachLeverP), 0.4, THREE.MathUtils.lerp(-28.95, -29.82, reachLeverP));
      this.cutsceneCollapseEyeY = THREE.MathUtils.damp(this.cutsceneCollapseEyeY, 1.96, 12, dt);
      this.lookYaw = this.lerpAngle(this.lookYaw, Math.PI - 0.55, 1 - Math.exp(-7 * dt));
      this.lookPitch = THREE.MathUtils.damp(this.lookPitch, -0.24, 7, dt);

      if (t >= 2.45) {
        this.cutsceneHandMode = 'pull_lever';
        this.cutsceneHandProgress = Math.min(1, (t - 2.45) / 1.05);
      } else {
        this.cutsceneHandMode = 'none';
      }

      if (t >= 2.95 && this.cutsceneStage < 1) {
        this.cutsceneStage = 1;
        shaftAudio.playUnlock();
        shaftAudio.playDoorToggle(false);
        shaftAudio.playCableCarDepart();
        this.shakeIntensity = 0.08;
        this.spawnBurst(0.84, 1.55, -30.16, 0x4ade80, 14);
      }
      if (cc) {
        const leverPull = t >= 2.8 ? this.smootherstep((t - 2.8) / 0.55) : 0;
        cc.leverPivot.rotation.x = THREE.MathUtils.lerp(-0.42, 0.52, leverPull);
        const targetDoor = t >= 2.95 ? -2.85 : -0.75;
        cc.doorMesh.position.y = THREE.MathUtils.damp(cc.doorMesh.position.y, targetDoor, 8, dt);
        cc.cabinPivot.rotation.x = t >= 2.95 ? Math.sin((t - 2.95) * 6) * 0.025 : 0;
      }
      this.updateCamera(dt);
    } else if (t < 4.75) {
      // Stage 2: Move onto cushioned gondola bench & sit down facing panoramic windows / retreating roof
      this.beginCutsceneStage('roof_sit');
      this.cutsceneHandMode = 'none';
      const sitP = this.smootherstep((t - 3.65) / 0.95);
      this.playerPos.set(
        THREE.MathUtils.lerp(this.cutsceneCapX, 0, sitP),
        0.4,
        THREE.MathUtils.lerp(this.cutsceneCapZ, -29.95, sitP),
      );
      // Standing eye on cabin deck -> Seated eye on bench
      this.cutsceneCollapseEyeY = THREE.MathUtils.lerp(this.cutsceneCapY, 1.63, sitP);
      this.lookYaw = this.lerpAngle(this.cutsceneCapYaw, Math.PI * 0.58, sitP);
      this.lookPitch = THREE.MathUtils.lerp(this.cutsceneCapPitch, -0.02, sitP);
      if (cc) {
        cc.doorMesh.position.y = THREE.MathUtils.damp(cc.doorMesh.position.y, -2.85, 8, dt);
        cc.cabinPivot.rotation.z = Math.sin(elapsed * 1.45) * 0.022;
      }
      this.updateCamera(dt);
    } else {
      // Stage 3: Seated ride soaring over snowy abyss along steel cables, panning across peaks & hotel roof
      this.beginCutsceneStage('roof_ride');
      if (this.cutsceneStage < 2) {
        this.cutsceneStage = 2;
        this.shakeIntensity = 0.07;
      }
      this.cutsceneHandMode = 'none';
      const rideP = this.smootherstep((t - 4.75) / 7.75);
      const swayBlend = this.smootherstep(Math.min(1, (t - 4.75) / 0.65));
      const cz = THREE.MathUtils.lerp(-29.0, -80.0, rideP);
      const cy = Math.tan(0.06) * Math.abs(cz + 29.0);
      if (cc) {
        cc.group.position.set(0, cy, cz);
        cc.cabinPivot.rotation.z = Math.sin(elapsed * 1.45) * 0.032;
        cc.cabinPivot.rotation.x = 0.035 + Math.cos(elapsed * 1.1) * 0.015;
        cc.doorMesh.position.y = -2.85;
        cc.group.updateMatrixWorld(true);
        _heliEye.set(0, -2.77, -0.95);
        cc.cabinPivot.localToWorld(_heliEye);
        this.playerPos.set(
          THREE.MathUtils.lerp(this.cutsceneCapX, _heliEye.x, swayBlend),
          _heliEye.y - 1.23,
          THREE.MathUtils.lerp(this.cutsceneCapZ, _heliEye.z, swayBlend),
        );
        this.cutsceneCollapseEyeY = THREE.MathUtils.lerp(this.cutsceneCapY, _heliEye.y, swayBlend);
        this.cutsceneCollapseRoll = THREE.MathUtils.lerp(this.cutsceneCapRoll, -cc.cabinPivot.rotation.z * 0.45, swayBlend);
      } else {
        this.playerPos.set(0, cy + 0.4, cz - 0.95);
        this.cutsceneCollapseEyeY = cy + 1.63;
      }
      // Sweep naturally from frozen chasm side-view -> open snowy hotel rooftop receding through door window
      const viewSweep = this.smootherstep((t - 4.75) / 5.4);
      this.lookYaw = this.lerpAngle(this.cutsceneCapYaw, 0.16, viewSweep);
      this.lookPitch = THREE.MathUtils.lerp(this.cutsceneCapPitch, -0.1, rideP);
      this.updateCamera(dt);

      if (t >= 11.0) {
        this.cutsceneBlackout = this.smootherstep((t - 11.0) / 1.55);
      }
    }

    this.updateSnow(dt, elapsed);
    this.updateHotelLightPool(elapsed, this.playerPos.x, this.playerPos.z);
    this.updateParticles(dt);
    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.08) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }

    if (t >= 12.65) {
      shaftAudio.stopBlizzardLoop();
      this.triggerChapterEnding(
        6,
        30,
        'CHAPTER 6 클리어 · 배지 [폭설 돌파] 획득! 댐 배수 수로(CHAPTER 7 · THE SEWER)로 이동했습니다 (+30 클래스코인)',
      );
    }
  }

  private updateSewer7Cutscene(dt: number, elapsed: number, t: number): void {
    if (!this.cutsceneCrashBuilt && this.sewerHatchDoor) {
      // Slide vent lid smoothly aside after unlatch wrench
      const slideTarget = t >= 0.35 ? 2.85 : 0;
      this.sewerHatchDoor.position.x = THREE.MathUtils.damp(
        this.sewerHatchDoor.position.x,
        slideTarget,
        6.5,
        dt,
      );
    }

    if (t < 1.35) {
      // Stage 0: Wrench open the heavy rusted vent latch with 1st-person hands & steam blast
      if (t >= 0.35 && this.cutsceneStage < 0.5) {
        this.cutsceneStage = 0.5;
        shaftAudio.playDoorToggle(true);
      }
      const pullP = this.smootherstep(t / 1.3);
      this.cutsceneHandMode = 'reach_hatch';
      this.cutsceneHandProgress = pullP;
      this.playerPos.set(0, 0, -22.35);
      this.cutsceneCollapseEyeY = THREE.MathUtils.lerp(1.44, 1.56, pullP);
      this.cutsceneCollapseRoll = Math.sin(pullP * Math.PI) * -0.04;
      this.lookYaw = Math.PI + Math.sin(pullP * Math.PI) * 0.05;
      this.lookPitch = THREE.MathUtils.lerp(-0.42, -0.58, pullP);
      this.cutsceneFovOffset = THREE.MathUtils.damp(this.cutsceneFovOffset, -3, 6, dt);
      this.cutsceneVignette = 0.46;
      if (t >= 0.45 && t < 1.25 && Math.random() < dt * 11) {
        this.spawnBurst((Math.random() - 0.5) * 0.8, 0.15, -24.5, 0x86efac, 3);
      }
      this.updateCamera(dt);
    } else if (t < 3.05) {
      // Stage 1: Heavy boots step to the open rim; lean over & peer down the 34m vertical duct
      const walkP = Math.max(0, Math.min(1, (t - 1.35) / 1.05));
      const walkEase = this.smootherstep(walkP);
      this.playerPos.set(0, 0, THREE.MathUtils.lerp(-22.35, -23.76, walkEase));
      this.cutsceneHandMode = walkP < 0.88 ? 'walk' : 'none';
      this.cutsceneWalkSpeed = 3.4;

      const stepIdx = Math.floor(Math.max(0, t - 1.35) / 0.42);
      if (walkP < 0.88 && stepIdx > this.cutsceneStepCount) {
        this.cutsceneStepCount = stepIdx;
        shaftAudio.playFootstep(true);
      }

      const leanP = this.smootherstep((t - 1.5) / 1.45);
      this.cutsceneCollapseEyeY = 1.56 - leanP * 0.09;
      this.cutsceneCollapseRoll = Math.sin(elapsed * 2.4) * 0.015;
      this.lookYaw = Math.PI + Math.sin(elapsed * 1.5) * 0.06;
      this.lookPitch = THREE.MathUtils.lerp(-0.58, -1.16, leanP);
      this.cutsceneFovOffset = THREE.MathUtils.damp(this.cutsceneFovOffset, -6.5, 5, dt);
      this.cutsceneVignette = THREE.MathUtils.lerp(0.46, 0.56, leanP);

      if (t >= 2.05 && this.cutsceneStage < 1) {
        this.cutsceneStage = 1;
        shaftAudio.playHeartbeat();
      }
      this.updateCamera(dt);
    } else if (t < 4.75) {
      // Stage 2: Wet boot slips on rim; panicked hand-flailing freefall down 34m shaft
      if (this.cutsceneStage < 2) {
        this.cutsceneStage = 2;
        shaftAudio.playFreefallWind(1.74);
        this.shakeIntensity = 0.28;
        this.spawnBurst(0, 0.14, -24.1, 0xfbbf24, 16);
      }
      const fallP = (t - 3.05) / 1.7;
      this.cutsceneHandMode = fallP > 0.78 ? 'brace_impact' : 'fall_flail';
      this.cutsceneHandProgress = t - 3.05;

      this.playerPos.set(0, 0, THREE.MathUtils.lerp(-23.76, -24.5, Math.min(1, fallP * 2.4)));
      // Gravity plunge down the 34m vertical shaft
      this.cutsceneCollapseEyeY = 1.47 - fallP * fallP * 32.0;
      this.lookYaw = Math.PI + Math.sin(elapsed * 6.4) * 0.22;
      this.lookPitch = THREE.MathUtils.lerp(-1.16, -0.58, fallP) + Math.sin(elapsed * 12) * 0.06;
      this.cutsceneCollapseRoll = Math.sin(fallP * 9.5) * 0.34 * fallP;
      this.cutsceneFovOffset = THREE.MathUtils.lerp(-6.5, 22, fallP * fallP);
      this.cutsceneVignette = THREE.MathUtils.lerp(0.56, 0.86, fallP);
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.08 + fallP * 0.16);
      if (Math.random() < dt * 18) {
        this.spawnBurst((Math.random() - 0.5) * 1.6, this.cutsceneCollapseEyeY - 1.6, -24.5, 0xf97316, 3);
      }
      this.cutsceneBlackout = t >= 4.38 ? this.smootherstep((t - 4.38) / 0.36) : 0;
      this.updateCamera(dt);
    } else {
      // Stage 3 (4.75s): Swap 3D level to THE CORE chamber purely for the ending reveal (NO gameplay continuation!)
      if (!this.cutsceneCrashBuilt) {
        this.cutsceneCrashBuilt = true;
        this.cutsceneStage = 3;
        this.buildCoreWorld(0);
        this.playerPos.set(0, 0, 18.0);
        this.playerYaw = Math.PI;
        this.lookYaw = Math.PI;
        this.lookPitch = -0.62;
        this.cutsceneCollapseEyeY = 5.4;
        this.cutsceneCollapseRoll = 0.24;
        this.cutsceneFovOffset = 18;
      }

      if (t < 5.22) {
        // Final 5m drop out of the shattered ceiling vent onto THE CORE deck
        const dropP = (t - 4.75) / 0.47;
        this.cutsceneHandMode = 'brace_impact';
        this.cutsceneHandProgress = 0.8 + dropP * 0.2;
        this.cutsceneBlackout = Math.max(0, 1 - this.smootherstep((t - 4.75) / 0.24));
        this.cutsceneCollapseEyeY = THREE.MathUtils.lerp(5.4, 0.24, dropP * dropP);
        this.lookPitch = THREE.MathUtils.lerp(-0.62, -0.18, dropP);
        this.cutsceneCollapseRoll = THREE.MathUtils.lerp(0.24, -0.34, dropP);
        if (this.coreBrokenLidMesh) {
          this.coreBrokenLidMesh.position.set(1.15, THREE.MathUtils.lerp(3.8, 0.08, dropP), 17.0);
          this.coreBrokenLidMesh.rotation.set(0.06 + dropP * 0.5, 0.42, -0.08);
        }
      } else {
        // Impact & painful recovery inside the geothermal reactor chamber
        if (this.cutsceneStage < 4) {
          this.cutsceneStage = 4;
          shaftAudio.playVentCrash();
          this.shakeIntensity = 0.64;
          this.cutsceneImpactFlash = 0.92;
          this.cutsceneFovOffset = 14;
          this.spawnBurst(0, 0.45, 18.0, 0xf97316, 42);
          this.spawnBurst(1.15, 0.35, 17.0, 0xfef08a, 24);
        }

        if (this.coreBrokenLidMesh) {
          this.coreBrokenLidMesh.position.set(1.15, 0.08, 17.0);
          this.coreBrokenLidMesh.rotation.set(0.06, 0.42, -0.08);
        }

        const sinceCrash = t - 5.22;
        this.cutsceneImpactFlash = Math.max(0, 0.92 * Math.exp(-sinceCrash * 2.8));
        this.cutsceneFovOffset = THREE.MathUtils.damp(this.cutsceneFovOffset, 0, 3.8, dt);

        if (t < 5.95) {
          // Concussed dizzy eye-blink right after slamming onto the steel grate
          const blink = Math.max(0, Math.sin(((t - 5.22) / 0.73) * Math.PI * 1.5));
          this.cutsceneBlackout = 0.14 + blink * 0.56;
          this.cutsceneVignette = 0.85;
          this.cutsceneCollapseEyeY = 0.24 + Math.sin(elapsed * 4) * 0.02;
          this.cutsceneCollapseRoll = -0.34;
          this.lookPitch = -0.14;
          this.cutsceneHandMode = 'get_up';
          this.cutsceneHandProgress = 0;
        } else if (t < 8.1) {
          // Push body up off the hot deck with trembling hands, glance up at the shattered ceiling vent, then face reactor
          this.beginCutsceneStage('sew_getup');
          const upP = this.smootherstep((t - 5.95) / 2.05);
          this.cutsceneBlackout = 0;
          this.cutsceneVignette = THREE.MathUtils.lerp(0.85, 0.5, upP);
          this.cutsceneHandMode = 'get_up';
          this.cutsceneHandProgress = upP;
          this.cutsceneCollapseEyeY = THREE.MathUtils.lerp(this.cutsceneCapY, 1.56, upP);
          this.cutsceneCollapseRoll = THREE.MathUtils.lerp(this.cutsceneCapRoll, 0, upP);
          if (t < 7.05) {
            const lookUpP = this.smootherstep((t - 5.95) / 1.05);
            this.lookPitch = THREE.MathUtils.lerp(this.cutsceneCapPitch, 0.62, lookUpP);
            this.lookYaw = this.lerpAngle(this.lookYaw, Math.PI, 1 - Math.exp(-8 * dt));
          } else {
            const lookDownP = this.smootherstep((t - 7.05) / 1.0);
            this.lookPitch = THREE.MathUtils.lerp(0.62, 0.04, lookDownP);
            this.lookYaw = this.lerpAngle(this.lookYaw, Math.PI, 1 - Math.exp(-8 * dt));
          }
          if (t >= 6.4 && this.cutsceneStage < 5) {
            this.cutsceneStage = 5;
            shaftAudio.playHeartbeat();
          }
        } else {
          // Stage 5 (8.1s .. 10.8s): Shield face from blazing heat across the geothermal labyrinth -> fade to Lobby
          this.beginCutsceneStage('sew_shield');
          if (this.cutsceneStage < 6) {
            this.cutsceneStage = 6;
            shaftAudio.playChaseStart();
          }
          const revealP = (t - 8.1) / 2.7;
          this.cutsceneHandMode = 'shield_heat';
          this.cutsceneHandProgress = Math.min(1, revealP * 1.4);
          this.cutsceneCollapseEyeY = THREE.MathUtils.damp(this.cutsceneCollapseEyeY, 1.56 + Math.sin(elapsed * 2.2) * 0.012, 8, dt);
          this.cutsceneCollapseRoll = THREE.MathUtils.damp(this.cutsceneCollapseRoll, 0, 8, dt);
          this.lookYaw = this.lerpAngle(this.lookYaw, Math.PI + Math.sin(revealP * Math.PI * 1.2) * 0.34, 1 - Math.exp(-7 * dt));
          this.lookPitch = THREE.MathUtils.lerp(this.cutsceneCapPitch, -0.02, this.smootherstep(revealP));
          this.cutsceneVignette = THREE.MathUtils.lerp(0.5, 0.72, revealP);
          this.cutsceneBlackout = t >= 9.35 ? this.smootherstep((t - 9.35) / 1.32) : 0;
        }
      }
      for (let i = 0; i < this.coreRods.length; i++) {
        const rod = this.coreRods[i];
        if (!rod.collected) {
          rod.mesh.rotation.y += dt * 1.8;
        }
      }

      this.updateCamera(dt);
    }

    this.updateHotelLightPool(elapsed, this.playerPos.x, this.playerPos.z);
    this.updateParticles(dt);
    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.08) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }

    if (t >= 10.8) {
      this.triggerChapterEnding(
        7,
        35,
        'CHAPTER 7 클리어 · 배지 [심층 정화] 획득! 달 표면 기지(CHAPTER 8 · THE MOON)에 도착했습니다 (+35 클래스코인)',
      );
    }
  }

  private updateCore8Cutscene(dt: number, elapsed: number, t: number): void {
    const pod = this.coreEscapePodRig;

    // Spin Rocket launch-pad warning beacons continuously during escape!
    if (pod) {
      pod.rimGroup.rotation.y += dt * (t >= 5.75 ? 11.5 : 3.2);
    }

    if (t < 2.15) {
      // Stage 0: Sprint up Rocket boarding ramp onto cockpit deck
      const approachP = Math.max(0, Math.min(1, t / 1.5));
      const easeA = this.smootherstep(approachP);
      const boardP = t > 1.5 ? this.smootherstep((t - 1.5) / 0.65) : 0;
      const curZ = t <= 1.5
        ? THREE.MathUtils.lerp(-18.8, -20.65, easeA)
        : THREE.MathUtils.lerp(-20.65, -21.95, boardP);
      const floorY = t > 1.5 ? boardP * 0.24 : 0;
      this.playerPos.set(0, floorY, curZ);
      this.lookYaw = Math.PI;
      this.lookPitch = THREE.MathUtils.lerp(0.04, 0.02, easeA);
      this.cutsceneCollapseEyeY = 1.56 + floorY;

      if (t >= 1.2 && t < 1.9) {
        this.cutsceneHandMode = 'reach_hatch';
        this.cutsceneHandProgress = (t - 1.2) / 0.7;
        if (t >= 1.4 && this.cutsceneStage < 0.5) {
          this.cutsceneStage = 0.5;
          shaftAudio.playDoorToggle(true);
        }
      } else {
        this.cutsceneHandMode = 'walk';
        this.cutsceneWalkSpeed = 4.4;
      }
      const stepIdx = Math.floor(t / 0.4);
      if (t < 2.05 && stepIdx > this.cutsceneStepCount) {
        this.cutsceneStepCount = stepIdx;
        shaftAudio.playFootstep(true);
      }
      if (pod) {
        pod.doorMesh.position.y = THREE.MathUtils.damp(pod.doorMesh.position.y, 2.65, 6, dt);
      }
      this.updateCamera(dt);
    } else if (t < 3.9) {
      // Stage 1: Step inside Rocket cockpit, turn 180 deg toward Moon & sit in pilot seat
      this.beginCutsceneStage('core_sit');
      const turnP = this.smootherstep((t - 2.15) / 1.05);
      const sitP = t > 2.8 ? this.smootherstep((t - 2.8) / 1.0) : 0;
      const curZ = THREE.MathUtils.lerp(this.cutsceneCapZ, -22.52, Math.min(1, sitP * 1.1));
      this.playerPos.set(0, 0.24, curZ);
      this.cutsceneCollapseEyeY = THREE.MathUtils.lerp(this.cutsceneCapY, 1.46, sitP);
      this.lookYaw = this.lerpAngle(this.cutsceneCapYaw, 0, turnP);
      this.lookPitch = THREE.MathUtils.lerp(this.cutsceneCapPitch, -0.06, sitP);
      this.cutsceneHandMode = 'none';
      if (pod) {
        pod.doorMesh.position.y = THREE.MathUtils.damp(pod.doorMesh.position.y, 2.65, 6, dt);
      }
      this.updateCamera(dt);
    } else if (t < 5.5) {
      // Stage 2: Reach right hand to pull the Rocket Launch Lever & lock armored hatch
      this.beginCutsceneStage('core_lever');
      this.playerPos.set(0, 0.24, -22.52);
      this.cutsceneCollapseEyeY = THREE.MathUtils.damp(this.cutsceneCollapseEyeY, 1.46, 10, dt);
      const aimConsole = t < 4.95 ? this.smootherstep((t - 3.9) / 0.42) : 1 - this.smootherstep((t - 4.95) / 0.48);
      this.lookYaw = this.lerpAngle(this.lookYaw, -0.48 * aimConsole, 1 - Math.exp(-9 * dt));
      this.lookPitch = THREE.MathUtils.damp(this.lookPitch, -0.08 - 0.24 * aimConsole, 9, dt);

      if (t >= 4.0 && t < 5.2) {
        this.cutsceneHandMode = 'pull_lever';
        this.cutsceneHandProgress = Math.min(1, (t - 4.0) / 1.1);
      } else {
        this.cutsceneHandMode = 'none';
      }

      if (t >= 4.62 && this.cutsceneStage < 1) {
        this.cutsceneStage = 1;
        shaftAudio.playUnlock();
        shaftAudio.playDoorToggle(false);
        this.shakeIntensity = 0.14;
        this.spawnBurst(-0.36, 1.12, -21.96, 0xfb923c, 16);
      }
      if (pod) {
        const leverPull = t >= 4.4 ? this.smootherstep((t - 4.4) / 0.5) : 0;
        pod.leverPivot.rotation.x = THREE.MathUtils.lerp(0.42, -0.52, leverPull);
        const targetDoor = t >= 4.62 ? 1.15 : 2.65;
        pod.doorMesh.position.y = THREE.MathUtils.damp(pod.doorMesh.position.y, targetDoor, 8, dt);
        if (t >= 4.62) {
          pod.statusMat.color.setHex(0x4ade80);
          pod.statusMat.emissive.setHex(0x22c55e);
        }
      }
      this.updateCamera(dt);
    } else if (t < 8.15) {
      // Stage 3: Rocket blasts off THE MOON while Earth & lunar surface shrink below!
      this.beginCutsceneStage('core_launch');
      if (this.cutsceneStage < 2) {
        this.cutsceneStage = 2;
        shaftAudio.playUfoWarpCue();
        shaftAudio.playPlaneTakeoff();
        this.shakeIntensity = 0.24;
        this.spawnBurst(0, 0.3, -22.2, 0xfb923c, 38);
      }
      this.cutsceneHandMode = 'none';
      const launchP = this.smootherstep((t - 5.5) / 2.65);
      const ignScale = 0.12 + this.smootherstep(Math.min(1, (t - 5.5) / 0.4)) * 0.88;
      const py = launchP * launchP * 46;
      if (pod) {
        pod.group.position.set(0, py, -22.2);
        pod.doorMesh.position.y = 1.15;
        pod.thrusterFlame.visible = true;
        pod.thrusterFlame.scale.set(
          (0.95 + Math.sin(elapsed * 36) * 0.12) * ignScale,
          (0.95 + launchP * 0.85 + Math.cos(elapsed * 42) * 0.15) * ignScale,
          (0.95 + Math.sin(elapsed * 36) * 0.12) * ignScale,
        );
        pod.thrusterLight.intensity = (13 + Math.sin(elapsed * 30) * 3.5) * ignScale;
        if (this.entityGlowLight) {
          this.entityGlowLight.position.set(0, py - 0.6, -22.2);
          this.entityGlowLight.color.setHex(0xfb923c);
          this.entityGlowLight.distance = 20;
          this.entityGlowLight.intensity = (14 + Math.sin(elapsed * 30) * 3.5) * ignScale;
        }
        pod.group.updateMatrixWorld(true);
        _heliEye.set(0, 1.46, -0.32);
        pod.group.localToWorld(_heliEye);
        this.playerPos.set(_heliEye.x, py + 0.24, _heliEye.z);
        this.cutsceneCollapseEyeY = THREE.MathUtils.lerp(this.cutsceneCapY, _heliEye.y, Math.min(1, (t - 5.5) / 0.22));
      } else {
        this.playerPos.set(0, py + 0.24, -22.52);
        this.cutsceneCollapseEyeY = py + 1.46;
      }
      this.lookYaw = this.lerpAngle(this.cutsceneCapYaw, Math.sin(launchP * Math.PI) * 0.16, Math.min(1, (t - 5.5) / 0.55));
      this.lookPitch = THREE.MathUtils.lerp(this.cutsceneCapPitch, -0.45, this.smootherstep(Math.min(1, launchP * 1.15)));
      this.cutsceneFovOffset = launchP * 14;
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.045 + launchP * 0.08);
      this.cutsceneBlackout = t >= 7.65 ? this.smootherstep((t - 7.65) / 0.45) : 0;
      this.updateCamera(dt);
    } else {
      // Stage 4 (8.15..11.2s): Rocket descends into Earth sky and lands back right in front of THE HOTEL entrance!
      if (this.cutsceneStage < 3) {
        this.cutsceneStage = 3;
        this.scene.background = new THREE.Color(0x0f172a);
        if (this.scene.fog instanceof THREE.FogExp2) {
          this.scene.fog.color.setHex(0x0f172a);
          this.scene.fog.density = 0.0025;
        }
        this.hemiLight.intensity = 0.85;
        this.keyLight.color.setHex(0xfde68a);
        this.keyLight.intensity = 1.05;
        if (this.moonHotelDiorama) {
          this.moonHotelDiorama.position.set(0, 72, 16);
          this.moonHotelDiorama.rotation.y = Math.PI;
          this.moonHotelDiorama.visible = true;
        }
        shaftAudio.playElevatorArrive();
      }

      const landP = this.smootherstep((t - 8.15) / 2.05);
      const rocketX = Math.sin(landP * Math.PI) * 2.2;
      const rocketY = THREE.MathUtils.lerp(94, 72.18, landP);
      const rocketZ = THREE.MathUtils.lerp(-18, 2.2, landP);

      if (t < 8.55) {
        this.cutsceneBlackout = Math.max(0, 1 - this.smootherstep((t - 8.15) / 0.4));
      } else if (t >= 10.65) {
        this.cutsceneBlackout = this.smootherstep((t - 10.65) / 0.55);
      } else {
        this.cutsceneBlackout = 0;
      }

      if (t >= 10.15 && this.cutsceneStage < 4) {
        this.cutsceneStage = 4;
        this.shakeIntensity = 0.34;
        this.cutsceneImpactFlash = 0.35;
        shaftAudio.playElevatorCrash();
        shaftAudio.playElevatorArrive();
        this.spawnBurst(0, 72.5, 4.5, 0xfacc15, 28);
      }

      if (pod) {
        const bounce = t >= 10.15 ? Math.abs(Math.sin((t - 10.15) * 9)) * Math.exp(-(t - 10.15) * 4) * 0.28 : 0;
        pod.group.position.set(rocketX, rocketY + bounce, rocketZ);
        pod.group.rotation.set(
          THREE.MathUtils.lerp(0.14, 0, landP),
          Math.sin((1 - landP) * Math.PI * 0.5) * 0.1,
          Math.sin(landP * Math.PI) * -0.14,
        );
        pod.thrusterFlame.visible = t < 10.22;
        pod.thrusterLight.intensity = t < 10.22 ? 9 : 2.5;
        if (this.entityGlowLight) {
          this.entityGlowLight.position.set(0, 80, 10);
          this.entityGlowLight.color.setHex(0xfbbf24);
          this.entityGlowLight.distance = 34;
          this.entityGlowLight.intensity = 22;
        }
        pod.group.updateMatrixWorld(true);
        _heliEye.set(0, 1.46, -0.32);
        pod.group.localToWorld(_heliEye);
        this.playerPos.set(_heliEye.x, rocketY + bounce + 0.24, _heliEye.z);
        this.cutsceneCollapseEyeY = _heliEye.y;
      }
      this.lookYaw = this.lerpAngle(this.lookYaw, 0, 1 - Math.exp(-8 * dt));
      this.lookPitch = THREE.MathUtils.damp(this.lookPitch, t >= 9.6 ? 0.18 : 0.04, 6, dt);
      this.cutsceneFovOffset = THREE.MathUtils.lerp(12, 2, landP);
      this.updateCamera(dt);
    }

    this.updateHotelLightPool(elapsed, this.playerPos.x, this.playerPos.z);
    this.updateParticles(dt);
    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.08) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }

    if (t >= 11.2) {
      this.triggerChapterEnding(
        8,
        50,
        this.earnedBadges.has('grand_conqueror') || this.clearedChapters.size >= 7
          ? 'CHAPTER 8 클리어 · 배지 [로켓 귀환] & [완전 정복] 획득! 로켓 타고 다시 THE HOTEL로 돌아왔습니다! (+50 클래스코인)'
          : 'CHAPTER 8 클리어 · 배지 [로켓 귀환] 획득! 로켓 타고 다시 THE HOTEL로 돌아왔습니다! (+50 클래스코인)',
      );
    }
  }

  private updatePlayer(dt: number, speedScale = 1): void {
    if (this.cabinetMotion) {
      this.updateCabinetMotion(dt);
      return;
    }
    if (this.hidingCabinetId !== null) {
      const entry = this.hideCabinetRigs.get(this.hidingCabinetId);
      if (entry) {
        const baseYaw = entry.inst.rotY;
        let diff = this.lookYaw - baseYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.lookYaw = baseYaw + THREE.MathUtils.clamp(diff, -0.52, 0.52);
        this.lookPitch = THREE.MathUtils.clamp(this.lookPitch, -0.38, 0.38);
        this.playerYaw = this.lookYaw;
      }
      this.playerVel.set(0, 0, 0);
      this.fpWalkBlend = 0;
      this.player.flashlightTarget.position.set(
        0,
        1.48 + Math.sin(this.lookPitch) * 10,
        Math.cos(this.lookPitch) * 10,
      );
      this.player.group.position.copy(this.playerPos);
      this.player.group.rotation.y = this.playerYaw;
      this.updateFirstPersonArms(dt);
      return;
    }

    let forwardInput = 0;
    let strafeInput = 0;
    if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) forwardInput += 1;
    if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) forwardInput -= 1;
    if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) strafeInput += 1;
    if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) strafeInput -= 1;

    if (Math.abs(this.virtualMoveY) > 0.08) forwardInput += this.virtualMoveY;
    if (Math.abs(this.virtualMoveX) > 0.08) strafeInput += this.virtualMoveX;

    const rawMag = Math.hypot(forwardInput, strafeInput);
    const hasMoveInput = rawMag > 0.08;
    if (hasMoveInput) {
      this.clickTarget = null;
    }

    let moveDirX = 0;
    let moveDirZ = 0;

    if (hasMoveInput) {
      const inputMag = Math.min(1, rawMag);
      const nf = forwardInput / rawMag;
      const ns = strafeInput / rawMag;
      const fwdX = Math.sin(this.lookYaw);
      const fwdZ = Math.cos(this.lookYaw);
      const rightX = -Math.cos(this.lookYaw);
      const rightZ = Math.sin(this.lookYaw);
      moveDirX = (nf * fwdX + ns * rightX) * inputMag;
      moveDirZ = (nf * fwdZ + ns * rightZ) * inputMag;
    } else if (this.cameraMode === 'tactical' && this.clickTarget) {
      const dx = this.clickTarget.x - this.playerPos.x;
      const dz = this.clickTarget.z - this.playerPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.35) {
        moveDirX = dx / dist;
        moveDirZ = dz / dist;
      } else {
        this.clickTarget = null;
      }
    }

    const cls = this.getClassDef();
    const maxStamina = cls.staminaMax;
    const moving = moveDirX !== 0 || moveDirZ !== 0;
    const sprinting =
      moving &&
      speedScale >= 1 &&
      (this.heldKeys.has('ShiftLeft') ||
        this.heldKeys.has('ShiftRight') ||
        this.virtualSprint) &&
      (this.creatorGodMode || this.stamina > 6);

    const drainRate = 14 * Math.pow(0.84, this.upgrades.staminaLevel) * cls.staminaDrainMult;
    const blackoutPenalty = this.chapter === 4 && !this.powerRestored ? 0.78 : 1;
    const regenRate = 32 * (1 + this.upgrades.staminaLevel * 0.2) * (maxStamina / 100) * blackoutPenalty;
    if (this.creatorGodMode) {
      this.stamina = maxStamina;
    } else if (sprinting) {
      this.stamina = Math.max(0, this.stamina - dt * drainRate);
    } else {
      this.stamina = Math.min(maxStamina, this.stamina + dt * regenRate);
    }

    const totalWeightPenalty = this.carriedItems.reduce((acc, it) => acc + it.weight, 0);
    const weightFactor = Math.max(0.84, 1 - totalWeightPenalty * 0.65);
    const baseSpeed =
      6.3 *
      (1 + this.upgrades.speedLevel * 0.12) *
      cls.speedMult *
      weightFactor *
      speedScale *
      this.creatorSpeedMult;
    const targetSpeed = moving ? baseSpeed * (sprinting ? 1.48 : 1.0) : 0;

    let onIce = false;
    if (this.chapter === 6 && this.rooftopIcePatches.length > 0) {
      for (const ip of this.rooftopIcePatches) {
        const dx = (this.playerPos.x - ip.x) / ip.rx;
        const dz = (this.playerPos.z - ip.z) / ip.rz;
        if (dx * dx + dz * dz <= 1) {
          onIce = true;
          break;
        }
      }
    }
    const damping = onIce ? 3.8 : 14;
    this.playerVel.x = THREE.MathUtils.damp(this.playerVel.x, moveDirX * targetSpeed, damping, dt);
    this.playerVel.z = THREE.MathUtils.damp(this.playerVel.z, moveDirZ * targetSpeed, damping, dt);

    const moveDx = this.playerVel.x * dt;
    const moveDz = this.playerVel.z * dt;
    const moveDist = Math.hypot(moveDx, moveDz);
    if (moveDist > 0.14) {
      const steps = Math.min(32, Math.ceil(moveDist / 0.14));
      const sx = moveDx / steps;
      const sz = moveDz / steps;
      for (let s = 0; s < steps; s++) {
        this.playerPos.x += sx;
        this.playerPos.z += sz;
        this.resolveCollisions(this.playerPos, 0.42);
      }
    } else {
      this.playerPos.x += moveDx;
      this.playerPos.z += moveDz;
      this.resolveCollisions(this.playerPos, 0.42);
    }

    if (this.jumpCooldown > 0) {
      this.jumpCooldown = Math.max(0, this.jumpCooldown - dt);
    }
    if (this.heldKeys.has('Space')) {
      this.triggerJump();
    }
    const gravity = this.chapter === 8 && this.phase === 'exploring' ? 11.5 : 22.0;
    if (!this.playerGrounded || this.playerPos.y > 0 || this.playerVel.y > 0) {
      this.playerVel.y -= gravity * dt;
      this.playerPos.y += this.playerVel.y * dt;
      if (this.playerPos.y <= 0) {
        const impactSpeed = -this.playerVel.y;
        this.playerPos.y = 0;
        this.playerVel.y = 0;
        this.playerGrounded = true;
        if (impactSpeed > 2.4) {
          this.actionHop = Math.max(this.actionHop, 0.35);
          shaftAudio.playLand();
        }
      }
    } else {
      this.playerPos.y = 0;
      this.playerGrounded = true;
    }

    const speed = Math.hypot(this.playerVel.x, this.playerVel.z);
    if (this.handActionTimer > 0) {
      this.handActionTimer = Math.max(0, this.handActionTimer - dt);
      if (this.handActionTimer === 0) {
        this.handActionType = null;
      }
    }

    this.fpIdlePhase += dt * 2.1;
    let yawDelta = this.lookYaw - this.prevLookYaw;
    while (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
    while (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
    this.prevLookYaw = this.lookYaw;
    this.fpSwayX = THREE.MathUtils.damp(
      this.fpSwayX,
      THREE.MathUtils.clamp(-yawDelta * 2.8, -0.055, 0.055),
      14,
      dt,
    );

    if (this.cameraMode === 'visor') {
      this.playerYaw = this.lookYaw;
      this.player.flashlightTarget.position.set(
        0,
        1.48 + Math.sin(this.lookPitch) * 10,
        Math.cos(this.lookPitch) * 10,
      );
      if (speed > 0.35 && this.playerGrounded) {
        this.headBobPhase += dt * speed * 2.25;
        this.walkCycle += dt * speed * 2.6;
        this.fpWalkBlend = THREE.MathUtils.damp(this.fpWalkBlend, 1, 10, dt);
      } else {
        this.headBobPhase = THREE.MathUtils.damp(this.headBobPhase, 0, 7, dt);
        this.fpWalkBlend = THREE.MathUtils.damp(this.fpWalkBlend, 0, 10, dt);
      }
    } else {
      this.fpWalkBlend = THREE.MathUtils.damp(this.fpWalkBlend, 0, 10, dt);
      this.player.flashlightTarget.position.set(0, 0.25, 10);
      if (speed > 0.35) {
        const desiredYaw = Math.atan2(this.playerVel.x, this.playerVel.z);
        let diff = desiredYaw - this.playerYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.playerYaw += diff * Math.min(1, dt * 12);
      }

      if (!this.playerGrounded) {
        this.player.leftLeg.rotation.x = THREE.MathUtils.damp(this.player.leftLeg.rotation.x, -0.46, 12, dt);
        this.player.rightLeg.rotation.x = THREE.MathUtils.damp(this.player.rightLeg.rotation.x, 0.42, 12, dt);
        this.player.leftArm.rotation.x = THREE.MathUtils.damp(this.player.leftArm.rotation.x, -0.58, 12, dt);
        this.player.rightArm.rotation.x = THREE.MathUtils.damp(this.player.rightArm.rotation.x, -0.58, 12, dt);
        this.player.leftArm.rotation.z = THREE.MathUtils.damp(this.player.leftArm.rotation.z, 0.28, 12, dt);
        this.player.rightArm.rotation.z = THREE.MathUtils.damp(this.player.rightArm.rotation.z, -0.28, 12, dt);
        this.player.bodyPivot.position.y = THREE.MathUtils.damp(this.player.bodyPivot.position.y, 0.04, 12, dt);
      } else if (speed > 0.35) {
        this.walkCycle += dt * speed * 2.6;
        const swing = Math.sin(this.walkCycle) * 0.66;
        this.player.leftLeg.rotation.x = swing;
        this.player.rightLeg.rotation.x = -swing;
        this.player.leftArm.rotation.x = -swing * 0.96;
        this.player.rightArm.rotation.x = this.selectedClass === 'creator' ? 0.04 : swing * 0.96;
        this.player.leftArm.rotation.z = 0.06;
        this.player.rightArm.rotation.z = this.selectedClass === 'creator' ? -0.04 : -0.06;
        this.player.bodyPivot.position.y = Math.abs(Math.sin(this.walkCycle)) * 0.065;
        this.player.bodyPivot.rotation.y = swing * 0.085;
        this.player.bodyPivot.rotation.x = Math.min(0.11, speed * 0.012);
      } else {
        this.player.leftLeg.rotation.x = THREE.MathUtils.damp(this.player.leftLeg.rotation.x, 0, 10, dt);
        this.player.rightLeg.rotation.x = THREE.MathUtils.damp(this.player.rightLeg.rotation.x, 0, 10, dt);
        this.player.leftArm.rotation.x = THREE.MathUtils.damp(this.player.leftArm.rotation.x, 0, 10, dt);
        this.player.rightArm.rotation.x = THREE.MathUtils.damp(this.player.rightArm.rotation.x, 0, 10, dt);
        this.player.leftArm.rotation.z = THREE.MathUtils.damp(this.player.leftArm.rotation.z, 0, 10, dt);
        this.player.rightArm.rotation.z = THREE.MathUtils.damp(this.player.rightArm.rotation.z, 0, 10, dt);
        this.player.bodyPivot.position.y = THREE.MathUtils.damp(this.player.bodyPivot.position.y, 0, 10, dt);
        this.player.bodyPivot.rotation.y = THREE.MathUtils.damp(this.player.bodyPivot.rotation.y, 0, 10, dt);
        this.player.bodyPivot.rotation.x = THREE.MathUtils.damp(this.player.bodyPivot.rotation.x, 0, 10, dt);
      }

      this.applyThirdPersonHandGesture(
        this.player,
        this.handActionType,
        this.handActionTimer,
        this.handActionDuration,
        this.selectedClass === 'creator',
      );
    }

    this.updateFirstPersonArms(dt);

    if (this.actionHop > 0) {
      this.actionHop = Math.max(0, this.actionHop - dt * 4.5);
      const bounce = Math.sin(this.actionHop * Math.PI);
      this.player.bodyPivot.scale.set(
        1 + bounce * 0.14,
        1 - bounce * 0.12,
        1 + bounce * 0.14,
      );
    } else {
      this.player.bodyPivot.scale.set(1, 1, 1);
    }

    this.player.group.position.copy(this.playerPos);
    this.player.group.rotation.y = this.playerYaw;
  }

  private applyThirdPersonHandGesture(
    rig: ScavengerRig,
    kind: 'door' | 'drawer' | 'pickup' | 'crucifix_banish' | null,
    timer: number,
    duration: number,
    isCreator = false,
  ): void {
    if (!kind || timer <= 0 || duration <= 0) {
      if (rig.pincerJawL) rig.pincerJawL.rotation.z = 0;
      if (rig.pincerJawR) rig.pincerJawR.rotation.z = 0;
      return;
    }
    const p = Math.max(0, Math.min(1, 1 - timer / duration));
    if (isCreator && rig.pincerJawL && rig.pincerJawR) {
      let clamp = 0;
      if (kind === 'crucifix_banish') {
        const thrust = Math.sin(p * Math.PI);
        rig.leftArm.rotation.x = -1.65 * thrust;
        rig.rightArm.rotation.x = -1.05 * thrust;
        rig.rightArm.rotation.z = -0.22 * thrust;
        clamp = -0.34 * thrust;
      } else if (kind === 'door') {
        const reach = Math.sin(p * Math.PI);
        const twist = Math.sin(Math.max(0, Math.min(1, (p - 0.22) / 0.52)) * Math.PI);
        rig.rightArm.rotation.x = -1.42 * reach;
        rig.rightArm.rotation.z = 0.52 * twist;
        rig.rightArm.rotation.y = -0.18 * reach;
        clamp = p < 0.22 ? -0.26 * (p / 0.22) : p < 0.78 ? 0.28 : 0.28 * (1 - (p - 0.78) / 0.22);
      } else if (kind === 'drawer') {
        const extend = p < 0.3 ? p / 0.3 : Math.max(0, 1 - (p - 0.3) / 0.7);
        const pull = p >= 0.28 && p <= 0.78 ? Math.sin(((p - 0.28) / 0.5) * Math.PI) : 0;
        rig.rightArm.rotation.x = -1.28 * extend + 0.48 * pull;
        rig.rightArm.rotation.y = -0.14 * extend;
        clamp = p < 0.24 ? -0.24 * (p / 0.24) : p < 0.76 ? 0.3 : 0.3 * (1 - (p - 0.76) / 0.24);
      } else if (kind === 'pickup') {
        const dip = p < 0.44 ? Math.sin((p / 0.44) * Math.PI) : 0;
        const lift = p >= 0.32 ? Math.sin(((p - 0.32) / 0.68) * Math.PI) : 0;
        rig.rightArm.rotation.x = -1.28 * dip - 0.68 * lift;
        rig.rightArm.rotation.z = -0.28 * lift;
        clamp = p < 0.28 ? -0.28 * Math.sin((p / 0.28) * Math.PI * 0.5) : 0.3 * Math.sin(((p - 0.28) / 0.72) * Math.PI);
      }
      rig.pincerJawL.rotation.z = clamp;
      rig.pincerJawR.rotation.z = -clamp;
      return;
    }

    if (kind === 'crucifix_banish') {
      const thrust = Math.sin(p * Math.PI);
      rig.rightArm.rotation.x = -1.68 * thrust;
      rig.rightArm.rotation.z = -0.18 * thrust;
      rig.leftArm.rotation.x = -0.45 * thrust;
    } else if (kind === 'door') {
      // DOORS R6 doorknob reach -> crisp clockwise knob turn -> push open
      const reach = Math.sin(p * Math.PI);
      const twist = Math.sin(Math.max(0, Math.min(1, (p - 0.22) / 0.52)) * Math.PI);
      rig.rightArm.rotation.x = -1.52 * reach;
      rig.rightArm.rotation.z = -0.45 * twist;
      rig.rightArm.rotation.y = 0.18 * reach;
    } else if (kind === 'drawer') {
      // DOORS R6 single right-hand reach -> grip knob -> crisp pull straight back
      const extend = p < 0.3 ? p / 0.3 : Math.max(0, 1 - (p - 0.3) / 0.7);
      const pull = p >= 0.28 && p <= 0.78 ? Math.sin(((p - 0.28) / 0.5) * Math.PI) : 0;
      rig.rightArm.rotation.x = -1.35 * extend + 0.52 * pull;
      rig.rightArm.rotation.y = 0.12 * extend;
      rig.leftArm.rotation.x = -0.25 * extend;
    } else if (kind === 'pickup') {
      // DOORS R6 quick snatch & tuck to hip
      const dip = p < 0.44 ? Math.sin((p / 0.44) * Math.PI) : 0;
      const lift = p >= 0.32 ? Math.sin(((p - 0.32) / 0.68) * Math.PI) : 0;
      rig.rightArm.rotation.x = -1.35 * dip - 0.72 * lift;
      rig.rightArm.rotation.z = 0.32 * lift;
    }
  }

  private updateFirstPersonArms(dt = 0.016): void {
    if (!this.firstPersonArms) return;
    const arms = this.firstPersonArms;

    if (this.phase === 'cutscene') {
      const p = Math.max(0, Math.min(1, this.cutsceneHandProgress));
      arms.rightHandKey.visible = false;
      arms.rightHandLootGlow.visible = false;
      if (arms.leftHandKey) arms.leftHandKey.visible = false;
      if (arms.leftHandLootGlow) arms.leftHandLootGlow.visible = false;
      if (arms.leftPincerJawL) arms.leftPincerJawL.rotation.y = 0;
      if (arms.leftPincerJawR) arms.leftPincerJawR.rotation.y = 0;

      let wantLeft = true;
      let wantRight = true;
      let dampSpeed = 14;
      let lx = -0.32;
      let ly = -0.68;
      let lz = -0.2;
      let lRx = -0.5;
      let lRy = 0.14;
      let lRz = 0.03;
      let lFz = 0;
      let lHx = 0;
      let lFx = 0;

      let rx = 0.32;
      let ry = -0.68;
      let rz = -0.2;
      let rRx = -0.5;
      let rRy = -0.14;
      let rRz = -0.03;
      let rFz = 0;
      let rHx = 0;
      let rHz = 0;
      let rFx = 0;

      const isActive = this.cutsceneHandMode !== 'none';
      this.csArmsVisibleAlpha = THREE.MathUtils.damp(
        this.csArmsVisibleAlpha,
        isActive ? 1 : 0,
        isActive ? 14 : 11,
        dt,
      );

      if (this.cutsceneHandMode === 'none') {
        if (!arms.group.visible || (arms.leftArm.position.y < -0.63 && arms.rightArm.position.y < -0.63 && this.csArmsVisibleAlpha < 0.03)) {
          arms.group.visible = false;
          arms.leftArm.position.set(-0.32, -0.68, -0.2);
          arms.rightArm.position.set(0.32, -0.68, -0.2);
          return;
        }
        dampSpeed = 11;
      } else if (this.cutsceneHandMode === 'walk') {
        const swing = Math.sin(this.cutsceneWalkPhase);
        const lPh = Math.pow(Math.max(0, swing), 0.72);
        const rPh = Math.pow(Math.max(0, -swing), 0.72);
        dampSpeed = 16;
        if (this.selectedClass === 'creator') {
          lx = -0.31;
          ly = -0.36;
          lz = -0.27;
          lRx = 0.02;
          lRy = -0.18;
          lRz = -0.26;
        } else {
          lx = -0.32;
          ly = THREE.MathUtils.lerp(-0.63, -0.25, lPh);
          lz = THREE.MathUtils.lerp(-0.2, -0.36, lPh);
          lRx = THREE.MathUtils.lerp(-0.46, 0.22, lPh);
        }
        rx = 0.32;
        ry = THREE.MathUtils.lerp(-0.63, -0.25, rPh);
        rz = THREE.MathUtils.lerp(-0.2, -0.36, rPh);
        rRx = THREE.MathUtils.lerp(-0.46, 0.22, rPh);
      } else if (this.cutsceneHandMode === 'climb_ladder') {
        const climbPhase = this.cutsceneElapsed * 9.0;
        const lCycle = Math.sin(climbPhase);
        const rCycle = -lCycle;
        const lReach = Math.max(0, lCycle);
        const rReach = Math.max(0, rCycle);
        dampSpeed = 20;
        lx = -0.25;
        ly = THREE.MathUtils.lerp(-0.44, -0.06, lReach);
        lz = THREE.MathUtils.lerp(-0.34, -0.5, lReach);
        lRx = THREE.MathUtils.lerp(-0.08, 0.56, lReach);
        lRy = 0.14;
        lRz = 0.08;
        lFz = 0.08;
        lHx = -0.24;
        lFx = lReach < 0.45 ? -0.88 : -0.45;

        rx = 0.25;
        ry = THREE.MathUtils.lerp(-0.44, -0.06, rReach);
        rz = THREE.MathUtils.lerp(-0.34, -0.5, rReach);
        rRx = THREE.MathUtils.lerp(-0.08, 0.56, rReach);
        rRy = -0.14;
        rRz = -0.08;
        rFz = -0.08;
        rHx = -0.24;
        rFx = rReach < 0.45 ? -0.88 : -0.45;
      } else if (this.cutsceneHandMode === 'pull_lever') {
        const extend = Math.sin(Math.min(1, p * 1.15) * Math.PI);
        const pull = p > 0.36 ? Math.sin(Math.min(1, (p - 0.36) / 0.58) * Math.PI) : 0;
        wantLeft = arms.leftArm.position.y > -0.62;
        rx = 0.22 - extend * 0.07;
        ry = -0.36 + extend * 0.17 - pull * 0.14;
        rz = -0.28 - extend * 0.28 + pull * 0.18;
        rRx = 0.18 + extend * 0.24 - pull * 0.36;
        rRy = -0.06;
        rRz = -0.08;
        rFz = -0.12 * pull;
        rHx = -0.18 - pull * 0.22;
        rFx = p > 0.24 && p < 0.86 ? -0.86 : -0.22;
      } else if (this.cutsceneHandMode === 'reach_hatch') {
        const reach = Math.sin(Math.min(1, p * 1.15) * Math.PI);
        const yank = p > 0.3 ? Math.sin(Math.min(1, (p - 0.3) / 0.6) * Math.PI) : 0;
        lx = -0.32;
        ly = -0.38 + reach * 0.08;
        lz = -0.34 - reach * 0.12;
        lRx = 0.12 + reach * 0.2;
        lRy = 0.18;
        lRz = 0.12;
        lHx = -0.15;
        lFx = -0.35;

        rx = 0.24 - reach * 0.08;
        ry = -0.34 + reach * 0.18;
        rz = -0.36 - reach * 0.26 + yank * 0.14;
        rRx = 0.18 + reach * 0.28;
        rRy = 0.15 - yank * 0.25;
        rRz = -0.25 * yank;
        rFz = -0.35 * yank;
        rHx = -0.22;
        rHz = -0.2 * yank;
        rFx = -0.82 * Math.min(1, reach * 1.3);
      } else if (this.cutsceneHandMode === 'fall_flail') {
        const tRaw = this.cutsceneHandProgress;
        const flailL = Math.sin(tRaw * 16.5);
        const flailR = Math.cos(tRaw * 15.2);
        dampSpeed = 22;
        lx = -0.28 + flailL * 0.06;
        ly = -0.18 + flailL * 0.1;
        lz = -0.44 - Math.abs(flailL) * 0.12;
        lRx = 0.45 + flailL * 0.35;
        lRy = 0.2;
        lRz = 0.18;
        lFz = flailL * 0.16;
        lHx = -0.3;
        lFx = -0.45 + flailL * 0.38;

        rx = 0.28 + flailR * 0.06;
        ry = -0.18 + flailR * 0.1;
        rz = -0.44 - Math.abs(flailR) * 0.12;
        rRx = 0.45 + flailR * 0.35;
        rRy = -0.2;
        rRz = -0.18;
        rFz = flailR * 0.16;
        rHx = -0.3;
        rFx = -0.45 + flailR * 0.38;
      } else if (this.cutsceneHandMode === 'brace_impact') {
        lx = -0.18;
        ly = -0.14;
        lz = -0.42;
        lRx = 0.32;
        lRy = 0.42;
        lRz = 0.38;
        lFz = -0.28;
        lHx = -0.2;
        lFx = -0.65;

        rx = 0.18;
        ry = -0.17;
        rz = -0.39;
        rRx = 0.28;
        rRy = -0.42;
        rRz = -0.42;
        rFz = 0.28;
        rHx = -0.2;
        rFx = -0.65;
      } else if (this.cutsceneHandMode === 'get_up') {
        const push = Math.sin(p * Math.PI);
        const tremble = Math.sin(this.cutsceneElapsed * 28) * 0.008 * (1 - p);
        lx = -0.28;
        ly = -0.26 - push * 0.14 + tremble;
        lz = -0.44 - push * 0.08;
        lRx = -0.28 + push * 0.25;
        lRy = 0.18;
        lRz = 0.16;
        lFz = 0.12;
        lHx = 0.55;
        lFx = -0.15;

        rx = 0.28;
        ry = -0.26 - push * 0.14 - tremble;
        rz = -0.44 - push * 0.08;
        rRx = -0.28 + push * 0.25;
        rRy = -0.18;
        rRz = -0.16;
        rFz = -0.12;
        rHx = 0.55;
        rFx = -0.15;
      } else if (this.cutsceneHandMode === 'shield_heat') {
        const raise = Math.sin(Math.min(1, p * 1.1) * Math.PI * 0.65);
        wantLeft = arms.leftArm.position.y > -0.62;
        rx = 0.22 - raise * 0.12;
        ry = -0.35 + raise * 0.28;
        rz = -0.34 - raise * 0.08;
        rRx = 0.2 + raise * 0.35;
        rRy = -0.35 * raise;
        rRz = -0.58 * raise;
        rFz = -0.42 * raise;
        rHx = -0.25;
        rHz = -0.2;
        rFx = -0.2;
      }

      if (!arms.group.visible && isActive) {
        arms.leftArm.position.set(lx, -0.66, lz);
        arms.rightArm.position.set(rx, -0.66, rz);
      }
      arms.group.visible = true;
      arms.leftArm.position.x = THREE.MathUtils.damp(arms.leftArm.position.x, lx, dampSpeed, dt);
      arms.leftArm.position.y = THREE.MathUtils.damp(arms.leftArm.position.y, ly, dampSpeed, dt);
      arms.leftArm.position.z = THREE.MathUtils.damp(arms.leftArm.position.z, lz, dampSpeed, dt);
      arms.leftArm.rotation.x = THREE.MathUtils.damp(arms.leftArm.rotation.x, lRx, dampSpeed, dt);
      arms.leftArm.rotation.y = THREE.MathUtils.damp(arms.leftArm.rotation.y, lRy, dampSpeed, dt);
      arms.leftArm.rotation.z = THREE.MathUtils.damp(arms.leftArm.rotation.z, lRz, dampSpeed, dt);
      arms.leftForearm.rotation.z = THREE.MathUtils.damp(arms.leftForearm.rotation.z, lFz, dampSpeed, dt);
      arms.leftHand.rotation.x = THREE.MathUtils.damp(arms.leftHand.rotation.x, lHx, dampSpeed, dt);
      arms.leftFingers.rotation.x = THREE.MathUtils.damp(arms.leftFingers.rotation.x, lFx, dampSpeed, dt);

      arms.rightArm.position.x = THREE.MathUtils.damp(arms.rightArm.position.x, rx, dampSpeed, dt);
      arms.rightArm.position.y = THREE.MathUtils.damp(arms.rightArm.position.y, ry, dampSpeed, dt);
      arms.rightArm.position.z = THREE.MathUtils.damp(arms.rightArm.position.z, rz, dampSpeed, dt);
      arms.rightArm.rotation.x = THREE.MathUtils.damp(arms.rightArm.rotation.x, rRx, dampSpeed, dt);
      arms.rightArm.rotation.y = THREE.MathUtils.damp(arms.rightArm.rotation.y, rRy, dampSpeed, dt);
      arms.rightArm.rotation.z = THREE.MathUtils.damp(arms.rightArm.rotation.z, rRz, dampSpeed, dt);
      arms.rightForearm.rotation.z = THREE.MathUtils.damp(arms.rightForearm.rotation.z, rFz, dampSpeed, dt);
      arms.rightHand.rotation.x = THREE.MathUtils.damp(arms.rightHand.rotation.x, rHx, dampSpeed, dt);
      arms.rightHand.rotation.z = THREE.MathUtils.damp(arms.rightHand.rotation.z, rHz, dampSpeed, dt);
      arms.rightFingers.rotation.x = THREE.MathUtils.damp(arms.rightFingers.rotation.x, rFx, dampSpeed, dt);

      arms.leftArm.visible = wantLeft && arms.leftArm.position.y > -0.605;
      arms.rightArm.visible = wantRight && arms.rightArm.position.y > -0.605;
      if (!arms.leftArm.visible && !arms.rightArm.visible && !isActive) {
        arms.group.visible = false;
      }
      return;
    }

    const baseAllowed =
      this.cameraMode === 'visor' &&
      this.phase !== 'title' &&
      this.phase !== 'paused' &&
      this.phase !== 'gameover' &&
      this.phase !== 'victory' &&
      !(this.chapter === 3 && this.cartMounted);

    const isCreatorArms = this.selectedClass === 'creator';

    if (baseAllowed && this.cabinetMotion) {
      const m = this.cabinetMotion;
      const t = m.timer;
      this.firstPersonArms.rightHandKey.visible = false;
      this.firstPersonArms.rightHandLootGlow.visible = false;
      if (this.firstPersonArms.leftHandKey) this.firstPersonArms.leftHandKey.visible = false;
      if (this.firstPersonArms.leftHandLootGlow) this.firstPersonArms.leftHandLootGlow.visible = false;

      let lift = 0;
      let reachFwd = 0;
      let swingSide = 0;
      let grip = 0;
      if (m.mode === 'enter') {
        if (t < 0.14) {
          const p = Math.min(1, t / 0.14);
          lift = Math.sin(p * Math.PI);
          reachFwd = Math.sin(p * Math.PI);
          swingSide = p < 0.35 ? 0 : Math.sin(((p - 0.35) / 0.65) * Math.PI) * 0.22;
          grip = p > 0.15 && p < 0.82 ? 0.72 : 0.25;
        } else if (t >= 0.19) {
          const p = Math.min(1, (t - 0.19) / 0.13);
          lift = Math.sin(p * Math.PI);
          reachFwd = Math.sin(p * Math.PI * 0.75);
          swingSide = -p * 0.14;
          grip = p > 0.12 && p < 0.85 ? 0.75 : 0.2;
        }
      } else {
        const p = Math.min(1, t / 0.14);
        lift = Math.sin(p * Math.PI);
        reachFwd = Math.sin(p * Math.PI);
        swingSide = p * 0.18;
        grip = 0.25;
      }

      if (isCreatorArms) {
        this.firstPersonArms.group.visible = true;
        this.firstPersonArms.leftArm.visible = true;
        this.firstPersonArms.rightArm.visible = false;
        this.firstPersonArms.leftArm.position.set(
          -0.28 + reachFwd * 0.1 - swingSide * 0.22,
          THREE.MathUtils.lerp(-0.36, -0.22, lift),
          THREE.MathUtils.lerp(-0.27, -0.56, reachFwd),
        );
        this.firstPersonArms.leftArm.rotation.set(
          0.02 + 0.2 * lift,
          -0.18 - 0.12 * reachFwd,
          -0.26 + 0.2 * lift + swingSide * 0.55,
        );
        this.firstPersonArms.leftForearm.rotation.z = 0.2 * lift;
        this.firstPersonArms.leftHand.rotation.set(-0.2 * lift, 0, 0.14 * swingSide);
        const cabClamp = grip > 0.5 ? 0.28 : -0.22 * lift;
        if (this.firstPersonArms.leftPincerJawL) this.firstPersonArms.leftPincerJawL.rotation.y = -cabClamp;
        if (this.firstPersonArms.leftPincerJawR) this.firstPersonArms.leftPincerJawR.rotation.y = cabClamp;
        return;
      }

      this.firstPersonArms.leftArm.visible = false;
      if (lift > 0.03) {
        this.firstPersonArms.group.visible = true;
        this.firstPersonArms.rightArm.visible = true;
        this.firstPersonArms.rightArm.position.set(
          0.26 - reachFwd * 0.08 + swingSide * 0.25,
          THREE.MathUtils.lerp(-0.6, -0.22, lift),
          THREE.MathUtils.lerp(-0.22, -0.58, reachFwd),
        );
        this.firstPersonArms.rightArm.rotation.set(0.24 * lift, 0.12 * reachFwd, -0.18 * lift - swingSide * 0.6);
        this.firstPersonArms.rightForearm.rotation.z = -0.22 * lift;
        this.firstPersonArms.rightHand.rotation.set(-0.24 * lift, 0, -0.16 * swingSide);
        this.firstPersonArms.rightFingers.rotation.x = -grip;
      } else {
        this.firstPersonArms.group.visible = false;
      }
      return;
    }

    const isWalking = this.fpWalkBlend > 0.025;
    const showCreatorIdleArms = isCreatorArms && baseAllowed;
    const hasHandAction = Boolean(
      this.handActionType && this.handActionTimer > 0 && this.handActionDuration > 0,
    );
    const hasEquippedCrucifix =
      this.phase === 'exploring' && this.equippedItem === 'crucifix' && this.crucifixCount > 0;
    const hasEquippedBandage =
      this.phase === 'exploring' && this.equippedItem === 'bandage' && this.bandageCount > 0;
    const hasEquippedItem = hasEquippedCrucifix || hasEquippedBandage;

    // Hide arms when standing still unless Creator signature pincer/gauntlet idle stance or active item/action
    if (!baseAllowed || (!showCreatorIdleArms && !isWalking && !hasHandAction && !hasEquippedItem)) {
      this.firstPersonArms.group.visible = false;
      return;
    }

    const rawSwing = Math.sin(this.walkCycle);
    const leftPhase = Math.max(0, rawSwing) * this.fpWalkBlend;
    const rightPhase = Math.max(0, -rawSwing) * this.fpWalkBlend;

    const actionProgress = hasHandAction
      ? Math.max(0, Math.min(1, 1 - this.handActionTimer / this.handActionDuration))
      : 0;
    const actionLift = hasHandAction ? Math.min(1, Math.sin(actionProgress * Math.PI) * 1.45) : 0;

    // Creator uses heavy left bionic pincer for interactions and keeps it rock-steady while walking
    const easedL = isCreatorArms
      ? showCreatorIdleArms
        ? 1
        : 0
      : Math.pow(leftPhase, 0.72) * (hasHandAction ? Math.max(0, 1 - actionProgress * 4) : 1);
    const holdBias = hasEquippedItem ? 0.88 : 0;
    const rightActionLift = isCreatorArms && this.handActionType !== 'crucifix_banish' ? 0 : actionLift;
    const easedR = Math.max(
      Math.pow(rightPhase, 0.72),
      rightActionLift,
      holdBias,
      showCreatorIdleArms ? 0.42 : 0,
    );

    const showLeft = easedL > 0.025;
    const showRight = easedR > 0.025;

    if (!showLeft && !showRight) {
      this.firstPersonArms.group.visible = false;
      return;
    }

    this.firstPersonArms.group.visible = true;
    this.firstPersonArms.leftArm.visible = showLeft;
    this.firstPersonArms.rightArm.visible = showRight;

    const creatorIdleBob = showCreatorIdleArms ? Math.sin(this.fpIdlePhase) * 0.008 : 0;

    // Left arm: for Creator, heavy bionic pincer rests lower-left (-0.36) and stays still even when walking
    let lx = isCreatorArms ? -0.31 : -0.32 + this.fpSwayX;
    let ly = isCreatorArms ? -0.36 : THREE.MathUtils.lerp(-0.62, -0.25, easedL);
    let lz = isCreatorArms ? -0.27 : THREE.MathUtils.lerp(-0.20, -0.36, easedL);
    let lRotX = isCreatorArms ? 0.02 : THREE.MathUtils.lerp(-0.48, 0.24, easedL);
    let lRotY = isCreatorArms ? -0.18 : 0.14;
    let lRotZ = isCreatorArms ? -0.26 : 0.03;
    let lForeRotZ = 0;
    let lHandRotX = 0;
    let lHandRotZ = 0;
    const lFingersRotX = 0;
    let lJawClamp = 0;

    // Right arm swings up from below viewport on negative half-cycle (Creator shows piano-key gauntlet on right)
    const holdBob = hasEquippedItem ? Math.sin(this.fpIdlePhase) * 0.012 : creatorIdleBob;
    let rx = (hasEquippedItem ? 0.27 : 0.32) + this.fpSwayX;
    let ry = THREE.MathUtils.lerp(-0.62, hasEquippedItem ? -0.21 : isCreatorArms ? -0.29 : -0.25, easedR) + holdBob;
    let rz = THREE.MathUtils.lerp(-0.20, hasEquippedItem ? -0.4 : -0.36, easedR);
    let rRotX = THREE.MathUtils.lerp(-0.48, hasEquippedItem ? 0.3 : 0.24, easedR);
    let rRotY = hasEquippedItem ? -0.04 : isCreatorArms ? 0.08 : -0.14;
    let rRotZ = isCreatorArms ? -0.06 : -0.03;
    let rForeRotZ = 0;
    let rHandRotX = hasEquippedItem ? -0.12 : 0;
    let rHandRotZ = 0;
    let rFingersRotX = hasEquippedItem ? -0.52 : 0;

    const showCrucifixProp =
      showRight && (hasEquippedCrucifix || this.handActionType === 'crucifix_banish');
    const showBandageProp = showRight && !showCrucifixProp && hasEquippedBandage;
    this.firstPersonArms.rightHandCrucifix.visible = showCrucifixProp;
    this.firstPersonArms.rightHandBandage.visible = showBandageProp;
    if (showCrucifixProp) {
      this.firstPersonArms.rightHandCrucifixAura.rotation.z += dt * 2.4;
      const auraScale = this.handActionType === 'crucifix_banish' ? 1.75 : 1.0 + Math.sin(this.fpIdlePhase * 2) * 0.1;
      this.firstPersonArms.rightHandCrucifixAura.scale.setScalar(auraScale);
    }

    // Show golden hotel key in left pincer (for Creator) or right hand (other classes)
    const showKeyBase =
      !showCrucifixProp &&
      !showBandageProp &&
      this.hasHiddenKey &&
      (isWalking || this.handActionType === 'door');
    const showLeftKey = Boolean(isCreatorArms && this.firstPersonArms.leftHandKey && showKeyBase && showLeft);
    const showRightKey = Boolean(!isCreatorArms && showKeyBase && showRight);
    this.firstPersonArms.rightHandKey.visible = showRightKey;
    if (this.firstPersonArms.leftHandKey) {
      this.firstPersonArms.leftHandKey.visible = showLeftKey;
    }
    if (showLeftKey) {
      lJawClamp = 0.22;
    }
    if (showRightKey) {
      ry += 0.04;
      rz -= 0.04;
      rRotX += 0.1;
      rFingersRotX = -0.45;
    }

    let showLootGlow = false;
    let showLeftLootGlow = false;

    // Creator-only bespoke left-hand bionic pincer claw interactions; other classes use standard right hand
    if (hasHandAction) {
      const p = actionProgress;

      if (isCreatorArms) {
        if (this.handActionType === 'crucifix_banish') {
          const thrust = Math.sin(p * Math.PI);
          const holdApex = p < 0.75 ? Math.min(1, p / 0.22) : Math.max(0, 1 - (p - 0.75) / 0.25);
          rx -= 0.14 * holdApex;
          ry += 0.14 * holdApex + 0.04 * thrust;
          rz -= 0.22 * holdApex + Math.sin(p * 32) * 0.015;
          rRotX += 0.28 * holdApex;
          rRotZ += Math.sin(p * 42) * 0.06;
          rHandRotX -= 0.14 * holdApex;
          rFingersRotX = -0.78 * holdApex;

          // Left heavy pincer surges slightly and flares wide open in unison
          lx += 0.07 * holdApex;
          ly += 0.12 * holdApex;
          lz -= 0.16 * holdApex;
          lRotX += 0.18 * holdApex;
          lJawClamp = -0.34 * thrust;
        } else if (this.handActionType === 'door') {
          const reach = Math.sin(p * Math.PI);
          const approachOpen = p < 0.2 ? Math.sin((p / 0.2) * (Math.PI / 2)) : 0;
          const clampEnv = p >= 0.16 && p <= 0.82 ? Math.sin(((p - 0.16) / 0.66) * Math.PI) : 0;
          const twist = Math.sin(Math.max(0, Math.min(1, (p - 0.22) / 0.44)) * Math.PI);
          const push = p >= 0.48 && p <= 0.88 ? Math.sin(((p - 0.48) / 0.4) * Math.PI) : 0;

          lx += 0.17 * reach;
          ly += 0.17 * reach;
          lz -= 0.30 * reach + 0.09 * push;
          lRotX += 0.20 * reach + 0.10 * push;
          lRotY -= 0.14 * reach;
          lRotZ += 0.56 * twist;
          lForeRotZ += 0.65 * twist;
          lHandRotZ += 0.36 * twist;
          lHandRotX -= 0.12 * reach;
          lJawClamp = p < 0.2 ? -0.26 * approachOpen : 0.29 * clampEnv;
        } else if (this.handActionType === 'drawer') {
          const reachP = p < 0.28 ? p / 0.28 : 1;
          const retractP = p > 0.74 ? (p - 0.74) / 0.26 : 0;
          const activeEnv = reachP * (1 - retractP);
          const extend =
            p < 0.34 ? Math.sin((p / 0.34) * (Math.PI / 2)) : Math.max(0, 1 - (p - 0.34) / 0.46);
          const yank = p >= 0.28 && p <= 0.76 ? Math.sin(((p - 0.28) / 0.48) * Math.PI) : 0;

          lx += 0.14 * activeEnv;
          ly += 0.08 * activeEnv - 0.04 * extend + 0.03 * yank;
          lz += -0.32 * extend + 0.21 * yank;
          lRotX += -0.05 * extend + 0.18 * activeEnv - 0.16 * yank;
          lRotY -= 0.12 * activeEnv;
          lHandRotX -= 0.24 * yank;
          lJawClamp = p < 0.22 ? -0.24 * (p / 0.22) : 0.31 * activeEnv;
        } else if (this.handActionType === 'pickup') {
          const dart = p < 0.42 ? Math.sin((p / 0.42) * Math.PI) : 0;
          const sweep = p >= 0.3 ? Math.sin(((p - 0.3) / 0.7) * Math.PI) : 0;
          const curl = p >= 0.24 && p <= 0.88 ? Math.sin(((p - 0.24) / 0.64) * Math.PI) : 0;

          lx += 0.17 * (dart + sweep * 0.72);
          ly += 0.05 * dart + 0.21 * sweep;
          lz += -0.27 * dart + 0.13 * sweep;
          lRotX += -0.34 * dart + 0.38 * sweep;
          lRotZ -= 0.42 * sweep;
          lHandRotX -= 0.30 * curl;
          lJawClamp = p < 0.26 ? -0.28 * Math.sin((p / 0.26) * (Math.PI / 2)) : 0.31 * curl;
          showLeftLootGlow = p >= 0.3 && p <= 0.86;
        }
      } else {
        if (this.handActionType === 'crucifix_banish') {
          const thrust = Math.sin(p * Math.PI);
          const holdApex = p < 0.75 ? Math.min(1, p / 0.22) : Math.max(0, 1 - (p - 0.75) / 0.25);
          rx -= 0.14 * holdApex;
          ry += 0.14 * holdApex + 0.04 * thrust;
          rz -= 0.22 * holdApex + Math.sin(p * 32) * 0.015;
          rRotX += 0.28 * holdApex;
          rRotZ += Math.sin(p * 42) * 0.06;
          rHandRotX -= 0.14 * holdApex;
          rFingersRotX = -0.78 * holdApex;
        } else if (this.handActionType === 'door') {
          const reach = Math.sin(p * Math.PI);
          const grip = p >= 0.14 && p <= 0.82 ? Math.sin(((p - 0.14) / 0.68) * Math.PI) : 0;
          const twist = Math.sin(Math.max(0, Math.min(1, (p - 0.2) / 0.45)) * Math.PI);
          const push = p >= 0.46 && p <= 0.86 ? Math.sin(((p - 0.46) / 0.4) * Math.PI) : 0;

          rx -= 0.15 * reach;
          ry += 0.14 * reach;
          rz -= 0.31 * reach + 0.08 * push;
          rRotX += 0.24 * reach + 0.12 * push;
          rRotY += 0.14 * reach;
          rRotZ -= 0.38 * twist;
          rForeRotZ -= 0.72 * twist;
          rHandRotZ -= 0.32 * twist;
          rHandRotX -= 0.16 * reach;
          rFingersRotX = -0.65 * grip;
        } else if (this.handActionType === 'drawer') {
          const reachP = p < 0.28 ? p / 0.28 : 1;
          const retractP = p > 0.74 ? (p - 0.74) / 0.26 : 0;
          const activeEnv = reachP * (1 - retractP);
          const extend =
            p < 0.34 ? Math.sin((p / 0.34) * (Math.PI / 2)) : Math.max(0, 1 - (p - 0.34) / 0.46);
          const yank = p >= 0.28 && p <= 0.76 ? Math.sin(((p - 0.28) / 0.48) * Math.PI) : 0;

          rx -= 0.12 * activeEnv;
          ry += -0.07 * extend + 0.04 * yank;
          rz += -0.32 * extend + 0.22 * yank;
          rRotX += -0.06 * extend + 0.2 * activeEnv - 0.18 * yank;
          rRotY += 0.12 * activeEnv;
          rHandRotX -= 0.28 * yank;
          rFingersRotX = -0.75 * activeEnv;
        } else if (this.handActionType === 'pickup') {
          const dart = p < 0.42 ? Math.sin((p / 0.42) * Math.PI) : 0;
          const sweep = p >= 0.3 ? Math.sin(((p - 0.3) / 0.7) * Math.PI) : 0;
          const curl = p >= 0.24 && p <= 0.88 ? Math.sin(((p - 0.24) / 0.64) * Math.PI) : 0;

          rx -= 0.16 * (dart + sweep * 0.75);
          ry += -0.09 * dart + 0.18 * sweep;
          rz += -0.28 * dart + 0.14 * sweep;
          rRotX += -0.35 * dart + 0.46 * sweep;
          rRotZ += 0.48 * sweep;
          rHandRotX -= 0.36 * curl;
          rFingersRotX = -0.82 * curl;
          showLootGlow = p >= 0.3 && p <= 0.86;
        }
      }
    }

    this.firstPersonArms.rightHandLootGlow.visible = showLootGlow;
    if (this.firstPersonArms.leftHandLootGlow) {
      this.firstPersonArms.leftHandLootGlow.visible = showLeftLootGlow;
    }

    this.firstPersonArms.leftArm.position.set(lx, ly, lz);
    this.firstPersonArms.leftArm.rotation.set(lRotX, lRotY, lRotZ);
    this.firstPersonArms.leftForearm.rotation.z = lForeRotZ;
    this.firstPersonArms.leftHand.rotation.set(lHandRotX, 0, lHandRotZ);
    this.firstPersonArms.leftFingers.rotation.x = lFingersRotX;
    if (this.firstPersonArms.leftPincerJawL) {
      this.firstPersonArms.leftPincerJawL.rotation.y = -lJawClamp;
    }
    if (this.firstPersonArms.leftPincerJawR) {
      this.firstPersonArms.leftPincerJawR.rotation.y = lJawClamp;
    }

    this.firstPersonArms.rightArm.position.set(rx, ry, rz);
    this.firstPersonArms.rightArm.rotation.set(rRotX, rRotY, rRotZ);
    this.firstPersonArms.rightForearm.rotation.z = rForeRotZ;
    this.firstPersonArms.rightHand.rotation.set(rHandRotX, 0, rHandRotZ);
    this.firstPersonArms.rightFingers.rotation.x = rFingersRotX;
  }

  private updateCreatorAutoMagnet(): void {
    if (!this.currentLayout || this.phase !== 'exploring') return;
    const radius = 12.5;
    for (const coin of this.currentLayout.coins) {
      if (coin.collected) continue;
      if (Math.hypot(coin.x - this.playerPos.x, coin.z - this.playerPos.z) < radius) {
        coin.revealed = true;
        this.pickupCoin(coin);
      }
    }
    for (const item of this.currentLayout.loot) {
      if (item.collected || item.deposited) continue;
      if (
        this.carriedItems.length < this.getMaxCarry() &&
        Math.hypot(item.x - this.playerPos.x, item.z - this.playerPos.z) < radius
      ) {
        item.revealed = true;
        this.pickupLoot(item);
      }
    }
    if (this.chapter === 3) {
      for (const fc of this.outForestCoins) {
        if (!fc.collected && Math.hypot(fc.x - this.playerPos.x, fc.z - this.playerPos.z) < radius) {
          fc.collected = true;
          fc.mesh.visible = false;
          fc.beacon.visible = false;
          this.outCoinsCollected += 1;
          if (this.outCoinsCollected >= 3) {
            this.unlockBadge('speed_driver', true);
          }
          this.awardClassCoins(fc.value, fc.x, fc.y, fc.z);
        }
      }
    } else if (this.chapter === 6) {
      for (const rc of this.rooftopCoins) {
        if (!rc.collected && Math.hypot(rc.x - this.playerPos.x, rc.z - this.playerPos.z) < radius) {
          rc.collected = true;
          rc.mesh.visible = false;
          rc.beacon.visible = false;
          this.rooftopCoinsCollected += 1;
          this.awardClassCoins(rc.value, rc.x, rc.y, rc.z);
        }
      }
    } else if (this.chapter === 7) {
      for (const sc of this.sewerCoins) {
        if (!sc.collected && Math.hypot(sc.x - this.playerPos.x, sc.z - this.playerPos.z) < radius) {
          sc.collected = true;
          sc.mesh.visible = false;
          sc.beacon.visible = false;
          this.sewerCoinsCollected += 1;
          this.awardClassCoins(sc.value, sc.x, sc.y, sc.z);
        }
      }
    } else if (this.chapter === 8) {
      for (const cc of this.coreCoins) {
        if (!cc.collected && Math.hypot(cc.x - this.playerPos.x, cc.z - this.playerPos.z) < radius) {
          cc.collected = true;
          cc.mesh.visible = false;
          cc.beacon.visible = false;
          this.coreCoinsCollected += 1;
          this.awardClassCoins(cc.value, cc.x, cc.y, cc.z);
        }
      }
      for (const rod of this.coreRods) {
        if (!rod.collected && Math.hypot(rod.x - this.playerPos.x, rod.z - this.playerPos.z) < radius) {
          rod.collected = true;
          rod.mesh.visible = false;
          rod.beacon.visible = false;
          this.coreRodsCarried += 1;
          shaftAudio.playPickup(100);
          this.spawnBurst(rod.x, 1.0, rod.z, 0x22d3ee, 18);
          this.showToast(`🛸 달 에너지 셀 자동 회수! (${this.coreRodsCarried}개 휴대)`);
        }
      }
    }
  }

  private updateScannerEffects(dt: number): void {
    if (this.scannerWaveTimer > 0) {
      this.scannerWaveTimer += dt;
      const maxR = 22 + this.upgrades.scannerLevel * 4;
      const progress = this.scannerWaveTimer / 0.85;
      if (progress >= 1) {
        this.scannerWaveTimer = 0;
        this.scannerRing.visible = false;
      } else {
        const radius = 1 + progress * maxR;
        this.scannerRing.scale.setScalar(radius);
        this.scannerRingMat.opacity = (1 - progress) * 0.75;
      }
    }

    if (this.scannerRevealTimer > 0) {
      this.scannerRevealTimer = Math.max(0, this.scannerRevealTimer - dt);
      const show = this.scannerRevealTimer > 0;
      this.pingBeacons.forEach((beacon, id) => {
        const item = this.lootById.get(id);
        beacon.visible = show && Boolean(item && !item.collected && !item.deposited);
        if (beacon.visible) {
          beacon.rotation.y += dt * 3.5;
        }
      });
      this.fuelBeacons.forEach((beacon, id) => {
        const can = this.fuelById.get(id);
        beacon.visible = show && Boolean(can && !can.collected);
        if (beacon.visible) {
          beacon.rotation.y += dt * 3.5;
        }
      });
      if (this.gearBeacon) {
        this.gearBeacon.visible = show && !this.gearCollected;
        if (this.gearBeacon.visible) {
          this.gearBeacon.rotation.y += dt * 4.0;
        }
      }
      if (this.outCallerBeacon) {
        this.outCallerBeacon.visible = show && !this.outCallerFound;
        if (this.outCallerBeacon.visible) {
          this.outCallerBeacon.rotation.y += dt * 4.0;
        }
      }
      for (const fc of this.outForestCoins) {
        fc.beacon.visible = show && !fc.collected;
        if (fc.beacon.visible) {
          fc.beacon.rotation.y += dt * 3.5;
        }
      }
      for (const gen of this.rooftopGenerators) {
        gen.beacon.visible = show && !gen.active;
        if (gen.beacon.visible) {
          gen.beacon.rotation.y += dt * 4.0;
        }
      }
      if (this.cableCarStationBeacon) {
        this.cableCarStationBeacon.visible =
          show && this.rooftopGeneratorsActive >= this.rooftopGeneratorsTotal;
        if (this.cableCarStationBeacon.visible) {
          this.cableCarStationBeacon.rotation.y += dt * 4.2;
        }
      }
      for (const rc of this.rooftopCoins) {
        rc.beacon.visible = show && !rc.collected;
        if (rc.beacon.visible) {
          rc.beacon.rotation.y += dt * 3.5;
        }
      }
      for (const v of this.sewerValves) {
        v.beacon.visible = show && !v.turned;
        if (v.beacon.visible) {
          v.beacon.rotation.y += dt * 4.0;
        }
      }
      if (this.sewerHatchBeacon) {
        this.sewerHatchBeacon.visible = show && this.sewerValvesActive >= this.sewerValvesTotal;
        if (this.sewerHatchBeacon.visible) {
          this.sewerHatchBeacon.rotation.y += dt * 4.2;
        }
      }
      for (const sc of this.sewerCoins) {
        sc.beacon.visible = show && !sc.collected;
        if (sc.beacon.visible) {
          sc.beacon.rotation.y += dt * 3.5;
        }
      }
      for (const rod of this.coreRods) {
        rod.beacon.visible = show && !rod.collected;
        if (rod.beacon.visible) {
          rod.beacon.rotation.y += dt * 4.0;
        }
      }
      if (this.corePodBeacon) {
        this.corePodBeacon.visible = show && this.coreRodsInstalled >= this.coreRodsTotal;
        if (this.corePodBeacon.visible) {
          this.corePodBeacon.rotation.y += dt * 4.2;
        }
      }
      for (const cc of this.coreCoins) {
        cc.beacon.visible = show && !cc.collected;
        if (cc.beacon.visible) {
          cc.beacon.rotation.y += dt * 3.5;
        }
      }
    }
  }

  private updateParticles(dt: number): void {
    if (this.activeParticleCount === 0) return;
    let anyChanged = false;
    for (let i = 0; i < this.maxParticles; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyChanged = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        this.activeParticleCount = Math.max(0, this.activeParticleCount - 1);
        _dummy.position.set(0, -50, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.vy -= 8.5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const s = p.scale * (p.life / p.maxLife);
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.scale.setScalar(s);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
    }
    if (anyChanged) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private rebuildCameraWallBoxes(): void {
    this.cameraWallBoxes = [];
    this.cameraWallBoxesBuilt = true;
    const layout = this.currentLayout;
    if (!layout) return;

    const pushBox = (
      minX: number,
      maxX: number,
      minY: number,
      maxY: number,
      minZ: number,
      maxZ: number,
      pad = 0.18,
    ) => {
      this.cameraWallBoxes.push({
        minX: minX - pad,
        maxX: maxX + pad,
        minY,
        maxY,
        minZ: minZ - pad,
        maxZ: maxZ + pad,
      });
    };

    if (layout.wallSegments.length > 0) {
      for (const ws of layout.wallSegments) {
        pushBox(ws.x - ws.w * 0.5, ws.x + ws.w * 0.5, 0, 3.65, ws.z - ws.d * 0.5, ws.z + ws.d * 0.5);
      }
      for (const p of layout.pillars) {
        pushBox(p.x - 0.28, p.x + 0.28, 0, 3.65, p.z - 0.28, p.z + 0.28, 0.16);
      }
      // Doorway lintel headers (y = 2.52..3.65) remain solid overhead even when doors open
      for (const d of layout.doors) {
        if (Math.abs(Math.sin(d.rotY)) < 0.5) {
          pushBox(d.x - 0.78, d.x + 0.78, 2.52, 3.65, d.z - 0.28, d.z + 0.28, 0.16);
        } else {
          pushBox(d.x - 0.28, d.x + 0.28, 2.52, 3.65, d.z - 0.78, d.z + 0.78, 0.16);
        }
      }
      if (this.elevator.group.visible) {
        pushBox(-2.28, -1.96, 0, 3.35, -2.2, 2.2, 0.14);
        pushBox(1.96, 2.28, 0, 3.35, -2.2, 2.2, 0.14);
        pushBox(-2.2, 2.2, 0, 3.35, -2.28, -1.96, 0.14);
        pushBox(-2.28, 2.28, 3.12, 3.45, -2.28, 2.2, 0.12);
      }
      return;
    }

    if (this.phase === 'lobby') {
      for (const c of layout.colliders) {
        // Skip low reception desk & lounge table so camera orbits smoothly above them
        if (Math.abs(c.minX - -16.75) < 0.05 || Math.abs(c.minX - 15.15) < 0.05) continue;
        const isPerimeter =
          c.maxZ > 8.5 ||
          c.minX < -17.5 ||
          c.maxX > 17.5 ||
          (c.minZ >= -5.5 && c.maxZ <= -4.9);
        pushBox(c.minX, c.maxX, 0, isPerimeter ? 16.0 : 3.9, c.minZ, c.maxZ);
      }
      // Lobby elevator arch headers & cab roofs
      for (const ex of [-12, -6, 0, 6, 12]) {
        pushBox(ex - 2.35, ex + 2.35, 3.05, 4.0, -5.48, -4.92, 0.14);
        pushBox(ex - 2.55, ex + 2.55, 3.1, 3.55, -9.7, -5.0, 0.12);
      }
      return;
    }

    if (this.chapter === 3) {
      // Only perimeter bounds & back wall block camera in the forest so tree trunks don't jitter
      for (const c of layout.colliders) {
        if (c.minZ > 10.4 || c.maxZ < -72.0 || c.maxX < -35.5 || c.minX > 35.5) {
          pushBox(c.minX, c.maxX, 0, 16.0, c.minZ, c.maxZ);
        }
      }
      return;
    }

    if (this.chapter === 6) {
      for (const c of layout.colliders) {
        const isPenthouse = c.minZ >= 15.9 && c.maxZ <= 21.7 && c.minX >= -3.8 && c.maxX <= 3.8;
        const isSkylight = c.minZ >= 1.2 && c.maxZ <= 7.8 && c.minX >= -4.6 && c.maxX <= 4.6;
        const isParapet = c.maxX - c.minX > 20 || c.maxZ - c.minZ > 20;
        const maxY = isPenthouse ? 4.35 : isSkylight ? 0.78 : isParapet ? 1.32 : 2.38;
        pushBox(c.minX, c.maxX, 0, maxY, c.minZ, c.maxZ);
      }
      return;
    }

    if (this.chapter === 7) {
      for (const c of layout.colliders) {
        const isOuter = c.minX < -20.5 || c.maxX > 20.5 || c.maxZ < -27.0 || c.minZ > 19.0;
        const isPillar =
          c.maxX - c.minX < 1.35 &&
          c.maxZ - c.minZ < 1.35 &&
          Math.abs(Math.abs((c.minX + c.maxX) * 0.5) - 6.5) < 0.25;
        const maxY = isOuter ? 16.0 : isPillar ? 4.9 : 3.9;
        pushBox(c.minX, c.maxX, 0, maxY, c.minZ, c.maxZ);
      }
      return;
    }

    if (this.chapter === 8) {
      for (const c of layout.colliders) {
        const isSpire = c.minX >= -1.9 && c.maxX <= 1.9 && c.minZ >= -1.9 && c.maxZ <= 1.9;
        const isStrut =
          c.maxX - c.minX < 1.5 &&
          Math.abs(Math.abs((c.minX + c.maxX) * 0.5) - 9.5) < 0.25;
        const isRocket = c.maxZ <= -22.5 && c.maxX < 2.0 && c.minX > -2.0;
        const isRidge = c.maxX - c.minX > 30 || c.maxZ - c.minZ > 30;
        const maxY = isSpire ? 5.5 : isStrut ? 4.5 : isRocket ? 4.2 : isRidge ? 2.65 : 2.9;
        pushBox(c.minX, c.maxX, 0, maxY, c.minZ, c.maxZ);
      }
      return;
    }
  }

  private raycastSingleCameraRay(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
  ): number {
    let bestT = 1.0;

    // Keep camera under the sewer ceiling mesh in Chapter 7
    if (this.chapter === 7 && this.phase === 'exploring' && dy > 0.001) {
      const maxCeilY = 4.65;
      if (oy < maxCeilY) {
        const tCeil = (maxCeilY - oy) / dy;
        if (tCeil < bestT) bestT = tCeil;
      }
    }

    const ex = ox + dx;
    const ey = oy + dy;
    const ez = oz + dz;
    const segMinX = ox < ex ? ox : ex;
    const segMaxX = ox > ex ? ox : ex;
    const segMinY = oy < ey ? oy : ey;
    const segMaxY = oy > ey ? oy : ey;
    const segMinZ = oz < ez ? oz : ez;
    const segMaxZ = oz > ez ? oz : ez;

    const flatX = Math.abs(dx) < 1e-6;
    const flatY = Math.abs(dy) < 1e-6;
    const flatZ = Math.abs(dz) < 1e-6;
    const invDx = flatX ? 0 : 1 / dx;
    const invDy = flatY ? 0 : 1 / dy;
    const invDz = flatZ ? 0 : 1 / dz;

    const boxes = this.cameraWallBoxes;
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (
        b.maxX < segMinX ||
        b.minX > segMaxX ||
        b.maxZ < segMinZ ||
        b.minZ > segMaxZ ||
        b.maxY < segMinY ||
        b.minY > segMaxY
      ) {
        continue;
      }

      let tMin = -Infinity;
      let tMax = bestT;

      if (flatX) {
        if (ox < b.minX || ox > b.maxX) continue;
      } else {
        let t1 = (b.minX - ox) * invDx;
        let t2 = (b.maxX - ox) * invDx;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
        }
        if (t1 > tMin) tMin = t1;
        if (t2 < tMax) tMax = t2;
        if (tMin > tMax || tMax < 0) continue;
      }

      if (flatY) {
        if (oy < b.minY || oy > b.maxY) continue;
      } else {
        let t1 = (b.minY - oy) * invDy;
        let t2 = (b.maxY - oy) * invDy;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
        }
        if (t1 > tMin) tMin = t1;
        if (t2 < tMax) tMax = t2;
        if (tMin > tMax || tMax < 0) continue;
      }

      if (flatZ) {
        if (oz < b.minZ || oz > b.maxZ) continue;
      } else {
        let t1 = (b.minZ - oz) * invDz;
        let t2 = (b.maxZ - oz) * invDz;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
        }
        if (t1 > tMin) tMin = t1;
        if (t2 < tMax) tMax = t2;
        if (tMin > tMax || tMax < 0) continue;
      }

      if (tMin >= 0) {
        if (tMin < bestT) bestT = tMin;
      } else {
        // Origin inside padded margin: block only if ray heads inward past the nearest face
        const penX = Math.min(ox - b.minX, b.maxX - ox);
        const penZ = Math.min(oz - b.minZ, b.maxZ - oz);
        const inward =
          penX < penZ
            ? dx * (ox - b.minX < b.maxX - ox ? -1 : 1) < 0
            : dz * (oz - b.minZ < b.maxZ - oz ? -1 : 1) < 0;
        if (inward) return 0;
      }
    }

    // Closed doors in grid levels also block camera so players cannot peek behind closed doors
    if (this.currentLayout && this.currentLayout.doors.length > 0) {
      const doors = this.currentLayout.doors;
      for (let i = 0; i < doors.length; i++) {
        const d = doors[i];
        if (d.isOpen) continue;
        const c = d.collider;
        const bMinX = c.minX - 0.16;
        const bMaxX = c.maxX + 0.16;
        const bMinZ = c.minZ - 0.16;
        const bMaxZ = c.maxZ + 0.16;
        if (bMaxX < segMinX || bMinX > segMaxX || bMaxZ < segMinZ || bMinZ > segMaxZ || 2.85 < segMinY) {
          continue;
        }

        let tMin = -Infinity;
        let tMax = bestT;

        if (flatX) {
          if (ox < bMinX || ox > bMaxX) continue;
        } else {
          let t1 = (bMinX - ox) * invDx;
          let t2 = (bMaxX - ox) * invDx;
          if (t1 > t2) {
            const tmp = t1;
            t1 = t2;
            t2 = tmp;
          }
          if (t1 > tMin) tMin = t1;
          if (t2 < tMax) tMax = t2;
          if (tMin > tMax || tMax < 0) continue;
        }

        if (flatY) {
          if (oy < 0 || oy > 2.85) continue;
        } else {
          let t1 = -oy * invDy;
          let t2 = (2.85 - oy) * invDy;
          if (t1 > t2) {
            const tmp = t1;
            t1 = t2;
            t2 = tmp;
          }
          if (t1 > tMin) tMin = t1;
          if (t2 < tMax) tMax = t2;
          if (tMin > tMax || tMax < 0) continue;
        }

        if (flatZ) {
          if (oz < bMinZ || oz > bMaxZ) continue;
        } else {
          let t1 = (bMinZ - oz) * invDz;
          let t2 = (bMaxZ - oz) * invDz;
          if (t1 > t2) {
            const tmp = t1;
            t1 = t2;
            t2 = tmp;
          }
          if (t1 > tMin) tMin = t1;
          if (t2 < tMax) tMax = t2;
          if (tMin > tMax || tMax < 0) continue;
        }

        if (tMin >= 0) {
          if (tMin < bestT) bestT = tMin;
        } else {
          const penX = Math.min(ox - bMinX, bMaxX - ox);
          const penZ = Math.min(oz - bMinZ, bMaxZ - oz);
          const inward =
            penX < penZ
              ? dx * (ox - bMinX < bMaxX - ox ? -1 : 1) < 0
              : dz * (oz - bMinZ < bMaxZ - oz ? -1 : 1) < 0;
          if (inward) return 0;
        }
      }
    }

    return bestT;
  }

  private raycastCameraSpringArm(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    totalDist: number,
  ): number {
    if (totalDist < 0.001) return totalDist;
    if (this.creatorNoclip && this.phase === 'exploring') return totalDist;

    let bestT = this.raycastSingleCameraRay(ox, oy, oz, dx, dy, dz);

    // Multi-probe frustum cone cast prevents diagonal near-plane corner clipping against walls & jambs
    const invLen = 1 / totalDist;
    const ux = dx * invLen;
    const uy = dy * invLen;
    const uz = dz * invLen;
    const hr = Math.hypot(ux, uz);
    const rx = hr > 1e-4 ? -uz / hr : 1;
    const rz = hr > 1e-4 ? ux / hr : 0;
    const upX = hr > 1e-4 ? -uy * rz : 0;
    const upY = hr;
    const upZ = hr > 1e-4 ? uy * rx : 0;

    const spreadR = Math.min(0.32, Math.max(0.18, totalDist * 0.065));
    const spreadU = Math.min(0.22, Math.max(0.12, totalDist * 0.045));

    const tL = this.raycastSingleCameraRay(ox, oy, oz, dx - rx * spreadR, dy, dz - rz * spreadR);
    if (tL < bestT) bestT = tL;
    const tR = this.raycastSingleCameraRay(ox, oy, oz, dx + rx * spreadR, dy, dz + rz * spreadR);
    if (tR < bestT) bestT = tR;
    const tD = this.raycastSingleCameraRay(
      ox,
      oy,
      oz,
      dx - upX * spreadU,
      dy - upY * spreadU,
      dz - upZ * spreadU,
    );
    if (tD < bestT) bestT = tD;
    const tU = this.raycastSingleCameraRay(
      ox,
      oy,
      oz,
      dx + upX * spreadU,
      dy + upY * spreadU,
      dz + upZ * spreadU,
    );
    if (tU < bestT) bestT = tU;

    if (bestT >= 0.9999) return totalDist;
    return Math.max(0.08, bestT * totalDist - 0.08);
  }

  private updateCamera(dt: number): void {
    const baseFov = this.cameraMode === 'visor' ? 72 : 54;
    if (this.phase !== 'cutscene') {
      this.cutsceneFovOffset = THREE.MathUtils.damp(this.cutsceneFovOffset, 0, 7.0, dt);
    }
    const targetFov = baseFov + this.cutsceneFovOffset;
    if (Math.abs(this.camera.fov - targetFov) > 0.03) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7.5, dt);
      this.camera.updateProjectionMatrix();
    }

    let stepRoll = 0;
    if (this.cameraMode === 'visor' || this.phase === 'cutscene') {
      if (this.sewerCeilingMesh) {
        this.sewerCeilingMesh.visible = true;
      }
      const isCutscene = this.phase === 'cutscene';
      const speed = Math.hypot(this.playerVel.x, this.playerVel.z);
      const bobActive = speed > 0.4 && this.playerGrounded && !isCutscene;
      if (isCutscene) {
        const isWalking = this.cutsceneHandMode === 'walk' && this.cutsceneWalkSpeed > 0.5;
        this.cutsceneStepWeight = THREE.MathUtils.damp(this.cutsceneStepWeight, isWalking ? 1 : 0, 9, dt);
        if (this.cutsceneStepWeight > 0.01) {
          this.cutsceneWalkPhase += dt * Math.max(2.6, this.cutsceneWalkSpeed) * 2.1;
        }
      }
      const bobY = bobActive
        ? Math.abs(Math.sin(this.headBobPhase)) * 0.044
        : isCutscene
          ? Math.abs(Math.sin(this.cutsceneWalkPhase)) * 0.032 * this.cutsceneStepWeight
          : 0;
      const bobX = bobActive
        ? Math.cos(this.headBobPhase * 0.5) * 0.024
        : isCutscene
          ? Math.cos(this.cutsceneWalkPhase * 0.5) * 0.018 * this.cutsceneStepWeight
          : 0;
      stepRoll = isCutscene
        ? Math.sin(this.cutsceneWalkPhase * 0.5) * 0.011 * this.cutsceneStepWeight
        : 0;
      const eyeBase = isCutscene ? this.cutsceneCollapseEyeY : this.playerPos.y + 1.56;
      const breathY = isCutscene
        ? Math.sin(this.cutsceneElapsed * 1.9) * 0.0055 + Math.cos(this.cutsceneElapsed * 0.85) * 0.003
        : 0;
      const eyeY = eyeBase + bobY + breathY;
      const rightX = Math.cos(this.lookYaw);
      const rightZ = -Math.sin(this.lookYaw);

      this.camera.position.set(
        this.playerPos.x + rightX * bobX,
        eyeY,
        this.playerPos.z + rightZ * bobX,
      );

      const cosPitch = Math.cos(this.lookPitch);
      _camTarget.set(
        this.playerPos.x + rightX * bobX + Math.sin(this.lookYaw) * cosPitch * 8,
        eyeY + Math.sin(this.lookPitch) * 8,
        this.playerPos.z + rightZ * bobX + Math.cos(this.lookYaw) * cosPitch * 8,
      );
      if (isCutscene) {
        this.player.group.position.set(this.playerPos.x, eyeBase - 1.56, this.playerPos.z);
        this.player.group.rotation.y = this.lookYaw;
        this.player.flashlightTarget.position.set(
          0,
          1.48 + Math.sin(this.lookPitch) * 10,
          Math.cos(this.lookPitch) * 10,
        );
        this.updateFirstPersonArms(dt);
      }
    } else {
      const baseRadius = this.phase === 'descending' ? 9.8 : 13.6;
      const orbitRadius = baseRadius * this.thirdPersonZoom;
      const horizDist = Math.cos(this.thirdPersonPitch) * orbitRadius;
      const vertHeight = Math.sin(this.thirdPersonPitch) * orbitRadius;
      const closeBlend = THREE.MathUtils.clamp((1.0 - this.thirdPersonZoom) / 0.64, 0, 1);
      const targetY = this.playerPos.y + THREE.MathUtils.lerp(0.85, 1.32, closeBlend);
      const ox = this.playerPos.x;
      const oy = targetY;
      const oz = this.playerPos.z;
      const dx = -Math.sin(this.lookYaw) * horizDist;
      const dy = vertHeight;
      const dz = -Math.cos(this.lookYaw) * horizDist;

      let safeDist = orbitRadius;
      if ((this.phase === 'exploring' || this.phase === 'lobby') && this.currentLayout) {
        if (!this.cameraWallBoxesBuilt) {
          this.rebuildCameraWallBoxes();
        }
        safeDist = this.raycastCameraSpringArm(ox, oy, oz, dx, dy, dz, orbitRadius);
      }

      if (safeDist <= this.cameraSpringDist) {
        this.cameraSpringDist = safeDist;
      } else {
        this.cameraSpringDist = THREE.MathUtils.damp(this.cameraSpringDist, safeDist, 9, dt);
      }

      const ratio = orbitRadius > 0.001 ? this.cameraSpringDist / orbitRadius : 1;
      const rawCamY = oy + dy * ratio;
      const clampedCamY = Math.max(this.playerPos.y + 0.38, rawCamY);
      const hasShake = this.shakeIntensity > 0.005;
      _camDesired.set(ox + dx * ratio, clampedCamY, oz + dz * ratio);
      if (hasShake) {
        _camDesired.x += (Math.random() - 0.5) * this.shakeIntensity;
        _camDesired.y += (Math.random() - 0.5) * this.shakeIntensity;
      }
      if (
        (hasShake || clampedCamY !== rawCamY) &&
        (this.phase === 'exploring' || this.phase === 'lobby') &&
        this.currentLayout
      ) {
        const fx = _camDesired.x - ox;
        const fy = _camDesired.y - oy;
        const fz = _camDesired.z - oz;
        const fDist = Math.hypot(fx, fy, fz);
        const fSafe = this.raycastCameraSpringArm(ox, oy, oz, fx, fy, fz, fDist);
        if (fSafe < fDist && fDist > 0.001) {
          const fr = fSafe / fDist;
          _camDesired.set(ox + fx * fr, oy + fy * fr, oz + fz * fr);
        }
      }
      _camTarget.set(ox, oy, oz);

      this.camera.position.copy(_camDesired);
      if (this.sewerCeilingMesh) {
        this.sewerCeilingMesh.visible = this.camera.position.y <= 4.75;
      }
    }

    if ((this.cameraMode === 'visor' || this.phase === 'cutscene') && this.shakeIntensity > 0.005) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity;
    }
    this.camera.lookAt(_camTarget);
    const totalRoll = (this.phase === 'cutscene' ? this.cutsceneCollapseRoll : 0) + stepRoll;
    if (Math.abs(totalRoll) > 0.0005) {
      this.camera.rotateZ(totalRoll);
    }
  }

  private computeNearbyPrompt(): string | null {
    if (this.phase !== 'exploring' || !this.currentLayout) return null;

    const canInteractDoor = (door: DoorInstance | null): boolean => {
      if (!door) return false;
      if (door.locked) {
        return Boolean(this.getClassDef().masterKey || this.hasHiddenKey);
      }
      return !door.isOpen;
    };

    if (this.chapter === 4) {
      const bp = this.currentLayout.banquetPos;
      if (
        bp &&
        Math.abs(this.playerPos.x - bp.x) < 2.6 &&
        this.playerPos.z > bp.z - 5.2 &&
        this.playerPos.z < bp.z + 2.2 &&
        (this.powerRestored || this.leversPulled === 0)
      ) {
        return '[E]';
      }
      if (
        this.findNearestBreaker(2.7) ||
        this.findNearestCoin(2.35) ||
        this.findNearestDrawer(2.25) ||
        canInteractDoor(this.findNearestDoor(2.55))
      ) {
        return '[E]';
      }
      return null;
    }

    if (this.chapter === 3) {
      if (!this.outCallerFound && this.outCallerRig) {
        const distCaller = Math.hypot(
          this.playerPos.x - this.outCallerPos.x,
          this.playerPos.z - this.outCallerPos.z,
        );
        if (distCaller < 3.4) return '[E]';
      }
      for (const fc of this.outForestCoins) {
        if (!fc.collected && Math.hypot(fc.x - this.playerPos.x, fc.z - this.playerPos.z) < 2.55) {
          return '[E]';
        }
      }
      return null;
    }

    if (this.chapter === 6) {
      if (
        this.rooftopGeneratorsActive >= this.rooftopGeneratorsTotal &&
        Math.abs(this.playerPos.x) < 2.6 &&
        this.playerPos.z < -23.5
      ) {
        return '[E]';
      }
      for (const gen of this.rooftopGenerators) {
        if (
          !gen.active &&
          gen.crankCooldown <= 0 &&
          Math.hypot(gen.x - this.playerPos.x, gen.z - this.playerPos.z) < 3.1
        ) {
          return '[E]';
        }
      }
      for (const rc of this.rooftopCoins) {
        if (!rc.collected && Math.hypot(rc.x - this.playerPos.x, rc.z - this.playerPos.z) < 2.55) {
          return '[E]';
        }
      }
      return null;
    }

    if (this.chapter === 7) {
      if (
        this.sewerValvesActive >= this.sewerValvesTotal &&
        Math.abs(this.playerPos.x) < 2.6 &&
        this.playerPos.z < -22.2
      ) {
        return '[E]';
      }
      for (const v of this.sewerValves) {
        if (!v.turned && Math.hypot(v.x - this.playerPos.x, v.z - this.playerPos.z) < 2.8) {
          return '[E]';
        }
      }
      for (const sc of this.sewerCoins) {
        if (!sc.collected && Math.hypot(sc.x - this.playerPos.x, sc.z - this.playerPos.z) < 2.55) {
          return '[E]';
        }
      }
      return null;
    }

    if (this.chapter === 8) {
      if (
        this.coreRodsInstalled >= this.coreRodsTotal &&
        Math.hypot(this.playerPos.x, this.playerPos.z + 21.2) < 3.0
      ) {
        return '[E]';
      }
      if (this.coreRodsCarried > 0 && Math.hypot(this.playerPos.x, this.playerPos.z) < 3.6) {
        return '[E]';
      }
      for (const rod of this.coreRods) {
        if (!rod.collected && Math.hypot(rod.x - this.playerPos.x, rod.z - this.playerPos.z) < 2.75) {
          return '[E]';
        }
      }
      for (const cc of this.coreCoins) {
        if (!cc.collected && Math.hypot(cc.x - this.playerPos.x, cc.z - this.playerPos.z) < 2.55) {
          return '[E]';
        }
      }
      return null;
    }

    if (this.chapter === 2) {
      if (this.cabinetMotion !== null) return null;
      if (this.hidingCabinetId !== null) return '[E]';
      const lp = this.currentLayout.ladderPos;
      if (lp && Math.hypot(lp.x - this.playerPos.x, lp.z - this.playerPos.z) < 2.55) {
        return '[E]';
      }
      if (this.bandageCount > 0 && this.findNearestDownedTeammate(2.6)) {
        return '[E]';
      }
      if (
        this.findNearestCoin(2.35) ||
        this.findNearestHideCabinet(2.4) ||
        this.findNearestDrawer(2.25) ||
        canInteractDoor(this.findNearestDoor(2.55))
      ) {
        return '[E]';
      }
      return null;
    }

    if (this.chapter === 5) {
      const inElev = this.isPlayerInElevator();
      const fuelQ = this.currentLayout.fuelQuota ?? this.currentLayout.quota;
      const fuelMet = this.fuelDelivered >= fuelQ;

      if (
        inElev &&
        ((this.gearCollected && !this.gearInstalled) ||
          this.fuelCarried > 0 ||
          (this.gearInstalled && fuelMet))
      ) {
        return '[E]';
      }
      if (
        this.isNearHiddenGear(2.45) ||
        this.findNearestCoin(2.35) ||
        this.findNearestFuelCan(2.4) ||
        this.findNearestDrawer(2.25) ||
        canInteractDoor(this.findNearestDoor(2.35))
      ) {
        return '[E]';
      }
      return null;
    }

    const inElev = this.isPlayerInElevator();
    const quotaMet = this.deliveredValue >= this.currentLayout.quota;
    if (inElev && (this.carriedItems.length > 0 || quotaMet)) {
      return '[E]';
    }
    if (
      this.findNearestCoin(2.35) ||
      this.findNearestLoot(2.4) ||
      this.findNearestDrawer(2.25) ||
      canInteractDoor(this.findNearestDoor(2.35))
    ) {
      return '[E]';
    }
    return null;
  }

  private emitHud(): void {
    const quota = this.currentLayout?.quota ?? 180;
    const fuelQuota = this.currentLayout?.fuelQuota ?? 100;
    const scannerActive = this.scannerRevealTimer > 0;

    if (this.exploredCellKeys.size !== this.cachedExploredSize) {
      this.cachedExploredSize = this.exploredCellKeys.size;
      const cells: Array<{ gx: number; gz: number }> = [];
      this.exploredCellKeys.forEach((k) => {
        const commaIdx = k.indexOf(',');
        const gx = Number(k.slice(0, commaIdx));
        const gz = Number(k.slice(commaIdx + 1));
        cells.push({ gx, gz });
      });
      this.cachedExploredCells = cells;
    }
    const exploredCells = this.cachedExploredCells;

    const lootBlips = scannerActive ? ([] as Array<{ x: number; z: number; color: string }>) : EMPTY_LOOT_BLIPS;
    if (scannerActive && this.currentLayout) {
      for (const item of this.currentLayout.loot) {
        if (!item.collected && !item.deposited) {
          lootBlips.push({
            x: item.x,
            z: item.z,
            color: LOOT_DEFS[item.type].color,
          });
        }
      }
      if (this.chapter === 3) {
        if (!this.outCallerFound) {
          lootBlips.push({
            x: this.outCallerPos.x,
            z: this.outCallerPos.z,
            color: '#22d3ee',
          });
        }
        for (const fc of this.outForestCoins) {
          if (!fc.collected) {
            lootBlips.push({
              x: fc.x,
              z: fc.z,
              color: '#facc15',
            });
          }
        }
      }
      if (this.chapter === 5) {
        for (const can of this.currentLayout.fuelCans ?? []) {
          if (!can.collected) {
            lootBlips.push({
              x: can.x,
              z: can.z,
              color: '#4ade80',
            });
          }
        }
        if (this.currentLayout.gearPos && !this.gearCollected) {
          lootBlips.push({
            x: this.currentLayout.gearPos.x,
            z: this.currentLayout.gearPos.z,
            color: '#facc15',
          });
        }
      }
      if (this.chapter === 6) {
        for (const gen of this.rooftopGenerators) {
          if (!gen.active) {
            lootBlips.push({
              x: gen.x,
              z: gen.z,
              color: '#38bdf8',
            });
          }
        }
        if (this.rooftopGeneratorsActive >= this.rooftopGeneratorsTotal) {
          lootBlips.push({
            x: 0,
            z: -26.2,
            color: '#4ade80',
          });
        }
        for (const rc of this.rooftopCoins) {
          if (!rc.collected) {
            lootBlips.push({
              x: rc.x,
              z: rc.z,
              color: '#facc15',
            });
          }
        }
      }
      if (this.chapter === 7) {
        for (const v of this.sewerValves) {
          if (!v.turned) {
            lootBlips.push({ x: v.x, z: v.z, color: '#38bdf8' });
          }
        }
        if (this.sewerValvesActive >= this.sewerValvesTotal) {
          lootBlips.push({ x: 0, z: -24.5, color: '#4ade80' });
        }
        for (const sc of this.sewerCoins) {
          if (!sc.collected) {
            lootBlips.push({ x: sc.x, z: sc.z, color: '#facc15' });
          }
        }
      }
      if (this.chapter === 8) {
        for (const rod of this.coreRods) {
          if (!rod.collected) {
            lootBlips.push({ x: rod.x, z: rod.z, color: '#38bdf8' });
          }
        }
        if (this.coreRodsCarried > 0) {
          lootBlips.push({ x: 0, z: 0, color: '#fb923c' });
        }
        if (this.coreRodsInstalled >= this.coreRodsTotal) {
          lootBlips.push({ x: 0, z: -22.2, color: '#4ade80' });
        }
        for (const cc of this.coreCoins) {
          if (!cc.collected) {
            lootBlips.push({ x: cc.x, z: cc.z, color: '#facc15' });
          }
        }
      }
    }

      if (this.cachedUnlockedClassesSize !== this.unlockedClasses.size) {
        this.cachedUnlockedClassesSize = this.unlockedClasses.size;
        this.cachedUnlockedClasses = Array.from(this.unlockedClasses);
      }
      if (this.cachedClearedChaptersSize !== this.clearedChapters.size) {
        this.cachedClearedChaptersSize = this.clearedChapters.size;
        this.cachedClearedChapters = Array.from(this.clearedChapters).sort((a, b) => a - b);
      }
      if (this.cachedEarnedBadgesSize !== this.earnedBadges.size) {
        this.cachedEarnedBadgesSize = this.earnedBadges.size;
        this.cachedEarnedBadges = Array.from(this.earnedBadges);
      }

      let carriedKey = '';
      for (let i = 0; i < this.carriedItems.length; i++) {
        carriedKey += `${this.carriedItems[i].id},`;
      }
      if (carriedKey !== this.cachedCarriedKey) {
        this.cachedCarriedKey = carriedKey;
        this.cachedCarriedHudItems = this.carriedItems.map((it) => ({
          id: it.id,
          type: it.type,
          name: it.name,
          value: it.value,
          color:
            it.mutation !== 'normal'
              ? `#${MUTATION_DEFS[it.mutation].tintHex.toString(16).padStart(6, '0')}`
              : LOOT_DEFS[it.type].color,
        }));
      }

      this.onHudUpdate({
        phase: this.phase,
        chapter: this.chapter,
        floor: this.floor,
        stamina: Math.round(this.stamina),
        maxStamina: this.getClassDef().staminaMax,
        deliveredValue: this.deliveredValue,
        floorQuota: quota,
        quotaMet:
          this.chapter === 8
            ? this.coreRodsInstalled >= this.coreRodsTotal
            : this.chapter === 7
              ? this.sewerValvesActive >= this.sewerValvesTotal
              : this.chapter === 6
                ? this.rooftopGeneratorsActive >= this.rooftopGeneratorsTotal
                : this.chapter === 5
                  ? this.gearInstalled && this.fuelDelivered >= fuelQuota
                  : this.deliveredValue >= quota,
        credits: this.credits,
        classCoins: this.classCoins,
        reviveTickets: this.reviveTickets,
        selectedClass: this.selectedClass,
        unlockedClasses: this.cachedUnlockedClasses,
        creatorVerified: this.creatorVerified,
        creatorEvil: this.creatorEvil,
        creatorGodMode: this.creatorGodMode,
        creatorNoclip: this.creatorNoclip,
        creatorMaxFlashlight: this.creatorMaxFlashlight,
        creatorTimeFreeze: this.creatorTimeFreeze,
        creatorCrucifixAura: this.creatorCrucifixAura,
        creatorAutoMagnet: this.creatorAutoMagnet,
        creatorXray: this.creatorXray,
        creatorLuckBoost: this.creatorLuckBoost,
        creatorSpeedMult: this.creatorSpeedMult,
        totalScore: this.totalScore,
        bestFloor: this.bestFloor,
        hasHiddenKey: this.hasHiddenKey,
        crucifixCount: this.crucifixCount,
        bandageCount: this.bandageCount,
        equippedItem: this.equippedItem,
        floorBanner: this.floorBannerTimer > 0,
        lobbyTargetChapter: this.getLobbyTargetChapter(),
        cutsceneSubtitle: this.cutsceneSubtitle,
        cutsceneTitleCard: this.cutsceneTitleCard,
        cutsceneBlackout: this.cutsceneBlackout,
        cutsceneInstantBlackout: this.cutsceneInstantBlackout,
        cutsceneInteractive: this.cutsceneInteractive,
        cutsceneVignette: this.cutsceneVignette,
        cutsceneImpactFlash: this.cutsceneImpactFlash,
        deathEncroachProgress: this.deathEncroachProgress,
        deathSkullProgress:
          this.phase === 'cutscene' && this.cutsceneMode === 'death'
            ? this.deathSkullProgress
            : 0,
        carriedItems: this.cachedCarriedHudItems,
        maxCarry: this.getMaxCarry(),
        inElevator: this.isPlayerInElevator(),
        cartDistanceKm: Number(this.cartDistanceKm.toFixed(1)),
        cartTargetKm: OUT_HOTEL_TARGET_KM,
        cartSpeedKmh: Math.round(this.cartSpeed * 2.2),
        cartMounted: this.cartMounted,
        airfieldArrived: this.airfieldArrived,
        outCallerFound: this.outCallerFound,
        outCoinsCollected: this.outCoinsCollected,
        outCoinsTotal: this.outCoinsTotal,
        leversPulled: this.leversPulled,
        leversTotal: 3,
        powerRestored: this.powerRestored,
        gearCollected: this.gearCollected,
        gearInstalled: this.gearInstalled,
        fuelDelivered: this.fuelDelivered,
        fuelQuota,
        fuelCarried: this.fuelCarried,
        rooftopGeneratorsActive: this.rooftopGeneratorsActive,
        rooftopGeneratorsTotal: this.rooftopGeneratorsTotal,
        rooftopWarmth: Math.round(this.rooftopWarmth),
        rooftopWindActive: this.rooftopWindActive,
        rooftopCoinsCollected: this.rooftopCoinsCollected,
        rooftopCoinsTotal: this.rooftopCoinsTotal,
        sewerValvesActive: this.sewerValvesActive,
        sewerValvesTotal: this.sewerValvesTotal,
        sewerToxicity: Math.round(this.sewerToxicity),
        sewerCoinsCollected: this.sewerCoinsCollected,
        sewerCoinsTotal: this.sewerCoinsTotal,
        coreRodsCarried: this.coreRodsCarried,
        coreRodsInstalled: this.coreRodsInstalled,
        coreRodsTotal: this.coreRodsTotal,
        coreStability: Math.round(this.coreStability),
        coreCoinsCollected: this.coreCoinsCollected,
        coreCoinsTotal: this.coreCoinsTotal,
        nearbyPrompt: this.computeNearbyPrompt(),
        cameraMode: this.cameraMode,
        cameraSensitivity: Number(this.cameraSensitivity.toFixed(2)),
        muted: shaftAudio.isMuted(),
        scannerCooldown: Number(this.scannerCooldown.toFixed(1)),
        upgrades: this.cachedUpgradesSnapshot,
        upgradeCosts: this.getUpgradeCosts(),
        gameOverReason: this.gameOverReason,
        endingTitle: this.endingTitle,
        endingVariantLabel: this.endingVariantLabel,
        endingEpilogue: this.endingEpilogue,
        endingRank: this.endingRank,
        toastMessage: this.toastMessage,
        clearedChapters: this.cachedClearedChapters,
        earnedBadges: this.cachedEarnedBadges,
        featuredBadgeId: this.featuredBadgeId,
      minimap: {
        playerX: this.playerPos.x,
        playerZ: this.playerPos.z,
        playerYaw: this.playerYaw,
        exploredCells,
        lootBlips,
        scannerActive,
      },
      multiplayer: this.mp.getHudState(),
    });

    const metaSig = `${this.chapter}:${this.floor}:${this.phase}`;
    if (metaSig !== this.lastSyncedMetaSig) {
      this.lastSyncedMetaSig = metaSig;
      if (this.mp.isConnected()) {
        this.mp.updateLocalTransform(this.buildLocalTransformPayload(), true);
      }
    }
  }

  private flushPendingWorldEvents(): void {
    if (!this.currentLayout || this.pendingSyncedEvents.length === 0) return;
    const queued = this.pendingSyncedEvents;
    this.pendingSyncedEvents = [];
    this.applySyncedWorldEvents(queued);
  }

  private applySyncedWorldEvents(events: SyncedWorldEvent[]): void {
    if (!this.currentLayout) {
      for (const ev of events) {
        const floorTag = ev.chapter === 2 ? 0 : ev.floor;
        const dupIdx = this.pendingSyncedEvents.findIndex(
          (p) => p.chapter === ev.chapter && (p.chapter === 2 ? 0 : p.floor) === floorTag && p.key === ev.key,
        );
        if (dupIdx >= 0) {
          this.pendingSyncedEvents[dupIdx] = ev;
        } else {
          if (this.pendingSyncedEvents.length >= 400) this.pendingSyncedEvents.shift();
          this.pendingSyncedEvents.push(ev);
        }
      }
      return;
    }

    const myId = this.mp.getHudState().playerId;
    let dirty = false;

    for (const ev of events) {
      if (ev.actorId && ev.actorId === myId) continue;
      if (ev.chapter !== this.chapter) continue;
      if (this.chapter !== 2 && ev.floor !== this.floor) continue;

      const actorEntry = ev.actorId ? this.remoteAvatars.get(ev.actorId) : undefined;
      if (actorEntry) {
        const gestureKind: 'door' | 'drawer' | 'pickup' | null =
          ev.kind === 'door' || ev.kind === 'breaker' || ev.kind === 'generator' || ev.kind === 'valve'
            ? 'door'
            : ev.kind === 'drawer'
              ? 'drawer'
              : ev.kind === 'loot' || ev.kind === 'coin' || ev.kind === 'fuel' || ev.kind === 'gear' || ev.kind === 'core_rod'
                ? 'pickup'
                : null;
        if (gestureKind) {
          actorEntry.handActionType = gestureKind;
          actorEntry.handActionDuration =
            gestureKind === 'drawer' ? 0.5 : gestureKind === 'door' ? 0.44 : 0.38;
          actorEntry.handActionTimer = actorEntry.handActionDuration;
        }
      }

      if (ev.kind === 'door') {
        const id = Number(ev.payload.id);
        const entry = this.doorRigs.get(id);
        if (entry) {
          if (ev.payload.locked === false && entry.inst.locked) {
            entry.inst.locked = false;
            if (entry.rig.lockMesh) entry.rig.lockMesh.visible = false;
          }
          if (typeof ev.payload.isOpen === 'boolean') {
            entry.inst.isOpen = ev.payload.isOpen;
          }
          this.activeAnimatingDoors.add(id);
          dirty = true;
        }
      } else if (ev.kind === 'drawer') {
        const id = Number(ev.payload.id);
        const entry = this.drawerRigs.get(id);
        if (entry && !entry.inst.opened) {
          entry.inst.opened = true;
          this.activeAnimatingDrawers.add(id);
          if (entry.inst.hasKey) {
            entry.inst.keyTaken = true;
            entry.rig.keyMesh.visible = false;
          }
          if (entry.inst.containedCoins > 0) {
            entry.inst.containedCoins = 0;
            entry.rig.coinMesh.visible = false;
          }
          if (entry.inst.containedLootId !== null) {
            const item = this.lootById.get(entry.inst.containedLootId);
            if (item && !item.collected) {
              item.revealed = true;
              const mesh = this.lootMeshes.get(item.id);
              if (mesh) mesh.visible = true;
            }
          }
          dirty = true;
        }
      } else if (ev.kind === 'coin') {
        const id = Number(ev.payload.id);
        const coin = this.coinById.get(id);
        if (coin && !coin.collected) {
          coin.collected = true;
          const mesh = this.coinMeshes.get(id);
          if (mesh) mesh.visible = false;
          dirty = true;
        }
      } else if (ev.kind === 'loot') {
        const id = Number(ev.payload.id);
        const item = this.lootById.get(id);
        if (item && !item.collected) {
          item.collected = true;
          const mesh = this.lootMeshes.get(id);
          if (mesh) mesh.visible = false;
          const beacon = this.pingBeacons.get(id);
          if (beacon) beacon.visible = false;
          dirty = true;
        }
      } else if (ev.kind === 'fuel') {
        const id = Number(ev.payload.id);
        const can = this.fuelById.get(id);
        if (can && !can.collected) {
          can.collected = true;
          const mesh = this.fuelMeshes.get(id);
          if (mesh) mesh.visible = false;
          const beacon = this.fuelBeacons.get(id);
          if (beacon) beacon.visible = false;
          dirty = true;
        }
      } else if (ev.kind === 'gear') {
        if (!this.gearCollected) {
          this.gearCollected = true;
          if (this.gearRig) this.gearRig.group.visible = false;
          if (this.gearBeacon) this.gearBeacon.visible = false;
          dirty = true;
        }
      } else if (ev.kind === 'breaker') {
        const id = Number(ev.payload.id);
        const entry = this.breakerRigs.get(id);
        if (entry && !entry.inst.pulled) {
          entry.inst.pulled = true;
          this.leversPulled += 1;
          entry.rig.indicatorMat.color.setHex(0x86efac);
          entry.rig.indicatorMat.emissive.setHex(0x22c55e);
          entry.rig.beaconLight.color.setHex(0x22c55e);
          entry.rig.beaconLight.intensity = 9.5;
          if (this.currentLayout.lamps[entry.inst.id - 1]) {
            this.currentLayout.lamps[entry.inst.id - 1].baseIntensity = 14;
          }
          if (this.leversPulled >= 3 && !this.powerRestored) {
            this.restoreBlackoutPower(true);
          }
          dirty = true;
        }
      } else if (ev.kind === 'generator') {
        const id = Number(ev.payload.id);
        const gen = this.rooftopGenerators.find((g) => g.id === id);
        if (gen && !gen.active) {
          gen.active = true;
          gen.crankProgress = 3;
          this.rooftopGeneratorsActive += 1;
          gen.rig.leverPivot.rotation.z = 0.65;
          gen.rig.beaconMat.color.setHex(0x4ade80);
          gen.rig.beaconMat.emissive.setHex(0x22c55e);
          gen.rig.beaconLight.color.setHex(0x22c55e);
          gen.rig.beaconLight.intensity = 9.0;
          const lamp = this.currentLayout.lamps[gen.id + 1];
          if (lamp) {
            lamp.warmColor = 0x22c55e;
            lamp.baseIntensity = 16;
          }
          gen.beacon.visible = false;
          if (this.rooftopGeneratorsActive >= this.rooftopGeneratorsTotal && this.cableCarRig) {
            this.cableCarRig.statusMat.color.setHex(0x4ade80);
            this.cableCarRig.statusMat.emissive.setHex(0x22c55e);
          }
          dirty = true;
        }
      } else if (ev.kind === 'valve') {
        const id = Number(ev.payload.id);
        const v = this.sewerValves.find((item) => item.id === id);
        if (v && !v.turned) {
          v.turned = true;
          this.sewerValvesActive += 1;
          v.rig.wheelPivot.rotation.z = Math.PI * 1.5;
          v.rig.statusMat.color.setHex(0x86efac);
          v.rig.statusMat.emissive.setHex(0x22c55e);
          v.rig.beaconLight.color.setHex(0x22c55e);
          v.rig.beaconLight.intensity = 7.5;
          const lampIdx = v.id <= 2 ? v.id : v.id + 1;
          const lamp = this.currentLayout.lamps[lampIdx];
          if (lamp) {
            lamp.warmColor = 0x22c55e;
            lamp.baseIntensity = 15;
          }
          v.beacon.visible = false;
          dirty = true;
        }
      } else if (ev.kind === 'core_rod') {
        if (ev.payload.action === 'pickup') {
          const id = Number(ev.payload.id);
          const rod = this.coreRods.find((r) => r.id === id);
          if (rod && !rod.collected) {
            rod.collected = true;
            rod.mesh.visible = false;
            rod.beacon.visible = false;
            dirty = true;
          }
        } else if (ev.payload.action === 'install') {
          const nextInstalled = Math.max(
            this.coreRodsInstalled,
            Math.min(this.coreRodsTotal, Math.round(Number(ev.payload.installed) || 0)),
          );
          if (nextInstalled > this.coreRodsInstalled) {
            const before = this.coreRodsInstalled;
            this.coreRodsInstalled = nextInstalled;
            for (let i = before; i < this.coreRodsInstalled; i++) {
              const sock = this.coreSocketMeshes[i];
              if (sock && sock.material instanceof THREE.MeshStandardMaterial) {
                sock.material = new THREE.MeshStandardMaterial({
                  color: 0x38bdf8,
                  emissive: 0x0ea5e9,
                  emissiveIntensity: 1.8,
                  roughness: 0.2,
                });
                this.levelDisposables.push(sock.material);
              }
            }
            if (this.coreRodsInstalled >= this.coreRodsTotal && this.coreEscapePodRig) {
              this.coreEscapePodRig.statusMat.color.setHex(0x4ade80);
              this.coreEscapePodRig.statusMat.emissive.setHex(0x22c55e);
            }
            dirty = true;
          }
        }
      }
    }

    if (dirty) {
      this.emitHud();
    }
  }

  private clearAllRemoteAvatars(): void {
    this.remoteAvatars.forEach((entry) => {
      this.scene.remove(entry.rig.group);
      disposePlayerRig(entry.rig);
    });
    this.remoteAvatars.clear();
  }

  private updateRemotePlayers(dt: number): void {
    const peers = this.mp.getRemotePlayers();
    if (peers.length > 0 && !this.earnedBadges.has('coop_partner')) {
      this.unlockBadge('coop_partner', true);
    }
    const visibleIds = new Set<string>();
    const activeHere = this.phase === 'exploring' || (this.phase === 'gameover' && this.chapter === 2);

    for (const p of peers) {
      const sameSpace =
        (this.phase === 'lobby' && p.phase === 'lobby') ||
        (activeHere &&
          p.chapter === this.chapter &&
          (this.chapter === 2
            ? p.phase === 'exploring' || p.phase === 'descending' || p.phase === 'gameover' || p.phase === 'cutscene'
            : (p.phase === 'exploring' || p.phase === 'descending' || p.phase === 'gameover' || p.phase === 'cutscene') &&
              p.floor === this.floor &&
              !(this.chapter === 3 && p.cartMounted)));

      if (!sameSpace) continue;
      visibleIds.add(p.id);

      const pBadge = p.featuredBadgeId ?? null;
      const pEquip = p.equippedItem ?? 'none';
      const pEvil = Boolean(p.creatorEvil);

      let entry = this.remoteAvatars.get(p.id);
      if (
        entry &&
        (entry.classId !== p.classId ||
          entry.creatorEvil !== pEvil ||
          entry.name !== p.name ||
          entry.featuredBadgeId !== pBadge)
      ) {
        this.scene.remove(entry.rig.group);
        disposePlayerRig(entry.rig);
        this.remoteAvatars.delete(p.id);
        entry = undefined;
      }

      if (!entry) {
        const rig = this.createRigForClass(p.classId, false, pEvil);
        rig.bodyPivot.visible = true;
        setRigEquippedProp(rig, pEquip);
        const badgeDef = pBadge ? BADGE_DEFS.find((b) => b.id === pBadge) ?? null : null;
        const nameTag = createRemotePlayerNameTag(
          p.name,
          CLASS_DEFS[p.classId].color,
          p.classId === 'creator',
          badgeDef,
        );
        rig.group.add(nameTag);
        rig.group.position.set(p.x, p.y, p.z);
        rig.group.rotation.y = p.yaw;
        this.scene.add(rig.group);

        entry = {
          id: p.id,
          classId: p.classId,
          creatorEvil: pEvil,
          name: p.name,
          featuredBadgeId: pBadge,
          equippedItem: pEquip,
          rig,
          nameTag,
          x: p.x,
          y: p.y,
          z: p.z,
          yaw: p.yaw,
          walkCycle: 0,
          handActionType: null,
          handActionTimer: 0,
          handActionDuration: 0.42,
        };
        this.remoteAvatars.set(p.id, entry);
      } else if (entry.equippedItem !== pEquip) {
        entry.equippedItem = pEquip;
        setRigEquippedProp(entry.rig, pEquip);
      }

      entry.x = THREE.MathUtils.damp(entry.x, p.x, 14, dt);
      entry.y = THREE.MathUtils.damp(entry.y, p.y, 14, dt);
      entry.z = THREE.MathUtils.damp(entry.z, p.z, 14, dt);
      let yawDiff = p.yaw - entry.yaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      entry.yaw += yawDiff * Math.min(1, dt * 14);

      entry.rig.group.position.set(entry.x, entry.y, entry.z);
      entry.rig.group.rotation.y = entry.yaw;

      if (entry.handActionTimer > 0) {
        entry.handActionTimer = Math.max(0, entry.handActionTimer - dt);
        if (entry.handActionTimer === 0) {
          entry.handActionType = null;
        }
      }

      if (p.phase === 'gameover') {
        entry.rig.bodyPivot.rotation.x = THREE.MathUtils.damp(
          entry.rig.bodyPivot.rotation.x,
          -Math.PI * 0.46,
          10,
          dt,
        );
        entry.rig.bodyPivot.position.y = THREE.MathUtils.damp(
          entry.rig.bodyPivot.position.y,
          0.24,
          10,
          dt,
        );
        entry.rig.leftArm.rotation.x = 0.25;
        entry.rig.rightArm.rotation.x = -0.25;
        entry.rig.leftLeg.rotation.x = 0.08;
        entry.rig.rightLeg.rotation.x = -0.08;
      } else if (p.speed > 0.3) {
        entry.rig.bodyPivot.rotation.x = THREE.MathUtils.damp(entry.rig.bodyPivot.rotation.x, 0, 10, dt);
        entry.walkCycle += dt * p.speed * 2.55;
        const swing = Math.sin(entry.walkCycle) * 0.62;
        entry.rig.leftLeg.rotation.x = swing;
        entry.rig.rightLeg.rotation.x = -swing;
        entry.rig.leftArm.rotation.x = -swing * 0.92;
        entry.rig.rightArm.rotation.x = p.classId === 'creator' ? 0.04 : swing * 0.92;
        entry.rig.leftArm.rotation.z = 0.06;
        entry.rig.rightArm.rotation.z = p.classId === 'creator' ? -0.04 : -0.06;
        entry.rig.bodyPivot.position.y = Math.abs(Math.sin(entry.walkCycle)) * 0.06;
        entry.rig.bodyPivot.rotation.y = swing * 0.08;
      } else {
        entry.rig.bodyPivot.rotation.x = THREE.MathUtils.damp(entry.rig.bodyPivot.rotation.x, 0, 10, dt);
        entry.rig.leftLeg.rotation.x = THREE.MathUtils.damp(entry.rig.leftLeg.rotation.x, 0, 10, dt);
        entry.rig.rightLeg.rotation.x = THREE.MathUtils.damp(entry.rig.rightLeg.rotation.x, 0, 10, dt);
        entry.rig.leftArm.rotation.x = THREE.MathUtils.damp(entry.rig.leftArm.rotation.x, 0, 10, dt);
        entry.rig.rightArm.rotation.x = THREE.MathUtils.damp(entry.rig.rightArm.rotation.x, 0, 10, dt);
        entry.rig.leftArm.rotation.z = THREE.MathUtils.damp(entry.rig.leftArm.rotation.z, 0, 10, dt);
        entry.rig.rightArm.rotation.z = THREE.MathUtils.damp(entry.rig.rightArm.rotation.z, 0, 10, dt);
        entry.rig.bodyPivot.position.y = THREE.MathUtils.damp(entry.rig.bodyPivot.position.y, 0, 10, dt);
        entry.rig.bodyPivot.rotation.y = THREE.MathUtils.damp(entry.rig.bodyPivot.rotation.y, 0, 10, dt);
      }

      if (p.phase !== 'gameover') {
        this.applyThirdPersonHandGesture(
          entry.rig,
          entry.handActionType,
          entry.handActionTimer,
          entry.handActionDuration,
          p.classId === 'creator',
        );
      }
    }

    this.remoteAvatars.forEach((entry, id) => {
      if (!visibleIds.has(id)) {
        this.scene.remove(entry.rig.group);
        disposePlayerRig(entry.rig);
        this.remoteAvatars.delete(id);
      }
    });
  }

  public dispose(): void {
    this.disposed = true;
    shaftAudio.stopRainLoop();
    shaftAudio.stopBlizzardLoop();
    shaftAudio.stopCartLoop();
    shaftAudio.stopChopperLoop();
    this.mp.dispose();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    this.releasePointerLock();

    document.removeEventListener('keydown', this.onKeyDown, { capture: true });
    document.removeEventListener('keyup', this.onKeyUp, { capture: true });
    window.removeEventListener('blur', this.onWindowBlur);
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    canvas.removeEventListener('wheel', this.onWheel);
    canvas.removeEventListener('contextmenu', this.onContextMenu);

    if (this.firstPersonArms) {
      this.camera.remove(this.firstPersonArms.group);
      disposeFirstPersonArmsRig(this.firstPersonArms);
    }
    if (this.monsterJumpscareRig) {
      const jr = this.monsterJumpscareRig;
      this.camera.remove(jr.group);
      jr.group.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
          if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
          else child.material.dispose();
        } else if (child instanceof THREE.Sprite) {
          child.material.map?.dispose();
          child.material.dispose();
        }
      });
      this.monsterJumpscareRig = null;
    }
    this.clearAllRemoteAvatars();
    this.clearCurrentLevel();
    if (this.sceneEnvironmentTex) {
      this.sceneEnvironmentTex.dispose();
      this.sceneEnvironmentTex = null;
    }
    this.hotelCache.dispose();
    this.foodCache.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
