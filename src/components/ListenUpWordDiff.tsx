import React from 'react';
import { MagicBallListeningResult, MagicBallWordStatus } from '../utils/magicBallTypes';

export interface ListenUpWordDiffProps {
  result: MagicBallListeningResult;
  theme?: 'light' | 'dark';
  compact?: boolean;
  showStudentRawLine?: boolean;
}

export const ListenUpWordDiff: React.FC<ListenUpWordDiffProps> = ({
  result,
  theme = 'light',
  compact = false,
  showStudentRawLine = false,
}) => {
  const isLight = theme === 'light';
  const chipTextClass = compact ? 'text-[11px]' : 'text-xs sm:text-sm';
  const chipPadClass = compact ? 'px-2 py-0.5' : 'px-2.5 py-1';

  const wrongCount =
    result.wrongWordsCount ??
    result.words.filter((w) => (w.status || (w.correct ? 'correct' : w.typed ? 'wrong' : 'missing')) === 'wrong')
      .length;
  const missingCount =
    result.missingWordsCount ??
    result.words.filter((w) => (w.status || (w.correct ? 'correct' : w.typed ? 'wrong' : 'missing')) === 'missing')
      .length;
  const extraCount =
    result.extraWordsCount ??
    result.words.filter((w) => w.status === 'extra').length;

  return (
    <div className="space-y-2">
      {showStudentRawLine && (
        <div
          className={`rounded-xl px-2.5 py-1.5 border text-xs ${
            isLight
              ? 'bg-white/85 border-slate-200 text-slate-600'
              : 'bg-slate-950/60 border-white/10 text-slate-300'
          }`}
        >
          <span className="font-black uppercase tracking-wider text-[10px] mr-1.5 opacity-75">
            Submitted:
          </span>
          {result.typedText ? (
            <span className={isLight ? 'font-bold text-[#0f295c]' : 'font-bold text-white'}>
              {result.typedText}
            </span>
          ) : (
            <span className="italic opacity-70">No answer submitted</span>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-1.5">
        {result.words.map((w, idx) => {
          const status: MagicBallWordStatus =
            w.status || (w.correct ? 'correct' : w.typed ? 'wrong' : 'missing');

          if (status === 'correct') {
            return (
              <span
                key={`c_${idx}_${w.expected}`}
                className={`inline-flex items-center rounded-lg border font-bold ${chipPadClass} ${chipTextClass} ${
                  isLight
                    ? 'bg-emerald-100 border-emerald-300 text-emerald-900'
                    : 'bg-emerald-500/25 border-emerald-400 text-emerald-100'
                }`}
              >
                {w.expected}
              </span>
            );
          }

          if (status === 'wrong') {
            return (
              <span
                key={`w_${idx}_${w.expected}`}
                className={`inline-flex items-center gap-1 rounded-lg border ${chipPadClass} ${chipTextClass} ${
                  isLight
                    ? 'bg-rose-50 border-rose-300 text-rose-900'
                    : 'bg-rose-500/20 border-rose-400/80 text-rose-100'
                }`}
                title={`Student wrote "${w.typed}" · Correct word: "${w.expected}"`}
              >
                <span
                  className={`line-through font-bold ${
                    isLight
                      ? 'text-rose-700 decoration-rose-500'
                      : 'text-rose-200 decoration-rose-400'
                  }`}
                >
                  {w.typed}
                </span>
                <span className={isLight ? 'text-slate-400 font-black' : 'text-slate-400 font-black'}>
                  →
                </span>
                <span
                  className={`px-1 rounded font-black ${
                    isLight
                      ? 'bg-emerald-100 text-emerald-900'
                      : 'bg-emerald-500/30 text-emerald-100'
                  }`}
                >
                  {w.expected}
                </span>
              </span>
            );
          }

          if (status === 'extra') {
            return (
              <span
                key={`e_${idx}_${w.typed}`}
                className={`inline-flex items-center gap-1 rounded-lg border ${chipPadClass} ${chipTextClass} ${
                  isLight
                    ? 'bg-rose-100/80 border-rose-300 text-rose-800'
                    : 'bg-rose-500/25 border-rose-400 text-rose-200'
                }`}
                title={`Extra word "${w.typed}" not in sentence`}
              >
                <span className="line-through font-bold">{w.typed}</span>
                <span className="text-[9px] font-black uppercase tracking-wide opacity-75">
                  extra
                </span>
              </span>
            );
          }

          // status === 'missing'
          return (
            <span
              key={`m_${idx}_${w.expected}`}
              className={`inline-flex items-center gap-1 rounded-lg border border-dashed ${chipPadClass} ${chipTextClass} ${
                isLight
                  ? 'bg-amber-50 border-amber-400 text-amber-950'
                  : 'bg-amber-500/20 border-amber-400/90 text-amber-100'
              }`}
              title={`Missed word: "${w.expected}"`}
            >
              <span
                className={`text-[9px] font-black uppercase tracking-wide ${
                  isLight ? 'text-amber-700' : 'text-amber-300'
                }`}
              >
                +
              </span>
              <span className="font-black">{w.expected}</span>
            </span>
          );
        })}
      </div>

      {!result.allCorrect && (
        <div
          className={`flex flex-wrap items-center gap-2 text-[10px] font-extrabold ${
            isLight ? 'text-[#4b6285]' : 'text-slate-300'
          }`}
        >
          <span className={isLight ? 'text-emerald-700' : 'text-emerald-300'}>
            ✓ {result.correctWordsCount} correct
          </span>
          {wrongCount > 0 && (
            <span className={isLight ? 'text-rose-700' : 'text-rose-300'}>
              ✕ {wrongCount} wrong
            </span>
          )}
          {missingCount > 0 && (
            <span className={isLight ? 'text-amber-700' : 'text-amber-300'}>
              + {missingCount} missing
            </span>
          )}
          {extraCount > 0 && (
            <span className={isLight ? 'text-rose-600' : 'text-rose-300'}>
              − {extraCount} extra
            </span>
          )}
        </div>
      )}
    </div>
  );
};

export default ListenUpWordDiff;
