import React, { useState } from 'react';
import {
  Award,
  Clock,
  Coins,
  Cross,
  Crown,
  Eye,
  Flame,
  Flashlight,
  Gift,
  HeartPulse,
  Home,
  Magnet,
  RotateCcw,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Unlock,
  Zap,
} from 'lucide-react';
import {
  ASCENT_START_FLOOR,
  BADGE_DEFS,
  CreatorGiftKind,
  FINAL_FLOOR,
  GamePhase,
  HOTEL_FINAL_FLOOR,
  MINE_START_FLOOR,
  RemotePlayerState,
} from '../game/types';

interface CreatorPanelProps {
  currentPhase: GamePhase;
  currentFloor: number;
  isCreatorEquipped: boolean;
  creatorEvil: boolean;
  godMode: boolean;
  noclip: boolean;
  maxFlashlight: boolean;
  timeFreeze: boolean;
  crucifixAura: boolean;
  autoMagnet: boolean;
  xray: boolean;
  luckBoost: number;
  speedMult: number;
  reviveTickets: number;
  earnedBadgeCount: number;
  playerName: string;
  remotePlayers: RemotePlayerState[];
  onToggleCreatorCharacter: () => void;
  onToggleCreatorEvil: () => void;
  onToggleGodMode: () => void;
  onToggleNoclip: () => void;
  onToggleMaxFlashlight: () => void;
  onToggleTimeFreeze: () => void;
  onToggleCrucifixAura: () => void;
  onToggleAutoMagnet: () => void;
  onToggleXray: () => void;
  onActivateGodSuite: () => void;
  onBanishAllMonsters: () => void;
  onGrantUltimateBundle: () => void;
  onSetLuckBoost: (level: 1 | 5 | 20 | 100 | 1000 | 10000) => void;
  onSetSpeedMult: (mult: 1 | 2 | 3.5 | 6 | 10 | 15 | 25) => void;
  onSpawnEntity: (kind: 'flyrus' | 'chaser' | 'chaser_cutscene' | 'vission') => void;
  onClearEntities: () => void;
  onGrantCh2Items: () => void;
  onTestCrucifixSeal: () => void;
  onTestJumpscare: (kind: 'flyrus' | 'vission' | 'chaser') => void;
  onUnlockAllBadges: () => void;
  onResetBadges: () => void;
  onCompleteFloor: () => void;
  onVacuumFloor: () => void;
  onMaxUpgrades: () => void;
  onClearChapter: () => void;
  onUnlockAll: () => void;
  onResetClasses: () => void;
  onGrantReviveTickets: (count: number) => void;
  onAddCredits: (amount: number) => void;
  onGiftByName: (targetName: string, amount: number, giftKind: CreatorGiftKind) => void;
  onGoLobby: () => void;
  onTeleport: (floor: number) => void;
  onTeleportOutHotel: (km: number) => void;
  onTeleportBlackout: (pulledCount: number) => void;
  onTeleportAscent: (floor: number) => void;
  onTeleportRooftop: (activeGens: number) => void;
  onTeleportSewer: (valves: number) => void;
  onTeleportCore: (installed: number) => void;
  onClose: () => void;
}

type CreatorTab = 'cheats' | 'entities' | 'warp';

const PRESETS: Array<{ floor: number; label: string }> = [
  { floor: 1, label: '1층 · THE HOTEL' },
  { floor: HOTEL_FINAL_FLOOR - 1, label: `${HOTEL_FINAL_FLOOR - 1}층 · 추락 직전` },
  { floor: HOTEL_FINAL_FLOOR, label: `${HOTEL_FINAL_FLOOR}층 · 추락 컷씬` },
  { floor: MINE_START_FLOOR, label: `${MINE_START_FLOOR}층 · THE MINE` },
  { floor: 70, label: '70문 · 추격전 직전' },
  { floor: FINAL_FLOOR, label: `${FINAL_FLOOR}층 · 최종층` },
];

export const CreatorPanel: React.FC<CreatorPanelProps> = ({
  currentPhase,
  currentFloor,
  isCreatorEquipped,
  creatorEvil,
  godMode,
  noclip,
  maxFlashlight,
  timeFreeze,
  crucifixAura,
  autoMagnet,
  xray,
  luckBoost,
  speedMult,
  reviveTickets,
  earnedBadgeCount,
  playerName,
  remotePlayers,
  onToggleCreatorCharacter,
  onToggleCreatorEvil,
  onToggleGodMode,
  onToggleNoclip,
  onToggleMaxFlashlight,
  onToggleTimeFreeze,
  onToggleCrucifixAura,
  onToggleAutoMagnet,
  onToggleXray,
  onActivateGodSuite,
  onBanishAllMonsters,
  onGrantUltimateBundle,
  onSetLuckBoost,
  onSetSpeedMult,
  onSpawnEntity,
  onClearEntities,
  onGrantCh2Items,
  onTestCrucifixSeal,
  onTestJumpscare,
  onUnlockAllBadges,
  onResetBadges,
  onCompleteFloor,
  onVacuumFloor,
  onMaxUpgrades,
  onClearChapter,
  onUnlockAll,
  onResetClasses,
  onGrantReviveTickets,
  onAddCredits,
  onGiftByName,
  onGoLobby,
  onTeleport,
  onTeleportOutHotel,
  onTeleportBlackout,
  onTeleportAscent,
  onTeleportRooftop,
  onTeleportSewer,
  onTeleportCore,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<CreatorTab>('cheats');
  const [floorText, setFloorText] = useState(String(Math.max(1, currentFloor)));
  const [targetNameInput, setTargetNameInput] = useState<string>('본인');
  const [giftKind, setGiftKind] = useState<CreatorGiftKind>('coins');
  const [customCoinsText, setCustomCoinsText] = useState('10000');
  const [confirmResetClasses, setConfirmResetClasses] = useState(false);
  const [confirmResetBadges, setConfirmResetBadges] = useState(false);

  const isExploring = currentPhase === 'exploring';

  const parsed = Number.parseInt(floorText, 10);
  const targetFloor = Number.isFinite(parsed)
    ? Math.max(1, Math.min(FINAL_FLOOR, parsed))
    : 1;

  const customCoinAmount = Math.max(
    1,
    Math.min(999999, Number.parseInt(customCoinsText, 10) || 1000),
  );

  const adjustFloor = (delta: number) => {
    const next = Math.max(1, Math.min(FINAL_FLOOR, targetFloor + delta));
    setFloorText(String(next));
  };

  const handleFloorSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onTeleport(targetFloor);
  };

  const handleNameGiftSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onGiftByName(targetNameInput, customCoinAmount, giftKind);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#080a0d]/85 flex items-center justify-center p-3 sm:p-5 pointer-events-auto"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-[#12171d] rounded-2xl shadow-2xl overflow-hidden"
      >
        {/* Sticky Header & Tabs */}
        <div className="px-4 sm:px-6 pt-4 sm:pt-5 pb-3 bg-[#0e1318] space-y-3 shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[10px] sm:text-[11px] font-mono-num tracking-wider text-amber-400 flex items-center gap-1.5">
                <Crown className="w-3.5 h-3.5" />
                <span>CREATOR GODMODE OVERDRIVE · ACCESS VERIFIED</span>
              </div>
              <h2 className="font-display text-lg sm:text-2xl font-bold text-white mt-0.5">
                제작자 초월 관리자 패널
              </h2>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onGoLobby}
                className="px-2.5 py-1.5 rounded-lg bg-[#18212b] hover:bg-[#223040] text-xs font-semibold text-slate-200 flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Home className="w-3.5 h-3.5 text-amber-300" />
                <span>로비</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-2.5 py-1.5 rounded-lg bg-[#1a222b] hover:bg-[#25303d] text-xs font-semibold text-slate-300 hover:text-white cursor-pointer whitespace-nowrap"
              >
                닫기
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1.5 bg-[#090d11] p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab('cheats')}
              className={`py-2 px-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                activeTab === 'cheats'
                  ? 'bg-amber-400 text-[#120d05]'
                  : 'text-slate-300 hover:bg-[#151d26]'
              }`}
            >
              초월 치트 · 캐릭터
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('entities')}
              className={`py-2 px-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                activeTab === 'entities'
                  ? 'bg-rose-400 text-[#16070a]'
                  : 'text-slate-300 hover:bg-[#151d26]'
              }`}
            >
              괴물 · 봉인 · 배지
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('warp')}
              className={`py-2 px-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                activeTab === 'warp'
                  ? 'bg-cyan-400 text-[#071118]'
                  : 'text-slate-300 hover:bg-[#151d26]'
              }`}
            >
              이름 지급 · 워프
            </button>
          </div>
        </div>

        {/* Scrollable Tab Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {activeTab === 'cheats' && (
            <>
              {/* One-Click Cosmic God Suite */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onActivateGodSuite}
                  className="px-4 py-3.5 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-300 to-cyan-300 hover:brightness-105 text-[#0f0a04] text-left flex items-center gap-3 cursor-pointer shadow-lg"
                >
                  <Crown className="w-6 h-6 shrink-0 text-[#0f0a04]" />
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-extrabold tracking-tight">
                      ⚡ 신 모드 풀세트 일괄 ON
                    </div>
                    <div className="text-[10px] font-semibold opacity-85">
                      무적·노클립·정지·오라·자석·X-Ray·운10000x·이속6x·풀강
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={onGrantUltimateBundle}
                  className="px-4 py-3.5 rounded-xl bg-[#182131] hover:bg-[#212d42] text-cyan-100 text-left flex items-center gap-3 cursor-pointer"
                >
                  <Gift className="w-6 h-6 shrink-0 text-amber-300" />
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-extrabold">
                      💎 궁극 자원 즉시 풀충전
                    </div>
                    <div className="text-[10px] text-slate-300">
                      코인+10만 · 자금+$5만 · 부활권+99 · 십자가·붕대+5
                    </div>
                  </div>
                </button>
              </div>

              {/* 3D Creator Character Card */}
              <div className="p-3.5 rounded-xl bg-[#19150b] flex items-center gap-3.5">
                <img
                  src="/assets/aistudio/__83_20261214103906_c77652d7.png"
                  alt="제작자 3D 캐릭터 원화"
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-lg object-cover bg-white/95 shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <div className="text-[10px] sm:text-[11px] font-mono-num font-bold text-amber-300">
                    CREATOR 3D AVATAR · 2 FORMS
                  </div>
                  <div className="text-sm font-bold text-white">
                    제작자 전용 3D 캐릭터 {creatorEvil ? '· 사악한 형태' : '· 기본 형태'}
                  </div>
                  <div className="text-[11px] text-slate-300 mt-0.5">
                    3인칭 [V] · 1인칭 팔 · 멀티플레이에서 모든 유저에게 외형이 동기화됩니다
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={onToggleCreatorCharacter}
                      className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
                        isCreatorEquipped
                          ? 'bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                          : 'bg-amber-400 hover:bg-amber-300 text-[#120d05]'
                      }`}
                    >
                      {isCreatorEquipped ? '제작자 캐릭터 장착 중 (클릭 시 해제)' : '제작자 3D 캐릭터 장착하기'}
                    </button>
                    <button
                      type="button"
                      onClick={onToggleCreatorEvil}
                      className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer flex items-center gap-1.5 ${
                        creatorEvil
                          ? 'bg-rose-600 hover:bg-rose-500 text-white'
                          : 'bg-[#26161b] hover:bg-[#381d25] text-rose-200'
                      }`}
                    >
                      <Skull className="w-3.5 h-3.5" />
                      <span>
                        {creatorEvil
                          ? '사악한 형태 ON (기본 형태로 복귀)'
                          : '사악한 형태 외형변경 (빨간 X · X눈)'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>

              {/* OP Buffs */}
              <div className="rounded-xl bg-[#0e141b] p-4 space-y-3.5">
                <div className="text-xs font-bold text-purple-300 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-purple-300" />
                  <span>초월 패시브 · 괴물 지배 · 즉결 액션</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={onToggleGodMode}
                    className={`px-3 py-2.5 rounded-lg text-left flex items-center gap-2.5 cursor-pointer ${
                      godMode
                        ? 'bg-emerald-500/25 text-emerald-200'
                        : 'bg-[#161e27] text-slate-200 hover:bg-[#1c2632]'
                    }`}
                  >
                    <Shield className="w-4 h-4 shrink-0 text-emerald-300" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold">무적 + 무한 스태미나</div>
                      <div className="text-[10px] opacity-80">
                        {godMode ? 'ON (모든 사망·독·한기 면역)' : '클릭하여 켜기'}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={onToggleNoclip}
                    className={`px-3 py-2.5 rounded-lg text-left flex items-center gap-2.5 cursor-pointer ${
                      noclip
                        ? 'bg-fuchsia-500/25 text-fuchsia-200'
                        : 'bg-[#161e27] text-slate-200 hover:bg-[#1c2632]'
                    }`}
                  >
                    <Zap className="w-4 h-4 shrink-0 text-fuchsia-300" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold">벽·잠긴 문 관통 (노클립)</div>
                      <div className="text-[10px] opacity-80">
                        {noclip ? 'ON (장애물 무시 통과)' : '클릭하여 벽 관통 켜기'}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={onToggleTimeFreeze}
                    className={`px-3 py-2.5 rounded-lg text-left flex items-center gap-2.5 cursor-pointer ${
                      timeFreeze
                        ? 'bg-cyan-500/25 text-cyan-200'
                        : 'bg-[#161e27] text-slate-200 hover:bg-[#1c2632]'
                    }`}
                  >
                    <Clock className="w-4 h-4 shrink-0 text-cyan-300" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold">괴물 시간 정지</div>
                      <div className="text-[10px] opacity-80">
                        {timeFreeze ? 'ON (전 괴물 정지·공격 불능)' : '돌진·추격 괴물 정지시키기'}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={onToggleCrucifixAura}
                    className={`px-3 py-2.5 rounded-lg text-left flex items-center gap-2.5 cursor-pointer ${
                      crucifixAura
                        ? 'bg-sky-500/25 text-sky-200'
                        : 'bg-[#161e27] text-slate-200 hover:bg-[#1c2632]'
                    }`}
                  >
                    <Cross className="w-4 h-4 shrink-0 text-sky-300" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold">무한 십자가 절대 방어 오라</div>
                      <div className="text-[10px] opacity-80">
                        {crucifixAura ? 'ON (십자가 소모 없이 무한 자동 봉인)' : '피격 시 십자가 무제한 발동'}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={onToggleAutoMagnet}
                    className={`px-3 py-2.5 rounded-lg text-left flex items-center gap-2.5 cursor-pointer ${
                      autoMagnet
                        ? 'bg-amber-500/25 text-amber-200'
                        : 'bg-[#161e27] text-slate-200 hover:bg-[#1c2632]'
                    }`}
                  >
                    <Magnet className="w-4 h-4 shrink-0 text-amber-300" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold">초광역 자동 자석 회수</div>
                      <div className="text-[10px] opacity-80">
                        {autoMagnet ? 'ON (주변 코인·음식·에너지 셀 자동 흡수)' : '주변 자원 자동 끌어오기'}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={onToggleXray}
                    className={`px-3 py-2.5 rounded-lg text-left flex items-center gap-2.5 cursor-pointer ${
                      xray
                        ? 'bg-teal-500/25 text-teal-200'
                        : 'bg-[#161e27] text-slate-200 hover:bg-[#1c2632]'
                    }`}
                  >
                    <Eye className="w-4 h-4 shrink-0 text-teal-300" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold">상시 투시 X-Ray</div>
                      <div className="text-[10px] opacity-80">
                        {xray ? 'ON (전 목표·열쇠·전리품 상시 투시)' : '쿨타임 없이 전체 비콘 투시'}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={onToggleMaxFlashlight}
                    className={`px-3 py-2.5 rounded-lg text-left flex items-center gap-2.5 cursor-pointer ${
                      maxFlashlight
                        ? 'bg-amber-500/20 text-amber-200'
                        : 'bg-[#161e27] text-slate-200 hover:bg-[#1c2632]'
                    }`}
                  >
                    <Flashlight className="w-4 h-4 shrink-0 text-amber-300" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold">무한 초강력 손전등</div>
                      <div className="text-[10px] opacity-80">
                        {maxFlashlight ? '상시 최대 출력 광선 ON' : '어둠을 밝히는 최대 광량'}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={onMaxUpgrades}
                    className="px-3 py-2.5 rounded-lg bg-[#1d142b] hover:bg-[#2a1c3d] text-purple-200 text-left flex items-center gap-2.5 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 shrink-0 text-purple-300" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold">모든 장비 풀강 (Lv.10)</div>
                      <div className="text-[10px] opacity-80">가방·속도·스캐너·스태미나 MAX</div>
                    </div>
                  </button>
                </div>

                {/* Instant Map Clear Actions */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={onBanishAllMonsters}
                    className="px-3 py-2.5 rounded-lg bg-[#112433] hover:bg-[#183348] text-sky-200 text-left flex items-center gap-2.5 cursor-pointer"
                  >
                    <Cross className="w-4 h-4 shrink-0 text-sky-300" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold">💥 전 맵 괴물 즉결 봉인 처형</div>
                      <div className="text-[10px] opacity-80">활성 괴물을 십자가 천벌로 즉시 승천·소멸</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={onVacuumFloor}
                    className={`px-3 py-2.5 rounded-lg text-left flex items-center gap-2.5 ${
                      isExploring
                        ? 'bg-[#10232b] hover:bg-[#17333e] text-cyan-200 cursor-pointer'
                        : 'bg-[#161b20] text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    <Coins className="w-4 h-4 shrink-0 text-cyan-300" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold">현재 층 전리품·코인·열쇠 싹쓸이</div>
                      <div className="text-[10px] opacity-80">서랍/바닥 아이템 전체 즉시 흡수</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={onCompleteFloor}
                    className={`px-3 py-2.5 rounded-lg text-left flex items-center gap-2.5 ${
                      isExploring
                        ? 'bg-[#1b2212] hover:bg-[#253018] text-lime-200 cursor-pointer'
                        : 'bg-[#161b20] text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    <Unlock className="w-4 h-4 shrink-0 text-lime-300" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold">현재 층 할당량 즉시 완료</div>
                      <div className="text-[10px] opacity-80">
                        {isExploring ? '모든 문 해금 & 목표 100%' : '챕터 입장 후 사용 가능'}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={onClearChapter}
                    className={`px-3 py-2.5 rounded-lg text-left flex items-center gap-2.5 ${
                      isExploring
                        ? 'bg-[#25180d] hover:bg-[#352212] text-amber-200 cursor-pointer'
                        : 'bg-[#161b20] text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    <Crown className="w-4 h-4 shrink-0 text-amber-300" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold">현재 챕터 즉시 클리어</div>
                      <div className="text-[10px] opacity-80">
                        {isExploring ? '엔딩 컷씬 & 배지/보상 지급' : '챕터 입장 후 사용 가능'}
                      </div>
                    </div>
                  </button>
                </div>

                {/* Ultra Luck Boost */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="text-xs font-semibold text-amber-200 flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5 text-amber-400" />
                    <span>초월 운 배율 (변이 · 크기 · 코인)</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {([1, 5, 20, 100, 1000, 10000] as const).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => onSetLuckBoost(lvl)}
                        className={`px-2 py-1 rounded-md text-xs font-mono-num font-bold cursor-pointer ${
                          luckBoost === lvl
                            ? 'bg-amber-400 text-[#120d05]'
                            : 'bg-[#17202a] text-slate-300 hover:bg-[#212e3c]'
                        }`}
                      >
                        {lvl >= 1000 ? `${lvl / 1000}Kx` : `${lvl}x`}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Ultra Speed Multiplier */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-cyan-200 flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5 text-cyan-400" />
                    <span>초월 이동 속도 배율</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {([1, 2, 3.5, 6, 10, 15, 25] as const).map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => onSetSpeedMult(spd)}
                        className={`px-2 py-1 rounded-md text-xs font-mono-num font-bold cursor-pointer ${
                          speedMult === spd
                            ? 'bg-cyan-400 text-[#071118]'
                            : 'bg-[#17202a] text-slate-300 hover:bg-[#212e3c]'
                        }`}
                      >
                        {spd}x
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}

          {activeTab === 'entities' && (
            <>
              {/* Entity Spawner */}
              <div className="rounded-xl bg-[#180d10] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold text-rose-300 flex items-center gap-1.5">
                    <Skull className="w-4 h-4 text-rose-400" />
                    <span>괴물 소환 · 즉결 봉인 · 제거 (전 챕터 작동)</span>
                  </div>
                  {!isExploring && (
                    <span className="text-[10px] text-rose-300/80 font-mono-num">
                      챕터 입장 후 소환 가능
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onSpawnEntity('flyrus')}
                    className="px-3 py-1.5 rounded-md bg-rose-950/85 hover:bg-rose-900 text-xs font-bold text-rose-200 cursor-pointer"
                  >
                    플라이러스 소환
                  </button>
                  <button
                    type="button"
                    onClick={() => onSpawnEntity('vission')}
                    className="px-3 py-1.5 rounded-md bg-cyan-950/85 hover:bg-cyan-900 text-xs font-bold text-cyan-200 cursor-pointer"
                  >
                    비시온 소환
                  </button>
                  <button
                    type="button"
                    onClick={() => onSpawnEntity('chaser')}
                    className="px-3 py-1.5 rounded-md bg-red-950/85 hover:bg-red-900 text-xs font-bold text-red-200 cursor-pointer"
                  >
                    러스트 소환
                  </button>
                  <button
                    type="button"
                    onClick={() => onSpawnEntity('chaser_cutscene')}
                    className="px-3 py-1.5 rounded-md bg-orange-950/85 hover:bg-orange-900 text-xs font-bold text-orange-200 cursor-pointer"
                  >
                    러스트 등장 컷신
                  </button>
                  <button
                    type="button"
                    onClick={onBanishAllMonsters}
                    className="px-3 py-1.5 rounded-md bg-sky-500/25 hover:bg-sky-500/35 text-xs font-bold text-sky-200 flex items-center gap-1 cursor-pointer"
                  >
                    <Cross className="w-3.5 h-3.5 text-sky-300" />
                    <span>전 맵 괴물 즉결 봉인</span>
                  </button>
                  <button
                    type="button"
                    onClick={onClearEntities}
                    className="px-3 py-1.5 rounded-md bg-[#1c232d] hover:bg-[#27313f] text-xs font-semibold text-slate-200 flex items-center gap-1 cursor-pointer"
                  >
                    <Swords className="w-3.5 h-3.5 text-emerald-300" />
                    <span>괴물 전체 제거</span>
                  </button>
                </div>
              </div>

              {/* Jumpscare & Crucifix Sealing Motion Test */}
              <div className="rounded-xl bg-[#101822] p-4 space-y-2.5">
                <div className="text-xs font-bold text-sky-300 flex items-center gap-1.5">
                  <Cross className="w-4 h-4 text-sky-400" />
                  <span>점프스퀘어 &amp; 십자가 천벌 봉인 3D 테스트</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={onTestCrucifixSeal}
                    className="px-3 py-1.5 rounded-md bg-sky-500/20 hover:bg-sky-500/30 text-xs font-bold text-sky-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Cross className="w-3.5 h-3.5 text-sky-300" />
                    <span>십자가 천벌 3D 봉인 테스트</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onTestJumpscare('flyrus')}
                    className="px-3 py-1.5 rounded-md bg-rose-900/60 hover:bg-rose-800/75 text-xs font-bold text-rose-100 cursor-pointer"
                  >
                    플라이러스 점프스퀘어
                  </button>
                  <button
                    type="button"
                    onClick={() => onTestJumpscare('vission')}
                    className="px-3 py-1.5 rounded-md bg-cyan-900/60 hover:bg-cyan-800/75 text-xs font-bold text-cyan-100 cursor-pointer"
                  >
                    비시온 점프스퀘어
                  </button>
                  <button
                    type="button"
                    onClick={() => onTestJumpscare('chaser')}
                    className="px-3 py-1.5 rounded-md bg-red-900/60 hover:bg-red-800/75 text-xs font-bold text-red-100 cursor-pointer"
                  >
                    러스트 점프스퀘어
                  </button>
                </div>
              </div>

              {/* Survival Items, Badges & Classes */}
              <div className="rounded-xl bg-[#0e141b] p-4 space-y-3">
                <div className="text-xs font-bold text-amber-300 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5">
                    <Award className="w-4 h-4 text-amber-300" />
                    <span>아이템 · 배지 · 클래스 관리</span>
                  </span>
                  <span className="font-mono-num text-[11px] text-slate-400">
                    배지 {earnedBadgeCount} / {BADGE_DEFS.length}
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={onGrantCh2Items}
                    className="px-3 py-1.5 rounded-md bg-amber-500/20 hover:bg-amber-500/30 text-xs font-bold text-amber-200 cursor-pointer"
                  >
                    +3 십자가 &amp; +3 붕대 즉시 지급
                  </button>
                  <button
                    type="button"
                    onClick={() => onGrantReviveTickets(50)}
                    className="px-3 py-1.5 rounded-md bg-rose-500/20 hover:bg-rose-500/30 text-xs font-bold text-rose-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    <HeartPulse className="w-3.5 h-3.5" />
                    <span>부활권 +50장 ({reviveTickets}장)</span>
                  </button>
                  <button
                    type="button"
                    onClick={onUnlockAllBadges}
                    className="px-3 py-1.5 rounded-md bg-emerald-500/20 hover:bg-emerald-500/30 text-xs font-bold text-emerald-200 cursor-pointer"
                  >
                    전체 배지 해금 ({BADGE_DEFS.length}/{BADGE_DEFS.length})
                  </button>
                  {confirmResetBadges ? (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmResetBadges(false);
                        onResetBadges();
                      }}
                      className="px-3 py-1.5 rounded-md bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>확인: 배지 초기화</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmResetBadges(true)}
                      className="px-3 py-1.5 rounded-md bg-[#182029] hover:bg-[#222d3a] text-xs font-semibold text-slate-300 flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>배지 초기화</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onUnlockAll}
                    className="px-3 py-1.5 rounded-md bg-purple-500/20 hover:bg-purple-500/30 text-xs font-bold text-purple-200 cursor-pointer"
                  >
                    모든 클래스 해금
                  </button>
                  {confirmResetClasses ? (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmResetClasses(false);
                        onResetClasses();
                      }}
                      className="px-3 py-1.5 rounded-md bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>확인: 클래스 초기화</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmResetClasses(true)}
                      className="px-3 py-1.5 rounded-md bg-[#182029] hover:bg-[#222d3a] text-xs font-semibold text-slate-300 flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>클래스 초기화</span>
                    </button>
                  )}
                </div>
              </div>
            </>
          )}

          {activeTab === 'warp' && (
            <>
              {/* Player Name-Based Creator Gift */}
              <form
                onSubmit={handleNameGiftSubmit}
                className="rounded-xl bg-[#181409] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                    <Gift className="w-4 h-4 text-amber-300" />
                    <span>플레이어 이름 입력 지급 (전 서버 방 자동 검색)</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onAddCredits(50000)}
                    className="px-2.5 py-1 rounded-md bg-cyan-500/20 hover:bg-cyan-500/30 text-[11px] font-bold text-cyan-200 cursor-pointer"
                  >
                    인게임 자금 +$50,000
                  </button>
                </div>

                {/* Reward Kind Selector */}
                <div className="grid grid-cols-3 gap-1.5 bg-[#0c0a04] p-1 rounded-lg">
                  {([
                    { id: 'coins' as CreatorGiftKind, label: '클래스코인' },
                    { id: 'tickets' as CreatorGiftKind, label: '부활권' },
                    { id: 'mega' as CreatorGiftKind, label: '축복 풀패키지' },
                  ]).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setGiftKind(opt.id)}
                      className={`py-1.5 px-2 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
                        giftKind === opt.id
                          ? 'bg-amber-400 text-[#120d05]'
                          : 'text-slate-300 hover:bg-[#19150b]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {/* Name Input + Amount + Submit */}
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    maxLength={24}
                    value={targetNameInput}
                    onChange={(e) => setTargetNameInput(e.target.value)}
                    placeholder="받는 플레이어 이름 (예: 벨보이-1234 또는 전체)"
                    className="flex-1 min-w-[190px] px-3 py-2 rounded-lg bg-[#0b0f14] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:bg-[#101720]"
                  />
                  <input
                    type="number"
                    min={1}
                    max={999999}
                    value={customCoinsText}
                    onChange={(e) => setCustomCoinsText(e.target.value)}
                    className="w-24 px-2 py-2 rounded-lg bg-[#0b0f14] text-center font-mono-num text-xs font-bold text-amber-300 focus:outline-none focus:bg-[#101720]"
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#120d05] text-xs font-extrabold cursor-pointer whitespace-nowrap"
                  >
                    이름으로 지급
                  </button>
                </div>

                {/* Quick Target Name Chips */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] text-slate-400 mr-0.5">빠른 선택:</span>
                  <button
                    type="button"
                    onClick={() => setTargetNameInput('본인')}
                    className="px-2 py-0.5 rounded bg-[#231d0c] hover:bg-[#312811] text-[11px] font-semibold text-amber-200 cursor-pointer"
                  >
                    본인 ({playerName})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTargetNameInput('전체')}
                    className="px-2 py-0.5 rounded bg-[#18222d] hover:bg-[#223040] text-[11px] font-semibold text-cyan-200 cursor-pointer"
                  >
                    방 전체
                  </button>
                  {remotePlayers.map((rp) => (
                    <button
                      key={rp.id}
                      type="button"
                      onClick={() => setTargetNameInput(rp.name)}
                      className="px-2 py-0.5 rounded bg-[#151e28] hover:bg-[#1f2c3b] text-[11px] font-semibold text-slate-200 cursor-pointer"
                    >
                      {rp.name}
                    </button>
                  ))}
                </div>

                {/* Quick Amount Presets */}
                <div className="flex flex-wrap gap-1.5">
                  {[500, 2500, 10000, 50000, 100000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => {
                        setCustomCoinsText(String(amt));
                        onGiftByName(targetNameInput, amt, giftKind);
                      }}
                      className="px-2.5 py-1 rounded bg-[#231b0b] hover:bg-[#332710] text-[11px] font-mono-num font-bold text-amber-300 cursor-pointer"
                    >
                      +{amt.toLocaleString()} {giftKind === 'tickets' ? '장' : giftKind === 'mega' ? '풀패키지' : '코인'}
                    </button>
                  ))}
                </div>

                <p className="text-[10px] text-slate-400 leading-snug">
                  접속 중인 다른 방 플레이어의 이름을 직접 써도 서버에서 찾아 즉시 지급됩니다. 축복 풀패키지는 코인·부활권·십자가·붕대를 함께 지급합니다.
                </p>
              </form>

              {/* Floor Teleport */}
              <form onSubmit={handleFloorSubmit} className="rounded-xl bg-[#0e141b] p-4 space-y-2.5">
                <label className="block text-xs text-slate-200 font-bold">
                  이동할 층 입력 (1 ~ {FINAL_FLOOR})
                </label>
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    onClick={() => adjustFloor(-10)}
                    className="px-2.5 py-2 rounded-lg bg-[#1a222b] hover:bg-[#232f3c] text-xs font-mono-num text-slate-200 cursor-pointer"
                  >
                    -10
                  </button>
                  <button
                    type="button"
                    onClick={() => adjustFloor(-1)}
                    className="px-2.5 py-2 rounded-lg bg-[#1a222b] hover:bg-[#232f3c] text-xs font-mono-num text-slate-200 cursor-pointer"
                  >
                    -1
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={FINAL_FLOOR}
                    value={floorText}
                    onChange={(e) => setFloorText(e.target.value)}
                    className="flex-1 min-w-[70px] px-3 py-2 rounded-lg bg-[#0b0f14] text-center font-mono-num text-lg font-bold text-amber-300 focus:outline-none focus:bg-[#101720]"
                  />
                  <button
                    type="button"
                    onClick={() => adjustFloor(1)}
                    className="px-2.5 py-2 rounded-lg bg-[#1a222b] hover:bg-[#232f3c] text-xs font-mono-num text-slate-200 cursor-pointer"
                  >
                    +1
                  </button>
                  <button
                    type="button"
                    onClick={() => adjustFloor(10)}
                    className="px-2.5 py-2 rounded-lg bg-[#1a222b] hover:bg-[#232f3c] text-xs font-mono-num text-slate-200 cursor-pointer"
                  >
                    +10
                  </button>
                  <button
                    type="submit"
                    className="py-2 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0d1012] font-bold text-xs sm:text-sm cursor-pointer whitespace-nowrap"
                  >
                    FLOOR {targetFloor} 이동
                  </button>
                </div>
                <div className="text-[11px] font-mono-num text-slate-400">
                  대상 구역: {targetFloor >= MINE_START_FLOOR ? 'CHAPTER 2 · THE MINE' : 'CHAPTER 1 · THE HOTEL'} (FLOOR {targetFloor})
                </div>
              </form>

              {/* Quick Chapter Warps */}
              <div className="rounded-xl bg-[#0e141b] p-4 space-y-2">
                <div className="text-xs font-bold text-slate-300">빠른 챕터 / 구간 워프 (CH 1 ~ 8)</div>
                <div className="flex flex-wrap gap-1.5">
                  {PRESETS.map((p) => (
                    <button
                      key={p.floor}
                      type="button"
                      onClick={() => onTeleport(p.floor)}
                      className="px-2.5 py-1.5 rounded-md bg-[#182029] hover:bg-[#242f3c] text-xs text-slate-200 cursor-pointer"
                    >
                      {p.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => onTeleportOutHotel(0)}
                    className="px-2.5 py-1.5 rounded-md bg-[#0f1d2b] hover:bg-[#172b3f] text-xs font-medium text-sky-200 cursor-pointer"
                  >
                    CH3 · OUT HOTEL
                  </button>
                  <button
                    type="button"
                    onClick={() => onTeleportOutHotel(99)}
                    className="px-2.5 py-1.5 rounded-md bg-[#0f1d2b] hover:bg-[#172b3f] text-xs font-medium text-sky-200 cursor-pointer"
                  >
                    CH3 · 호출기 앞
                  </button>
                  <button
                    type="button"
                    onClick={() => onTeleportBlackout(0)}
                    className="px-2.5 py-1.5 rounded-md bg-[#1f1230] hover:bg-[#2c1a45] text-xs font-medium text-purple-200 cursor-pointer"
                  >
                    CH4 · BLACK OUT (0/3)
                  </button>
                  <button
                    type="button"
                    onClick={() => onTeleportBlackout(3)}
                    className="px-2.5 py-1.5 rounded-md bg-[#1f1230] hover:bg-[#2c1a45] text-xs font-medium text-purple-200 cursor-pointer"
                  >
                    CH4 · 전력 복구
                  </button>
                  <button
                    type="button"
                    onClick={() => onTeleportAscent(ASCENT_START_FLOOR)}
                    className="px-2.5 py-1.5 rounded-md bg-[#0b241b] hover:bg-[#12382b] text-xs font-medium text-emerald-200 cursor-pointer"
                  >
                    CH5 · ASCENT ({ASCENT_START_FLOOR}층)
                  </button>
                  <button
                    type="button"
                    onClick={() => onTeleportAscent(2)}
                    className="px-2.5 py-1.5 rounded-md bg-[#0b241b] hover:bg-[#12382b] text-xs font-medium text-emerald-200 cursor-pointer"
                  >
                    CH5 · ASCENT (2층)
                  </button>
                  <button
                    type="button"
                    onClick={() => onTeleportRooftop(0)}
                    className="px-2.5 py-1.5 rounded-md bg-[#0c1d2e] hover:bg-[#14304b] text-xs font-medium text-cyan-200 cursor-pointer"
                  >
                    CH6 · ROOFTOP (입구)
                  </button>
                  <button
                    type="button"
                    onClick={() => onTeleportRooftop(3)}
                    className="px-2.5 py-1.5 rounded-md bg-[#0c1d2e] hover:bg-[#14304b] text-xs font-medium text-cyan-200 cursor-pointer"
                  >
                    CH6 · ROOFTOP (3/3)
                  </button>
                  <button
                    type="button"
                    onClick={() => onTeleportSewer(0)}
                    className="px-2.5 py-1.5 rounded-md bg-[#0d2214] hover:bg-[#14341e] text-xs font-medium text-lime-200 cursor-pointer"
                  >
                    CH7 · SEWER (입구)
                  </button>
                  <button
                    type="button"
                    onClick={() => onTeleportSewer(4)}
                    className="px-2.5 py-1.5 rounded-md bg-[#0d2214] hover:bg-[#14341e] text-xs font-medium text-lime-200 cursor-pointer"
                  >
                    CH7 · SEWER (4/4)
                  </button>
                  <button
                    type="button"
                    onClick={() => onTeleportCore(0)}
                    className="px-2.5 py-1.5 rounded-md bg-[#0d1c33] hover:bg-[#142b4d] text-xs font-medium text-cyan-200 cursor-pointer"
                  >
                    CH8 · MOON (입구)
                  </button>
                  <button
                    type="button"
                    onClick={() => onTeleportCore(3)}
                    className="px-2.5 py-1.5 rounded-md bg-[#0d1c33] hover:bg-[#142b4d] text-xs font-medium text-emerald-200 cursor-pointer"
                  >
                    CH8 · MOON (3/3)
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
