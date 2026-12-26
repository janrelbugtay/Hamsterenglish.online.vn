import React, { useState, useMemo } from 'react';
import { ViewState } from '../types';
import { auth } from '../lib/firebase';
import { TreasureGoHostDashboard } from '../components/TreasureGoHostDashboard';
import { TreasureGoStudentView } from '../components/TreasureGoStudentView';

export interface TreasureGoProps {
  onViewChange: (view: ViewState, data?: any) => void;
  initialGame?: any;
}

function readUrlStudentPin(): { pin: string; forceStudent: boolean } {
  if (typeof window === 'undefined') return { pin: '', forceStudent: false };
  try {
    const params = new URLSearchParams(window.location.search);
    const gameParam = (params.get('game') || '').toLowerCase();
    const roomParam = (params.get('room') || params.get('treasureRoom') || '')
      .replace(/[^0-9A-Za-z]/g, '')
      .toUpperCase()
      .slice(0, 6);
    if (roomParam && (gameParam === 'treasure-go' || gameParam === 'treasurego' || params.has('treasureRoom'))) {
      return { pin: roomParam, forceStudent: params.get('role') !== 'host' };
    }
  } catch {}
  return { pin: '', forceStudent: false };
}

export const TreasureGo: React.FC<TreasureGoProps> = ({ onViewChange, initialGame }) => {
  const urlJoin = useMemo(() => readUrlStudentPin(), []);

  const [role, setRole] = useState<'host' | 'student'>(() => {
    if (initialGame?.isStudentJoin || urlJoin.forceStudent) {
      return 'student';
    }
    return 'host';
  });

  const [studentRoomPin, setStudentRoomPin] = useState<string>(() => {
    if (initialGame?.roomCode) {
      return String(initialGame.roomCode).replace(/[^0-9A-Za-z]/g, '').toUpperCase().slice(0, 6);
    }
    return urlJoin.pin;
  });

  const handleExitToHome = () => {
    if (typeof window !== 'undefined' && window.location.search.includes('treasure-go')) {
      try {
        window.history.replaceState({}, '', window.location.pathname);
      } catch {}
    }
    onViewChange('home');
  };

  if (role === 'student') {
    const defaultName = auth.currentUser?.displayName?.split(' ')[0] || '';
    return (
      <TreasureGoStudentView
        initialRoomCode={studentRoomPin}
        defaultPlayerName={defaultName}
        onExit={() => {
          if (initialGame?.isStudentJoin || urlJoin.forceStudent) {
            handleExitToHome();
          } else {
            setRole('host');
          }
        }}
      />
    );
  }

  return (
    <TreasureGoHostDashboard
      initialGame={initialGame}
      onViewChange={onViewChange}
      onSwitchToStudentJoin={(pin) => {
        if (pin) setStudentRoomPin(pin);
        setRole('student');
      }}
      onExit={handleExitToHome}
    />
  );
};

export default TreasureGo;
