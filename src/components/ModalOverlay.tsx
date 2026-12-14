import React from 'react';
import { Award, Sparkles } from 'lucide-react';
import { BADGE_DEFS, HudSnapshot, REVIVE_TICKET_COST } from '../game/types';
import { DoorsSkullMark } from './DoorsSkullMark';

interface ModalOverlayProps {
  hud: HudSnapshot;
  mobileMode?: boolean;
  onResume: () => void;
  onRevive: (buyIfNeeded: boolean) => void;
  onRestart: () => void;
  onLobby: () => void;
  onChangeSensitivity: (value: number) => void;
}

export const ModalOverlay: React.FC<ModalOverlayProps> = ({
  hud,
  mobileMode = false,
  onResume,
  onRevive,
  onRestart,
  onLobby,
  onChangeSensitivity,
}) => {
  if (hud.phase !== 'paused' && hud.phase !== 'gameover' && hud.phase !== 'victory') return null;

  const isGameOver = hud.phase === 'gameover';
  const isVictory = hud.phase === 'victory';
  const placeLabel =
    hud.chapter === 8
      ? 'THE MOON'
      : hud.chapter === 7
        ? 'THE SEWER'
        : hud.chapter === 6
          ? 'THE ROOFTOP'
          : hud.chapter === 5
            ? 'THE ASCENT'
            : hud.chapter === 4
              ? 'THE BLACK OUT'
              : hud.chapter === 3
                ? 'THE OUT HOTEL'
                : hud.chapter === 2
                  ? 'THE MINE'
                  : 'THE HOTEL';
  const progressLabel =
    hud.chapter === 8
      ? `에너지 셀 ${hud.coreRodsInstalled}/${hud.coreRodsTotal}`
      : hud.chapter === 7
        ? `밸브 ${hud.sewerValvesActive}/${hud.sewerValvesTotal}`
        : hud.chapter === 6
          ? `발전기 ${hud.rooftopGeneratorsActive}/${hud.rooftopGeneratorsTotal}`
          : hud.chapter === 5
            ? `FLOOR ${hud.floor} → 1F`
            : hud.chapter === 4
              ? hud.powerRestored
                ? '전력 복구'
                : `레버 ${hud.leversPulled}/${hud.leversTotal}`
              : hud.chapter === 3
                ? hud.outCallerFound
                  ? '구조 신호 발신'
                  : '숲 탐색 중'
                : `FLOOR ${hud.floor}`;

  return (
    <div className="fixed inset-0 z-30 bg-[#080a0d]/88 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-[#12171d] rounded-xl p-5 sm:p-6 space-y-5 shadow-2xl">
        <div className={isGameOver ? 'flex flex-col items-center text-center' : ''}>
          {isGameOver && (
            <div className="mb-3 flex flex-col items-center">
              <DoorsSkullMark className="w-16 h-16 sm:w-20 sm:h-20" />
              <span className="mt-1 font-display text-[11px] font-extrabold tracking-[0.34em] text-sky-200/85">
                YOU DIED
              </span>
            </div>
          )}
          {isVictory && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-500/18 text-amber-200 text-xs font-extrabold">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>{hud.endingVariantLabel ?? `ENDING · ${placeLabel} CLEAR`}</span>
              </div>
              {hud.endingRank && (
                <div
                  className={`px-3 py-1 rounded-md font-display text-sm font-black tracking-wider ${
                    hud.endingRank === 'S+'
                      ? 'bg-yellow-400 text-[#120d05]'
                      : hud.endingRank === 'S'
                        ? 'bg-emerald-400 text-[#07150d]'
                        : hud.endingRank === 'A'
                          ? 'bg-sky-400 text-[#07121b]'
                          : 'bg-slate-600 text-white'
                  }`}
                >
                  RANK {hud.endingRank}
                </div>
              )}
            </div>
          )}
          <div className="text-xs font-medium text-amber-400 mb-1">
            {isVictory
              ? `CHAPTER ${hud.chapter} COMPLETE · ${placeLabel}`
              : isGameOver
                ? `작전 종료 · ${placeLabel} ${progressLabel}`
                : `일시정지 · ${placeLabel} ${progressLabel}`}
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
            {isVictory
              ? (hud.endingTitle ?? `${placeLabel} ${progressLabel} 완전 정복!`)
              : isGameOver
                ? '어두운 심연에 고립되었습니다'
                : hud.chapter === 8
                  ? '달 기지 탈출 대기 중'
                  : hud.chapter === 7
                    ? '하수도 배수 구역 대기 중'
                    : hud.chapter === 6
                      ? '케이블카 승강장 대기 중'
                      : hud.chapter === 5
                        ? '엘리베이터 상승 대기 중'
                        : hud.chapter === 4
                          ? '전력 복구 대기 중'
                          : hud.chapter === 3
                            ? '어두운 숲 탐색 중'
                            : '엘리베이터 정지됨'}
          </h2>
          {isVictory && (
            <p className="text-sm text-amber-100/90 mt-2.5 leading-relaxed bg-[#0c1117] rounded-lg px-3.5 py-2.5">
              {hud.endingEpilogue ??
                '어둠 속 모든 시련을 돌파하고 안전 구역으로 무사히 귀환했습니다.'}
            </p>
          )}
          {isGameOver && hud.gameOverReason && (
            <p className="text-sm text-slate-300 mt-2">{hud.gameOverReason}</p>
          )}
        </div>

        <div className="grid grid-cols-3 gap-3 py-3 px-2 rounded-lg bg-[#0d1217] text-center">
          <div>
            <div className="text-[11px] text-slate-400">
              {hud.chapter === 8
                ? '에너지 셀'
                : hud.chapter === 7
                  ? '배수 밸브'
                  : hud.chapter === 6
                    ? '보조 발전기'
                    : hud.chapter === 4
                      ? '전력 복구'
                      : hud.chapter === 3
                        ? '탐색 상태'
                        : isVictory
                          ? '클리어 층수'
                          : '도달 층수'}
            </div>
            <div className="font-mono-num text-lg font-bold text-amber-400">
              {progressLabel}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">누적 수거</div>
            <div className="font-mono-num text-lg font-bold text-emerald-400">
              {hud.totalScore}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">{isVictory ? '최종 자금' : '최고 기록'}</div>
            <div className="font-mono-num text-lg font-bold text-cyan-300">
              {isVictory ? `$${hud.credits}` : `FLOOR ${hud.bestFloor}`}
            </div>
          </div>
        </div>

        {(() => {
          const earnedList = BADGE_DEFS.filter(
            (b) =>
              hud.earnedBadges.includes(b.id) ||
              (b.chapter !== undefined && hud.clearedChapters.includes(b.chapter)),
          );
          if (earnedList.length === 0) return null;
          return (
            <div className="flex flex-col gap-1.5 px-3 py-2.5 rounded-lg bg-[#0d1217]">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-400">
                <span>획득 배지</span>
                <span className="font-mono-num text-amber-300">
                  {earnedList.length} / {BADGE_DEFS.length}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {earnedList.map((badge) => (
                  <span
                    key={badge.id}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded ${badge.accentBg} ${badge.accentText} text-[11px] font-bold`}
                  >
                    <Award className={`w-3 h-3 ${badge.accentIcon}`} />
                    <span>{badge.name}</span>
                  </span>
                ))}
              </div>
            </div>
          );
        })()}

        <div className="flex flex-wrap items-center gap-2.5">
          {isGameOver && (
            <button
              type="button"
              disabled={hud.reviveTickets === 0 && hud.classCoins < REVIVE_TICKET_COST}
              onClick={() => onRevive(hud.reviveTickets === 0)}
              className={`w-full py-2.5 px-4 rounded-lg font-bold text-sm whitespace-nowrap ${
                hud.reviveTickets > 0
                  ? 'bg-emerald-500 hover:bg-emerald-400 text-[#07120c] cursor-pointer'
                  : hud.classCoins >= REVIVE_TICKET_COST
                    ? 'bg-rose-500 hover:bg-rose-400 text-white cursor-pointer'
                    : 'bg-[#1a2028] text-slate-500 cursor-not-allowed'
              }`}
            >
              {hud.reviveTickets > 0
                ? `부활권 사용하여 즉시 부활 (보유 ${hud.reviveTickets}장)`
                : hud.classCoins >= REVIVE_TICKET_COST
                  ? `${REVIVE_TICKET_COST} 코인으로 부활권 구매 후 즉시 부활`
                  : `부활권 없음 (${REVIVE_TICKET_COST} 코인 필요 · 보유 ${hud.classCoins})`}
            </button>
          )}
          {!isGameOver && !isVictory && (
            <div className="w-full px-3.5 py-2.5 rounded-lg bg-[#0d1217] flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-300">시점 회전 감도</span>
                <span className="font-mono-num font-bold text-amber-300">
                  {hud.cameraSensitivity.toFixed(1)}x
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onChangeSensitivity(hud.cameraSensitivity - 0.1)}
                  className="w-7 h-7 rounded-md bg-[#182029] hover:bg-[#222c38] text-slate-200 font-bold text-sm cursor-pointer shrink-0"
                  aria-label="시점 감도 낮추기"
                >
                  -
                </button>
                <input
                  type="range"
                  min={0.4}
                  max={2.2}
                  step={0.1}
                  value={hud.cameraSensitivity}
                  onChange={(e) => onChangeSensitivity(Number(e.target.value))}
                  aria-label="시점 회전 감도"
                  className="flex-1 accent-amber-400 cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => onChangeSensitivity(hud.cameraSensitivity + 0.1)}
                  className="w-7 h-7 rounded-md bg-[#182029] hover:bg-[#222c38] text-slate-200 font-bold text-sm cursor-pointer shrink-0"
                  aria-label="시점 감도 높이기"
                >
                  +
                </button>
              </div>
            </div>
          )}

          {!isGameOver && !isVictory && !mobileMode && (
            <div className="w-full px-3 py-2 rounded-lg bg-[#0d1217] text-[11px] text-slate-300 leading-relaxed">
              <span className="font-bold text-amber-300 mr-1.5">PC 단축키</span>
              <span className="font-mono-num">
                [Esc] 재개 · [E] 상호작용 · [F] 손전등 · [Q] 스캐너 · [V] 시점 · [U] 장비 · [B] 배지 · [K] 상점 · [M] 멀티 · [H] 하단UI · [G] 모드 · [N] 음소거
              </span>
            </div>
          )}

          {!isGameOver && !isVictory && (
            <button
              type="button"
              onClick={onResume}
              className="flex-1 py-2.5 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0d1012] font-bold text-sm cursor-pointer whitespace-nowrap"
            >
              {mobileMode ? '계속 진행하기' : '계속 진행하기 (Esc)'}
            </button>
          )}
          <button
            type="button"
            onClick={onRestart}
            className={`flex-1 py-2.5 px-4 rounded-lg font-bold text-sm cursor-pointer whitespace-nowrap ${
              isGameOver || isVictory
                ? 'bg-amber-500 hover:bg-amber-400 text-[#0d1012]'
                : 'bg-[#1c232b] hover:bg-[#252e38] text-slate-200'
            }`}
          >
            {isVictory ? '새로 도전하기' : isGameOver ? '새로 강하하기' : '처음부터 다시'}
          </button>
          <button
            type="button"
            onClick={onLobby}
            className="w-full py-2 px-4 rounded-lg bg-[#182029] hover:bg-[#222c38] text-slate-300 font-semibold text-xs cursor-pointer whitespace-nowrap"
          >
            로비로 돌아가기
          </button>
        </div>
      </div>
    </div>
  );
};
