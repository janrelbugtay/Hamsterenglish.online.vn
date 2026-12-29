import React from "react";
import { hamsterBrandLogoImg } from "../data/gameCardArt";
import { HammyMascotState } from "./types";

interface HammyMascot3DProps {
  state: HammyMascotState;
  audioLevel?: number;
  size?: number;
  /** Kept for API compatibility with callers */
  suspended?: boolean;
  className?: string;
}

export const HammyMascot3D: React.FC<HammyMascot3DProps> = ({
  state,
  audioLevel = 0,
  size = 76,
  className = "",
}) => {
  const voiceScale =
    state === "speaking" || state === "listening"
      ? 1 + Math.min(0.1, audioLevel * 0.14)
      : 1;

  const animClass =
    state === "thinking"
      ? "animate-pulse"
      : state === "success" || state === "greeting"
      ? "animate-bounce"
      : "";

  return (
    <div
      className={`relative overflow-hidden select-none flex items-center justify-center ${className}`}
      style={{ width: size, height: size }}
    >
      <img
        src={hamsterBrandLogoImg}
        alt="Teacher Jan"
        draggable={false}
        decoding="async"
        className={`w-full h-full object-contain drop-shadow-sm transition-transform duration-150 ${animClass}`}
        style={{
          transform: `scale(${(1.06 * voiceScale).toFixed(3)})`,
        }}
      />
    </div>
  );
};
