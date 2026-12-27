import React from 'react';
import listenUpStageBg from '../assets/images/listen-up/stage-bg.jpg';
import listenUpBoyBig from '../assets/images/listen-up/boy-big.jpg';
import listenUpGirlBig from '../assets/images/listen-up/girl-big.jpg';

export { listenUpStageBg, listenUpBoyBig, listenUpGirlBig };

/**
 * Custom 3D cartoon LISTEN UP! emblem matching the classroom mockup:
 * bright cyan LISTEN, hot-pink UP!, headphones on top, sparkling stars,
 * thick navy outline, golden bevel, and glowing cyan waveform bars left & right.
 */
export const ListenUpLogo3D: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const waveHeightsLeft = [8, 16, 11, 24, 34, 20, 28, 14, 18, 9];
  const waveHeightsRight = [9, 18, 14, 28, 20, 34, 24, 11, 16, 8];

  return (
    <div className="relative inline-flex items-center justify-center select-none pointer-events-none">
      {/* Left glowing cyan soundwave */}
      {!compact && (
        <div className="hidden sm:flex items-center gap-[3px] mr-2.5 opacity-95">
          {waveHeightsLeft.map((h, i) => (
            <span
              key={`wl-${i}`}
              className="w-[3.5px] rounded-full bg-gradient-to-t from-sky-400 via-cyan-200 to-white shadow-[0_0_8px_rgba(56,189,248,0.95)]"
              style={{ height: `${h}px` }}
            />
          ))}
        </div>
      )}

      {/* Main 3D SVG Badge */}
      <svg
        viewBox="0 0 360 154"
        className={
          compact
            ? 'w-[175px] sm:w-[210px] h-auto drop-shadow-[0_6px_12px_rgba(15,33,82,0.45)]'
            : 'w-[220px] sm:w-[270px] h-auto drop-shadow-[0_8px_18px_rgba(15,33,82,0.5)]'
        }
        aria-label="LISTEN UP!"
      >
        <defs>
          <linearGradient id="luSkyGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#93f5ff" />
            <stop offset="45%" stopColor="#38bdf8" />
            <stop offset="100%" stopColor="#0284c7" />
          </linearGradient>
          <linearGradient id="luPinkGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ff85d0" />
            <stop offset="50%" stopColor="#f43f8e" />
            <stop offset="100%" stopColor="#be185d" />
          </linearGradient>
          <linearGradient id="luGoldGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="55%" stopColor="#facc15" />
            <stop offset="100%" stopColor="#d97706" />
          </linearGradient>
          <linearGradient id="luHeadBand" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="50%" stopColor="#f472b6" />
            <stop offset="100%" stopColor="#fb7185" />
          </linearGradient>
        </defs>

        {/* Sunburst sparkle rays behind */}
        <g stroke="#fde047" strokeWidth="3.5" strokeLinecap="round" opacity="0.9">
          <line x1="90" y1="26" x2="72" y2="14" />
          <line x1="270" y1="26" x2="288" y2="14" />
          <line x1="60" y1="48" x2="40" y2="40" />
          <line x1="300" y1="48" x2="320" y2="40" />
          <line x1="126" y1="20" x2="118" y2="6" />
          <line x1="234" y1="20" x2="242" y2="6" />
        </g>

        {/* Headphones perched on top */}
        <g transform="translate(180, 34)">
          <path
            d="M -38 8 A 38 30 0 0 1 38 8"
            fill="none"
            stroke="#172554"
            strokeWidth="15"
            strokeLinecap="round"
          />
          <path
            d="M -38 8 A 38 30 0 0 1 38 8"
            fill="none"
            stroke="url(#luHeadBand)"
            strokeWidth="9"
            strokeLinecap="round"
          />
          <rect x="-48" y="0" width="16" height="24" rx="7" fill="#38bdf8" stroke="#172554" strokeWidth="4" />
          <rect x="32" y="0" width="16" height="24" rx="7" fill="#ec4899" stroke="#172554" strokeWidth="4" />
        </g>

        {/* Backing ribbon shield */}
        <path
          d="M 48 64 Q 180 34 312 64 L 292 108 Q 180 144 68 108 Z"
          fill="#1e3a8a"
          stroke="#facc15"
          strokeWidth="5"
          strokeLinejoin="round"
        />

        {/* LISTEN text with thick navy + gold extrusion */}
        <text
          x="180"
          y="85"
          textAnchor="middle"
          fontFamily="'Fredoka', 'Nunito', 'Arial Black', sans-serif"
          fontWeight="900"
          fontSize="58"
          letterSpacing="1.5"
          stroke="#172554"
          strokeWidth="14"
          strokeLinejoin="round"
          paintOrder="stroke fill"
          fill="#172554"
        >
          LISTEN
        </text>
        <text
          x="180"
          y="85"
          textAnchor="middle"
          fontFamily="'Fredoka', 'Nunito', 'Arial Black', sans-serif"
          fontWeight="900"
          fontSize="58"
          letterSpacing="1.5"
          stroke="#fef08a"
          strokeWidth="6"
          strokeLinejoin="round"
          paintOrder="stroke fill"
          fill="url(#luSkyGrad)"
        >
          LISTEN
        </text>

        {/* UP! text with thick navy + gold extrusion */}
        <text
          x="180"
          y="138"
          textAnchor="middle"
          fontFamily="'Fredoka', 'Nunito', 'Arial Black', sans-serif"
          fontWeight="900"
          fontSize="64"
          letterSpacing="2"
          stroke="#172554"
          strokeWidth="15"
          strokeLinejoin="round"
          paintOrder="stroke fill"
          fill="#172554"
        >
          UP!
        </text>
        <text
          x="180"
          y="138"
          textAnchor="middle"
          fontFamily="'Fredoka', 'Nunito', 'Arial Black', sans-serif"
          fontWeight="900"
          fontSize="64"
          letterSpacing="2"
          stroke="#fef08a"
          strokeWidth="6.5"
          strokeLinejoin="round"
          paintOrder="stroke fill"
          fill="url(#luPinkGrad)"
        >
          UP!
        </text>

        {/* Four cartoon golden stars */}
        {[
          { x: 42, y: 74, s: 1.05, r: -14 },
          { x: 318, y: 74, s: 1.05, r: 14 },
          { x: 96, y: 118, s: 0.78, r: -18 },
          { x: 264, y: 118, s: 0.78, r: 18 },
        ].map((st, idx) => (
          <g
            key={idx}
            transform={`translate(${st.x}, ${st.y}) rotate(${st.r}) scale(${st.s})`}
          >
            <polygon
              points="0,-16 4.8,-5.5 16,-4.2 7.5,3.5 9.8,14.8 0,9.2 -9.8,14.8 -7.5,3.5 -16,-4.2 -4.8,-5.5"
              fill="url(#luGoldGrad)"
              stroke="#172554"
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
          </g>
        ))}
      </svg>

      {/* Right glowing cyan soundwave */}
      {!compact && (
        <div className="hidden sm:flex items-center gap-[3px] ml-2.5 opacity-95">
          {waveHeightsRight.map((h, i) => (
            <span
              key={`wr-${i}`}
              className="w-[3.5px] rounded-full bg-gradient-to-t from-sky-400 via-cyan-200 to-white shadow-[0_0_8px_rgba(56,189,248,0.95)]"
              style={{ height: `${h}px` }}
            />
          ))}
        </div>
      )}
    </div>
  );
};

/**
 * Illustrated Cambridge A2 Flyers stacked book badge matching the mockup
 */
export const FlyersBookStackIcon: React.FC<{ className?: string }> = ({
  className = 'w-14 h-12 shrink-0',
}) => (
  <svg viewBox="0 0 88 72" className={className} aria-hidden="true">
    {/* Back purple & orange books */}
    <rect x="44" y="14" width="26" height="48" rx="4" transform="rotate(14 57 38)" fill="#a855f7" stroke="#ffffff" strokeWidth="2.5" />
    <rect x="34" y="12" width="26" height="48" rx="4" transform="rotate(8 47 36)" fill="#fb923c" stroke="#ffffff" strokeWidth="2.5" />
    <rect x="26" y="10" width="28" height="50" rx="4" transform="rotate(4 40 35)" fill="#84cc16" stroke="#ffffff" strokeWidth="2.5" />
    {/* Front bright cyan Flyers book */}
    <g transform="rotate(-6 34 38)">
      <rect x="10" y="10" width="42" height="52" rx="6" fill="#0ea5e9" stroke="#ffffff" strokeWidth="3" />
      <rect x="14" y="14" width="34" height="14" rx="3" fill="#0284c7" />
      <text
        x="31"
        y="24.5"
        textAnchor="middle"
        fill="#ffffff"
        fontSize="10"
        fontWeight="900"
        fontFamily="sans-serif"
      >
        Flyers
      </text>
      {/* White paper airplane */}
      <path
        d="M 20 45 L 43 35 L 33 49 L 29 44 Z"
        fill="#ffffff"
      />
      <path
        d="M 29 44 L 43 35 L 25 47 Z"
        fill="#bae6fd"
      />
    </g>
  </svg>
);

/**
 * Illustrated Cambridge IELTS graduation cap with golden laurel wreath matching the mockup
 */
export const IeltsCapLaurelIcon: React.FC<{ className?: string }> = ({
  className = 'w-14 h-12 shrink-0',
}) => (
  <svg viewBox="0 0 92 72" className={className} aria-hidden="true">
    {/* Golden laurel wreaths left & right */}
    <g fill="#f59e0b" stroke="#fbbf24" strokeWidth="1">
      <path d="M 22 56 C 12 48, 10 34, 18 22 C 16 34, 18 45, 27 52 Z" />
      <ellipse cx="14" cy="40" rx="4.5" ry="2.2" transform="rotate(-35 14 40)" />
      <ellipse cx="16" cy="30" rx="4.5" ry="2.2" transform="rotate(-20 16 30)" />
      <ellipse cx="19" cy="49" rx="4.5" ry="2.2" transform="rotate(-55 19 49)" />

      <path d="M 70 56 C 80 48, 82 34, 74 22 C 76 34, 74 45, 65 52 Z" />
      <ellipse cx="78" cy="40" rx="4.5" ry="2.2" transform="rotate(35 78 40)" />
      <ellipse cx="76" cy="30" rx="4.5" ry="2.2" transform="rotate(20 76 30)" />
      <ellipse cx="73" cy="49" rx="4.5" ry="2.2" transform="rotate(55 73 49)" />
    </g>
    {/* Royal blue graduation cap */}
    <path d="M 28 36 L 28 50 C 28 54, 64 54, 64 50 L 64 36 Z" fill="#1d4ed8" stroke="#1e3a8a" strokeWidth="2" />
    <polygon points="46,16 74,30 46,43 18,30" fill="#2563eb" stroke="#1e3a8a" strokeWidth="2.5" strokeLinejoin="round" />
    <polygon points="46,18 68,29 46,39 24,29" fill="#3b82f6" />
    {/* Golden tassel */}
    <path d="M 46 29 L 65 36 L 65 49" fill="none" stroke="#f59e0b" strokeWidth="3" strokeLinecap="round" />
    <circle cx="65" cy="51" r="3.5" fill="#fbbf24" stroke="#d97706" strokeWidth="1.5" />
  </svg>
);

/**
 * Illustrated Cambridge A2 Key (KET) golden key & badge icon
 */
export const KetKeyBadgeIcon: React.FC<{ className?: string }> = ({
  className = 'w-14 h-12 shrink-0',
}) => (
  <svg viewBox="0 0 88 72" className={className} aria-hidden="true">
    {/* Stacked workbook behind */}
    <rect x="14" y="14" width="44" height="46" rx="7" transform="rotate(-6 36 37)" fill="#f59e0b" stroke="#ffffff" strokeWidth="2.5" />
    <rect x="20" y="12" width="42" height="48" rx="7" transform="rotate(3 41 36)" fill="#fb923c" stroke="#ffffff" strokeWidth="2.5" />
    <text x="41" y="29" textAnchor="middle" fill="#ffffff" fontSize="11" fontWeight="900" fontFamily="sans-serif">
      KET
    </text>
    {/* Golden Key overlapping front */}
    <g transform="translate(50, 44) rotate(-25)">
      <circle cx="-12" cy="0" r="10" fill="#fde047" stroke="#b45309" strokeWidth="3" />
      <circle cx="-12" cy="0" r="3.8" fill="#ffffff" />
      <rect x="-2" y="-3.2" width="24" height="6.4" rx="3" fill="#fde047" stroke="#b45309" strokeWidth="2.5" />
      <rect x="11" y="2" width="4.5" height="7" rx="1.5" fill="#facc15" stroke="#b45309" strokeWidth="2" />
      <rect x="17.5" y="2" width="4.5" height="5.5" rx="1.5" fill="#facc15" stroke="#b45309" strokeWidth="2" />
    </g>
  </svg>
);

/**
 * Illustrated Cambridge B1 Preliminary (PET) ribbon certificate & star emblem
 */
export const PetMedalBadgeIcon: React.FC<{ className?: string }> = ({
  className = 'w-14 h-12 shrink-0',
}) => (
  <svg viewBox="0 0 88 72" className={className} aria-hidden="true">
    {/* Ribbons */}
    <polygon points="34,42 24,65 35,59 42,66 44,44" fill="#6366f1" stroke="#ffffff" strokeWidth="2" strokeLinejoin="round" />
    <polygon points="54,42 64,65 53,59 46,66 44,44" fill="#8b5cf6" stroke="#ffffff" strokeWidth="2" strokeLinejoin="round" />
    {/* Outer badge seal */}
    <circle cx="44" cy="31" r="21" fill="#7c3aed" stroke="#ffffff" strokeWidth="3" />
    <circle cx="44" cy="31" r="15.5" fill="#a78bfa" stroke="#ede9fe" strokeWidth="1.5" />
    <text x="44" y="35.5" textAnchor="middle" fill="#ffffff" fontSize="13" fontWeight="900" fontFamily="sans-serif">
      PET
    </text>
    {/* Small accent star */}
    <polygon
      points="66,10 68,15 73,15.5 69,19 70.2,24 66,21.4 61.8,24 63,19 59,15.5 64,15"
      fill="#fde047"
      stroke="#ffffff"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
  </svg>
);

