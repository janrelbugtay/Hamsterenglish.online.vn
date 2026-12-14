import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Crown } from 'lucide-react';
import { CuteHamsterAvatar } from '../MysteryBox3DLobby';
import { WhatsMissingTeam } from './types';

function AnimatedScoreNumber({ value }: { value: number }) {
  const [displayed, setDisplayed] = useState(value);

  useEffect(() => {
    if (displayed === value) return;
    const start = displayed;
    const diff = value - start;
    const duration = 380;
    const startTime = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayed(Math.round(start + diff * eased));
      if (progress < 1) {
        raf = window.requestAnimationFrame(tick);
      }
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [value, displayed]);

  return (
    <span className="font-['Fredoka',sans-serif] text-2xl sm:text-3xl font-bold text-[#FFC400] tabular-nums leading-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.4)]">
      {displayed}
    </span>
  );
}

interface TeamScoreboardProps {
  teams: WhatsMissingTeam[];
  activeTeamIndex: number;
  scorePopup: { key: number; teamIdx: number; points: number } | null;
  onSelectTeam: (index: number) => void;
}

export function TeamScoreboard({
  teams,
  activeTeamIndex,
  scorePopup,
  onSelectTeam,
}: TeamScoreboardProps) {
  const maxScore = Math.max(0, ...teams.map((t) => t.score));
  const leaders = teams.filter((t) => t.score === maxScore);
  const isTwoTeamMode = teams.length === 2;

  const renderTeamPanel = (team: WhatsMissingTeam, isLeftBlue: boolean) => {
    const isActive = team.idx === activeTeamIndex;
    const hasCrown = maxScore > 0 ? team.score === maxScore : team.idx === 0 && isTwoTeamMode && leaders.length === 2;
    const showCrown =
      maxScore > 0
        ? team.score === maxScore
        : isTwoTeamMode && team.idx === 0; // Matches reference image initial state with crown on Team 1 or leader

    const panelClasses = isLeftBlue
      ? 'bg-gradient-to-r from-[#0A62EB] via-[#087BFF] to-[#1A93FF] border-[#54BFFF] shadow-[0_0_24px_rgba(84,191,255,0.6),0_8px_20px_rgba(10,16,58,0.5)]'
      : 'bg-gradient-to-r from-[#D9157D] via-[#E91E91] to-[#F43FA8] border-[#FF7AC6] shadow-[0_0_24px_rgba(233,30,145,0.6),0_8px_20px_rgba(10,16,58,0.5)]';

    const scoreBoxClasses = isLeftBlue
      ? 'bg-[#072B7A]/90 border-[#54BFFF]/60'
      : 'bg-[#7A094A]/90 border-[#FF8AD0]/60';

    return (
      <div key={team.id} className="relative flex-1 min-w-[190px] max-w-[330px]">
        {/* Crown above leading team */}
        <AnimatePresence>
          {(hasCrown || showCrown) && (
            <motion.div
              initial={{ scale: 0.5, y: 6, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.5, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 360, damping: 20 }}
              className="pointer-events-none absolute -top-4 left-12 sm:left-14 z-20"
            >
              <Crown
                className="w-7 h-7 text-[#FFC400] fill-[#FFC400] drop-shadow-[0_2px_8px_rgba(255,196,0,0.85)] -rotate-12"
                strokeWidth={2.2}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Animated +Points Popup */}
        <AnimatePresence>
          {scorePopup && scorePopup.teamIdx === team.idx && (
            <motion.span
              key={scorePopup.key}
              initial={{ opacity: 0, y: 8, scale: 0.7 }}
              animate={{ opacity: 1, y: -26, scale: 1.15 }}
              exit={{ opacity: 0, y: -44, scale: 0.85 }}
              transition={{ duration: 0.75 }}
              className="pointer-events-none absolute -top-2 right-6 z-30 px-2.5 py-0.5 rounded-full bg-[#FFC400] text-[#101B58] font-['Fredoka',sans-serif] font-bold text-sm sm:text-base border-2 border-white shadow-lg"
            >
              +{scorePopup.points}
            </motion.span>
          )}
        </AnimatePresence>

        <button
          type="button"
          onClick={() => onSelectTeam(team.idx)}
          className={`w-full rounded-2xl border-2 px-3 sm:px-4 py-2 flex items-center justify-between gap-2.5 transition-all duration-200 cursor-pointer ${panelClasses} ${
            isActive
              ? 'ring-4 ring-[#FFC400]/75 scale-[1.02]'
              : 'opacity-90 hover:opacity-100 hover:scale-[1.01]'
          }`}
        >
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <CuteHamsterAvatar
              avatarId={team.avatarId}
              className="w-11 h-11 sm:w-12 sm:h-12 shrink-0"
            />
            <span className="font-['Fredoka',sans-serif] text-lg sm:text-2xl font-bold text-white truncate drop-shadow-[0_2px_4px_rgba(0,0,0,0.3)]">
              {team.name}
            </span>
          </div>

          <div
            className={`min-w-[3.1rem] sm:min-w-[3.5rem] h-10 sm:h-11 px-3 rounded-xl border flex items-center justify-center shrink-0 shadow-inner ${scoreBoxClasses}`}
          >
            <AnimatedScoreNumber value={team.score} />
          </div>
        </button>
      </div>
    );
  };

  if (isTwoTeamMode) {
    return (
      <div className="relative z-20 w-full max-w-4xl mx-auto px-3 pt-1 flex items-center justify-center gap-3 sm:gap-5 shrink-0">
        {renderTeamPanel(teams[0], true)}

        <div className="shrink-0 flex items-center justify-center select-none px-1">
          <span
            className="font-['Fredoka',sans-serif] text-2xl sm:text-4xl font-bold italic bg-gradient-to-b from-[#FFE566] via-[#FFC400] to-[#FF6D00] bg-clip-text text-transparent drop-shadow-[0_3px_12px_rgba(255,149,0,0.85)]"
            style={{ WebkitTextStroke: '1px rgba(255,255,255,0.45)' }}
          >
            VS
          </span>
        </div>

        {renderTeamPanel(teams[1], false)}
      </div>
    );
  }

  return (
    <div className="relative z-20 w-full max-w-6xl mx-auto px-3 pt-1 flex flex-wrap items-center justify-center gap-2.5 sm:gap-3.5 shrink-0">
      {teams.map((t, i) => renderTeamPanel(t, i % 2 === 0))}
    </div>
  );
}
