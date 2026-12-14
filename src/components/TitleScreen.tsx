import React, { useEffect, useState } from 'react';

interface TitleScreenProps {
  fading: boolean;
  onSkip: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({ fading, onSkip }) => {
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div
      onPointerDown={() => onSkip()}
      onClick={onSkip}
      className={`fixed inset-0 z-30 flex flex-col items-center justify-center bg-[#06080b] transition-opacity duration-600 ease-out ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100 pointer-events-auto cursor-pointer'
      }`}
    >
      <div
        className={`flex flex-col items-center text-center px-6 transition-all duration-500 ease-out ${
          entered ? 'opacity-100 scale-100' : 'opacity-0 scale-[0.97]'
        }`}
      >
        <svg
          width="54"
          height="54"
          viewBox="0 0 54 54"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
          className="mb-5"
        >
          <rect
            x="4"
            y="4"
            width="46"
            height="46"
            rx="6"
            stroke="#F59E0B"
            strokeWidth="2"
            fill="#0F141B"
          />
          <path
            d="M19 36V18H28.5C32 18 34.5 20.1 34.5 23C34.5 25 33.2 26.5 31.3 27.1C33.6 27.7 35 29.4 35 31.6C35 34.4 32.5 36 28.8 36H19Z"
            stroke="#F5F4EF"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <line x1="19" y1="27" x2="29.5" y2="27" stroke="#F59E0B" strokeWidth="2.2" />
        </svg>

        <h1 className="font-display text-5xl sm:text-6xl md:text-7xl font-extrabold tracking-tight text-[#f5f4ef]">
          bhg studio
        </h1>

        <div className="w-16 h-px bg-amber-400/65 my-5" aria-hidden="true" />

        <p className="text-xs sm:text-sm font-medium tracking-[0.26em] text-amber-300/90">
          THE HOTEL · 딥샤프트
        </p>
      </div>
    </div>
  );
};
