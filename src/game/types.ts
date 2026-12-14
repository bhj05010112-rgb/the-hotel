export const HOTEL_FINAL_FLOOR = 30;
export const MINE_START_FLOOR = 31;
export const FINAL_FLOOR = 80;
export const ASCENT_START_FLOOR = 25;
export const OUT_HOTEL_TARGET_KM = 100;
export const REVIVE_TICKET_COST = 500;

export const MAX_CHAPTER = 8;

export type ChapterId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export type EquippedInventoryItem = 'none' | 'crucifix' | 'bandage';
export type CreatorGiftKind = 'coins' | 'tickets' | 'mega';

export type BadgeId =
  | 'hotel'
  | 'escape'
  | 'forest_signal'
  | 'blackout_breaker'
  | 'sky_ascent'
  | 'blizzard_survivor'
  | 'sewer_purifier'
  | 'core_escaped'
  | 'grand_conqueror'
  | 'cabinet_ghost'
  | 'treasure_key'
  | 'class_collector'
  | 'first_delivery'
  | 'floor_10'
  | 'floor_50'
  | 'floor_80'
  | 'rich_bellboy'
  | 'coin_tycoon'
  | 'class_master'
  | 'crucifix_exorcist'
  | 'field_medic'
  | 'phoenix_revive'
  | 'scanner_pro'
  | 'drawer_looter'
  | 'mutant_gourmet'
  | 'max_upgrade'
  | 'speed_driver'
  | 'coop_partner';

export interface BadgeDefinition {
  id: BadgeId;
  category: 'chapter' | 'feat';
  chapter?: ChapterId;
  name: string;
  condition: string;
  accentText: string;
  accentBg: string;
  accentIcon: string;
}

export const BADGE_DEFS: BadgeDefinition[] = [
  {
    id: 'hotel',
    category: 'chapter',
    chapter: 1,
    name: '호텔격',
    condition: '1챕터 · THE HOTEL 클리어',
    accentText: 'text-amber-200',
    accentBg: 'bg-amber-500/20',
    accentIcon: 'text-amber-300',
  },
  {
    id: 'escape',
    category: 'chapter',
    chapter: 2,
    name: '탈출',
    condition: '2챕터 · THE MINE 클리어',
    accentText: 'text-emerald-200',
    accentBg: 'bg-emerald-500/20',
    accentIcon: 'text-emerald-300',
  },
  {
    id: 'forest_signal',
    category: 'chapter',
    chapter: 3,
    name: '구조 신호',
    condition: '3챕터 · THE OUT HOTEL 클리어',
    accentText: 'text-sky-200',
    accentBg: 'bg-sky-500/20',
    accentIcon: 'text-sky-300',
  },
  {
    id: 'blackout_breaker',
    category: 'chapter',
    chapter: 4,
    name: '전력 복구',
    condition: '4챕터 · THE BLACK OUT 클리어',
    accentText: 'text-purple-200',
    accentBg: 'bg-purple-500/20',
    accentIcon: 'text-purple-300',
  },
  {
    id: 'sky_ascent',
    category: 'chapter',
    chapter: 5,
    name: '정상 복귀',
    condition: '5챕터 · THE ASCENT 클리어',
    accentText: 'text-teal-200',
    accentBg: 'bg-teal-500/20',
    accentIcon: 'text-teal-300',
  },
  {
    id: 'blizzard_survivor',
    category: 'chapter',
    chapter: 6,
    name: '폭설 돌파',
    condition: '6챕터 · THE ROOFTOP 클리어',
    accentText: 'text-cyan-200',
    accentBg: 'bg-cyan-500/20',
    accentIcon: 'text-cyan-300',
  },
  {
    id: 'sewer_purifier',
    category: 'chapter',
    chapter: 7,
    name: '심층 정화',
    condition: '7챕터 · THE SEWER 클리어',
    accentText: 'text-lime-200',
    accentBg: 'bg-lime-500/20',
    accentIcon: 'text-lime-300',
  },
  {
    id: 'core_escaped',
    category: 'chapter',
    chapter: 8,
    name: '로켓 귀환',
    condition: '8챕터 · THE MOON 클리어',
    accentText: 'text-cyan-200',
    accentBg: 'bg-cyan-500/20',
    accentIcon: 'text-cyan-300',
  },
  {
    id: 'grand_conqueror',
    category: 'feat',
    name: '완전 정복',
    condition: '1~8챕터 모든 구간 클리어',
    accentText: 'text-yellow-200',
    accentBg: 'bg-yellow-500/20',
    accentIcon: 'text-yellow-300',
  },
  {
    id: 'cabinet_ghost',
    category: 'feat',
    name: '은신 전문가',
    condition: '괴물 돌진 시 캐비넷에 숨어 생존',
    accentText: 'text-indigo-200',
    accentBg: 'bg-indigo-500/20',
    accentIcon: 'text-indigo-300',
  },
  {
    id: 'treasure_key',
    category: 'feat',
    name: '비밀의 문',
    condition: '열쇠 또는 마스터키로 잠긴 문 개방',
    accentText: 'text-orange-200',
    accentBg: 'bg-orange-500/20',
    accentIcon: 'text-orange-300',
  },
  {
    id: 'class_collector',
    category: 'feat',
    name: '베테랑 요원',
    condition: '클래스 3종 해금 또는 코인 500개 달성',
    accentText: 'text-fuchsia-200',
    accentBg: 'bg-fuchsia-500/20',
    accentIcon: 'text-fuchsia-300',
  },
  {
    id: 'first_delivery',
    category: 'feat',
    name: '첫 배달 완료',
    condition: '엘리베이터에 첫 음식 납품 정산 성공',
    accentText: 'text-amber-200',
    accentBg: 'bg-amber-500/20',
    accentIcon: 'text-amber-300',
  },
  {
    id: 'floor_10',
    category: 'feat',
    name: '심층 개척자',
    condition: '호텔 10층 이상 도달',
    accentText: 'text-sky-200',
    accentBg: 'bg-sky-500/20',
    accentIcon: 'text-sky-300',
  },
  {
    id: 'floor_50',
    category: 'feat',
    name: '광산 정복자',
    condition: '지하 50층 이상 도달',
    accentText: 'text-emerald-200',
    accentBg: 'bg-emerald-500/20',
    accentIcon: 'text-emerald-300',
  },
  {
    id: 'floor_80',
    category: 'feat',
    name: '80층의 전설',
    condition: '최종 80층 도달',
    accentText: 'text-yellow-200',
    accentBg: 'bg-yellow-500/20',
    accentIcon: 'text-yellow-300',
  },
  {
    id: 'rich_bellboy',
    category: 'feat',
    name: '황금 벨보이',
    condition: '누적 수거 점수 $1,500 이상 달성',
    accentText: 'text-amber-200',
    accentBg: 'bg-amber-500/20',
    accentIcon: 'text-amber-300',
  },
  {
    id: 'coin_tycoon',
    category: 'feat',
    name: '코인 재벌',
    condition: '클래스 코인 2,500개 이상 보유',
    accentText: 'text-yellow-200',
    accentBg: 'bg-yellow-500/20',
    accentIcon: 'text-yellow-300',
  },
  {
    id: 'class_master',
    category: 'feat',
    name: '전 클래스 마스터',
    condition: '기본 클래스 5종 모두 해금',
    accentText: 'text-purple-200',
    accentBg: 'bg-purple-500/20',
    accentIcon: 'text-purple-300',
  },
  {
    id: 'crucifix_exorcist',
    category: 'feat',
    name: '성스러운 퇴마사',
    condition: '십자가로 괴물 봉인 발동',
    accentText: 'text-sky-200',
    accentBg: 'bg-sky-500/20',
    accentIcon: 'text-sky-300',
  },
  {
    id: 'field_medic',
    category: 'feat',
    name: '현장 구호대',
    condition: '붕대로 자가 치료 또는 동료 부활',
    accentText: 'text-emerald-200',
    accentBg: 'bg-emerald-500/20',
    accentIcon: 'text-emerald-300',
  },
  {
    id: 'phoenix_revive',
    category: 'feat',
    name: '불사조',
    condition: '현장 부활권으로 사망 위기 극복',
    accentText: 'text-rose-200',
    accentBg: 'bg-rose-500/20',
    accentIcon: 'text-rose-300',
  },
  {
    id: 'scanner_pro',
    category: 'feat',
    name: '정밀 스캐너',
    condition: '음파 스캐너 레이더 가동',
    accentText: 'text-cyan-200',
    accentBg: 'bg-cyan-500/20',
    accentIcon: 'text-cyan-300',
  },
  {
    id: 'drawer_looter',
    category: 'feat',
    name: '서랍 사냥꾼',
    condition: '서랍장 탐색 누적 15회 달성',
    accentText: 'text-orange-200',
    accentBg: 'bg-orange-500/20',
    accentIcon: 'text-orange-300',
  },
  {
    id: 'mutant_gourmet',
    category: 'feat',
    name: '변이 미식가',
    condition: '황금·에메랄드·진홍·심연 변이 음식 획득',
    accentText: 'text-pink-200',
    accentBg: 'bg-pink-500/20',
    accentIcon: 'text-pink-300',
  },
  {
    id: 'max_upgrade',
    category: 'feat',
    name: '장비 풀튜닝',
    condition: '장비 업그레이드 Lv.5 이상 달성',
    accentText: 'text-teal-200',
    accentBg: 'bg-teal-500/20',
    accentIcon: 'text-teal-300',
  },
  {
    id: 'speed_driver',
    category: 'feat',
    name: '숲의 코인 수색대',
    condition: '3챕터 숲에서 클래스코인 3개 이상 획득',
    accentText: 'text-sky-200',
    accentBg: 'bg-sky-500/20',
    accentIcon: 'text-sky-300',
  },
  {
    id: 'coop_partner',
    category: 'feat',
    name: '멀티 동료',
    condition: '멀티플레이 방에서 다른 플레이어와 합류',
    accentText: 'text-lime-200',
    accentBg: 'bg-lime-500/20',
    accentIcon: 'text-lime-300',
  },
];

export type ChapterTheme =
  | 'hotel'
  | 'mine'
  | 'out_hotel'
  | 'black_out'
  | 'ascent'
  | 'rooftop'
  | 'sewer'
  | 'core';

export type GamePhase =
  | 'title'
  | 'lobby'
  | 'descending'
  | 'cutscene'
  | 'exploring'
  | 'paused'
  | 'gameover'
  | 'victory';

export type LootType =
  | 'apple'
  | 'croissant'
  | 'donut'
  | 'sandwich'
  | 'burger'
  | 'sushi'
  | 'ramen'
  | 'pizza'
  | 'steak'
  | 'chicken'
  | 'lobster'
  | 'cake';

export type FoodMutation = 'normal' | 'golden' | 'emerald' | 'crimson' | 'cosmic';

export type CameraMode = 'tactical' | 'visor';

export type UpgradeId = 'capacity' | 'speed' | 'scanner' | 'stamina';

export interface LootDefinition {
  type: LootType;
  name: string;
  value: number;
  weight: number;
  color: string;
  minFloor: number;
}

export interface MutationDefinition {
  id: FoodMutation;
  label: string;
  multiplier: number;
  tintHex: number;
  metalness: number;
  roughness: number;
}

export const MUTATION_DEFS: Record<FoodMutation, MutationDefinition> = {
  normal: {
    id: 'normal',
    label: '',
    multiplier: 1.0,
    tintHex: 0xffffff,
    metalness: 0,
    roughness: 0,
  },
  golden: {
    id: 'golden',
    label: '황금',
    multiplier: 2.2,
    tintHex: 0xfacc15,
    metalness: 0.78,
    roughness: 0.24,
  },
  emerald: {
    id: 'emerald',
    label: '에메랄드',
    multiplier: 1.85,
    tintHex: 0x34d399,
    metalness: 0.45,
    roughness: 0.28,
  },
  crimson: {
    id: 'crimson',
    label: '진홍',
    multiplier: 1.55,
    tintHex: 0xfb7185,
    metalness: 0.3,
    roughness: 0.32,
  },
  cosmic: {
    id: 'cosmic',
    label: '심연',
    multiplier: 2.8,
    tintHex: 0xa78bfa,
    metalness: 0.6,
    roughness: 0.22,
  },
};

export interface SizeVariant {
  label: string;
  scale: number;
  multiplier: number;
}

export const SIZE_VARIANTS: SizeVariant[] = [
  { label: '미니', scale: 0.78, multiplier: 0.85 },
  { label: '', scale: 1.0, multiplier: 1.0 },
  { label: '특대', scale: 1.38, multiplier: 1.45 },
  { label: '거대', scale: 1.78, multiplier: 2.1 },
];

export type PlayerClassId =
  | 'rookie'
  | 'courier'
  | 'treasure_hunter'
  | 'shadow_stalker'
  | 'vip_chairman'
  | 'creator';

export interface ClassDefinition {
  id: PlayerClassId;
  name: string;
  subtitle: string;
  cost: number;
  color: string;
  perks: string[];
  extraCarry: number;
  speedMult: number;
  staminaMax: number;
  staminaDrainMult: number;
  valueMult: number;
  scannerCooldownMult: number;
  flashlightBonus: number;
  coinBonus: number;
  coinMult: number;
  masterKey: boolean;
  creatorOnly?: boolean;
}

export const CLASS_DEFS: Record<PlayerClassId, ClassDefinition> = {
  rookie: {
    id: 'rookie',
    name: '견습생',
    subtitle: '기본 클래스',
    cost: 0,
    color: '#f87171',
    perks: ['기본 가방 5칸', '호텔 모자 & 붉은 제복 스킨', '표준 이동 속도 및 스태미나'],
    extraCarry: 0,
    speedMult: 1.0,
    staminaMax: 100,
    staminaDrainMult: 1.0,
    valueMult: 1.0,
    scannerCooldownMult: 1.0,
    flashlightBonus: 0,
    coinBonus: 0,
    coinMult: 1,
    masterKey: false,
  },
  courier: {
    id: 'courier',
    name: '러너',
    subtitle: '고속 기동 특화',
    cost: 250,
    color: '#38bdf8',
    perks: ['이동 속도 +22%', '질주 소모 -25%', '가방 +1칸', '하늘 머리띠 & 푸른 재킷 스킨'],
    extraCarry: 1,
    speedMult: 1.22,
    staminaMax: 115,
    staminaDrainMult: 0.75,
    valueMult: 1.0,
    scannerCooldownMult: 0.9,
    flashlightBonus: 14,
    coinBonus: 0,
    coinMult: 1,
    masterKey: false,
  },
  treasure_hunter: {
    id: 'treasure_hunter',
    name: '트레저 헌터',
    subtitle: '파밍 · 코인 특화',
    cost: 600,
    color: '#f59e0b',
    perks: ['클래스코인 +1 보너스 획득', '음식 감정가 +25%', '스캐너 쿨타임 -32%'],
    extraCarry: 0,
    speedMult: 1.08,
    staminaMax: 100,
    staminaDrainMult: 0.9,
    valueMult: 1.25,
    scannerCooldownMult: 0.68,
    flashlightBonus: 10,
    coinBonus: 1,
    coinMult: 1,
    masterKey: false,
  },
  shadow_stalker: {
    id: 'shadow_stalker',
    name: '심연 탐험가',
    subtitle: '장거리 생존 · 시야 특화',
    cost: 1200,
    color: '#a78bfa',
    perks: ['최대 스태미나 150', '가방 +2칸', '이동 속도 +15%', '초강력 손전등 (+40)'],
    extraCarry: 2,
    speedMult: 1.15,
    staminaMax: 150,
    staminaDrainMult: 0.7,
    valueMult: 1.1,
    scannerCooldownMult: 0.85,
    flashlightBonus: 40,
    coinBonus: 0,
    coinMult: 1,
    masterKey: false,
  },
  vip_chairman: {
    id: 'vip_chairman',
    name: '그랜드 마스터',
    subtitle: '최상위 VIP · 마스터키',
    cost: 2500,
    color: '#facc15',
    perks: [
      '열쇠 없이 잠긴 방·코인 금고 즉시 개방',
      '클래스코인 획득량 2배 (+1)',
      '가방 +3칸 · 이속 +25% · 가치 +35%',
    ],
    extraCarry: 3,
    speedMult: 1.25,
    staminaMax: 130,
    staminaDrainMult: 0.75,
    valueMult: 1.35,
    scannerCooldownMult: 0.75,
    flashlightBonus: 25,
    coinBonus: 1,
    coinMult: 2,
    masterKey: true,
  },
  creator: {
    id: 'creator',
    name: '제작자',
    subtitle: 'CREATOR ONLY · 성직자 기사',
    cost: 0,
    color: '#fde047',
    perks: [
      '제작자 전용 3D 캐릭터 (왕관 · 백의 · 황금 십자가)',
      '마스터키 + 클래스코인 2배 (+2)',
      '가방 +4칸 · 이속 +30% · 가치 +45% · 초광폭 손전등',
    ],
    extraCarry: 4,
    speedMult: 1.3,
    staminaMax: 160,
    staminaDrainMult: 0.65,
    valueMult: 1.45,
    scannerCooldownMult: 0.6,
    flashlightBonus: 48,
    coinBonus: 2,
    coinMult: 2,
    masterKey: true,
    creatorOnly: true,
  },
};

export interface RemotePlayerState {
  id: string;
  name: string;
  classId: PlayerClassId;
  chapter: ChapterId;
  floor: number;
  phase: GamePhase;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  cartMounted: boolean;
  cartDistanceKm: number;
  featuredBadgeId?: BadgeId | null;
  equippedItem?: EquippedInventoryItem;
  creatorEvil?: boolean;
  updatedAt: number;
}

export interface MultiplayerChatMessage {
  id: string;
  playerId: string;
  name: string;
  classId: PlayerClassId;
  text: string;
  ts: number;
}

export interface SyncedWorldEvent {
  key: string;
  kind: 'door' | 'drawer' | 'loot' | 'coin' | 'breaker' | 'fuel' | 'gear' | 'generator' | 'valve' | 'core_rod';
  chapter: number;
  floor: number;
  payload: Record<string, unknown>;
  actorId: string;
  ts: number;
}

export interface MultiplayerHudState {
  connected: boolean;
  connecting: boolean;
  isHost: boolean;
  roomId: string;
  playerId: string | null;
  playerName: string;
  players: RemotePlayerState[];
  chatMessages: MultiplayerChatMessage[];
  errorMessage: string | null;
}

export interface ClassCoinInstance {
  id: number;
  value: number;
  x: number;
  y: number;
  z: number;
  collected: boolean;
  revealed: boolean;
}

export interface FuelCanInstance {
  id: number;
  amount: number;
  x: number;
  y: number;
  z: number;
  collected: boolean;
  revealed: boolean;
}

export interface LootInstance {
  id: number;
  type: LootType;
  mutation: FoodMutation;
  sizeScale: number;
  sizeLabel: string;
  name: string;
  value: number;
  weight: number;
  x: number;
  y: number;
  z: number;
  collected: boolean;
  deposited: boolean;
  revealed: boolean;
}

export interface UpgradeState {
  capacityLevel: number;
  speedLevel: number;
  scannerLevel: number;
  staminaLevel: number;
}

export interface MinimapSnapshot {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  exploredCells: Array<{ gx: number; gz: number }>;
  lootBlips: Array<{ x: number; z: number; color: string }>;
  scannerActive: boolean;
}

export interface HudSnapshot {
  phase: GamePhase;
  chapter: ChapterId;
  floor: number;
  stamina: number;
  maxStamina: number;
  deliveredValue: number;
  floorQuota: number;
  quotaMet: boolean;
  credits: number;
  classCoins: number;
  reviveTickets: number;
  selectedClass: PlayerClassId;
  unlockedClasses: PlayerClassId[];
  creatorVerified: boolean;
  creatorEvil: boolean;
  creatorGodMode: boolean;
  creatorNoclip: boolean;
  creatorMaxFlashlight: boolean;
  creatorTimeFreeze: boolean;
  creatorCrucifixAura: boolean;
  creatorAutoMagnet: boolean;
  creatorXray: boolean;
  creatorLuckBoost: number;
  creatorSpeedMult: number;
  totalScore: number;
  bestFloor: number;
  hasHiddenKey: boolean;
  crucifixCount: number;
  bandageCount: number;
  equippedItem: EquippedInventoryItem;
  floorBanner: boolean;
  lobbyTargetChapter: ChapterId | null;
  cartDistanceKm: number;
  cartTargetKm: number;
  cartSpeedKmh: number;
  cartMounted: boolean;
  airfieldArrived: boolean;
  outCallerFound: boolean;
  outCoinsCollected: number;
  outCoinsTotal: number;
  rooftopGeneratorsActive: number;
  rooftopGeneratorsTotal: number;
  rooftopCoinsCollected: number;
  rooftopCoinsTotal: number;
  rooftopWarmth: number;
  rooftopWindActive: boolean;
  sewerValvesActive: number;
  sewerValvesTotal: number;
  sewerToxicity: number;
  sewerCoinsCollected: number;
  sewerCoinsTotal: number;
  coreRodsCarried: number;
  coreRodsInstalled: number;
  coreRodsTotal: number;
  coreStability: number;
  coreCoinsCollected: number;
  coreCoinsTotal: number;
  leversPulled: number;
  leversTotal: number;
  powerRestored: boolean;
  gearCollected: boolean;
  gearInstalled: boolean;
  fuelDelivered: number;
  fuelQuota: number;
  fuelCarried: number;
  cutsceneSubtitle: string | null;
  cutsceneTitleCard: boolean;
  cutsceneBlackout: number;
  cutsceneInstantBlackout: boolean;
  cutsceneInteractive: boolean;
  cutsceneVignette: number;
  cutsceneImpactFlash: number;
  deathEncroachProgress: number;
  deathSkullProgress: number;
  carriedItems: Array<{ id: number; type: LootType; name: string; value: number; color: string }>;
  maxCarry: number;
  inElevator: boolean;
  nearbyPrompt: string | null;
  cameraMode: CameraMode;
  cameraSensitivity: number;
  muted: boolean;
  scannerCooldown: number;
  upgrades: UpgradeState;
  upgradeCosts: Record<UpgradeId, number>;
  gameOverReason: string | null;
  endingTitle: string | null;
  endingVariantLabel: string | null;
  endingEpilogue: string | null;
  endingRank: 'S+' | 'S' | 'A' | 'B' | null;
  toastMessage: string | null;
  clearedChapters: number[];
  earnedBadges: BadgeId[];
  featuredBadgeId: BadgeId | null;
  minimap: MinimapSnapshot;
  multiplayer: MultiplayerHudState;
}

export const LOOT_DEFS: Record<LootType, LootDefinition> = {
  apple: {
    type: 'apple',
    name: '사과',
    value: 35,
    weight: 0.03,
    color: '#ef4444',
    minFloor: 1,
  },
  croissant: {
    type: 'croissant',
    name: '버터 크루아상',
    value: 48,
    weight: 0.035,
    color: '#fbbf24',
    minFloor: 1,
  },
  donut: {
    type: 'donut',
    name: '딸기 도넛',
    value: 56,
    weight: 0.04,
    color: '#f472b6',
    minFloor: 1,
  },
  sandwich: {
    type: 'sandwich',
    name: '클럽 샌드위치',
    value: 72,
    weight: 0.05,
    color: '#84cc16',
    minFloor: 1,
  },
  burger: {
    type: 'burger',
    name: '더블 버거',
    value: 85,
    weight: 0.06,
    color: '#f59e0b',
    minFloor: 1,
  },
  sushi: {
    type: 'sushi',
    name: '연어 초밥 세트',
    value: 105,
    weight: 0.065,
    color: '#fb7185',
    minFloor: 1,
  },
  ramen: {
    type: 'ramen',
    name: '특제 라멘',
    value: 120,
    weight: 0.075,
    color: '#fcd34d',
    minFloor: 1,
  },
  pizza: {
    type: 'pizza',
    name: '페퍼로니 피자',
    value: 140,
    weight: 0.08,
    color: '#fb923c',
    minFloor: 1,
  },
  steak: {
    type: 'steak',
    name: '티본 스테이크',
    value: 185,
    weight: 0.1,
    color: '#dc2626',
    minFloor: 2,
  },
  chicken: {
    type: 'chicken',
    name: '바삭 통닭',
    value: 215,
    weight: 0.11,
    color: '#eab308',
    minFloor: 2,
  },
  lobster: {
    type: 'lobster',
    name: '랍스터 플래터',
    value: 280,
    weight: 0.12,
    color: '#ea580c',
    minFloor: 3,
  },
  cake: {
    type: 'cake',
    name: '황금 케이크',
    value: 340,
    weight: 0.125,
    color: '#f472b6',
    minFloor: 2,
  },
};

export function getFloorQuota(floor: number): number {
  // Gentle progression: Floor 1: $115, Floor 2: $190, Floor 5: $450, Floor 10: $940, Floor 50: ~$5,170
  return Math.round(115 + (floor - 1) * 72 + Math.pow(floor - 1, 1.2) * 14);
}
