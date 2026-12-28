// Unified Classroom Ultra-Low-Ping Transport
// Tier 1: Direct Classroom Wi-Fi P2P via WebRTC DataChannels (Host-centered Star Topology, ~2-10ms)
// Tier 2: Persistent TCP_NODELAY WebSockets (~20-45ms) + Signaling Relay
// Tier 3: Transparent failover to existing HTTP / Firestore endpoints if proxies block WebSockets

export interface LanSignalEnvelope {
  type: 'rtc_offer' | 'rtc_answer' | 'rtc_ice';
  roomCode: string;
  fromPeerId: string;
  targetPeerId: string;
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}

interface LanPeerEntry {
  peerId: string;
  pc: RTCPeerConnection;
  reliableDc: RTCDataChannel | null;
  fastDc: RTCDataChannel | null;
  pendingIce: RTCIceCandidateInit[];
  remoteDescSet: boolean;
  watchdogTimer: number | null;
}

export interface ClassroomLanMeshOptions {
  roomCode: string;
  peerId: string;
  isHost: boolean;
  sendSignal: (signal: LanSignalEnvelope) => void;
  onMessage: (payload: any, fromPeerId: string, channel: 'fast' | 'reliable') => void;
  onLanStateChange?: (connectedCount: number) => void;
}

const RTC_CONFIG: RTCConfiguration = {
  // Local classroom Wi-Fi & phone 4G/5G hotspot host candidates gather first in <15ms (direct 1-hop LAN/tether);
  // dual STUN servers act as fast backup across routed school VLANs and cellular NATs.
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
  iceCandidatePoolSize: 4,
};

const FAST_CHANNEL_BUFFER_LIMIT = 24 * 1024;
const RELIABLE_CHANNEL_BUFFER_LIMIT = 96 * 1024;
const LAN_HANDSHAKE_TIMEOUT_MS = 6500;

function supportsWebRTC(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof RTCPeerConnection !== 'undefined' &&
    typeof RTCDataChannel !== 'undefined'
  );
}

/**
 * Host-centered Star WebRTC DataChannel Mesh.
 * - Host keeps 1 lightweight RTCPeerConnection per LAN student.
 * - Each student keeps only 1 RTCPeerConnection (to Host) to stay cool & battery-friendly on phones.
 * - Uses two channels per link:
 *     - 'fast'     (ordered: false, maxRetransmits: 0) -> UDP-like zero-head-of-line-blocking movement
 *     - 'reliable' (ordered: true)                     -> instant guaranteed hits, answers, moves & state
 */
export class ClassroomLanMesh {
  private roomCode: string;
  private peerId: string;
  private isHost: boolean;
  private sendSignal: (signal: LanSignalEnvelope) => void;
  private onMessage: (payload: any, fromPeerId: string, channel: 'fast' | 'reliable') => void;
  private onLanStateChange?: (connectedCount: number) => void;
  private peers = new Map<string, LanPeerEntry>();
  private failedPeers = new Set<string>();
  private hostPeerId: string | null = null;
  private destroyed = false;

  constructor(opts: ClassroomLanMeshOptions) {
    this.roomCode = opts.roomCode;
    this.peerId = opts.peerId;
    this.isHost = opts.isHost;
    this.sendSignal = opts.sendSignal;
    this.onMessage = opts.onMessage;
    this.onLanStateChange = opts.onLanStateChange;
  }

  private notifyState() {
    if (this.destroyed || !this.onLanStateChange) return;
    try {
      this.onLanStateChange(this.getOpenPeerCount());
    } catch {}
  }

  private createPeerEntry(remotePeerId: string): LanPeerEntry | null {
    if (this.destroyed || !supportsWebRTC() || !remotePeerId || remotePeerId === this.peerId) {
      return null;
    }
    this.removePeer(remotePeerId, false);

    let pc: RTCPeerConnection;
    try {
      pc = new RTCPeerConnection(RTC_CONFIG);
    } catch {
      return null;
    }

    const entry: LanPeerEntry = {
      peerId: remotePeerId,
      pc,
      reliableDc: null,
      fastDc: null,
      pendingIce: [],
      remoteDescSet: false,
      watchdogTimer: null,
    };

    this.peers.set(remotePeerId, entry);

    pc.onicecandidate = (ev) => {
      if (this.destroyed || !ev.candidate) return;
      try {
        this.sendSignal({
          type: 'rtc_ice',
          roomCode: this.roomCode,
          fromPeerId: this.peerId,
          targetPeerId: remotePeerId,
          candidate: ev.candidate.toJSON ? ev.candidate.toJSON() : (ev.candidate as any),
        });
      } catch {}
    };

    pc.onconnectionstatechange = () => {
      const state = pc.connectionState;
      if (state === 'connected') {
        if (entry.watchdogTimer !== null) {
          window.clearTimeout(entry.watchdogTimer);
          entry.watchdogTimer = null;
        }
        this.notifyState();
      } else if (state === 'failed' || state === 'closed') {
        this.failedPeers.add(remotePeerId);
        this.removePeer(remotePeerId, true);
      } else if (state === 'disconnected') {
        this.notifyState();
      }
    };

    pc.oniceconnectionstatechange = () => {
      const s = pc.iceConnectionState;
      if (s === 'failed' || s === 'closed') {
        this.failedPeers.add(remotePeerId);
        this.removePeer(remotePeerId, true);
      }
    };

    // Silently abandon LAN P2P if school Wi-Fi has AP Client Isolation (stays seamlessly on WebSocket)
    entry.watchdogTimer = window.setTimeout(() => {
      if (this.destroyed) return;
      const cur = this.peers.get(remotePeerId);
      if (!cur || cur !== entry) return;
      const isOpen =
        cur.reliableDc?.readyState === 'open' || cur.fastDc?.readyState === 'open';
      if (!isOpen) {
        this.failedPeers.add(remotePeerId);
        this.removePeer(remotePeerId, true);
      }
    }, LAN_HANDSHAKE_TIMEOUT_MS);

    return entry;
  }

  private bindDataChannel(
    entry: LanPeerEntry,
    dc: RTCDataChannel,
    kind: 'fast' | 'reliable'
  ) {
    if (kind === 'fast') entry.fastDc = dc;
    else entry.reliableDc = dc;

    dc.onopen = () => {
      if (this.destroyed) return;
      if (entry.watchdogTimer !== null) {
        window.clearTimeout(entry.watchdogTimer);
        entry.watchdogTimer = null;
      }
      if (!this.isHost) {
        this.hostPeerId = entry.peerId;
      }
      this.notifyState();
    };

    dc.onclose = () => {
      this.notifyState();
    };

    dc.onerror = () => {
      this.notifyState();
    };

    dc.onmessage = (ev) => {
      if (this.destroyed) return;
      if (typeof ev.data !== 'string') return;
      let parsed: any = null;
      try {
        parsed = JSON.parse(ev.data);
      } catch {
        return;
      }
      if (!parsed || typeof parsed !== 'object') return;
      try {
        this.onMessage(parsed, entry.peerId, kind);
      } catch {}
    };
  }

  private async flushPendingIce(entry: LanPeerEntry) {
    if (!entry.remoteDescSet || entry.pendingIce.length === 0) return;
    const queue = entry.pendingIce.splice(0, entry.pendingIce.length);
    for (let i = 0; i < queue.length; i++) {
      try {
        await entry.pc.addIceCandidate(new RTCIceCandidate(queue[i]));
      } catch {}
    }
  }

  /**
   * Called on HOST when a student connects to the room WebSocket.
   * Host initiates the WebRTC offer so each student only responds to one trusted hub.
   */
  public async connectToStudent(studentPeerId: string): Promise<void> {
    if (
      this.destroyed ||
      !this.isHost ||
      !supportsWebRTC() ||
      !studentPeerId ||
      studentPeerId === this.peerId ||
      this.failedPeers.has(studentPeerId)
    ) {
      return;
    }
    const existing = this.peers.get(studentPeerId);
    if (
      existing &&
      (existing.pc.connectionState === 'connected' ||
        existing.pc.connectionState === 'connecting')
    ) {
      return;
    }

    const entry = this.createPeerEntry(studentPeerId);
    if (!entry) return;

    try {
      const reliableDc = entry.pc.createDataChannel('reliable', { ordered: true });
      const fastDc = entry.pc.createDataChannel('fast', {
        ordered: false,
        maxRetransmits: 0,
      });
      this.bindDataChannel(entry, reliableDc, 'reliable');
      this.bindDataChannel(entry, fastDc, 'fast');

      const offer = await entry.pc.createOffer();
      if (this.destroyed || this.peers.get(studentPeerId) !== entry) return;
      await entry.pc.setLocalDescription(offer);
      this.sendSignal({
        type: 'rtc_offer',
        roomCode: this.roomCode,
        fromPeerId: this.peerId,
        targetPeerId: studentPeerId,
        sdp: entry.pc.localDescription
          ? { type: entry.pc.localDescription.type, sdp: entry.pc.localDescription.sdp }
          : offer,
      });
    } catch {
      this.removePeer(studentPeerId, true);
    }
  }

  public async handleSignal(msg: any): Promise<void> {
    if (this.destroyed || !supportsWebRTC() || !msg || typeof msg !== 'object') return;
    const fromPeerId = String(msg.fromPeerId || '').trim();
    if (!fromPeerId || fromPeerId === this.peerId) return;

    if (msg.type === 'rtc_offer' && !this.isHost && msg.sdp) {
      this.hostPeerId = fromPeerId;
      this.failedPeers.delete(fromPeerId);
      const entry = this.createPeerEntry(fromPeerId);
      if (!entry) return;

      entry.pc.ondatachannel = (ev) => {
        const dc = ev.channel;
        const kind = dc.label === 'fast' ? 'fast' : 'reliable';
        this.bindDataChannel(entry, dc, kind);
      };

      try {
        await entry.pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
        entry.remoteDescSet = true;
        await this.flushPendingIce(entry);
        const answer = await entry.pc.createAnswer();
        if (this.destroyed || this.peers.get(fromPeerId) !== entry) return;
        await entry.pc.setLocalDescription(answer);
        this.sendSignal({
          type: 'rtc_answer',
          roomCode: this.roomCode,
          fromPeerId: this.peerId,
          targetPeerId: fromPeerId,
          sdp: entry.pc.localDescription
            ? { type: entry.pc.localDescription.type, sdp: entry.pc.localDescription.sdp }
            : answer,
        });
      } catch {
        this.removePeer(fromPeerId, true);
      }
      return;
    }

    if (msg.type === 'rtc_answer' && this.isHost && msg.sdp) {
      const entry = this.peers.get(fromPeerId);
      if (!entry) return;
      try {
        if (entry.pc.signalingState === 'have-local-offer') {
          await entry.pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
          entry.remoteDescSet = true;
          await this.flushPendingIce(entry);
        }
      } catch {
        this.removePeer(fromPeerId, true);
      }
      return;
    }

    if (msg.type === 'rtc_ice' && msg.candidate) {
      const entry = this.peers.get(fromPeerId);
      if (!entry) return;
      if (entry.remoteDescSet) {
        try {
          await entry.pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
        } catch {}
      } else if (entry.pendingIce.length < 32) {
        entry.pendingIce.push(msg.candidate);
      }
    }
  }

  public removePeer(remotePeerId: string, notify = true): void {
    const entry = this.peers.get(remotePeerId);
    if (!entry) return;
    this.peers.delete(remotePeerId);
    if (entry.watchdogTimer !== null) {
      window.clearTimeout(entry.watchdogTimer);
      entry.watchdogTimer = null;
    }
    try {
      entry.fastDc?.close();
    } catch {}
    try {
      entry.reliableDc?.close();
    } catch {}
    try {
      entry.pc.close();
    } catch {}
    if (this.hostPeerId === remotePeerId) {
      this.hostPeerId = null;
    }
    if (notify) this.notifyState();
  }

  public isPeerOpen(remotePeerId: string, preferFast = false): boolean {
    const entry = this.peers.get(remotePeerId);
    if (!entry) return false;
    const dc = preferFast ? entry.fastDc || entry.reliableDc : entry.reliableDc || entry.fastDc;
    return Boolean(dc && dc.readyState === 'open');
  }

  public getOpenPeerIds(preferFast = false): string[] {
    const ids: string[] = [];
    this.peers.forEach((entry, pid) => {
      const dc = preferFast ? entry.fastDc || entry.reliableDc : entry.reliableDc || entry.fastDc;
      if (dc && dc.readyState === 'open') {
        ids.push(pid);
      }
    });
    return ids;
  }

  public getOpenPeerCount(): number {
    let count = 0;
    this.peers.forEach((entry) => {
      if (
        entry.reliableDc?.readyState === 'open' ||
        entry.fastDc?.readyState === 'open'
      ) {
        count++;
      }
    });
    return count;
  }

  public isStudentLanConnected(): boolean {
    if (this.isHost) return this.getOpenPeerCount() > 0;
    if (this.hostPeerId && this.isPeerOpen(this.hostPeerId, false)) return true;
    return this.getOpenPeerCount() > 0;
  }

  /**
   * Student -> Host direct LAN send. Returns true if delivered to the LAN DataChannel.
   */
  public sendToHost(payload: Record<string, any>, fast = false): boolean {
    if (this.destroyed || this.isHost) return false;
    let targetEntry: LanPeerEntry | undefined = this.hostPeerId
      ? this.peers.get(this.hostPeerId)
      : undefined;
    if (!targetEntry) {
      for (const entry of this.peers.values()) {
        if (entry.reliableDc?.readyState === 'open' || entry.fastDc?.readyState === 'open') {
          targetEntry = entry;
          this.hostPeerId = entry.peerId;
          break;
        }
      }
    }
    if (!targetEntry) return false;
    const dc = fast
      ? targetEntry.fastDc?.readyState === 'open'
        ? targetEntry.fastDc
        : targetEntry.reliableDc
      : targetEntry.reliableDc?.readyState === 'open'
      ? targetEntry.reliableDc
      : targetEntry.fastDc;
    if (!dc || dc.readyState !== 'open') return false;
    const limit = fast ? FAST_CHANNEL_BUFFER_LIMIT : RELIABLE_CHANNEL_BUFFER_LIMIT;
    if (dc.bufferedAmount > limit) return false;
    try {
      dc.send(JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Host -> All LAN students broadcast. Returns the array of peerIds that received the packet over LAN
   * so the server WebSocket can skip echoing duplicates to them.
   */
  public broadcastToPeers(
    payload: Record<string, any>,
    fast = false,
    excludePeerId?: string
  ): string[] {
    if (this.destroyed || this.peers.size === 0) return [];
    let serialized = '';
    try {
      serialized = JSON.stringify(payload);
    } catch {
      return [];
    }
    const sentPeerIds: string[] = [];
    const limit = fast ? FAST_CHANNEL_BUFFER_LIMIT : RELIABLE_CHANNEL_BUFFER_LIMIT;
    this.peers.forEach((entry, pid) => {
      if (excludePeerId && pid === excludePeerId) return;
      const dc = fast
        ? entry.fastDc?.readyState === 'open'
          ? entry.fastDc
          : entry.reliableDc
        : entry.reliableDc?.readyState === 'open'
        ? entry.reliableDc
        : entry.fastDc;
      if (!dc || dc.readyState !== 'open' || dc.bufferedAmount > limit) return;
      try {
        dc.send(serialized);
        sentPeerIds.push(pid);
      } catch {}
    });
    return sentPeerIds;
  }

  public resetFailedPeers(): void {
    this.failedPeers.clear();
  }

  public destroy(): void {
    this.destroyed = true;
    const allIds = Array.from(this.peers.keys());
    allIds.forEach((id) => this.removePeer(id, false));
    this.peers.clear();
    this.failedPeers.clear();
    this.hostPeerId = null;
  }
}

export interface ClassroomRealtimeClientOptions {
  wsPath: '/ws/sumo' | '/ws/tictactoe' | '/ws/hamscan';
  roomCode: string;
  peerId: string;
  isHost: boolean;
  apiOrigin?: string;
  onMessage: (msg: any, transport: 'lan' | 'ws') => void;
  onConnectionChange?: (state: { wsOpen: boolean; lanPeers: number }) => void;
  onClockOffsetMs?: (offsetMs: number) => void;
}

/**
 * Unified WebSocket + Classroom LAN / 4G-5G Hotspot P2P client for Hamster Combat, Tic-Tac-Toe & HamScan.
 * Automatically promotes same-Wi-Fi and phone-hotspot links to ~1-8ms direct WebRTC DataChannels while
 * maintaining an instant TCP_NODELAY WebSocket for signaling, late joiners, and 4G/5G fallback.
 */
export class ClassroomRealtimeClient {
  private opts: ClassroomRealtimeClientOptions;
  private ws: WebSocket | null = null;
  private lanMesh: ClassroomLanMesh | null = null;
  private destroyed = false;
  private reconnectTimer: number | null = null;
  private retryDelayMs = 400;
  private wsOpen = false;
  private pingTimer: number | null = null;
  private wakeHandler: (() => void) | null = null;
  private pendingStudentPayloads: Array<{
    payload: Record<string, any>;
    opts?: { fast?: boolean; mirrorToServer?: boolean };
  }> = [];

  constructor(opts: ClassroomRealtimeClientOptions) {
    this.opts = opts;
  }

  private notifyStatus() {
    if (this.destroyed || !this.opts.onConnectionChange) return;
    try {
      this.opts.onConnectionChange({
        wsOpen: this.wsOpen,
        lanPeers: this.lanMesh?.getOpenPeerCount() || 0,
      });
    } catch {}
  }

  private buildWsUrl(): string {
    const rawOrigin = (
      this.opts.apiOrigin?.trim() ||
      (typeof window !== 'undefined' ? window.location.origin : '')
    ).replace(/\/+$/, '');
    if (!rawOrigin || !/^https?:\/\//i.test(rawOrigin)) return '';
    const wsOrigin = rawOrigin.replace(/^http/i, 'ws');
    return `${wsOrigin}${this.opts.wsPath}?room=${encodeURIComponent(
      this.opts.roomCode
    )}&peerId=${encodeURIComponent(this.opts.peerId)}&isHost=${this.opts.isHost ? '1' : '0'}`;
  }

  public connect(): void {
    if (this.destroyed || typeof window === 'undefined' || typeof WebSocket === 'undefined') {
      return;
    }

    if (!this.lanMesh) {
      this.lanMesh = new ClassroomLanMesh({
        roomCode: this.opts.roomCode,
        peerId: this.opts.peerId,
        isHost: this.opts.isHost,
        sendSignal: (sig) => {
          this.sendWsRaw(sig);
        },
        onMessage: (payload) => {
          if (this.destroyed) return;
          this.opts.onMessage(payload, 'lan');
        },
        onLanStateChange: () => {
          this.flushPendingStudentPayloads();
          this.notifyStatus();
        },
      });
    }

    if (!this.wakeHandler) {
      this.wakeHandler = () => {
        if (this.destroyed) return;
        if (document.visibilityState === 'visible') {
          this.lanMesh?.resetFailedPeers();
          if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
            this.retryDelayMs = 400;
            this.openSocket();
          } else {
            this.sendWsRaw({ type: 'ping', clientTs: Date.now() });
            this.flushPendingStudentPayloads();
          }
        }
      };
      document.addEventListener('visibilitychange', this.wakeHandler);
      window.addEventListener('online', this.wakeHandler);
      window.addEventListener('pageshow', this.wakeHandler);
    }

    this.openSocket();
  }

  private flushPendingStudentPayloads(): void {
    if (this.destroyed || this.pendingStudentPayloads.length === 0) return;
    if (!this.isHealthy()) return;
    const queued = this.pendingStudentPayloads.splice(0, this.pendingStudentPayloads.length);
    for (let i = 0; i < queued.length; i++) {
      const item = queued[i];
      const sent = this.sendFromStudent(item.payload, item.opts);
      if (!sent) {
        this.pendingStudentPayloads.push(item);
      }
    }
  }

  private openSocket(): void {
    if (this.destroyed) return;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const wsUrl = this.buildWsUrl();
    if (!wsUrl) return;

    try {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      ws.onopen = () => {
        if (this.destroyed) {
          try {
            ws.close();
          } catch {}
          return;
        }
        this.wsOpen = true;
        this.retryDelayMs = 400;
        this.lanMesh?.resetFailedPeers();
        this.sendWsRaw({
          type: 'join',
          roomCode: this.opts.roomCode,
          peerId: this.opts.peerId,
          isHost: this.opts.isHost,
        });
        this.sendWsRaw({ type: 'ping', clientTs: Date.now() });
        this.flushPendingStudentPayloads();
        if (this.pingTimer !== null) window.clearInterval(this.pingTimer);
        this.pingTimer = window.setInterval(() => {
          if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.sendWsRaw({ type: 'ping', clientTs: Date.now() });
          }
        }, 12000);
        this.notifyStatus();
      };

      ws.onmessage = (ev) => {
        if (this.destroyed) return;
        let msg: any = null;
        try {
          msg = JSON.parse(String(ev.data || ''));
        } catch {
          return;
        }
        if (!msg || typeof msg !== 'object') return;

        if (msg.type === 'pong') {
          if (typeof msg.serverNow === 'number' && typeof msg.clientTs === 'number' && msg.clientTs > 0) {
            const rtt = Math.max(0, Date.now() - msg.clientTs);
            const estimatedServerNow = msg.serverNow + Math.round(rtt / 2);
            this.opts.onClockOffsetMs?.(estimatedServerNow - Date.now());
          }
          return;
        }

        // Route classroom LAN WebRTC signaling transparently
        if (msg.type === 'rtc_offer' || msg.type === 'rtc_answer' || msg.type === 'rtc_ice') {
          this.lanMesh?.handleSignal(msg).catch(() => {});
          return;
        }

        if (msg.type === 'peer_list' && Array.isArray(msg.peerIds)) {
          if (this.opts.isHost) {
            msg.peerIds.forEach((pid: string) => {
              if (pid && pid !== this.opts.peerId) {
                this.lanMesh?.connectToStudent(pid).catch(() => {});
              }
            });
          }
          return;
        }

        if (msg.type === 'peer_joined' && msg.peerId) {
          if (this.opts.isHost && !msg.isHost && msg.peerId !== this.opts.peerId) {
            this.lanMesh?.resetFailedPeers();
            this.lanMesh?.connectToStudent(String(msg.peerId)).catch(() => {});
          }
          // Also notify host listener so HamScan can immediately transition lobby & push fresh state
          this.opts.onMessage(msg, 'ws');
          return;
        }

        if (msg.type === 'peer_left' && msg.peerId) {
          this.lanMesh?.removePeer(String(msg.peerId), true);
          return;
        }

        this.opts.onMessage(msg, 'ws');
      };

      ws.onclose = () => {
        if (this.ws === ws) {
          this.ws = null;
        }
        this.wsOpen = false;
        if (this.pingTimer !== null) {
          window.clearInterval(this.pingTimer);
          this.pingTimer = null;
        }
        this.notifyStatus();
        if (!this.destroyed) {
          this.reconnectTimer = window.setTimeout(() => {
            this.retryDelayMs = Math.min(4000, Math.round(this.retryDelayMs * 1.4));
            this.openSocket();
          }, this.retryDelayMs);
        }
      };

      ws.onerror = () => {
        this.wsOpen = false;
      };
    } catch {
      this.wsOpen = false;
    }
  }

  public isWsOpen(): boolean {
    return this.wsOpen && Boolean(this.ws && this.ws.readyState === WebSocket.OPEN);
  }

  public isLanConnected(): boolean {
    return Boolean(this.lanMesh?.isStudentLanConnected());
  }

  public isHealthy(): boolean {
    return this.isWsOpen() || this.isLanConnected();
  }

  public sendWsRaw(payload: Record<string, any>): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    try {
      this.ws.send(JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Student -> Host instant send.
   * Uses direct classroom LAN DataChannel first (~2-10ms); falls back immediately to WebSocket (~20-45ms).
   * If `alsoMirrorWs` is true, also notifies server with `skipHostRelay: true` when LAN delivered it so server memory stays warm.
   */
  public sendFromStudent(
    payload: Record<string, any>,
    opts?: { fast?: boolean; mirrorToServer?: boolean; queueIfOffline?: boolean }
  ): boolean {
    const fast = Boolean(opts?.fast);
    const sentLan = Boolean(this.lanMesh?.sendToHost(payload, fast));
    if (sentLan) {
      if (opts?.mirrorToServer) {
        this.sendWsRaw({ ...payload, skipHostRelay: true });
      }
      return true;
    }
    const sentWs = this.sendWsRaw(payload);
    if (!sentWs && opts?.queueIfOffline && this.pendingStudentPayloads.length < 64) {
      this.pendingStudentPayloads.push({ payload, opts });
    }
    return sentWs;
  }

  /**
   * Host -> All students instant broadcast.
   * Sends directly over classroom LAN to all connected LAN students (~2-10ms) AND sends over WebSocket
   * with `skipPeerIds` so the server updates room state and forwards ONLY to non-LAN students (zero duplicates!).
   */
  public broadcastFromHost(payload: Record<string, any>, fast = false): boolean {
    const lanSentIds = this.lanMesh ? this.lanMesh.broadcastToPeers(payload, fast) : [];
    const wsPayload =
      lanSentIds.length > 0 ? { ...payload, skipPeerIds: lanSentIds } : payload;
    const sentWs = this.sendWsRaw(wsPayload);
    return lanSentIds.length > 0 || sentWs;
  }

  public destroy(): void {
    this.destroyed = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.wakeHandler) {
      document.removeEventListener('visibilitychange', this.wakeHandler);
      window.removeEventListener('online', this.wakeHandler);
      window.removeEventListener('pageshow', this.wakeHandler);
      this.wakeHandler = null;
    }
    try {
      this.ws?.close();
    } catch {}
    this.ws = null;
    this.wsOpen = false;
    this.lanMesh?.destroy();
    this.lanMesh = null;
  }
}
