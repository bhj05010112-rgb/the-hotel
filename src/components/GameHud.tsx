import React, { useState } from 'react';
import {
  Award,
  Check,
  Coins,
  Compass,
  Crown,
  Droplets,
  KeyRound,
  Lock,
  Monitor,
  Pause,
  Pencil,
  RotateCcw,
  Smartphone,
  Star,
  ThermometerSnowflake,
  Users,
  Volume2,
  VolumeX,
  Wind,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  ASCENT_START_FLOOR,
  BADGE_DEFS,
  BadgeDefinition,
  BadgeId,
  ChapterId,
  CLASS_DEFS,
  FINAL_FLOOR,
  HOTEL_FINAL_FLOOR,
  HudSnapshot,
} from '../game/types';
import { DoorsSkullMark } from './DoorsSkullMark';
import { Minimap } from './Minimap';

interface GameHudProps {
  hud: HudSnapshot;
  mobileMode: boolean;
  lobbyModalTab: 'chapters' | 'badges' | null;
  onSetLobbyModalTab: (tab: 'chapters' | 'badges' | null) => void;
  onToggleMobileMode: () => void;
  onPause: () => void;
  onToggleMute: () => void;
  onSelectChapter: (chapter: ChapterId) => void;
  onExitLobbyElevator?: () => void;
  onOpenClassShop: () => void;
  onOpenMultiplayer: () => void;
  onChangePlayerName: (name: string) => void;
  onSelectFeaturedBadge?: (badgeId: BadgeId | null) => void;
  onZoomThirdPerson?: (delta: number) => void;
  onResetThirdPerson?: () => void;
  onAdjustSensitivity?: (delta: number) => void;
}

interface ChapterCardSpec {
  id: ChapterId;
  tag: string;
  title: string;
  desc: string;
  cardClass: string;
  tagClass: string;
  titleClass: string;
}

const CHAPTER_CARDS: ChapterCardSpec[] = [
  {
    id: 1,
    tag: `FLOOR 1 ~ ${HOTEL_FINAL_FLOOR}`,
    title: 'THE HOTEL',
    desc: `심야 호텔 객실과 히든방을 수색해 ${HOTEL_FINAL_FLOOR}층까지 강하하세요`,
    cardClass: 'bg-[#19130b]/92 hover:bg-[#241b0f]',
    tagClass: 'text-amber-400',
    titleClass: 'text-amber-200',
  },
  {
    id: 2,
    tag: `DOOR 031 ~ 0${FINAL_FLOOR}`,
    title: 'THE MINE',
    desc: `${FINAL_FLOOR}번 문까지 돌파하고 사다리를 타고 지상으로 탈출하세요`,
    cardClass: 'bg-[#19110a]/92 hover:bg-[#24180d]',
    tagClass: 'text-orange-400',
    titleClass: 'text-orange-200',
  },
  {
    id: 3,
    tag: 'DARK FOREST · HELI',
    title: 'THE OUT HOTEL',
    desc: '비 내리는 숲을 헤쳐나가 헬리콥터 호출기를 찾고 복귀하세요',
    cardClass: 'bg-[#0b1623]/92 hover:bg-[#102134]',
    tagClass: 'text-sky-400',
    titleClass: 'text-sky-200',
  },
  {
    id: 4,
    tag: '3 POWER LEVERS',
    title: 'THE BLACK OUT',
    desc: '정전된 호텔의 차단기 레버 3개를 내려 전력을 복구하세요',
    cardClass: 'bg-[#170e24]/92 hover:bg-[#211434]',
    tagClass: 'text-purple-300',
    titleClass: 'text-purple-200',
  },
  {
    id: 5,
    tag: `${ASCENT_START_FLOOR}층 → 1층`,
    title: 'THE ASCENT',
    desc: '숨겨진 기어와 층별 연료를 모아 엘리베이터로 1층까지 오르세요',
    cardClass: 'bg-[#0a1d16]/92 hover:bg-[#0f2b21]',
    tagClass: 'text-emerald-300',
    titleClass: 'text-emerald-200',
  },
  {
    id: 6,
    tag: 'BLIZZARD · CABLE CAR',
    title: 'THE ROOFTOP',
    desc: '폭설이 몰아치는 옥상에서 발전기 3기를 가동하고 탈출하세요',
    cardClass: 'bg-[#0c1627]/92 hover:bg-[#12223b]',
    tagClass: 'text-cyan-300',
    titleClass: 'text-cyan-200',
  },
  {
    id: 7,
    tag: '4 VALVES · TOXICITY',
    title: 'THE SEWER',
    desc: '유독 가스가 차오르는 하수도에서 배수 밸브 4개를 개방하세요',
    cardClass: 'bg-[#0c1c12]/92 hover:bg-[#122a1b]',
    tagClass: 'text-lime-300',
    titleClass: 'text-lime-200',
  },
  {
    id: 8,
    tag: '3 ENERGY CELLS · ROCKET',
    title: 'THE MOON',
    desc: '산소가 다하기 전에 달 기지에서 에너지 셀 3개를 장착하고 로켓을 타고 호텔로 복귀하세요',
    cardClass: 'bg-[#0b1326]/92 hover:bg-[#111e3b]',
    tagClass: 'text-cyan-300',
    titleClass: 'text-emerald-200',
  },
];

function isBadgeEarned(hud: HudSnapshot, badge: BadgeDefinition): boolean {
  return (
    hud.earnedBadges.includes(badge.id) ||
    (badge.chapter !== undefined && hud.clearedChapters.includes(badge.chapter))
  );
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  mobileMode,
  lobbyModalTab,
  onSetLobbyModalTab,
  onToggleMobileMode,
  onPause,
  onToggleMute,
  onSelectChapter,
  onExitLobbyElevator,
  onOpenClassShop,
  onOpenMultiplayer,
  onChangePlayerName,
  onSelectFeaturedBadge,
  onZoomThirdPerson,
  onResetThirdPerson,
  onAdjustSensitivity,
}) => {
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(hud.multiplayer.playerName);

  const quotaRatio = Math.min(100, Math.round((hud.deliveredValue / Math.max(1, hud.floorQuota)) * 100));
  const fuelRatio = Math.min(100, Math.round((hud.fuelDelivered / Math.max(1, hud.fuelQuota)) * 100));
  const staminaRatio = Math.max(
    0,
    Math.min(100, Math.round((hud.stamina / Math.max(1, hud.maxStamina)) * 100)),
  );
  const activeClass = CLASS_DEFS[hud.selectedClass];
  const isMine = hud.chapter === 2;
  const isOutHotel = hud.chapter === 3;
  const isBlackOut = hud.chapter === 4;
  const isAscent = hud.chapter === 5;
  const isRooftop = hud.chapter === 6;
  const isSewer = hud.chapter === 7;
  const isCore = hud.chapter === 8;
  const chapterGoal = isMine ? FINAL_FLOOR : isAscent ? 1 : HOTEL_FINAL_FLOOR;
  const earnedBadgesList = BADGE_DEFS.filter((b) => isBadgeEarned(hud, b));
  const earnedBadgeCount = earnedBadgesList.length;
  const featuredBadge =
    earnedBadgesList.find((b) => b.id === hud.featuredBadgeId) ??
    earnedBadgesList[0] ??
    null;

  const chapterBadgeDefs = BADGE_DEFS.filter((b) => b.category === 'chapter');
  const featBadgeDefs = BADGE_DEFS.filter((b) => b.category === 'feat');

  const renderBadgeGrid = () => (
    <div className="space-y-3.5">
      <div className="space-y-2">
        <div className="text-[11px] font-bold text-slate-400">
          챕터 클리어 배지 ({chapterBadgeDefs.filter((b) => isBadgeEarned(hud, b)).length}/{chapterBadgeDefs.length})
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {chapterBadgeDefs.map((slot) => {
            const unlocked = isBadgeEarned(hud, slot);
            const isFeatured = featuredBadge?.id === slot.id;
            return (
              <button
                key={slot.id}
                type="button"
                disabled={!unlocked}
                onClick={() => {
                  if (!unlocked) return;
                  onSelectFeaturedBadge?.(hud.featuredBadgeId === slot.id ? null : slot.id);
                }}
                className={`text-left rounded-xl p-3.5 flex flex-col gap-2.5 transition-colors ${
                  unlocked
                    ? `${slot.accentBg} cursor-pointer hover:brightness-110`
                    : 'bg-[#121821] cursor-default'
                }`}
              >
                <div className="flex items-center justify-between gap-2 w-full">
                  <div className="w-9 h-9 rounded-lg bg-black/25 flex items-center justify-center shrink-0">
                    {isFeatured ? (
                      <Star className={`w-5 h-5 fill-current ${slot.accentIcon}`} />
                    ) : unlocked ? (
                      <Award className={`w-5 h-5 ${slot.accentIcon}`} />
                    ) : (
                      <Lock className="w-4 h-4 text-slate-500" />
                    )}
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                      isFeatured
                        ? 'bg-amber-400 text-[#120d05]'
                        : unlocked
                          ? 'bg-black/25 text-white'
                          : 'bg-[#0c1016] text-slate-500'
                    }`}
                  >
                    {isFeatured ? '★ 대표 배지' : unlocked ? '대표 지정' : '잠금'}
                  </span>
                </div>
                <div>
                  <div
                    className={`font-display text-base font-extrabold ${
                      unlocked ? slot.accentText : 'text-slate-300'
                    }`}
                  >
                    {slot.name}
                  </div>
                  <div className="text-[11px] text-slate-300/85 mt-0.5 leading-snug">
                    {slot.condition}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2">
        <div className="text-[11px] font-bold text-slate-400">
          특수 도전 배지 ({featBadgeDefs.filter((b) => isBadgeEarned(hud, b)).length}/{featBadgeDefs.length})
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[38vh] overflow-y-auto pr-1">
          {featBadgeDefs.map((slot) => {
            const unlocked = isBadgeEarned(hud, slot);
            const isFeatured = featuredBadge?.id === slot.id;
            return (
              <button
                key={slot.id}
                type="button"
                disabled={!unlocked}
                onClick={() => {
                  if (!unlocked) return;
                  onSelectFeaturedBadge?.(hud.featuredBadgeId === slot.id ? null : slot.id);
                }}
                className={`text-left rounded-xl p-3.5 flex items-center gap-3 transition-colors ${
                  unlocked
                    ? `${slot.accentBg} cursor-pointer hover:brightness-110`
                    : 'bg-[#121821] cursor-default'
                }`}
              >
                <div className="w-10 h-10 rounded-lg bg-black/25 flex items-center justify-center shrink-0">
                  {isFeatured ? (
                    <Star className={`w-5 h-5 fill-current ${slot.accentIcon}`} />
                  ) : unlocked ? (
                    <Award className={`w-5 h-5 ${slot.accentIcon}`} />
                  ) : (
                    <Lock className="w-4 h-4 text-slate-500" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className={`font-display text-base font-extrabold truncate ${
                        unlocked ? slot.accentText : 'text-slate-300'
                      }`}
                    >
                      {slot.name}
                    </div>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md shrink-0 ${
                        isFeatured
                          ? 'bg-amber-400 text-[#120d05]'
                          : unlocked
                            ? 'bg-black/25 text-white'
                            : 'bg-[#0c1016] text-slate-500'
                      }`}
                    >
                      {isFeatured ? '★ 대표 배지' : unlocked ? '대표 지정' : '잠금'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-300/85 mt-0.5 leading-snug">
                    {slot.condition}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );

  if (hud.phase === 'lobby') {
    const activeLobbyTab: 'chapters' | 'badges' | null = hud.inElevator
      ? lobbyModalTab === 'badges'
        ? 'badges'
        : 'chapters'
      : lobbyModalTab;
    const modalOpen = activeLobbyTab !== null;

    return (
      <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 sm:p-4 md:p-5">
        {/* Clean Minimal Lobby Header */}
        <div className="flex flex-wrap items-start justify-between gap-2.5 pr-28 sm:pr-32">
          {/* Top-Left: Profile + Objective + Dedicated Badge Slots */}
          <div className="flex flex-col items-start gap-2 max-w-[min(92vw,480px)]">
            <div className="pointer-events-auto bg-[#0d1218]/86 rounded-xl px-3.5 py-2 flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-slate-400">최고</span>
                <span className="font-mono-num text-xs sm:text-sm font-bold text-amber-300">
                  {hud.bestFloor}F
                </span>
              </div>

              <div className="h-4 w-px bg-white/10" />

              <div className="flex items-center gap-1.5">
                <Crown className="w-3.5 h-3.5 shrink-0" style={{ color: activeClass.color }} />
                <span className="text-xs font-bold whitespace-nowrap" style={{ color: activeClass.color }}>
                  {activeClass.name}
                </span>
              </div>

              <div className="h-4 w-px bg-white/10" />

              <div className="flex items-center gap-1">
                <Coins className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span className="font-mono-num text-xs sm:text-sm font-bold text-amber-300">
                  {hud.classCoins}
                </span>
              </div>

              <div className="h-4 w-px bg-white/10" />

              {editingName ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const cleaned = nameDraft.trim();
                    if (cleaned) onChangePlayerName(cleaned);
                    setEditingName(false);
                  }}
                  className="flex items-center gap-1"
                >
                  <input
                    type="text"
                    maxLength={18}
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    autoFocus
                    className="w-24 sm:w-28 h-7 px-2 rounded bg-[#0a0e13] text-xs text-white focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="w-7 h-7 rounded bg-cyan-500 hover:bg-cyan-400 text-[#071016] flex items-center justify-center cursor-pointer"
                    aria-label="이름 저장"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setNameDraft(hud.multiplayer.playerName);
                    setEditingName(true);
                  }}
                  className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[#151d27] hover:bg-[#1d2835] text-xs font-bold text-white cursor-pointer whitespace-nowrap shrink-0"
                  title="내 이름 변경"
                >
                  <span>{hud.multiplayer.playerName}</span>
                  <Pencil className="w-3 h-3 text-slate-400" />
                </button>
              )}

              {featuredBadge && (
                <>
                  <div className="h-4 w-px bg-white/10" />
                  <button
                    type="button"
                    onClick={() => onSetLobbyModalTab('badges')}
                    className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer whitespace-nowrap ${featuredBadge.accentBg} ${featuredBadge.accentText}`}
                    title="대표 배지 변경 (B)"
                  >
                    <Star className="w-3 h-3 fill-current shrink-0" />
                    <span>{featuredBadge.name}</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Clean Lobby Action Cluster + Badge Tab */}
          <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                onSetLobbyModalTab(activeLobbyTab === 'chapters' && !hud.inElevator ? null : 'chapters')
              }
              title="챕터 선택 (Tab)"
              className={`h-8 px-2.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                activeLobbyTab === 'chapters'
                  ? 'bg-amber-300 text-[#0d1012]'
                  : 'bg-amber-400 hover:bg-amber-300 text-[#0d1012]'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              <span>챕터</span>
            </button>
            <button
              type="button"
              onClick={() => onSetLobbyModalTab(activeLobbyTab === 'badges' ? null : 'badges')}
              title="배지 탭 열기 (B)"
              className={`h-8 px-2.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                activeLobbyTab === 'badges'
                  ? 'bg-amber-500/30 text-amber-100'
                  : 'bg-[#1a150b]/90 hover:bg-[#271f10] text-amber-200'
              }`}
            >
              <Award className="w-3.5 h-3.5 text-amber-300" />
              <span className="font-mono-num text-[11px] text-amber-300">
                {earnedBadgeCount}/{BADGE_DEFS.length}
              </span>
            </button>
            <button
              type="button"
              onClick={onOpenMultiplayer}
              title="실시간 멀티플레이 (M)"
              className="h-8 px-2.5 rounded-lg bg-[#0d1f29]/90 hover:bg-[#132c3b] text-cyan-200 text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Users className="w-3.5 h-3.5 text-cyan-400" />
              <span>
                {hud.multiplayer.connected
                  ? `${hud.multiplayer.roomId} · ${hud.multiplayer.players.length + 1}P`
                  : hud.multiplayer.connecting
                    ? '연결 중'
                    : '멀티'}
              </span>
            </button>
            <button
              type="button"
              onClick={onOpenClassShop}
              title="클래스 상점 (K)"
              className="h-8 px-2.5 rounded-lg bg-[#20180d]/90 hover:bg-[#2d2212] text-amber-200 text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Crown className="w-3.5 h-3.5 text-amber-400" />
              <span>상점</span>
            </button>
            <button
              type="button"
              onClick={onToggleMobileMode}
              title={mobileMode ? 'PC 조작으로 전환 (G)' : '모바일 터치 조작으로 전환 (G)'}
              className={`h-8 w-8 rounded-lg flex items-center justify-center cursor-pointer shrink-0 ${
                mobileMode
                  ? 'bg-emerald-500/25 text-emerald-200'
                  : 'bg-[#0d1218]/88 hover:bg-[#17202b] text-slate-200'
              }`}
            >
              {mobileMode ? (
                <Smartphone className="w-3.5 h-3.5" />
              ) : (
                <Monitor className="w-3.5 h-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              title={hud.muted ? '소리 켜기 (N)' : '음소거 (N)'}
              className="h-8 w-8 rounded-lg bg-[#0d1218]/88 hover:bg-[#17202b] flex items-center justify-center text-slate-200 cursor-pointer shrink-0"
            >
              {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* 1st-Person Center Crosshair */}
        {hud.cameraMode === 'visor' && !modalOpen && (
          <div
            aria-hidden="true"
            className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
          >
            <div className="w-2 h-2 rounded-full bg-amber-300/90 shadow-[0_0_2px_rgba(0,0,0,0.9)]" />
          </div>
        )}

        {/* Unified Lobby Hub Modal with Chapter Select Tab & Badge Tab */}
        {modalOpen && (
          <div
            className="fixed inset-0 z-20 flex items-center justify-center p-3 sm:p-4 pointer-events-auto bg-[#06090d]/50"
            onClick={() => {
              if (!hud.inElevator) onSetLobbyModalTab(null);
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-[min(1020px,95vw)] max-h-[84vh] overflow-y-auto touch-pan-y bg-[#0b0f14]/96 rounded-2xl p-4 sm:p-5 shadow-2xl space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                {/* Tab Bar: 챕터 선택 | 배지 */}
                <div className="flex items-center gap-1.5 bg-[#06090d] p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => onSetLobbyModalTab('chapters')}
                    className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-extrabold flex items-center gap-1.5 cursor-pointer transition-colors ${
                      activeLobbyTab === 'chapters'
                        ? 'bg-amber-400 text-[#120d05]'
                        : 'text-slate-300 hover:bg-[#131a23]'
                    }`}
                  >
                    <Compass className="w-4 h-4" />
                    <span>챕터 선택</span>
                    {!mobileMode && <span className="text-[10px] font-mono-num opacity-75">[Tab]</span>}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetLobbyModalTab('badges')}
                    className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-extrabold flex items-center gap-1.5 cursor-pointer transition-colors ${
                      activeLobbyTab === 'badges'
                        ? 'bg-amber-400 text-[#120d05]'
                        : 'text-slate-300 hover:bg-[#131a23]'
                    }`}
                  >
                    <Award className="w-4 h-4" />
                    <span>
                      배지 ({earnedBadgeCount}/{BADGE_DEFS.length})
                    </span>
                    {!mobileMode && <span className="text-[10px] font-mono-num opacity-75">[B]</span>}
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  {!mobileMode && hud.inElevator && activeLobbyTab === 'chapters' && (
                    <div className="hidden sm:block text-[11px] sm:text-xs text-slate-300 bg-white/5 rounded-md px-2.5 py-1">
                      [1]~[8] 또는 클릭 · [S]로 나가기
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onSetLobbyModalTab(null);
                      if (hud.inElevator) {
                        onExitLobbyElevator?.();
                      }
                    }}
                    className="w-8 h-8 rounded-lg bg-[#1a222d] hover:bg-[#243040] flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
                    aria-label="닫기"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {activeLobbyTab === 'chapters' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {CHAPTER_CARDS.map((ch) => {
                    const isCleared = hud.clearedChapters.includes(ch.id);
                    const badgeDef = BADGE_DEFS.find((b) => b.chapter === ch.id);
                    const badgeLabel = badgeDef?.name ?? null;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => {
                          onSetLobbyModalTab(null);
                          onSelectChapter(ch.id);
                        }}
                        className={`text-left rounded-xl px-3.5 py-3 text-slate-100 transition-colors cursor-pointer flex flex-col justify-between gap-1.5 ${ch.cardClass}`}
                      >
                        <div>
                          <div className={`flex items-center justify-between gap-1 text-[10px] font-mono-num ${ch.tagClass}`}>
                            <span>CH {ch.id} · [{ch.id}]</span>
                            {isCleared ? (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold">
                                {badgeLabel ? `CLEAR · ${badgeLabel}` : 'CLEAR'}
                              </span>
                            ) : (
                              <span className="truncate">{ch.tag}</span>
                            )}
                          </div>
                          <div className={`mt-1 font-display text-base font-extrabold tracking-wider ${ch.titleClass}`}>
                            {ch.title}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-300 leading-snug">
                            {ch.desc}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-[11px] text-slate-400">
                    획득한 배지를 클릭하면 프로필에 대표 배지로 장착됩니다
                  </p>
                  {renderBadgeGrid()}
                </div>
              )}
            </div>
          </div>
        )}

        {!mobileMode && hud.cameraMode === 'tactical' && !modalOpen && (
          <div className="fixed bottom-3 right-3 z-15 pointer-events-auto bg-[#0e1318]/86 rounded-xl px-2 py-1.5 flex items-center gap-1 shadow-lg">
            <span className="text-[10px] font-semibold text-slate-400 px-1 whitespace-nowrap">
              3인칭 시점
            </span>
            <button
              type="button"
              onClick={() => onZoomThirdPerson?.(0.16)}
              title="3인칭 축소 (마우스 휠 아래 / [)"
              className="w-7 h-7 rounded-lg bg-[#161e28] hover:bg-[#1f2a38] text-slate-200 flex items-center justify-center cursor-pointer"
              aria-label="3인칭 시점 축소"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onZoomThirdPerson?.(-0.16)}
              title="3인칭 확대 (마우스 휠 위 / ])"
              className="w-7 h-7 rounded-lg bg-[#161e28] hover:bg-[#1f2a38] text-slate-200 flex items-center justify-center cursor-pointer"
              aria-label="3인칭 시점 확대"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onResetThirdPerson?.()}
              title="3인칭 각도·거리 초기화"
              className="px-2 h-7 rounded-lg bg-[#161e28] hover:bg-[#1f2a38] text-amber-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
              aria-label="3인칭 시점 초기화"
            >
              <RotateCcw className="w-3 h-3" />
              <span>초기화</span>
            </button>
          </div>
        )}

        <div />
      </div>
    );
  }

  if (hud.phase === 'cutscene') {
    const vigAlpha = Math.max(0.28, Math.min(0.92, hud.cutsceneVignette));
    const impactAlpha = Math.max(0, Math.min(0.85, hud.cutsceneImpactFlash));
    const encroach = Math.max(0, Math.min(1, hud.deathEncroachProgress));
    const skullAlpha = Math.max(0, Math.min(1, hud.deathSkullProgress));
    const holePct = Math.max(0, Math.round((1 - Math.pow(encroach, 0.85)) * 56));
    const edgePct = Math.max(holePct + 14, Math.round((1 - encroach * 0.82) * 86));

    return (
      <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between">
        {/* Cinematic Peripheral Vignette */}
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none"
          style={{
            background: `radial-gradient(circle at 50% 48%, rgba(0,0,0,0) 42%, rgba(0,0,0,${vigAlpha.toFixed(2)}) 100%)`,
          }}
        />

        {/* Concussive / Heat Impact Flash */}
        {impactAlpha > 0.01 && (
          <div
            aria-hidden="true"
            className="fixed inset-0 pointer-events-none"
            style={{
              background:
                'radial-gradient(circle at 50% 50%, rgba(251,146,60,0.18) 25%, rgba(220,38,38,0.68) 100%)',
              opacity: impactAlpha,
            }}
          />
        )}

        {/* Progressive / Sudden Blackout Overlay */}
        <div
          aria-hidden="true"
          className={`fixed inset-0 bg-black pointer-events-none ${
            hud.cutsceneInstantBlackout ? '' : 'transition-opacity duration-150'
          }`}
          style={{ opacity: hud.cutsceneBlackout }}
        />

        {/* Abyssal Death Encroachment Sequence (화면 암전 후 어둠이 사방에서 잠식) */}
        {encroach > 0.005 && (
          <div aria-hidden="true" className="fixed inset-0 z-10 pointer-events-none overflow-hidden">
            <div
              className="absolute inset-0"
              style={{
                background: `radial-gradient(circle at 50% 50%, rgba(16,0,4,0.08) ${holePct}%, rgba(36,2,8,0.92) ${Math.min(100, holePct + 18)}%, rgba(0,0,0,1) ${edgePct}%)`,
                opacity: Math.min(1, 0.35 + encroach * 0.72),
              }}
            />
            <div
              className="absolute inset-[-18%]"
              style={{
                background:
                  'conic-gradient(from 12deg, rgba(0,0,0,0.98) 0deg 22deg, rgba(44,4,10,0.42) 34deg, rgba(0,0,0,0.96) 46deg 76deg, rgba(58,6,14,0.38) 92deg, rgba(0,0,0,0.98) 110deg 145deg, rgba(40,3,9,0.42) 162deg, rgba(0,0,0,0.97) 182deg 220deg, rgba(55,5,12,0.38) 236deg, rgba(0,0,0,0.98) 256deg 296deg, rgba(45,4,10,0.4) 316deg, rgba(0,0,0,0.98) 338deg 360deg)',
                transform: `scale(${(1.42 - encroach * 0.56).toFixed(3)}) rotate(${(encroach * 26).toFixed(1)}deg)`,
                opacity: Math.min(0.95, encroach * 1.15),
              }}
            />
            <div
              className="absolute inset-0 bg-black"
              style={{
                opacity: Math.max(0, (encroach - 0.72) / 0.28),
              }}
            />
          </div>
        )}

        {/* DOORS-Style Angular Skull Death Mark Revealed After Encroachment */}
        {skullAlpha > 0.005 && (
          <div
            aria-hidden="true"
            className="fixed inset-0 z-20 flex flex-col items-center justify-center pointer-events-none px-4"
            style={{
              opacity: skullAlpha,
              transform: `scale(${(1.24 - skullAlpha * 0.24).toFixed(3)})`,
            }}
          >
            <DoorsSkullMark className="w-28 h-28 sm:w-36 sm:h-36" />
            <div className="mt-3 font-display text-2xl sm:text-3xl font-extrabold tracking-[0.38em] text-sky-100">
              YOU DIED
            </div>
            <div className="mt-1.5 text-xs sm:text-sm font-medium tracking-wider text-slate-400">
              어둠에 잠식되었습니다
            </div>
          </div>
        )}

        {/* Top Letterbox Bar */}
        <div className="relative z-10 h-12 md:h-16 bg-black" />

        {/* Center Crosshair when player can look/walk around */}
        {hud.cutsceneInteractive && (
          <div
            aria-hidden="true"
            className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 pointer-events-none"
          >
            <div className="w-2 h-2 rounded-full bg-amber-300/90 shadow-[0_0_2px_rgba(0,0,0,0.9)]" />
          </div>
        )}

        {/* Bottom Letterbox Bar */}
        <div className="relative z-10 h-16 md:h-20 bg-black" />
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-2.5 sm:p-4">
      {/* Top Perimeter Status Row */}
      <div className="flex items-start justify-between gap-2 sm:gap-4">
        {/* Top-Left: Compact Floor / Goal / Economy */}
        <div className="flex flex-col items-start gap-1.5 max-w-[54vw] sm:max-w-none">
          <div className="bg-[#0e1318]/82 rounded-lg px-2.5 py-1.5 sm:px-3.5 sm:py-2 flex flex-wrap items-center gap-2.5 sm:gap-3.5">
            <div>
              <div className="text-[10px] text-slate-400 leading-none">
                {`CH${hud.chapter}`}
              </div>
              <div
                className={`font-display text-base sm:text-xl font-extrabold tabular-nums leading-tight ${
                  isCore
                    ? hud.coreRodsInstalled >= hud.coreRodsTotal
                      ? 'text-emerald-400'
                      : 'text-rose-400'
                    : isSewer
                      ? hud.sewerValvesActive >= hud.sewerValvesTotal
                        ? 'text-emerald-400'
                        : 'text-lime-400'
                      : isRooftop
                        ? hud.rooftopGeneratorsActive >= hud.rooftopGeneratorsTotal
                          ? 'text-emerald-400'
                          : 'text-cyan-300'
                        : isAscent
                          ? 'text-emerald-400'
                          : isBlackOut
                            ? hud.powerRestored
                              ? 'text-emerald-400'
                              : 'text-purple-400'
                            : isOutHotel
                              ? 'text-sky-400'
                              : isMine
                                ? 'text-orange-400'
                                : 'text-amber-400'
                }`}
              >
                {isCore ? (
                  `${hud.coreRodsInstalled}/${hud.coreRodsTotal}`
                ) : isSewer ? (
                  `${hud.sewerValvesActive}/${hud.sewerValvesTotal}`
                ) : isRooftop ? (
                  `${hud.rooftopGeneratorsActive}/${hud.rooftopGeneratorsTotal}`
                ) : isBlackOut ? (
                  `${hud.leversPulled}/${hud.leversTotal}`
                ) : isOutHotel ? (
                  hud.outCallerFound ? 'RESCUE' : '0/1'
                ) : (
                  <>
                    {isMine ? `${hud.floor}` : `${hud.floor}F`}
                    <span className="text-[11px] font-semibold text-slate-400">
                      /{isAscent ? '1F' : chapterGoal}
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="h-7 w-px bg-white/10" />

            {isCore ? (
              <>
                <div className="min-w-[84px] sm:min-w-[110px]">
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span className="text-slate-300">에너지 셀</span>
                    <span className="font-mono-num font-bold text-cyan-300">
                      {hud.coreRodsInstalled}/{hud.coreRodsTotal}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full origin-left transition-transform duration-200 ${
                        hud.coreRodsInstalled >= hud.coreRodsTotal
                          ? 'bg-emerald-400'
                          : 'bg-cyan-400'
                      }`}
                      style={{
                        transform: `scaleX(${Math.max(
                          0.05,
                          hud.coreRodsInstalled / Math.max(1, hud.coreRodsTotal),
                        )})`,
                      }}
                    />
                  </div>
                </div>
                <div className="min-w-[64px] sm:min-w-[82px]">
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <Wind
                      className={`w-3 h-3 ${
                        hud.coreStability <= 35 ? 'text-rose-400' : 'text-cyan-300'
                      }`}
                    />
                    <span
                      className={`font-mono-num font-bold ${
                        hud.coreStability <= 35 ? 'text-rose-400' : 'text-cyan-200'
                      }`}
                    >
                      {Math.round(hud.coreStability)}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full origin-left transition-transform duration-150 ${
                        hud.coreStability <= 35 ? 'bg-rose-500' : 'bg-cyan-400'
                      }`}
                      style={{ transform: `scaleX(${Math.max(0.02, hud.coreStability / 100)})` }}
                    />
                  </div>
                </div>
              </>
            ) : isSewer ? (
              <>
                <div className="min-w-[84px] sm:min-w-[110px]">
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span className="text-slate-300">밸브</span>
                    <span className="font-mono-num font-bold text-lime-300">
                      {hud.sewerValvesActive}/{hud.sewerValvesTotal}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full origin-left transition-transform duration-200 ${
                        hud.sewerValvesActive >= hud.sewerValvesTotal
                          ? 'bg-emerald-400'
                          : 'bg-lime-400'
                      }`}
                      style={{
                        transform: `scaleX(${Math.max(
                          0.05,
                          hud.sewerValvesActive / Math.max(1, hud.sewerValvesTotal),
                        )})`,
                      }}
                    />
                  </div>
                </div>
                <div className="min-w-[64px] sm:min-w-[82px]">
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <Droplets
                      className={`w-3 h-3 ${
                        hud.sewerToxicity >= 65 ? 'text-rose-400' : 'text-lime-300'
                      }`}
                    />
                    <span
                      className={`font-mono-num font-bold ${
                        hud.sewerToxicity >= 65 ? 'text-rose-400' : 'text-lime-200'
                      }`}
                    >
                      {Math.round(hud.sewerToxicity)}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full origin-left transition-transform duration-150 ${
                        hud.sewerToxicity >= 65 ? 'bg-rose-500' : 'bg-lime-400'
                      }`}
                      style={{ transform: `scaleX(${Math.max(0.02, hud.sewerToxicity / 100)})` }}
                    />
                  </div>
                </div>
              </>
            ) : isRooftop ? (
              <>
                <div className="min-w-[84px] sm:min-w-[110px]">
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span className="text-slate-300">발전기</span>
                    <span className="font-mono-num font-bold text-cyan-300">
                      {hud.rooftopGeneratorsActive}/{hud.rooftopGeneratorsTotal}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full origin-left transition-transform duration-200 ${
                        hud.rooftopGeneratorsActive >= hud.rooftopGeneratorsTotal
                          ? 'bg-emerald-400'
                          : 'bg-cyan-400'
                      }`}
                      style={{
                        transform: `scaleX(${Math.max(
                          0.05,
                          hud.rooftopGeneratorsActive / Math.max(1, hud.rooftopGeneratorsTotal),
                        )})`,
                      }}
                    />
                  </div>
                </div>
                <div className="min-w-[64px] sm:min-w-[82px]">
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <ThermometerSnowflake
                      className={`w-3 h-3 ${
                        hud.rooftopWarmth <= 35 ? 'text-rose-400' : 'text-sky-300'
                      }`}
                    />
                    <span
                      className={`font-mono-num font-bold ${
                        hud.rooftopWarmth <= 35 ? 'text-rose-400' : 'text-sky-200'
                      }`}
                    >
                      {Math.round(hud.rooftopWarmth)}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full origin-left transition-transform duration-150 ${
                        hud.rooftopWarmth <= 35 ? 'bg-rose-500' : 'bg-sky-400'
                      }`}
                      style={{ transform: `scaleX(${Math.max(0.02, hud.rooftopWarmth / 100)})` }}
                    />
                  </div>
                </div>
                {hud.rooftopWindActive && (
                  <Wind className="w-3.5 h-3.5 text-sky-300" />
                )}
              </>
            ) : isAscent ? (
              <>
                <div className="min-w-[96px] sm:min-w-[125px]">
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span className="text-slate-300">
                      {!hud.gearInstalled ? '기어 필요' : '연료'}
                    </span>
                    <span
                      className={`font-mono-num font-bold ${
                        hud.quotaMet ? 'text-emerald-300' : 'text-amber-300'
                      }`}
                    >
                      {hud.fuelDelivered}/{hud.fuelQuota}L
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full transition-transform duration-200 origin-left ${
                        hud.quotaMet ? 'bg-emerald-400' : 'bg-lime-400'
                      }`}
                      style={{ transform: `scaleX(${Math.max(0.02, fuelRatio / 100)})` }}
                    />
                  </div>
                </div>
                <span className="font-mono-num text-sm font-bold text-cyan-300">${hud.credits}</span>
              </>
            ) : isBlackOut ? (
              <div className="min-w-[96px] sm:min-w-[125px]">
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="text-slate-300">차단기</span>
                  <span
                    className={`font-mono-num font-bold ${
                      hud.powerRestored ? 'text-emerald-300' : 'text-purple-300'
                    }`}
                  >
                    {hud.leversPulled}/{hud.leversTotal}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full origin-left transition-transform duration-200 ${
                      hud.powerRestored ? 'bg-emerald-400' : 'bg-purple-400'
                    }`}
                    style={{
                      transform: `scaleX(${Math.max(
                        0.02,
                        Math.min(1, hud.leversPulled / Math.max(1, hud.leversTotal)),
                      )})`,
                    }}
                  />
                </div>
              </div>
            ) : isOutHotel ? (
              <div className="min-w-[84px] sm:min-w-[110px]">
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="text-slate-300">호출기</span>
                  <span className="font-mono-num font-bold text-sky-300">
                    {hud.outCallerFound ? '1/1' : '0/1'}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full origin-left transition-transform duration-200 ${
                      hud.outCallerFound ? 'bg-emerald-400' : 'bg-sky-400'
                    }`}
                    style={{
                      transform: `scaleX(${hud.outCallerFound ? 1 : 0.14})`,
                    }}
                  />
                </div>
              </div>
            ) : isMine ? (
              <div className="min-w-[88px] sm:min-w-[120px]">
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="text-slate-300">탈출</span>
                  <span className="font-mono-num font-bold text-orange-300">
                    {Math.max(
                      0,
                      Math.min(
                        100,
                        Math.round(
                          ((hud.floor - HOTEL_FINAL_FLOOR) / (FINAL_FLOOR - HOTEL_FINAL_FLOOR)) * 100,
                        ),
                      ),
                    )}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-orange-400 origin-left transition-transform duration-200"
                    style={{
                      transform: `scaleX(${Math.max(
                        0.02,
                        Math.min(
                          1,
                          (hud.floor - HOTEL_FINAL_FLOOR) / (FINAL_FLOOR - HOTEL_FINAL_FLOOR),
                        ),
                      )})`,
                    }}
                  />
                </div>
              </div>
            ) : (
              <>
                <div className="min-w-[96px] sm:min-w-[130px]">
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span className="text-slate-300">할당량</span>
                    <span
                      className={`font-mono-num font-bold ${
                        hud.quotaMet ? 'text-emerald-400' : 'text-amber-300'
                      }`}
                    >
                      ${hud.deliveredValue}/${hud.floorQuota}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full transition-transform duration-200 origin-left ${
                        hud.quotaMet ? 'bg-emerald-500' : 'bg-amber-500'
                      }`}
                      style={{ transform: `scaleX(${quotaRatio / 100})` }}
                    />
                  </div>
                </div>
                <span className="font-mono-num text-sm sm:text-base font-bold text-cyan-300">
                  ${hud.credits}
                </span>
              </>
            )}

            <div className="h-7 w-px bg-white/10" />

            <div className="flex items-center gap-1 font-mono-num text-sm font-bold text-amber-300">
              <Coins className="w-3.5 h-3.5 text-amber-300" />
              <span>{hud.classCoins}</span>
            </div>
          </div>

          {hud.hasHiddenKey && (
            <div className="bg-[#1b1608]/88 text-amber-300 px-2.5 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1">
              <KeyRound className="w-3 h-3 text-amber-400" />
              <span>열쇠 보유</span>
            </div>
          )}
        </div>

        {/* Top-Right: Compact Stamina, Buttons & Minimap */}
        <div className="flex flex-col items-end gap-1.5 mt-7">
          <div className="flex items-center justify-end gap-1.5">
            <div className="bg-[#0e1318]/82 rounded-lg px-2.5 py-1.5 flex items-center">
              <div className="min-w-[60px] sm:min-w-[88px]">
                <div className="flex items-center justify-between text-[10px] mb-0.5">
                  <span className="text-slate-400">ST</span>
                  <span className="font-mono-num font-bold text-cyan-300">
                    {staminaRatio}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-cyan-400 origin-left transition-transform duration-100"
                    style={{ transform: `scaleX(${staminaRatio / 100})` }}
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 pointer-events-auto">
              <button
                type="button"
                onClick={onOpenMultiplayer}
                title="실시간 멀티플레이 (M)"
                className="h-8 px-2 rounded-lg bg-[#0d1f29]/88 hover:bg-[#132c3b] flex items-center gap-1 text-cyan-200 text-xs font-bold cursor-pointer"
              >
                <Users className="w-3.5 h-3.5 text-cyan-400" />
                {hud.multiplayer.connected && (
                  <span className="font-mono-num text-[11px]">
                    {hud.multiplayer.roomId} · {hud.multiplayer.players.length + 1}P
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={onToggleMobileMode}
                title={mobileMode ? 'PC 모드 (G)' : '모바일 모드 (G)'}
                className={`w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer ${
                  mobileMode
                    ? 'bg-emerald-500/25 text-emerald-200'
                    : 'bg-[#0e1318]/84 hover:bg-[#17202b] text-slate-300'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onToggleMute}
                title={hud.muted ? '소리 켜기 (N)' : '음소거 (N)'}
                className="w-8 h-8 rounded-lg bg-[#0e1318]/84 hover:bg-[#17202b] flex items-center justify-center text-slate-200 cursor-pointer"
              >
                {hud.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={onPause}
                title="일시정지 (Esc)"
                className="w-8 h-8 rounded-lg bg-[#0e1318]/84 hover:bg-[#17202b] flex items-center justify-center text-slate-200 cursor-pointer"
              >
                <Pause className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {hud.phase === 'exploring' && (
            <Minimap minimap={hud.minimap} quotaMet={hud.quotaMet} />
          )}
        </div>
      </div>

      {/* In-Run Badge Tab Modal (triggered via [B] or top bar badge button) */}
      {lobbyModalTab === 'badges' && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-4 pointer-events-auto bg-[#06090d]/70"
          onClick={() => onSetLobbyModalTab(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-[min(860px,95vw)] max-h-[84vh] overflow-y-auto bg-[#0b0f14]/96 rounded-2xl p-4 sm:p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Award className="w-5 h-5 text-amber-300" />
                <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                  배지 ({earnedBadgeCount}/{BADGE_DEFS.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onSetLobbyModalTab(null)}
                className="w-8 h-8 rounded-lg bg-[#1a222d] hover:bg-[#243040] flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
                aria-label="닫기"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderBadgeGrid()}
          </div>
        </div>
      )}

      {/* Dramatic Non-Blocking Chapter Arrival Banner */}
      {hud.phase === 'exploring' && hud.floorBanner && (
        <div
          aria-hidden="true"
          className="fixed left-1/2 top-[24%] -translate-x-1/2 -translate-y-1/2 pointer-events-none flex flex-col items-center text-center"
        >
          <div className="bg-[#0b0908]/88 px-10 py-4 rounded-sm">
            <div
              className={`font-display text-4xl md:text-5xl font-extrabold tracking-[0.28em] ${
                isCore
                  ? 'text-rose-300'
                  : isSewer
                    ? 'text-lime-300'
                    : isRooftop
                      ? 'text-cyan-300'
                      : isAscent
                        ? 'text-emerald-300'
                        : isBlackOut
                          ? 'text-purple-300'
                          : isOutHotel
                            ? 'text-sky-300'
                            : isMine
                              ? 'text-orange-300'
                              : 'text-amber-300'
              }`}
            >
              {isCore
                ? 'THE MOON'
                : isSewer
                  ? 'THE SEWER'
                  : isRooftop
                    ? 'THE ROOFTOP'
                    : isAscent
                      ? 'THE ASCENT'
                      : isBlackOut
                        ? 'THE BLACK OUT'
                        : isOutHotel
                          ? 'THE OUT HOTEL'
                          : isMine
                            ? 'THE MINE'
                            : 'THE HOTEL'}
            </div>
            <div className="mt-1.5 font-mono-num text-sm md:text-base tracking-[0.25em] text-amber-100/85">
              {isCore
                ? 'CHAPTER 8 · 3 ENERGY CELLS & ROCKET ESCAPE'
                : isSewer
                  ? 'CHAPTER 7 · 4 DRAIN VALVES & ESCAPE HATCH'
                  : isRooftop
                    ? 'CHAPTER 6 · BLIZZARD & CABLE CAR'
                    : isAscent
                      ? `CHAPTER 5 · FLOOR ${hud.floor} → 1F`
                      : isBlackOut
                        ? 'CHAPTER 4 · 3 POWER LEVERS'
                        : isOutHotel
                          ? 'CHAPTER 3 · DARK FOREST RESCUE'
                          : isMine
                            ? `CHAPTER 2 · DOOR ${hud.floor} / ${FINAL_FLOOR} · 사다리 탈출`
                            : `FLOOR ${hud.floor} / ${HOTEL_FINAL_FLOOR} · ROOM SERVICE`}
            </div>
          </div>
        </div>
      )}

      {/* Center Crosshair & Minimal [E] Interaction Keycap */}
      {hud.phase === 'exploring' && hud.cameraMode === 'visor' && (
        <div
          aria-hidden="true"
          className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
        >
          <div className="w-2 h-2 rounded-full bg-amber-300/90 shadow-[0_0_2px_rgba(0,0,0,0.9)]" />
        </div>
      )}

      {hud.nearbyPrompt && hud.phase === 'exploring' && (
        <div
          aria-hidden="true"
          className="fixed left-1/2 top-[56%] -translate-x-1/2 pointer-events-none"
        >
          <div className="bg-[#0b0f14]/86 text-amber-200 px-2.5 py-1 rounded-md font-mono-num text-xs sm:text-sm font-extrabold tracking-wider shadow-lg">
            {hud.nearbyPrompt}
          </div>
        </div>
      )}

      {/* Desktop 3rd-Person Camera Controls */}
      {!mobileMode &&
        hud.cameraMode === 'tactical' &&
        lobbyModalTab !== 'badges' &&
        (hud.phase === 'exploring' || hud.phase === 'descending') && (
          <div className="fixed bottom-3 right-3 z-15 pointer-events-auto bg-[#0e1318]/86 rounded-xl px-2 py-1.5 flex items-center gap-1 shadow-lg">
            <span className="text-[10px] font-semibold text-slate-400 px-1 whitespace-nowrap">
              3인칭
            </span>
            <button
              type="button"
              onClick={() => onZoomThirdPerson?.(0.16)}
              title="3인칭 축소 (마우스 휠 아래 / [)"
              className="w-7 h-7 rounded-lg bg-[#161e28] hover:bg-[#1f2a38] text-slate-200 flex items-center justify-center cursor-pointer"
              aria-label="3인칭 시점 축소"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onZoomThirdPerson?.(-0.16)}
              title="3인칭 확대 (마우스 휠 위 / ])"
              className="w-7 h-7 rounded-lg bg-[#161e28] hover:bg-[#1f2a38] text-slate-200 flex items-center justify-center cursor-pointer"
              aria-label="3인칭 시점 확대"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onResetThirdPerson?.()}
              title="3인칭 각도·거리 초기화"
              className="px-2 h-7 rounded-lg bg-[#161e28] hover:bg-[#1f2a38] text-amber-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
              aria-label="3인칭 시점 초기화"
            >
              <RotateCcw className="w-3 h-3" />
              <span>초기화</span>
            </button>
            <div className="h-4 w-px bg-white/10 mx-0.5" />
            <span className="text-[10px] font-semibold text-slate-400 px-1 whitespace-nowrap">
              감도
            </span>
            <button
              type="button"
              onClick={() => onAdjustSensitivity?.(-0.1)}
              title="회전 감도 낮추기"
              className="w-6 h-7 rounded-lg bg-[#161e28] hover:bg-[#1f2a38] text-slate-200 font-bold text-xs flex items-center justify-center cursor-pointer"
              aria-label="회전 감도 낮추기"
            >
              -
            </button>
            <span className="font-mono-num text-[11px] font-bold text-amber-300 min-w-[2.3rem] text-center">
              {hud.cameraSensitivity.toFixed(1)}x
            </span>
            <button
              type="button"
              onClick={() => onAdjustSensitivity?.(0.1)}
              title="회전 감도 높이기"
              className="w-6 h-7 rounded-lg bg-[#161e28] hover:bg-[#1f2a38] text-slate-200 font-bold text-xs flex items-center justify-center cursor-pointer"
              aria-label="회전 감도 높이기"
            >
              +
            </button>
          </div>
        )}

      {/* Subtle Bottom Toast */}
      <div className={`flex flex-col items-center ${mobileMode ? 'pb-40' : 'pb-16'}`}>
        {hud.toastMessage && (
          <div className="bg-[#121820]/86 text-amber-100 px-3 py-1 rounded-md text-xs font-medium text-center max-w-[88vw]">
            {hud.toastMessage}
          </div>
        )}
      </div>
    </div>
  );
};
