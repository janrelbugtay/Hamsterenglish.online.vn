import { SharedGiftThrowEvent, TreasureRoomPublicState } from './treasureGoTypes';

/**
 * Same-WiFi Direct WebRTC LAN Boost (Host Hub <-> Student Spokes)
 *
 * When teacher & student devices share the same classroom WiFi network,
 * WebRTC ICE automatically establishes a direct LAN (192.168.x.x / 10.x.x.x)
 * RTCDataChannel after a single lightweight SDP offer/answer handshake.
 * Subsequent room_state updates, gift spawns, and wrap throws travel directly
 * device-to-device in ~5-15ms with zero cloud round-trip delay!
 *
 * Completely non-blocking: if WebRTC is unavailable or client-isolated on a
 * strict network, TreasureGo seamlessly continues over WebSocket / Firestore.
 */

export type LanActionKind =
  | 'join'
  | 'submit'
  | 'gift-spawn'
  | 'gift-throw'
  | 'gift-question';

interface LanRpcRequest {
  kind: 'rpc_req';
  reqId: string;
  action: LanActionKind;
  playerId: string;
  payload: Record<string, unknown>;
}

interface LanRpcResponse {
  kind: 'rpc_res';
  reqId: string;
  result: unknown;
}

interface LanStateBroadcast {
  kind: 'room_state';
  serverNow: number;
  state: TreasureRoomPublicState;
}

interface LanGiftThrowBroadcast {
  kind: 'gift_throw';
  serverNow: number;
  throwEvent: SharedGiftThrowEvent;
}

type LanWireMessage =
  | LanRpcRequest
  | LanRpcResponse
  | LanStateBroadcast
  | LanGiftThrowBroadcast;

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
  iceCandidatePoolSize: 2,
};

function canUseWebRtc(): boolean {
  return typeof window !== 'undefined' && typeof RTCPeerConnection !== 'undefined';
}

function normalizeCode(raw: string): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}

/**
 * Waits briefly for local ICE candidates (LAN host candidates appear in <120ms)
 * so the SDP contains direct WiFi routes in a single handshake packet.
 */
function waitForIceGathering(pc: RTCPeerConnection, maxWaitMs = 550): Promise<void> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      pc.removeEventListener('icegatheringstatechange', onState);
      pc.removeEventListener('icecandidate', onCand);
      window.clearTimeout(timer);
      resolve();
    };
    let sawHostCandidate = false;
    const onState = () => {
      if (pc.iceGatheringState === 'complete') finish();
    };
    const onCand = (ev: RTCPeerConnectionIceEvent) => {
      if (!ev.candidate) {
        finish();
        return;
      }
      if (ev.candidate.candidate && ev.candidate.candidate.includes(' typ host')) {
        sawHostCandidate = true;
      }
    };
    pc.addEventListener('icegatheringstatechange', onState);
    pc.addEventListener('icecandidate', onCand);
    const timer = window.setTimeout(finish, maxWaitMs);
    // Fast-path: if we already gathered a local host candidate after 180ms, don't stall on STUN
    window.setTimeout(() => {
      if (sawHostCandidate) finish();
    }, 220);
  });
}

// ============================================================================
// HOST HUB: Manages direct LAN DataChannels to all connected WiFi students
// ============================================================================
export class TreasureGoLanHostHub {
  private peers = new Map<string, { pc: RTCPeerConnection; dc: RTCDataChannel | null }>();
  private onRpcAction: (
    action: LanActionKind,
    playerId: string,
    payload: Record<string, unknown>
  ) => unknown;
  private getLatestState: () => TreasureRoomPublicState | null;
  private onPeerCountChange?: (count: number) => void;

  constructor(opts: {
    onRpcAction: (
      action: LanActionKind,
      playerId: string,
      payload: Record<string, unknown>
    ) => unknown;
    getLatestState: () => TreasureRoomPublicState | null;
    onPeerCountChange?: (count: number) => void;
  }) {
    this.onRpcAction = opts.onRpcAction;
    this.getLatestState = opts.getLatestState;
    this.onPeerCountChange = opts.onPeerCountChange;
  }

  public getOpenPeerCount(): number {
    let count = 0;
    this.peers.forEach((p) => {
      if (p.dc && p.dc.readyState === 'open') count += 1;
    });
    return count;
  }

  private notifyPeerCount() {
    this.onPeerCountChange?.(this.getOpenPeerCount());
  }

  public async acceptStudentOffer(
    peerId: string,
    offerSdp: string
  ): Promise<{ ok: boolean; answerSdp?: string }> {
    if (!canUseWebRtc() || !peerId || !offerSdp) {
      return { ok: false };
    }
    try {
      // Replace any stale connection for this student
      this.closePeer(peerId);

      const pc = new RTCPeerConnection(RTC_CONFIG);
      const entry: { pc: RTCPeerConnection; dc: RTCDataChannel | null } = { pc, dc: null };
      this.peers.set(peerId, entry);

      pc.ondatachannel = (ev) => {
        const dc = ev.channel;
        entry.dc = dc;
        dc.onopen = () => {
          this.notifyPeerCount();
          const snap = this.getLatestState();
          if (snap) {
            this.sendToChannel(dc, {
              kind: 'room_state',
              serverNow: Date.now(),
              state: snap,
            });
          }
        };
        dc.onclose = () => {
          this.notifyPeerCount();
        };
        dc.onmessage = (msgEv) => {
          try {
            const parsed = JSON.parse(String(msgEv.data || '')) as LanWireMessage;
            if (parsed.kind === 'rpc_req') {
              const result = this.onRpcAction(parsed.action, parsed.playerId, parsed.payload || {});
              this.sendToChannel(dc, {
                kind: 'rpc_res',
                reqId: parsed.reqId,
                result,
              });
            }
          } catch {}
        };
      };

      pc.onconnectionstatechange = () => {
        if (
          pc.connectionState === 'failed' ||
          pc.connectionState === 'closed' ||
          pc.connectionState === 'disconnected'
        ) {
          this.closePeer(peerId);
        }
      };

      await pc.setRemoteDescription({ type: 'offer', sdp: offerSdp });
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await waitForIceGathering(pc, 520);

      const finalSdp = pc.localDescription?.sdp;
      if (!finalSdp) {
        this.closePeer(peerId);
        return { ok: false };
      }
      return { ok: true, answerSdp: finalSdp };
    } catch {
      this.closePeer(peerId);
      return { ok: false };
    }
  }

  private sendToChannel(dc: RTCDataChannel | null, msg: LanWireMessage) {
    if (!dc || dc.readyState !== 'open') return;
    try {
      dc.send(JSON.stringify(msg));
    } catch {}
  }

  public broadcastRoomState(state: TreasureRoomPublicState): number {
    const msg: LanStateBroadcast = {
      kind: 'room_state',
      serverNow: Date.now(),
      state,
    };
    const serialized = JSON.stringify(msg);
    let sent = 0;
    this.peers.forEach((p) => {
      if (p.dc && p.dc.readyState === 'open') {
        try {
          p.dc.send(serialized);
          sent += 1;
        } catch {}
      }
    });
    return sent;
  }

  public broadcastGiftThrow(throwEvent: SharedGiftThrowEvent): number {
    const msg: LanGiftThrowBroadcast = {
      kind: 'gift_throw',
      serverNow: Date.now(),
      throwEvent,
    };
    const serialized = JSON.stringify(msg);
    let sent = 0;
    this.peers.forEach((p) => {
      if (p.dc && p.dc.readyState === 'open') {
        try {
          p.dc.send(serialized);
          sent += 1;
        } catch {}
      }
    });
    return sent;
  }

  private closePeer(peerId: string) {
    const existing = this.peers.get(peerId);
    if (!existing) return;
    try {
      existing.dc?.close();
    } catch {}
    try {
      existing.pc.close();
    } catch {}
    this.peers.delete(peerId);
    this.notifyPeerCount();
  }

  public dispose() {
    Array.from(this.peers.keys()).forEach((id) => this.closePeer(id));
  }
}

// ============================================================================
// STUDENT SPOKE: Connects directly over LAN WiFi to Host Hub
// ============================================================================
export class TreasureGoLanStudentClient {
  private roomCode: string;
  private playerId: string;
  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private disposed = false;
  private pendingRpcs = new Map<
    string,
    { resolve: (val: unknown) => void; timer: number }
  >();
  private onRoomState: (state: TreasureRoomPublicState) => void;
  private onGiftThrow: (ev: SharedGiftThrowEvent) => void;
  private onStatusChange?: (connected: boolean) => void;

  constructor(opts: {
    roomCode: string;
    playerId: string;
    onRoomState: (state: TreasureRoomPublicState) => void;
    onGiftThrow: (ev: SharedGiftThrowEvent) => void;
    onStatusChange?: (connected: boolean) => void;
  }) {
    this.roomCode = normalizeCode(opts.roomCode);
    this.playerId = opts.playerId;
    this.onRoomState = opts.onRoomState;
    this.onGiftThrow = opts.onGiftThrow;
    this.onStatusChange = opts.onStatusChange;
  }

  public isConnected(): boolean {
    return !this.disposed && Boolean(this.dc && this.dc.readyState === 'open');
  }

  public async connectViaSignal(
    sendOfferAndAwaitAnswer: (offerSdp: string) => Promise<{ ok?: boolean; answerSdp?: string } | null>
  ): Promise<boolean> {
    if (!canUseWebRtc() || this.disposed) return false;
    try {
      const pc = new RTCPeerConnection(RTC_CONFIG);
      this.pc = pc;
      const dc = pc.createDataChannel('treasure-lan', { ordered: true });
      this.dc = dc;

      const openPromise = new Promise<boolean>((resolve) => {
        let settled = false;
        const done = (ok: boolean) => {
          if (settled) return;
          settled = true;
          resolve(ok);
        };
        const timer = window.setTimeout(() => done(false), 3200);
        dc.onopen = () => {
          window.clearTimeout(timer);
          this.onStatusChange?.(true);
          done(true);
        };
        dc.onclose = () => {
          this.onStatusChange?.(false);
          done(false);
        };
        dc.onerror = () => {
          this.onStatusChange?.(false);
          done(false);
        };
      });

      dc.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(String(ev.data || '')) as LanWireMessage;
          if (parsed.kind === 'room_state' && parsed.state) {
            this.onRoomState(parsed.state);
          } else if (parsed.kind === 'gift_throw' && parsed.throwEvent) {
            this.onGiftThrow(parsed.throwEvent);
          } else if (parsed.kind === 'rpc_res') {
            const pending = this.pendingRpcs.get(parsed.reqId);
            if (pending) {
              window.clearTimeout(pending.timer);
              this.pendingRpcs.delete(parsed.reqId);
              pending.resolve(parsed.result);
            }
          }
        } catch {}
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await waitForIceGathering(pc, 520);

      const offerSdp = pc.localDescription?.sdp;
      if (!offerSdp || this.disposed) return false;

      const answer = await sendOfferAndAwaitAnswer(offerSdp);
      if (!answer?.ok || !answer.answerSdp || this.disposed) {
        this.dispose();
        return false;
      }

      await pc.setRemoteDescription({ type: 'answer', sdp: answer.answerSdp });
      return await openPromise;
    } catch {
      this.dispose();
      return false;
    }
  }

  public sendAction<T = unknown>(
    action: LanActionKind,
    payload: Record<string, unknown>,
    timeoutMs = 1500
  ): Promise<T | null> {
    if (!this.isConnected() || !this.dc) return Promise.resolve(null);
    const reqId = `lan-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    return new Promise<T | null>((resolve) => {
      const timer = window.setTimeout(() => {
        this.pendingRpcs.delete(reqId);
        resolve(null);
      }, timeoutMs);
      this.pendingRpcs.set(reqId, {
        resolve: (val) => resolve((val as T) ?? null),
        timer,
      });
      try {
        const msg: LanRpcRequest = {
          kind: 'rpc_req',
          reqId,
          action,
          playerId: this.playerId,
          payload,
        };
        this.dc!.send(JSON.stringify(msg));
      } catch {
        window.clearTimeout(timer);
        this.pendingRpcs.delete(reqId);
        resolve(null);
      }
    });
  }

  public dispose() {
    this.disposed = true;
    this.pendingRpcs.forEach((p) => {
      window.clearTimeout(p.timer);
      p.resolve(null);
    });
    this.pendingRpcs.clear();
    try {
      this.dc?.close();
    } catch {}
    try {
      this.pc?.close();
    } catch {}
    this.dc = null;
    this.pc = null;
    this.onStatusChange?.(false);
  }
}

// ============================================================================
// GLOBAL REGISTRY FOR ACTIVE STUDENT LAN / WS FAST-PATH SENDERS
// ============================================================================
const activeLanClients = new Map<string, TreasureGoLanStudentClient>();
const activeWsActionSenders = new Map<
  string,
  <T = unknown>(action: LanActionKind, payload: Record<string, unknown>, timeoutMs?: number) => Promise<T | null>
>();

export function registerActiveLanStudentClient(
  roomCode: string,
  client: TreasureGoLanStudentClient | null
): void {
  const clean = normalizeCode(roomCode);
  if (!clean) return;
  if (client) activeLanClients.set(clean, client);
  else activeLanClients.delete(clean);
}

export function getActiveLanStudentClient(roomCode: string): TreasureGoLanStudentClient | null {
  return activeLanClients.get(normalizeCode(roomCode)) || null;
}

export function registerActiveWsActionSender(
  roomCode: string,
  sender:
    | (<T = unknown>(
        action: LanActionKind,
        payload: Record<string, unknown>,
        timeoutMs?: number
      ) => Promise<T | null>)
    | null
): void {
  const clean = normalizeCode(roomCode);
  if (!clean) return;
  if (sender) activeWsActionSenders.set(clean, sender);
  else activeWsActionSenders.delete(clean);
}

export async function sendFastSameWifiAction<T = unknown>(
  roomCode: string,
  action: LanActionKind,
  payload: Record<string, unknown>,
  timeoutMs = 1400
): Promise<T | null> {
  const clean = normalizeCode(roomCode);
  // 1. Try direct WebRTC LAN DataChannel first (~5-15ms on same WiFi!)
  const lan = activeLanClients.get(clean);
  if (lan && lan.isConnected()) {
    const res = await lan.sendAction<T>(action, payload, timeoutMs);
    if (res !== null) return res;
  }
  // 2. Try open direct WebSocket channel (~10-25ms on same WiFi Express server!)
  const wsSender = activeWsActionSenders.get(clean);
  if (wsSender) {
    const res = await wsSender<T>(action, payload, timeoutMs);
    if (res !== null) return res;
  }
  return null;
}
