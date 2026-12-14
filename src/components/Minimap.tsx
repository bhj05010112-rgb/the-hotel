import React from 'react';
import { CELL_SIZE } from '../game/levelGen';
import { MinimapSnapshot } from '../game/types';

interface MinimapProps {
  minimap: MinimapSnapshot;
  quotaMet: boolean;
}

export const Minimap: React.FC<MinimapProps> = React.memo(({ minimap, quotaMet }) => {
  const size = 136;
  const scale = 7.4;
  const originX = size / 2;
  const originY = 14;

  const toSvgX = (worldX: number) => originX + (worldX / CELL_SIZE) * scale;
  const toSvgY = (worldZ: number) => originY + (worldZ / CELL_SIZE) * scale;

  const px = toSvgX(minimap.playerX);
  const py = toSvgY(minimap.playerZ);

  return (
    <div className="relative bg-[#0e1318]/80 rounded-lg p-1.5">
      {minimap.scannerActive && (
        <span className="absolute top-2 left-2.5 px-1 py-0.5 rounded bg-cyan-500/25 text-[9px] font-bold text-cyan-200 pointer-events-none">
          SCAN
        </span>
      )}
      <svg
        viewBox={`0 0 ${size} ${size - 16}`}
        className="w-20 h-[70px] sm:w-[108px] sm:h-[94px] bg-[#080b0e] rounded"
      >
        {minimap.exploredCells.map((c) => (
          <rect
            key={`${c.gx},${c.gz}`}
            x={originX + c.gx * scale - scale / 2}
            y={originY + c.gz * scale - scale / 2}
            width={scale - 0.8}
            height={scale - 0.8}
            rx={1}
            fill={c.gx === 0 && c.gz === 0 ? (quotaMet ? '#10b981' : '#f59e0b') : '#29333f'}
          />
        ))}

        <rect
          x={originX - 4}
          y={originY - 4}
          width={8}
          height={8}
          rx={1.5}
          fill={quotaMet ? '#10b981' : '#f59e0b'}
          stroke="#080b0e"
          strokeWidth={1}
        />

        {minimap.lootBlips.map((b, i) => (
          <circle
            key={`l-${i}`}
            cx={toSvgX(b.x)}
            cy={toSvgY(b.z)}
            r={2}
            fill={b.color}
          />
        ))}

        <circle cx={px} cy={py} r={3} fill="#ffffff" />
        <line
          x1={px}
          y1={py}
          x2={px + Math.sin(minimap.playerYaw) * 6}
          y2={py + Math.cos(minimap.playerYaw) * 6}
          stroke="#38bdf8"
          strokeWidth={1.6}
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
});
