import React from 'react';
import { motion } from 'motion/react';
import { Crown, RotateCcw, ArrowLeft } from 'lucide-react';
import { CuteHamsterAvatar } from '../MysteryBox3DLobby';
import { HamsterEnglishMascot3D } from './Mascots';
import { WhatsMissingTeam } from './types';

interface ResultsScreenProps {
  teams: WhatsMissingTeam[];
  roundsWon: number;
  totalRounds: number;
  onPlayAgain: () => void;
  onBackToLobby: () => void;
}

export function ResultsScreen({
  teams,
  roundsWon,
  totalRounds,
  onPlayAgain,
  onBackToLobby,
}: ResultsScreenProps) {
  const sorted = [...teams].sort((a, b) => b.score - a.score);
  const topScore = sorted[0]?.score ?? 0;
  const winners = sorted.filter((t) => t.score === topScore);
  const isTie = teams.length >= 2 && winners.length > 1;

  const headline =
    teams.length === 1
      ? 'Great Memory!'
      : isTie && topScore === 0
      ? 'Great Practice Round!'
      : isTie
      ? `It's a Tie: ${winners.map((w) => w.name).join(' & ')}!`
      : `${winners[0]?.name} Wins!`;

  return (
    <div className="relative z-30 flex-1 flex items-center justify-center px-4 py-2 min-h-0">
      <div className="w-full max-w-4xl flex items-end justify-center gap-4">
        {/* Left Celebrating 3D Hamster English */}
        <div className="hidden md:block shrink-0 pb-1">
          <HamsterEnglishMascot3D
            phase="FEEDBACK"
            feedbackSuccess={true}
            showToggleButtons={false}
          />
        </div>

        {/* Center Results Card */}
        <motion.div
          initial={{ opacity: 0, scale: 0.9, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 20 }}
          className="flex-1 max-w-xl rounded-[2rem] bg-[#12164D]/94 border-[3px] border-[#FFC400] shadow-[0_24px_70px_rgba(0,0,0,0.75),0_0_32px_rgba(255,196,0,0.35)] p-6 sm:p-8 text-center text-white space-y-5 backdrop-blur-xl"
        >
          <div className="flex flex-col items-center gap-2">
            <div className="flex items-center justify-center gap-3">
              {winners.slice(0, 3).map((wt) => (
                <div
                  key={wt.id}
                  className="relative p-1 rounded-full bg-gradient-to-b from-[#FFE359] to-[#FF9500] shadow-[0_0_24px_rgba(255,196,0,0.65)]"
                >
                  <Crown
                    className="w-7 h-7 text-[#FFC400] fill-[#FFC400] absolute -top-5 left-1/2 -translate-x-1/2 drop-shadow"
                    strokeWidth={2.2}
                  />
                  <CuteHamsterAvatar avatarId={wt.avatarId} className="w-16 h-16 sm:w-20 sm:h-20" />
                </div>
              ))}
            </div>

            <h2 className="font-['Fredoka',sans-serif] text-3xl sm:text-4xl font-bold text-[#FFC400] drop-shadow mt-1">
              {headline}
            </h2>
            <p className="font-['Nunito',sans-serif] text-sm sm:text-base font-extrabold text-[#CBD5FF]">
              Class spotted <span className="text-white tabular-nums">{roundsWon}</span> of{' '}
              <span className="text-white tabular-nums">{totalRounds}</span> missing cards!
            </p>
          </div>

          {/* Final Team Scores */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
            {sorted.map((team) => {
              const isBlue = team.idx % 2 === 0;
              return (
                <div
                  key={team.id}
                  className={`rounded-2xl px-4 py-3 border-2 flex items-center justify-between gap-3 ${
                    isBlue
                      ? 'bg-[#087BFF]/85 border-[#54BFFF]'
                      : 'bg-[#E91E91]/85 border-pink-300'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CuteHamsterAvatar avatarId={team.avatarId} className="w-11 h-11 shrink-0" />
                    <span className="font-['Fredoka',sans-serif] text-lg font-bold text-white truncate">
                      {team.name}
                    </span>
                  </div>
                  <div className="px-3 py-1 rounded-xl bg-black/30 border border-white/25">
                    <span className="font-['Fredoka',sans-serif] text-2xl font-bold text-[#FFC400] tabular-nums">
                      {team.score}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Play Again + Return to Lobby */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={onPlayAgain}
              className="py-3.5 px-5 rounded-2xl bg-gradient-to-b from-[#FFE359] via-[#FFC400] to-[#FF9500] hover:brightness-105 text-[#101B58] font-['Fredoka',sans-serif] font-bold text-lg flex items-center justify-center gap-2 shadow-[0_6px_20px_rgba(255,196,0,0.45)] cursor-pointer transition"
            >
              <RotateCcw className="w-5 h-5" strokeWidth={2.8} />
              <span>Play Again</span>
            </button>
            <button
              type="button"
              onClick={onBackToLobby}
              className="py-3.5 px-5 rounded-2xl bg-[#101B58] hover:bg-[#1b2c87] border-2 border-[#54BFFF]/70 text-white font-['Fredoka',sans-serif] font-bold text-lg flex items-center justify-center gap-2 shadow-lg cursor-pointer transition"
            >
              <ArrowLeft className="w-5 h-5" />
              <span>Return to Lobby</span>
            </button>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
