import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Cross,
  HeartPulse,
  ShoppingBag,
} from 'lucide-react';
import { HudSnapshot, UpgradeId } from '../game/types';

interface BottomDockProps {
  hud: HudSnapshot;
  mobileMode: boolean;
  collapsed: boolean;
  shopOpen?: boolean;
  onToggleShop?: () => void;
  onToggleCollapse: () => void;
  onAction: () => void;
  onScanner: () => void;
  onFlashlight: () => void;
  onToggleCamera: () => void;
  onBuyUpgrade: (id: UpgradeId) => void;
  onEquipItem?: (item: 'crucifix' | 'bandage') => void;
  onUseBandage?: () => void;
}

export const BottomDock: React.FC<BottomDockProps> = React.memo(({
  hud,
  mobileMode,
  collapsed,
  shopOpen: controlledShopOpen,
  onToggleShop,
  onToggleCollapse,
  onBuyUpgrade,
  onEquipItem,
  onUseBandage,
}) => {
  const [internalShopOpen, setInternalShopOpen] = useState(false);
  const shopOpen = controlledShopOpen ?? internalShopOpen;
  const toggleShop = onToggleShop ?? (() => setInternalShopOpen((v) => !v));

  const showChapterCarry = hud.chapter === 1 || hud.chapter === 5;
  const showTacticalItems =
    hud.phase === 'exploring' &&
    (hud.crucifixCount > 0 || hud.bandageCount > 0 || hud.chapter === 2);

  if (!showChapterCarry && !showTacticalItems) {
    return null;
  }

  const crucifixEquipped = hud.equippedItem === 'crucifix' && hud.crucifixCount > 0;
  const bandageEquipped = hud.equippedItem === 'bandage' && hud.bandageCount > 0;

  const renderInventorySlots = (compact = false) => {
    if (!showTacticalItems) return null;
    return (
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onEquipItem?.('crucifix')}
          disabled={hud.crucifixCount <= 0}
          title={
            hud.crucifixCount > 0
              ? '십자가 들기/넣기 [1]'
              : '십자가 없음'
          }
          className={`px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
            hud.crucifixCount <= 0
              ? 'bg-[#12161b] text-slate-500 cursor-default'
              : crucifixEquipped
                ? 'bg-sky-400 text-[#07111a] shadow-[0_0_14px_rgba(56,189,248,0.4)]'
                : 'bg-[#1b160a] hover:bg-[#2a210f] text-amber-200'
          }`}
        >
          <Cross className="w-3 h-3 shrink-0" />
          <span className="font-mono-num">
            {!compact && '[1] '}
            {hud.crucifixCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onEquipItem?.('bandage')}
          disabled={hud.bandageCount <= 0}
          title={
            hud.bandageCount > 0
              ? '붕대 들기/넣기 [2]'
              : '붕대 없음'
          }
          className={`px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
            hud.bandageCount <= 0
              ? 'bg-[#12161b] text-slate-500 cursor-default'
              : bandageEquipped
                ? 'bg-emerald-400 text-[#041a10] shadow-[0_0_14px_rgba(52,211,153,0.4)]'
                : 'bg-[#0b1b13] hover:bg-[#112b1e] text-emerald-200'
          }`}
        >
          <HeartPulse className="w-3 h-3 shrink-0" />
          <span className="font-mono-num">
            {!compact && '[2] '}
            {hud.bandageCount}
          </span>
        </button>

        {hud.bandageCount > 0 && (
          <button
            type="button"
            onClick={() => onUseBandage?.()}
            title="붕대 사용 [X]"
            className="px-2 py-1 rounded-lg bg-emerald-500/25 hover:bg-emerald-500/40 text-emerald-100 text-[11px] font-extrabold cursor-pointer whitespace-nowrap shrink-0"
          >
            {compact ? '사용' : '[X]'}
          </button>
        )}
      </div>
    );
  };

  const upgradeButtons: Array<{ id: UpgradeId; label: string; sub: string }> = [
    { id: 'capacity', label: '가방 확장', sub: `${hud.maxCarry}→${hud.maxCarry + 1}` },
    { id: 'speed', label: '이속', sub: `Lv.${hud.upgrades.speedLevel}` },
    { id: 'scanner', label: '스캐너', sub: `Lv.${hud.upgrades.scannerLevel}` },
    { id: 'stamina', label: '체력', sub: `Lv.${hud.upgrades.staminaLevel}` },
  ];

  if (mobileMode) {
    return (
      <div className="fixed bottom-36 left-3 z-15 w-[min(320px,calc(100vw-24px))] flex flex-col items-start gap-1.5 pointer-events-none">
        {showChapterCarry && shopOpen && (
          <div className="pointer-events-auto w-full bg-[#0e1318]/92 rounded-xl p-2 grid grid-cols-2 gap-1.5 shadow-xl">
            {upgradeButtons.map((u) => {
              const cost = hud.upgradeCosts[u.id];
              const affordable = hud.credits >= cost;
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => onBuyUpgrade(u.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-left cursor-pointer ${
                    affordable
                      ? 'bg-[#18232d] hover:bg-[#1f2e3b] text-slate-100'
                      : 'bg-[#12161b] text-slate-500'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className="truncate">{u.label}</span>
                    <span className="font-mono-num text-cyan-300">${cost}</span>
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono-num">{u.sub}</div>
                </button>
              );
            })}
          </div>
        )}

        {showTacticalItems && (
          <div className="pointer-events-auto bg-[#0e1318]/86 rounded-xl px-2 py-1.5 shadow-lg">
            {renderInventorySlots(true)}
          </div>
        )}

        {showChapterCarry && (
          <div className="pointer-events-auto bg-[#0e1318]/86 rounded-xl px-2.5 py-1.5 flex items-center gap-2">
            <div className="flex items-center gap-1">
              <span className="text-[11px] font-mono-num text-slate-300 mr-0.5">
                {hud.chapter === 5
                  ? `${hud.fuelCarried}/${hud.maxCarry}`
                  : `${hud.carriedItems.length}/${hud.maxCarry}`}
              </span>
              {Array.from({ length: Math.min(6, hud.maxCarry) }).map((_, idx) => {
                const filled =
                  hud.chapter === 5
                    ? idx < hud.fuelCarried
                    : Boolean(hud.carriedItems[idx]);
                const fillColor =
                  hud.chapter === 5
                    ? '#ef4444'
                    : hud.carriedItems[idx]?.color ?? '#334155';
                return (
                  <span
                    key={idx}
                    className="w-2.5 h-2.5 rounded-sm"
                    style={{ backgroundColor: filled ? fillColor : '#1e293b' }}
                  />
                );
              })}
            </div>
            <button
              type="button"
              onClick={toggleShop}
              className={`h-7 px-2 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                shopOpen
                  ? 'bg-cyan-500/25 text-cyan-200'
                  : 'bg-[#161c23] text-slate-200'
              }`}
            >
              <ShoppingBag className="w-3 h-3" />
              <span>장비</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-10 w-fit max-w-[94vw] flex flex-col items-center gap-1.5 pointer-events-none">
      {!collapsed && shopOpen && showChapterCarry && (
        <div className="pointer-events-auto w-[min(520px,92vw)] bg-[#0e1318]/92 rounded-xl p-2 grid grid-cols-2 sm:grid-cols-4 gap-1.5 shadow-xl">
          {upgradeButtons.map((u) => {
            const cost = hud.upgradeCosts[u.id];
            const affordable = hud.credits >= cost;
            return (
              <button
                key={u.id}
                type="button"
                onClick={() => onBuyUpgrade(u.id)}
                className={`px-2.5 py-1.5 rounded-lg text-left transition-colors cursor-pointer ${
                  affordable
                    ? 'bg-[#17212b] hover:bg-[#1e2c39] text-slate-100'
                    : 'bg-[#12161b] text-slate-500'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="truncate">{u.label}</span>
                  <span className="font-mono-num text-cyan-300">${cost}</span>
                </div>
                <div className="text-[10px] text-slate-400 font-mono-num mt-0.5">{u.sub}</div>
              </button>
            );
          })}
        </div>
      )}

      {collapsed ? (
        <button
          type="button"
          onClick={onToggleCollapse}
          title="하단 UI 펼치기 (H)"
          className="pointer-events-auto px-2.5 py-1 rounded-md bg-[#0e1318]/78 text-[11px] font-mono-num text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer"
        >
          <ChevronUp className="w-3.5 h-3.5" />
          <span>H</span>
        </button>
      ) : (
        <div className="pointer-events-auto bg-[#0e1318]/84 rounded-xl px-2.5 py-1.5 flex items-center gap-2.5">
          {showChapterCarry && (
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono-num text-slate-300 whitespace-nowrap">
                {hud.chapter === 5
                  ? `연료 ${hud.fuelCarried}/${hud.maxCarry}`
                  : `${hud.carriedItems.length}/${hud.maxCarry}`}
                {hud.chapter === 1 && hud.carriedItems.length > 0 && (
                  <span className="text-amber-300 ml-1">
                    +${hud.carriedItems.reduce((a, b) => a + b.value, 0)}
                  </span>
                )}
                {hud.chapter === 5 && hud.fuelCarried > 0 && (
                  <span className="text-emerald-300 ml-1">+{hud.fuelCarried * 50}L</span>
                )}
              </span>
              <div className="flex items-center gap-1">
                {Array.from({ length: hud.maxCarry }).map((_, idx) => {
                  const filled =
                    hud.chapter === 5
                      ? idx < hud.fuelCarried
                      : Boolean(hud.carriedItems[idx]);
                  const fillColor =
                    hud.chapter === 5
                      ? '#ef4444'
                      : hud.carriedItems[idx]?.color ?? '#334155';
                  return (
                    <span
                      key={idx}
                      className="w-3 h-3 rounded-sm"
                      style={{ backgroundColor: filled ? fillColor : '#1e293b' }}
                    />
                  );
                })}
              </div>
              <button
                type="button"
                onClick={toggleShop}
                title="장비 보급 (U)"
                className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                  shopOpen
                    ? 'bg-cyan-500/25 text-cyan-200'
                    : 'bg-[#161c23] hover:bg-[#1e2630] text-slate-200'
                }`}
              >
                <ShoppingBag className="w-3 h-3" />
                <span>장비 [U]</span>
              </button>
            </div>
          )}

          {showTacticalItems && renderInventorySlots(false)}

          <button
            type="button"
            onClick={onToggleCollapse}
            title="숨기기 (H)"
            className="w-6 h-6 rounded-md bg-[#161c23] hover:bg-[#1e2630] text-slate-400 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
});
