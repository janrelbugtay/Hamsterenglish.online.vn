import React from 'react';
import { motion } from 'motion/react';
import { Crown, RotateCcw, ArrowLeft, Trophy, Volume2 } from 'lucide-react';
import { CuteHamsterAvatar } from '../MysteryBox3DLobby';
import { HamsterEnglishMascot3D } from './Mascots';
import { WhatsMissingTeam } from './types';

interface ResultsScreenProps {
  teams: WhatsMissingTeam[];
  roundsWon: number;
  roundsPlayed?: number;
  totalRounds: number;
  endedEarly?: boolean;
  summaryVerb?: string;
  summaryLabel?: string;
  onPlayAgain: () => void;
  onBackToLobby: () => void;
  onAnnounceWinner?: () => void;
}

export function ResultsScreen({
  teams,
  roundsWon,
  roundsPlayed,
  totalRounds,
  endedEarly = false,
  summaryVerb = 'Spotted',
  summaryLabel = 'missing cards',
  onPlayAgain,
  onBackToLobby,
  onAnnounceWinner,
}: ResultsScreenProps) {
  const sorted = [...teams].sort((a, b) => b.score - a.score);
  const topScore = sorted[0]?.score ?? 0;
  const winners = sorted.filter((t) => t.score === topScore);
  const isTie = teams.length >= 2 && winners.length > 1;
  const winnerIds = new Set(winners.map((w) => w.id));

  const badgeLabel =
    teams.length === 1
      ? 'FINAL SCORE'
      : isTie && topScore === 0
      ? 'GAME COMPLETE'
      : isTie
      ? 'TIE GAME'
      : 'WINNING TEAM';

  const headline =
    teams.length === 1
      ? `${teams[0]?.name || 'Player 1'} Finishes with ${topScore}!`
      : isTie && topScore === 0
      ? 'Great Practice Round!'
      : isTie
      ? `It's a Tie: ${winners.map((w) => w.name).join(' & ')}!`
      : `${winners[0]?.name} Wins!`;

  const displayedTotal = endedEarly && roundsPlayed ? Math.max(roundsWon, roundsPlayed) : totalRounds;

  return (
    <div className="relative z-30 flex-1 flex items-center justify-center px-4 py-2 min-h-0 overflow-hidden">
      <div className="w-full max-w-4xl flex items-end justify-center gap-4">
        {/* Left Celebrating 3D Hamster English */}
        <div className="hidden md:block shrink-0 pb-1">
          <HamsterEnglishMascot3D
            phase="FEEDBACK"
            feedbackSuccess={true}
            showToggleButtons={false}
          />
        </div>

        {/* Center Winner Announcement Card */}
        <motion.div
          initial={{ opacity: 0, scale: 0.9, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 20 }}
          className="flex-1 max-w-xl rounded-[2rem] bg-[#12164D]/95 border-[3px] border-[#FFC400] shadow-[0_24px_70px_rgba(0,0,0,0.75),0_0_38px_rgba(255,196,0,0.4)] p-5 sm:p-7 text-center text-white space-y-4 backdrop-blur-xl"
        >
          <div className="flex flex-col items-center gap-2">
            {/* Golden Winner Announcement Banner */}
            <div className="inline-flex items-center gap-2 px-4 py-1 rounded-full bg-gradient-to-r from-[#FFE359] via-[#FFC400] to-[#FF9500] text-[#101B58] font-['Fredoka',sans-serif] text-xs sm:text-sm font-bold tracking-wider uppercase shadow-[0_0_16px_rgba(255,196,0,0.6)]">
              <Trophy className="w-4 h-4 shrink-0" strokeWidth={2.6} />
              <span>{badgeLabel}</span>
            </div>

            <div className="flex items-center justify-center gap-3 pt-4">
              {winners.slice(0, 3).map((wt) => (
                <motion.div
                  key={wt.id}
                  initial={{ scale: 0.85, rotate: -4 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 300, damping: 16 }}
                  className="relative p-1 rounded-full bg-gradient-to-b from-[#FFE359] to-[#FF9500] shadow-[0_0_28px_rgba(255,196,0,0.7)]"
                >
                  <Crown
                    className="w-7 h-7 text-[#FFC400] fill-[#FFC400] absolute -top-5 left-1/2 -translate-x-1/2 drop-shadow"
                    strokeWidth={2.2}
                  />
                  <CuteHamsterAvatar avatarId={wt.avatarId} className="w-16 h-16 sm:w-20 sm:h-20" />
                </motion.div>
              ))}
            </div>

            <div className="flex items-center justify-center gap-2 mt-0.5">
              <h2 className="font-['Fredoka',sans-serif] text-3xl sm:text-4xl font-bold text-[#FFC400] drop-shadow">
                {headline}
              </h2>
              {onAnnounceWinner && (
                <button
                  type="button"
                  onClick={onAnnounceWinner}
                  title="Replay Winner Announcement"
                  aria-label="Replay Winner Announcement"
                  className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 border border-[#FFC400]/60 text-[#FFE359] flex items-center justify-center cursor-pointer transition shrink-0"
                >
                  <Volume2 className="w-4 h-4" strokeWidth={2.6} />
                </button>
              )}
            </div>

            <p className="font-['Nunito',sans-serif] text-sm sm:text-base font-extrabold text-[#CBD5FF]">
              {topScore > 0 && teams.length >= 2 && !isTie ? (
                <>
                  Winning score: <span className="text-[#FFE359] tabular-nums">{topScore}</span>{' '}
                  {topScore === 1 ? 'point' : 'points'} &middot;{' '}
                </>
              ) : null}
              {summaryVerb} <span className="text-white tabular-nums">{roundsWon}</span> of{' '}
              <span className="text-white tabular-nums">{displayedTotal}</span> {summaryLabel}!
            </p>
          </div>

          {/* Final Team Standings */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left max-h-[210px] overflow-y-auto pr-0.5">
            {sorted.map((team, rankIdx) => {
              const isBlue = team.idx % 2 === 0;
              const isWinner = winnerIds.has(team.id) && (topScore > 0 || teams.length === 1);
              return (
                <div
                  key={team.id}
                  className={`relative rounded-2xl px-3.5 py-2.5 border-2 flex items-center justify-between gap-2.5 transition ${
                    isBlue
                      ? 'bg-[#087BFF]/85 border-[#54BFFF]'
                      : 'bg-[#E91E91]/85 border-pink-300'
                  } ${
                    isWinner
                      ? 'ring-2 ring-[#FFC400] shadow-[0_0_18px_rgba(255,196,0,0.5)]'
                      : 'opacity-90'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="relative shrink-0">
                      <CuteHamsterAvatar avatarId={team.avatarId} className="w-10 h-10 shrink-0" />
                      {isWinner && (
                        <Crown
                          className="w-4 h-4 text-[#FFC400] fill-[#FFC400] absolute -top-2 -right-1 drop-shadow"
                          strokeWidth={2.4}
                        />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="font-['Fredoka',sans-serif] text-base sm:text-lg font-bold text-white truncate leading-tight">
                        {team.name}
                      </div>
                      <div className="font-['Nunito',sans-serif] text-[11px] font-extrabold text-white/85 uppercase tracking-wide">
                        {isWinner ? (isTie ? 'Co-Champion' : 'Champion') : `#${rankIdx + 1}`}
                      </div>
                    </div>
                  </div>
                  <div className="px-3 py-1 rounded-xl bg-black/30 border border-white/25 shrink-0">
                    <span className="font-['Fredoka',sans-serif] text-xl sm:text-2xl font-bold text-[#FFC400] tabular-nums">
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
              className="py-3 px-5 rounded-2xl bg-gradient-to-b from-[#FFE359] via-[#FFC400] to-[#FF9500] hover:brightness-105 text-[#101B58] font-['Fredoka',sans-serif] font-bold text-lg flex items-center justify-center gap-2 shadow-[0_6px_20px_rgba(255,196,0,0.45)] cursor-pointer transition"
            >
              <RotateCcw className="w-5 h-5" strokeWidth={2.8} />
              <span>Play Again</span>
            </button>
            <button
              type="button"
              onClick={onBackToLobby}
              className="py-3 px-5 rounded-2xl bg-[#101B58] hover:bg-[#1b2c87] border-2 border-[#54BFFF]/70 text-white font-['Fredoka',sans-serif] font-bold text-lg flex items-center justify-center gap-2 shadow-lg cursor-pointer transition"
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
