import React, { useState, useMemo } from 'react';
import { ViewState } from '../types';
import { auth } from '../lib/firebase';
import { MagicBallHostDashboard } from '../components/MagicBallHostDashboard';
import { MagicBallStudentView } from '../components/MagicBallStudentView';

export interface MagicBallProps {
  onViewChange: (view: ViewState, data?: any) => void;
  initialGame?: any;
}

function readUrlStudentPin(): { pin: string; forceStudent: boolean } {
  if (typeof window === 'undefined') return { pin: '', forceStudent: false };
  try {
    const params = new URLSearchParams(window.location.search);
    const gameParam = (params.get('game') || '').toLowerCase();
    const roomParam = (params.get('room') || params.get('magicBallRoom') || '')
      .replace(/[^0-9A-Za-z]/g, '')
      .toUpperCase()
      .slice(0, 6);
    if (
      roomParam &&
      (gameParam === 'magic-ball' || gameParam === 'magicball' || params.has('magicBallRoom'))
    ) {
      return { pin: roomParam, forceStudent: params.get('role') !== 'host' };
    }
  } catch {}
  return { pin: '', forceStudent: false };
}

export const MagicBall: React.FC<MagicBallProps> = ({ onViewChange, initialGame }) => {
  const urlJoin = useMemo(() => readUrlStudentPin(), []);

  const [role, setRole] = useState<'host' | 'student'>(() => {
    if (initialGame?.isStudentJoin || urlJoin.forceStudent) {
      return 'student';
    }
    return 'host';
  });

  const [studentRoomPin, setStudentRoomPin] = useState<string>(() => {
    if (initialGame?.roomCode) {
      return String(initialGame.roomCode)
        .replace(/[^0-9A-Za-z]/g, '')
        .toUpperCase()
        .slice(0, 6);
    }
    return urlJoin.pin;
  });

  const handleExitToHome = () => {
    if (typeof window !== 'undefined' && window.location.search.includes('magic-ball')) {
      try {
        window.history.replaceState({}, '', window.location.pathname);
      } catch {}
    }
    onViewChange('home');
  };

  const defaultName = auth.currentUser?.displayName?.split(' ')[0] || '';
  const isForcedStudent = Boolean(initialGame?.isStudentJoin || urlJoin.forceStudent);

  if (isForcedStudent) {
    return (
      <MagicBallStudentView
        initialRoomCode={studentRoomPin}
        defaultPlayerName={defaultName}
        onExit={handleExitToHome}
      />
    );
  }

  return (
    <>
      <div className={role === 'student' ? 'hidden' : 'contents'}>
        <MagicBallHostDashboard
          initialGame={initialGame}
          onSwitchToStudentJoin={(pin) => {
            if (pin !== undefined) setStudentRoomPin(pin);
            setRole('student');
          }}
          onExit={handleExitToHome}
        />
      </div>
      {role === 'student' && (
        <MagicBallStudentView
          initialRoomCode={studentRoomPin}
          defaultPlayerName={defaultName}
          onExit={() => setRole('host')}
        />
      )}
    </>
  );
};

export default MagicBall;
