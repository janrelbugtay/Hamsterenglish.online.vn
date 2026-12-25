import { useCallback, useEffect, useRef, useState } from "react";

export type HammyVoiceMode = "idle" | "live-connecting" | "live-active" | "dictating";

export interface HammyLiveToolCallEvent {
  callId: string;
  toolName: string;
  department: string;
  requiresApproval: boolean;
  executionTarget: "server" | "client_read" | "client_commit";
  args: Record<string, any>;
  preview?: any;
}

interface UseHammyVoiceOptions {
  getIdToken: () => Promise<string | null>;
  getContextSnapshot: () => Promise<Record<string, any>>;
  voiceName?: string;
  languagePref?: "auto" | "en" | "vi" | "bilingual";
  onLiveUserTranscript?: (text: string) => void;
  onLiveModelTranscript?: (text: string) => void;
  onDictationResult?: (text: string) => void;
  onLiveToolCall?: (event: HammyLiveToolCallEvent, respond: (payload: any) => void) => void;
  onVoiceError?: (message: string) => void;
}

function downsampleTo16k(float32: Float32Array, inputRate: number): Int16Array {
  if (inputRate === 16000) {
    const out = new Int16Array(float32.length);
    for (let i = 0; i < float32.length; i++) {
      const s = Math.max(-1, Math.min(1, float32[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  }
  const ratio = inputRate / 16000;
  const newLength = Math.floor(float32.length / ratio);
  const out = new Int16Array(newLength);
  for (let i = 0; i < newLength; i++) {
    const idx = Math.floor(i * ratio);
    const s = Math.max(-1, Math.min(1, float32[idx] || 0));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

function arrayBufferToBase64(buf: ArrayBufferLike): string {
  const bytes = new Uint8Array(buf);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToInt16(b64: string): Int16Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Int16Array(bytes.buffer);
}

export function useHammyVoice(options: UseHammyVoiceOptions) {
  const [mode, setMode] = useState<HammyVoiceMode>("idle");
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [liveUserCaption, setLiveUserCaption] = useState("");
  const [liveHammyCaption, setLiveHammyCaption] = useState("");
  const [usingFallback, setUsingFallback] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const captureCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const playbackCtxRef = useRef<AudioContext | null>(null);
  const nextPlayTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const speechRecRef = useRef<any>(null);
  const userTranscriptBufRef = useRef<string>("");
  const modelTranscriptBufRef = useRef<string>("");
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const stopPlaybackQueue = useCallback(() => {
    activeSourcesRef.current.forEach((src) => {
      try {
        src.stop();
        src.disconnect();
      } catch {}
    });
    activeSourcesRef.current.clear();
    if (playbackCtxRef.current) {
      nextPlayTimeRef.current = playbackCtxRef.current.currentTime;
    }
    setIsSpeaking(false);
  }, []);

  const stopLiveVoice = useCallback(() => {
    stopPlaybackQueue();
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {}
      processorRef.current = null;
    }
    if (captureCtxRef.current) {
      captureCtxRef.current.close().catch(() => {});
      captureCtxRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {}
      wsRef.current = null;
    }
    setAudioLevel(0);
    setLiveUserCaption("");
    setLiveHammyCaption("");
    setMode((prev) => (prev === "dictating" ? prev : "idle"));
  }, [stopPlaybackQueue]);

  const stopDictation = useCallback(() => {
    if (speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {}
      speechRecRef.current = null;
    }
    setAudioLevel(0);
    setMode((prev) => (prev === "dictating" ? "idle" : prev));
  }, []);

  // Browser TTS fallback for chat replies
  const speakTextFallback = useCallback((text: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    try {
      window.speechSynthesis.cancel();
      const cleaned = text.replace(/[*_`#>-]/g, " ").replace(/\s+/g, " ").trim();
      if (!cleaned) return;
      const utter = new SpeechSynthesisUtterance(cleaned.slice(0, 600));
      const hasVietnamese = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(cleaned);
      utter.lang = hasVietnamese ? "vi-VN" : "en-US";
      utter.rate = 1.03;
      utter.onstart = () => setIsSpeaking(true);
      utter.onend = () => setIsSpeaking(false);
      utter.onerror = () => setIsSpeaking(false);
      window.speechSynthesis.speak(utter);
    } catch {}
  }, []);

  const stopSpeechTts = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
    stopPlaybackQueue();
  }, [stopPlaybackQueue]);

  // Browser Web Speech API dictation (also used as automatic fallback)
  const startDictation = useCallback(() => {
    stopLiveVoice();
    stopSpeechTts();

    const SpeechRec =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      optionsRef.current.onVoiceError?.(
        "Browser speech recognition is not supported here. Please type your request or use Live Voice."
      );
      return;
    }

    try {
      const rec = new SpeechRec();
      const langPref = optionsRef.current.languagePref;
      rec.lang = langPref === "vi" ? "vi-VN" : "en-US";
      rec.interimResults = true;
      rec.continuous = false;

      let finalTranscript = "";
      rec.onstart = () => {
        setMode("dictating");
        setAudioLevel(0.45);
      };
      rec.onresult = (event: any) => {
        let interim = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const t = event.results[i][0]?.transcript || "";
          if (event.results[i].isFinal) {
            finalTranscript += t;
          } else {
            interim += t;
          }
        }
        setLiveUserCaption((finalTranscript + " " + interim).trim());
        setAudioLevel(0.65);
      };
      rec.onerror = (evt: any) => {
        if (evt?.error !== "no-speech" && evt?.error !== "aborted") {
          optionsRef.current.onVoiceError?.("Microphone dictation stopped. Please check mic permission.");
        }
        setMode("idle");
        setAudioLevel(0);
      };
      rec.onend = () => {
        speechRecRef.current = null;
        setMode("idle");
        setAudioLevel(0);
        const text = finalTranscript.trim();
        setLiveUserCaption("");
        if (text) {
          optionsRef.current.onDictationResult?.(text);
        }
      };

      speechRecRef.current = rec;
      rec.start();
    } catch {
      setMode("idle");
      optionsRef.current.onVoiceError?.("Unable to start browser microphone dictation.");
    }
  }, [stopLiveVoice, stopSpeechTts]);

  // Primary: Gemini Live real-time 2-way voice over /ws/hammy-live
  const startLiveVoice = useCallback(async () => {
    stopDictation();
    stopSpeechTts();
    setUsingFallback(false);
    setMode("live-connecting");
    userTranscriptBufRef.current = "";
    modelTranscriptBufRef.current = "";

    try {
      const idToken = await optionsRef.current.getIdToken();
      if (!idToken) {
        setMode("idle");
        optionsRef.current.onVoiceError?.("Please sign in with a teacher account to use Live Voice.");
        return;
      }

      // Request microphone access first
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      micStreamRef.current = stream;

      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/hammy-live`);
      wsRef.current = ws;

      const playPcmChunk = (b64: string) => {
        if (!playbackCtxRef.current || playbackCtxRef.current.state === "closed") {
          const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
          playbackCtxRef.current = new AudioCtx({ sampleRate: 24000 });
          nextPlayTimeRef.current = playbackCtxRef.current.currentTime;
        }
        const ctx = playbackCtxRef.current;
        if (ctx.state === "suspended") {
          ctx.resume().catch(() => {});
        }
        const int16 = base64ToInt16(b64);
        const float32 = new Float32Array(int16.length);
        let energy = 0;
        for (let i = 0; i < int16.length; i++) {
          const v = int16[i] / 32768;
          float32[i] = v;
          energy += v * v;
        }
        const rms = Math.min(1, Math.sqrt(energy / Math.max(1, int16.length)) * 4.5);
        setAudioLevel(rms);

        const audioBuf = ctx.createBuffer(1, float32.length, 24000);
        audioBuf.copyToChannel(float32, 0);
        const src = ctx.createBufferSource();
        src.buffer = audioBuf;
        src.connect(ctx.destination);

        const now = ctx.currentTime;
        const startAt = Math.max(now + 0.01, nextPlayTimeRef.current);
        nextPlayTimeRef.current = startAt + audioBuf.duration;

        activeSourcesRef.current.add(src);
        setIsSpeaking(true);
        src.onended = () => {
          activeSourcesRef.current.delete(src);
          if (activeSourcesRef.current.size === 0) {
            setIsSpeaking(false);
            setAudioLevel(0.15);
          }
        };
        src.start(startAt);
      };

      ws.onopen = async () => {
        const contextSnapshot = await optionsRef.current.getContextSnapshot().catch(() => ({}));
        ws.send(
          JSON.stringify({
            type: "start",
            idToken,
            context: contextSnapshot,
            voiceName: optionsRef.current.voiceName || "Puck",
          })
        );
      };

      ws.onmessage = (evt) => {
        let msg: any;
        try {
          msg = JSON.parse(evt.data);
        } catch {
          return;
        }

        if (msg.type === "ready") {
          setMode("live-active");
          // Start 16kHz PCM mic capture stream
          const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
          const captureCtx = new AudioCtx();
          captureCtxRef.current = captureCtx;
          const source = captureCtx.createMediaStreamSource(stream);
          const processor = captureCtx.createScriptProcessor(4096, 1, 1);
          processorRef.current = processor;

          processor.onaudioprocess = (e) => {
            if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
            const input = e.inputBuffer.getChannelData(0);
            let sumSq = 0;
            for (let i = 0; i < input.length; i++) sumSq += input[i] * input[i];
            const rms = Math.min(1, Math.sqrt(sumSq / input.length) * 6);
            if (activeSourcesRef.current.size === 0) {
              setAudioLevel(rms);
            }
            const pcm16 = downsampleTo16k(input, captureCtx.sampleRate);
            wsRef.current.send(
              JSON.stringify({
                type: "audio",
                data: arrayBufferToBase64(pcm16.buffer),
              })
            );
          };

          source.connect(processor);
          processor.connect(captureCtx.destination);
        } else if (msg.type === "audio" && msg.data) {
          playPcmChunk(msg.data);
        } else if (msg.type === "interrupted") {
          stopPlaybackQueue();
        } else if (msg.type === "input_transcript" && msg.text) {
          userTranscriptBufRef.current = (userTranscriptBufRef.current + " " + msg.text).trim();
          setLiveUserCaption(userTranscriptBufRef.current);
          if (msg.finished) {
            optionsRef.current.onLiveUserTranscript?.(userTranscriptBufRef.current);
            userTranscriptBufRef.current = "";
          }
        } else if (msg.type === "output_transcript" && msg.text) {
          modelTranscriptBufRef.current = (modelTranscriptBufRef.current + " " + msg.text).trim();
          setLiveHammyCaption(modelTranscriptBufRef.current);
        } else if (msg.type === "turn_complete") {
          if (userTranscriptBufRef.current) {
            optionsRef.current.onLiveUserTranscript?.(userTranscriptBufRef.current);
            userTranscriptBufRef.current = "";
          }
          if (modelTranscriptBufRef.current) {
            optionsRef.current.onLiveModelTranscript?.(modelTranscriptBufRef.current);
            modelTranscriptBufRef.current = "";
          }
        } else if (msg.type === "tool_call" && msg.callId && msg.toolName) {
          const respond = (payload: any) => {
            if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
              wsRef.current.send(
                JSON.stringify({
                  type: "tool_response",
                  callId: msg.callId,
                  toolName: msg.toolName,
                  response: payload,
                })
              );
            }
          };
          optionsRef.current.onLiveToolCall?.(msg as HammyLiveToolCallEvent, respond);
        } else if (msg.type === "error") {
          const fallback = Boolean(msg.fallbackRecommended);
          stopLiveVoice();
          if (fallback) {
            setUsingFallback(true);
            optionsRef.current.onVoiceError?.(
              "Live Voice unavailable right now — switched to browser dictation mode."
            );
            startDictation();
          } else {
            optionsRef.current.onVoiceError?.(msg.message || "Voice connection closed.");
          }
        } else if (msg.type === "closed") {
          stopLiveVoice();
        }
      };

      ws.onerror = () => {
        stopLiveVoice();
        setUsingFallback(true);
        optionsRef.current.onVoiceError?.(
          "Could not reach Live Voice server — switching to browser voice fallback."
        );
        startDictation();
      };
    } catch (err: any) {
      stopLiveVoice();
      if (err?.name === "NotAllowedError") {
        optionsRef.current.onVoiceError?.("Microphone access was denied. Please allow mic permission in your browser.");
      } else {
        setUsingFallback(true);
        startDictation();
      }
    }
  }, [startDictation, stopDictation, stopLiveVoice, stopPlaybackQueue, stopSpeechTts]);

  useEffect(() => {
    return () => {
      stopLiveVoice();
      stopDictation();
      stopSpeechTts();
    };
  }, [stopDictation, stopLiveVoice, stopSpeechTts]);

  return {
    mode,
    isSpeaking,
    audioLevel,
    liveUserCaption,
    liveHammyCaption,
    usingFallback,
    startLiveVoice,
    stopLiveVoice,
    startDictation,
    stopDictation,
    speakTextFallback,
    stopSpeechTts,
    interruptPlayback: stopPlaybackQueue,
  };
}
