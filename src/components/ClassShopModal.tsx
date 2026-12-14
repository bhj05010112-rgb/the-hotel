import React, { useMemo } from 'react';
import { Check, Coins, Crown, HeartPulse, Lock, Sparkles, X } from 'lucide-react';
import { renderClassPortraits3D } from '../game/classPortraits';
import {
  CLASS_DEFS,
  ClassDefinition,
  PlayerClassId,
  REVIVE_TICKET_COST,
} from '../game/types';

interface ClassShopModalProps {
  classCoins: number;
  reviveTickets: number;
  selectedClass: PlayerClassId;
  unlockedClasses: PlayerClassId[];
  creatorVerified: boolean;
  creatorEvil?: boolean;
  onSelectOrUnlock: (id: PlayerClassId) => void;
  onBuyReviveTicket: () => void;
  onClose: () => void;
}

const ALL_CLASSES: ClassDefinition[] = Object.values(CLASS_DEFS);

export const ClassShopModal: React.FC<ClassShopModalProps> = ({
  classCoins,
  reviveTickets,
  selectedClass,
  unlockedClasses,
  creatorVerified,
  creatorEvil = false,
  onSelectOrUnlock,
  onBuyReviveTicket,
  onClose,
}) => {
  const visibleClasses = useMemo(
    () => ALL_CLASSES.filter((def) => !def.creatorOnly || creatorVerified),
    [creatorVerified],
  );
  const portraits3D = useMemo(
    () => renderClassPortraits3D(visibleClasses.map((d) => d.id), creatorEvil),
    [visibleClasses, creatorEvil],
  );
  return (
    <div
      className="fixed inset-0 z-50 bg-[#07090d]/88 flex items-center justify-center p-4 md:p-6 pointer-events-auto"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[88vh] flex flex-col bg-[#10151c] rounded-xl overflow-hidden shadow-2xl"
      >
        {/* Header */}
        <div className="px-6 py-4 bg-[#151c25] flex items-center justify-between gap-4">
          <div>
            <div className="text-[11px] font-mono-num tracking-wider text-amber-400">
              CLASS ARMORY &middot; THE GRAND LOBBY
            </div>
            <h2 className="font-display text-2xl font-bold text-white mt-0.5 flex items-center gap-2">
              <Crown className="w-5 h-5 text-amber-400" />
              <span>클래스 상점 &amp; 장착</span>
            </h2>
          </div>

          <div className="flex items-center gap-3">
            <div className="bg-[#0b1016] rounded-lg px-3.5 py-2 flex items-center gap-2">
              <Coins className="w-4 h-4 text-amber-300" />
              <span className="text-xs text-slate-300">보유 코인</span>
              <span className="font-mono-num text-base font-bold text-amber-300">
                {classCoins}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-lg bg-[#1d2632] hover:bg-[#273242] flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
              aria-label="닫기"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Subtitle Tip */}
        <div className="px-6 py-2.5 bg-[#0c1117] text-xs text-slate-300 flex items-center gap-2">
          <Sparkles className="w-3.5 h-3.5 text-purple-300 shrink-0" />
          <span>
            이미 장착 중인 직업이 있어도 코인으로 다른 직업을 추가 구매해 언제든 자유롭게 갈아입을 수 있습니다.
          </span>
        </div>

        {/* Revive Ticket Shop Banner (500 Class Coins) */}
        <div className="px-5 pt-4">
          <div className="rounded-xl bg-[#181016] p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-lg bg-rose-500/20 flex items-center justify-center shrink-0">
                <HeartPulse className="w-5 h-5 text-rose-300" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-white">현장 부활권</span>
                  <span className="px-2 py-0.5 rounded bg-rose-500/20 text-[11px] font-mono-num font-bold text-rose-200">
                    보유 {reviveTickets}장
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-0.5">
                  사망 시 그 자리에서 즉시 부활하며 3.5초간 무적 보호를 받습니다.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={classCoins < REVIVE_TICKET_COST}
              onClick={onBuyReviveTicket}
              className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 shrink-0 ${
                classCoins >= REVIVE_TICKET_COST
                  ? 'bg-rose-500 hover:bg-rose-400 text-white cursor-pointer'
                  : 'bg-[#1a2028] text-slate-500 cursor-not-allowed'
              }`}
            >
              <Coins className="w-3.5 h-3.5" />
              <span>{REVIVE_TICKET_COST} 코인으로 1장 구매</span>
            </button>
          </div>
        </div>

        {/* Class Cards */}
        <div className="p-5 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {visibleClasses.map((def) => {
            const isUnlocked = unlockedClasses.includes(def.id);
            const isEquipped = selectedClass === def.id;
            const canAfford = !def.creatorOnly && classCoins >= def.cost;
            const portraitUrl = portraits3D[def.id];

            return (
              <div
                key={def.id}
                className={`rounded-xl p-4 flex flex-col justify-between gap-3.5 transition-colors ${
                  isEquipped
                    ? 'bg-[#1f1a0f]'
                    : isUnlocked
                      ? 'bg-[#151d27] hover:bg-[#19232f]'
                      : 'bg-[#0e1319]'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-16 h-16 rounded-xl shrink-0 overflow-hidden flex items-center justify-center"
                        style={{
                          background: `radial-gradient(circle at 50% 35%, ${def.color}30, #090d13 82%)`,
                        }}
                      >
                        {portraitUrl ? (
                          <img
                            src={portraitUrl}
                            alt={`${def.name} 3D 아이콘`}
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <Crown className="w-6 h-6" style={{ color: def.color }} />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div
                          className="text-[11px] font-mono-num font-bold tracking-wider"
                          style={{ color: def.color }}
                        >
                          {def.subtitle}
                        </div>
                        <h3 className="font-display text-lg font-bold text-white mt-0.5">
                          {def.name}
                        </h3>
                      </div>
                    </div>

                    {isEquipped ? (
                      <span className="px-2.5 py-1 rounded-md bg-amber-400/20 text-amber-300 text-xs font-bold flex items-center gap-1 whitespace-nowrap">
                        <Check className="w-3.5 h-3.5" />
                        장착 중
                      </span>
                    ) : isUnlocked ? (
                      <span className="px-2.5 py-1 rounded-md bg-emerald-500/15 text-emerald-300 text-xs font-semibold whitespace-nowrap">
                        보유 중
                      </span>
                    ) : canAfford ? (
                      <span className="px-2.5 py-1 rounded-md bg-sky-500/20 text-sky-200 text-xs font-mono-num font-bold flex items-center gap-1 whitespace-nowrap">
                        <Coins className="w-3.5 h-3.5" />
                        구매 가능 · {def.cost}
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-md bg-[#18202a] text-amber-300 text-xs font-mono-num font-bold flex items-center gap-1 whitespace-nowrap">
                        <Coins className="w-3.5 h-3.5" />
                        {def.cost} 코인
                      </span>
                    )}
                  </div>

                  <ul className="space-y-1 pt-0.5">
                    {def.perks.map((perk) => (
                      <li
                        key={perk}
                        className="text-xs text-slate-200 flex items-center gap-1.5"
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: def.color }}
                        />
                        <span>{perk}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={isEquipped || (!isUnlocked && !canAfford)}
                  onClick={() => onSelectOrUnlock(def.id)}
                  className={`w-full py-2.5 px-4 rounded-lg text-sm font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                    isEquipped
                      ? 'bg-amber-400/15 text-amber-200 cursor-default'
                      : isUnlocked
                        ? 'bg-emerald-500 hover:bg-emerald-400 text-[#08100d] cursor-pointer'
                        : canAfford
                          ? 'bg-amber-500 hover:bg-amber-400 text-[#120d05] cursor-pointer'
                          : 'bg-[#171e27] text-slate-500 cursor-not-allowed'
                  }`}
                >
                  {isEquipped ? (
                    '현재 장착된 직업'
                  ) : isUnlocked ? (
                    '이 직업 장착하기'
                  ) : canAfford ? (
                    <>
                      <Coins className="w-4 h-4" />
                      <span>{def.cost} 코인으로 직업 구매</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      <span>코인 {def.cost - classCoins}개 더 필요</span>
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
