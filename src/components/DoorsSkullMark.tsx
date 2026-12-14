import React from 'react';

interface DoorsSkullMarkProps {
  className?: string;
  glowColor?: string;
}

/**
 * Iconic angular, faceted geometric skull emblem inspired by DOORS' Guiding Light death mark.
 */
export const DoorsSkullMark: React.FC<DoorsSkullMarkProps> = ({
  className = 'w-28 h-28',
  glowColor = 'rgba(125, 211, 252, 0.55)',
}) => {
  return (
    <svg
      viewBox="0 0 120 128"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
      style={{ filter: `drop-shadow(0 0 14px ${glowColor})` }}
    >
      {/* Subtle crossed geometric framing diamond behind skull */}
      <polygon
        points="60,4 112,56 60,122 8,56"
        stroke="#7dd3fc"
        strokeOpacity="0.28"
        strokeWidth="1.5"
        strokeLinejoin="miter"
      />

      {/* Sharp faceted octagonal cranium & tapered angular jaw */}
      <polygon
        points="38,14 82,14 100,32 100,62 86,74 82,92 78,108 42,108 38,92 34,74 20,62 20,32"
        fill="#e6eef8"
        stroke="#bae6fd"
        strokeWidth="2.2"
        strokeLinejoin="miter"
      />

      {/* Facet bevel lines across forehead & cheekbones */}
      <polyline
        points="38,14 45,30 75,30 82,14"
        stroke="#94a3b8"
        strokeOpacity="0.45"
        strokeWidth="1.3"
        strokeLinejoin="miter"
      />
      <polyline
        points="20,62 34,68 42,84 78,84 86,68 100,62"
        stroke="#94a3b8"
        strokeOpacity="0.42"
        strokeWidth="1.2"
        strokeLinejoin="miter"
      />

      {/* Angular crack on upper left temple */}
      <polyline
        points="76,14 72,26 78,32 73,40"
        stroke="#0f172a"
        strokeWidth="2"
        strokeLinejoin="miter"
      />

      {/* Sharp tilted polygonal eye sockets */}
      <polygon
        points="29,45 50,41 53,58 34,63"
        fill="#05080d"
        stroke="#0f172a"
        strokeWidth="1.2"
        strokeLinejoin="miter"
      />
      <polygon
        points="91,45 70,41 67,58 86,63"
        fill="#05080d"
        stroke="#0f172a"
        strokeWidth="1.2"
        strokeLinejoin="miter"
      />

      {/* Inner cold pinprick glint inside eye sockets */}
      <polygon points="41,50 45,48 44,53" fill="#bae6fd" fillOpacity="0.55" />
      <polygon points="79,50 75,48 76,53" fill="#bae6fd" fillOpacity="0.55" />

      {/* Sharp inverted chevron nasal cavity */}
      <polygon
        points="60,60 52,75 68,75"
        fill="#05080d"
        strokeLinejoin="miter"
      />

      {/* Angular boxy tooth gaps */}
      <rect x="46" y="92" width="4.5" height="16" fill="#05080d" />
      <rect x="57.75" y="92" width="4.5" height="16" fill="#05080d" />
      <rect x="69.5" y="92" width="4.5" height="16" fill="#05080d" />

      {/* Horizontal jaw bite seam */}
      <line x1="40" y1="92" x2="80" y2="92" stroke="#05080d" strokeWidth="2.2" />
    </svg>
  );
};
