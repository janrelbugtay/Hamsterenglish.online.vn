import { doc, getDoc } from "firebase/firestore";
import { db, isFirestoreQuotaExhausted } from "../lib/firebase";
import { ViewState } from "../types";

export interface RoomCodeValidationResult {
  valid: boolean;
  gameView?: ViewState;
  roomCode: string;
  error?: string;
}

export function pingSameBrowserHost(channelName: string, code: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof BroadcastChannel === "undefined") {
      resolve(false);
      return;
    }
    let settled = false;
    let bc: BroadcastChannel | null = null;
    const done = (found: boolean) => {
      if (settled) return;
      settled = true;
      try {
        bc?.close();
      } catch {}
      resolve(found);
    };
    const timer = window.setTimeout(() => done(false), 260);
    try {
      bc = new BroadcastChannel(channelName);
      bc.onmessage = (ev) => {
        if (ev?.data?.type === "pong_host") {
          window.clearTimeout(timer);
          done(true);
        }
      };
      bc.postMessage({ type: "ping_host", roomCode: code });
    } catch {
      window.clearTimeout(timer);
      done(false);
    }
  });
}

async function checkPaintballServer(code: string): Promise<boolean> {
  try {
    const res = await fetch(`/api/paintball/room/${encodeURIComponent(code)}`);
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(
      data?.exists === true ||
        (data?.room && data.room.isUninitialized === false && !data.room.hostClosed)
    );
  } catch {
    return false;
  }
}

async function checkPaintballFirestore(code: string): Promise<boolean> {
  if (isFirestoreQuotaExhausted()) return false;
  try {
    const pbSnap = await getDoc(doc(db, "ttt_rooms", `pb_room_${code}`));
    if (!pbSnap.exists()) return false;
    const pbData = pbSnap.data();
    return Boolean(pbData && pbData.isUninitialized !== true && pbData.hostClosed !== true);
  } catch {
    return false;
  }
}

async function checkTicTacToeServer(code: string): Promise<boolean> {
  try {
    const tttRes = await fetch(`/api/tictactoe/room/${encodeURIComponent(code)}`);
    if (!tttRes.ok) return false;
    const tttData = await tttRes.json();
    return Boolean(tttData?.exists === true);
  } catch {
    return false;
  }
}

async function checkTicTacToeFirestore(code: string): Promise<boolean> {
  if (isFirestoreQuotaExhausted()) return false;
  try {
    const tttSnap = await getDoc(doc(db, "ttt_rooms", code));
    if (!tttSnap.exists()) return false;
    const tttDoc = tttSnap.data();
    return Boolean(
      tttDoc?.state?.roomId === code &&
        tttDoc?.state?.status &&
        tttDoc.state.status !== "SETUP" &&
        !tttDoc.closed
    );
  } catch {
    return false;
  }
}

async function checkSumoServer(code: string): Promise<boolean> {
  try {
    const res = await fetch(`/api/sumo/room/${encodeURIComponent(code)}`);
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(
      data?.exists === true ||
        (data?.room && data.room.isUninitialized === false && !data.room.hostClosed)
    );
  } catch {
    return false;
  }
}

async function checkSumoFirestore(code: string): Promise<boolean> {
  if (isFirestoreQuotaExhausted()) return false;
  try {
    const sumoSnap = await getDoc(doc(db, "ttt_rooms", `sumo_room_${code}`));
    if (!sumoSnap.exists()) return false;
    const sumoData = sumoSnap.data();
    if (!sumoData || sumoData.isUninitialized === true || sumoData.hostClosed === true) {
      return false;
    }
    if (typeof sumoData.updatedAt === "number" && Date.now() - sumoData.updatedAt > 60 * 60 * 1000) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function checkHamScanServer(code: string): Promise<boolean> {
  try {
    const res = await fetch(`/api/hamscan/room/${encodeURIComponent(code)}`);
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(data?.exists === true || data?.room?.roomCode === code);
  } catch {
    return false;
  }
}

async function checkHamScanFirestore(code: string): Promise<boolean> {
  if (isFirestoreQuotaExhausted()) return false;
  try {
    const hsSnap = await getDoc(doc(db, "ttt_rooms", `hamscan_${code}`));
    if (!hsSnap.exists()) return false;
    const hsData = hsSnap.data();
    return Boolean(hsData && hsData.roomCode === code && !hsData.closed);
  } catch {
    return false;
  }
}

async function checkTreasureGoServer(code: string): Promise<boolean> {
  try {
    const res = await fetch(`/api/treasure-go/room/${encodeURIComponent(code)}`, {
      cache: "no-store",
    });
    if (!res.ok) return false;
    const data = await res.json();
    const roomObj = data?.state || data?.room;
    return Boolean(
      data?.exists === true &&
        (!roomObj || (!roomObj.closed && !roomObj.hostClosed))
    );
  } catch {
    return false;
  }
}

async function checkTreasureGoFirestore(code: string): Promise<boolean> {
  if (isFirestoreQuotaExhausted()) return false;
  try {
    const tgSnap = await getDoc(doc(db, "ttt_rooms", `treasure_go_${code}`));
    if (!tgSnap.exists()) return false;
    const tgData = tgSnap.data();
    if (!tgData || tgData.roomCode !== code || tgData.closed === true || tgData.hostClosed === true) {
      return false;
    }
    if (typeof tgData.updatedAt === "number" && Date.now() - tgData.updatedAt > 3 * 60 * 60 * 1000) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function checkMagicBallServer(code: string): Promise<{ exists: boolean; gameMode?: string }> {
  try {
    const res = await fetch(`/api/magic-ball/room/${encodeURIComponent(code)}`, {
      cache: "no-store",
    });
    if (!res.ok) return { exists: false };
    const data = await res.json();
    const roomObj = data?.state || data?.room;
    const exists = Boolean(data?.exists === true && (!roomObj || !roomObj.closed));
    return { exists, gameMode: roomObj?.gameMode };
  } catch {
    return { exists: false };
  }
}

async function checkMagicBallFirestore(code: string): Promise<{ exists: boolean; gameType?: string }> {
  if (isFirestoreQuotaExhausted()) return { exists: false };
  try {
    const mbSnap = await getDoc(doc(db, "ttt_rooms", `magic_ball_${code}`));
    if (!mbSnap.exists()) return { exists: false };
    const mbData = mbSnap.data();
    if (!mbData || mbData.roomCode !== code || mbData.active === false || mbData.closed === true) {
      return { exists: false };
    }
    if (typeof mbData.updatedAt === "number" && Date.now() - mbData.updatedAt > 3 * 60 * 60 * 1000) {
      return { exists: false };
    }
    return { exists: true, gameType: typeof mbData.gameType === "string" ? mbData.gameType : undefined };
  } catch {
    return { exists: false };
  }
}

/**
 * Validates whether a 6-character room code was actively created by a host
 * in a multiplayer game or live classroom scanner (Magic Ball, TreasureGo, Hamster Paintball, Sumo Royale, Tic-Tac-Toe, or HamScan).
 */
export async function verifyMultiplayerRoomCode(rawCode: string): Promise<RoomCodeValidationResult> {
  const cleaned = String(rawCode || "")
    .replace(/[^0-9A-Za-z]/g, "")
    .toUpperCase()
    .trim()
    .slice(0, 6);

  if (!cleaned || cleaned.length < 6) {
    return {
      valid: false,
      roomCode: cleaned,
      error: "Please enter the complete 6-character code from your host.",
    };
  }

  // Run fast server API + same-browser checks first in parallel
  const [
    mbServer,
    mbBroadcast,
    tgServer,
    tgBroadcast,
    pbServer,
    pbBroadcast,
    sumoServer,
    sumoBroadcast,
    tttServer,
    tttBroadcast,
    hsServer,
    hsBroadcast,
  ] = await Promise.all([
    checkMagicBallServer(cleaned),
    pingSameBrowserHost(`magic_ball_net_${cleaned}`, cleaned),
    checkTreasureGoServer(cleaned),
    pingSameBrowserHost(`treasure_go_net_${cleaned}`, cleaned),
    checkPaintballServer(cleaned),
    pingSameBrowserHost(`hamster_paintball_net_${cleaned}`, cleaned),
    checkSumoServer(cleaned),
    pingSameBrowserHost(`sumo_royale_net_${cleaned}`, cleaned),
    checkTicTacToeServer(cleaned),
    pingSameBrowserHost(`ttt_room_net_${cleaned}`, cleaned),
    checkHamScanServer(cleaned),
    pingSameBrowserHost(`hamscan_net_${cleaned}`, cleaned),
  ]);

  if (mbServer.exists || mbBroadcast) {
    return {
      valid: true,
      gameView: mbServer.gameMode === "listening" ? "listen-up" : "magic-ball",
      roomCode: cleaned,
    };
  }

  if (tgServer || tgBroadcast) {
    return {
      valid: true,
      gameView: "treasure-go",
      roomCode: cleaned,
    };
  }

  if (hsServer || hsBroadcast) {
    return {
      valid: true,
      gameView: "hamscan",
      roomCode: cleaned,
    };
  }

  if (pbServer || pbBroadcast) {
    return {
      valid: true,
      gameView: "hamster-paintball",
      roomCode: cleaned,
    };
  }

  if (sumoServer || sumoBroadcast) {
    return {
      valid: true,
      gameView: "sumo",
      roomCode: cleaned,
    };
  }

  if (tttServer || tttBroadcast) {
    return {
      valid: true,
      gameView: "tic-tac-toe",
      roomCode: cleaned,
    };
  }

  // Fallback to Firestore checks in parallel
  const [mbFirestore, tgFirestore, hsFirestore, pbFirestore, sumoFirestore, tttFirestore] =
    await Promise.all([
      checkMagicBallFirestore(cleaned),
      checkTreasureGoFirestore(cleaned),
      checkHamScanFirestore(cleaned),
      checkPaintballFirestore(cleaned),
      checkSumoFirestore(cleaned),
      checkTicTacToeFirestore(cleaned),
    ]);

  if (mbFirestore.exists) {
    return {
      valid: true,
      gameView: mbFirestore.gameType === "listen-up" ? "listen-up" : "magic-ball",
      roomCode: cleaned,
    };
  }

  if (tgFirestore) {
    return {
      valid: true,
      gameView: "treasure-go",
      roomCode: cleaned,
    };
  }

  if (hsFirestore) {
    return {
      valid: true,
      gameView: "hamscan",
      roomCode: cleaned,
    };
  }

  if (pbFirestore) {
    return {
      valid: true,
      gameView: "hamster-paintball",
      roomCode: cleaned,
    };
  }

  if (sumoFirestore) {
    return {
      valid: true,
      gameView: "sumo",
      roomCode: cleaned,
    };
  }

  if (tttFirestore) {
    return {
      valid: true,
      gameView: "tic-tac-toe",
      roomCode: cleaned,
    };
  }

  return {
    valid: false,
    roomCode: cleaned,
    error: `Incorrect room code "${cleaned}". No host is currently hosting a game with this code.`,
  };
}

