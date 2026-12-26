import React, { useState, useMemo } from 'react';
import { ViewState } from '../types';
import { auth } from '../lib/firebase';
import { MagicBallHostDashboard } from '../components/MagicBallHostDashboard';
import { MagicBallStudentView } from '../components/MagicBallStudentView';

export interface ListenUpProps {
  onViewChange: (view: ViewState, data?: any) => void;
  initialGame?: any;
}

function readUrlListenUpPin(): { pin: string; forceStudent: boolean } {
  if (typeof window === 'undefined') return { pin: '', forceStudent: false };
  try {
    const params = new URLSearchParams(window.location.search);
    const gameParam = (params.get('game') || '').toLowerCase();
    const roomParam = (params.get('room') || params.get('listenUpRoom') || '')
      .replace(/[^0-9A-Za-z]/g, '')
      .toUpperCase()
      .slice(0, 6);
    if (
      roomParam &&
      (gameParam === 'listen-up' || gameParam === 'listenup' || params.has('listenUpRoom'))
    ) {
      return { pin: roomParam, forceStudent: params.get('role') !== 'host' };
    }
  } catch {}
  return { pin: '', forceStudent: false };
}

export const ListenUp: React.FC<ListenUpProps> = ({ onViewChange, initialGame }) => {
  const urlJoin = useMemo(() => readUrlListenUpPin(), []);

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
    if (
      typeof window !== 'undefined' &&
      (window.location.search.includes('listen-up') || window.location.search.includes('listenup'))
    ) {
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
        gameVariant="listen-up"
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
          gameVariant="listen-up"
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
          gameVariant="listen-up"
          initialRoomCode={studentRoomPin}
          defaultPlayerName={defaultName}
          onExit={() => setRole('host')}
        />
      )}
    </>
  );
};

export default ListenUp;
