import React, { useEffect, useRef, useState } from 'react';
import { Mic, Square, Upload, Play, RotateCcw, Volume2, X, CheckCircle2 } from 'lucide-react';
import {
  FighterVoiceEvent,
  FIGHTER_SIGNATURE_SHOUTS,
  playFighterSignatureVoice,
  unlockFightingAudio,
} from '../utils/fightingAudio';
import {
  deleteCustomFighterVoiceClip,
  getCustomFighterVoiceMeta,
  hydrateFighterVoiceStore,
  saveCustomFighterVoiceClip,
  subscribeFighterVoiceStore,
} from '../utils/fighterVoiceStore';
import { SUMO_CHARACTER_OPTIONS, SumoCharacterType } from './SumoStadiumEnvironment';

interface FighterVoiceStudioModalProps {
  isOpen: boolean;
  initialFighter?: SumoCharacterType;
  onClose: () => void;
}

const VOICE_SLOTS: Array<{
  event: FighterVoiceEvent;
  title: string;
  triggerHint: string;
}> = [
  {
    event: 'super',
    title: 'Super Combo / Special',
    triggerHint: 'Plays on 2x / 3x combos & special shots',
  },
  {
    event: 'rage',
    title: 'Rage Art Ultimate',
    triggerHint: 'Plays when unleashing a Rage Art finisher',
  },
  {
    event: 'victory',
    title: 'K.O. / Victory Celebration',
    triggerHint: 'Plays on K.O. finish & round victory',
  },
];

export const FighterVoiceStudioModal: React.FC<FighterVoiceStudioModalProps> = ({
  isOpen,
  initialFighter = 'ronaldo',
  onClose,
}) => {
  const [selectedFighter, setSelectedFighter] = useState<string>(initialFighter || 'ronaldo');
  const [storeVersion, setStoreVersion] = useState(0);
  const [recordingEvent, setRecordingEvent] = useState<FighterVoiceEvent | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordedChunksRef = useRef<BlobPart[]>([]);
  const recordAutoStopRef = useRef<number | null>(null);
  const fileInputRefs = useRef<Partial<Record<FighterVoiceEvent, HTMLInputElement | null>>>({});

  useEffect(() => {
    if (!isOpen) return;
    if (initialFighter && SUMO_CHARACTER_OPTIONS.some((c) => c.id === initialFighter)) {
      setSelectedFighter(initialFighter);
    }
    hydrateFighterVoiceStore().then(() => setStoreVersion((v) => v + 1));
    return subscribeFighterVoiceStore(() => setStoreVersion((v) => v + 1));
  }, [isOpen, initialFighter]);

  const stopActiveRecording = () => {
    if (recordAutoStopRef.current) {
      window.clearTimeout(recordAutoStopRef.current);
      recordAutoStopRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {}
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    setRecordingEvent(null);
  };

  useEffect(() => {
    if (!isOpen) {
      stopActiveRecording();
    }
    return () => stopActiveRecording();
  }, [isOpen]);

  if (!isOpen) return null;

  const activeFighterOption =
    SUMO_CHARACTER_OPTIONS.find((c) => c.id === selectedFighter) || SUMO_CHARACTER_OPTIONS[2];
  const preset = FIGHTER_SIGNATURE_SHOUTS[selectedFighter] || FIGHTER_SIGNATURE_SHOUTS.ronaldo;

  const getBuiltInLabel = (event: FighterVoiceEvent) =>
    event === 'victory'
      ? preset.victoryLabel
      : event === 'rage'
        ? preset.rageLabel
        : preset.superLabel;

  const showToast = (msg: string) => {
    setErrorMessage(null);
    setStatusMessage(msg);
    window.setTimeout(() => {
      setStatusMessage((cur) => (cur === msg ? null : cur));
    }, 3000);
  };

  const handleUploadFile = async (
    event: FighterVoiceEvent,
    file: File | undefined
  ) => {
    if (!file) return;
    setErrorMessage(null);
    try {
      if (file.size > 12 * 1024 * 1024) {
        setErrorMessage('Please choose an audio clip under 12 MB.');
        return;
      }
      unlockFightingAudio();
      await saveCustomFighterVoiceClip(selectedFighter, event, file, file.name);
      showToast(`Saved "${file.name}" for ${activeFighterOption.name}.`);
      playFighterSignatureVoice(selectedFighter, event, { withCrowdRoar: true });
    } catch {
      setErrorMessage('Could not save that audio file. Try MP3, WAV, M4A, or OGG.');
    }
  };

  const handleToggleRecord = async (event: FighterVoiceEvent) => {
    setErrorMessage(null);
    if (recordingEvent === event) {
      stopActiveRecording();
      return;
    }
    stopActiveRecording();

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setErrorMessage('Microphone recording is not supported in this browser. Upload an MP3/WAV clip instead.');
      return;
    }

    try {
      unlockFightingAudio();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      recordedChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      const fighterAtStart = selectedFighter;
      const fighterNameAtStart = activeFighterOption.name;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const blob = new Blob(recordedChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (mediaStreamRef.current) {
          mediaStreamRef.current.getTracks().forEach((t) => t.stop());
          mediaStreamRef.current = null;
        }
        setRecordingEvent(null);
        if (blob.size < 200) return;

        try {
          await saveCustomFighterVoiceClip(
            fighterAtStart,
            event,
            blob,
            `${fighterNameAtStart} Mic Recording`
          );
          showToast(`Recorded custom voice for ${fighterNameAtStart}!`);
          playFighterSignatureVoice(fighterAtStart, event, { withCrowdRoar: true });
        } catch {
          setErrorMessage('Could not decode recorded audio. Please try again.');
        }
      };

      recorder.start();
      setRecordingEvent(event);
      // Auto-stop after 5 seconds so shout clips stay crisp and punchy
      recordAutoStopRef.current = window.setTimeout(() => {
        stopActiveRecording();
      }, 5000);
    } catch {
      setErrorMessage('Microphone permission was denied. Allow mic access or upload an MP3/WAV file.');
    }
  };

  const handleResetSlot = async (event: FighterVoiceEvent) => {
    setErrorMessage(null);
    await deleteCustomFighterVoiceClip(selectedFighter, event);
    showToast(`Reset ${activeFighterOption.name} to built-in stadium shout.`);
  };

  return (
    <div
      className="fixed inset-0 z-[150] flex items-center justify-center p-3 sm:p-6 bg-slate-950/80 select-none animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] bg-slate-900 border-2 border-amber-400/50 rounded-3xl shadow-[0_24px_64px_rgba(0,0,0,0.75)] text-white flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 bg-slate-950/90 border-b border-white/10">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center shrink-0 shadow-md">
              <Volume2 size={22} strokeWidth={2.6} />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-black uppercase tracking-wide text-white truncate">
                Fighter Voice Studio
              </h2>
              <p className="text-xs text-slate-400 truncate">
                Preview stadium shouts, upload MP3/WAV clips, or record your own (e.g. Ronaldo &ldquo;SIUUU!&rdquo;)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
            title="Close"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* Fighter Selector Strip */}
          <div>
            <div className="text-[11px] font-black uppercase tracking-widest text-amber-300 mb-2">
              Choose Fighter
            </div>
            <div className="flex flex-wrap gap-2">
              {SUMO_CHARACTER_OPTIONS.map((opt) => {
                const isSelected = opt.id === selectedFighter;
                const hasAnyCustom =
                  Boolean(getCustomFighterVoiceMeta(opt.id, 'super')) ||
                  Boolean(getCustomFighterVoiceMeta(opt.id, 'rage')) ||
                  Boolean(getCustomFighterVoiceMeta(opt.id, 'victory'));
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      stopActiveRecording();
                      setSelectedFighter(opt.id);
                    }}
                    className={`px-3 py-1.5 rounded-xl font-black text-xs uppercase tracking-wide border transition-all cursor-pointer flex items-center gap-1.5 ${
                      isSelected
                        ? 'bg-amber-400 text-slate-950 border-white shadow-md'
                        : 'bg-slate-800/90 text-slate-200 border-white/10 hover:border-amber-400/50 hover:bg-slate-800'
                    }`}
                  >
                    <span>{opt.name}</span>
                    {hasAnyCustom && (
                      <CheckCircle2
                        size={13}
                        className={isSelected ? 'text-slate-950' : 'text-emerald-400'}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Feedback Banners */}
          {statusMessage && (
            <div className="px-4 py-2.5 rounded-xl bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-xs font-bold">
              {statusMessage}
            </div>
          )}
          {errorMessage && (
            <div className="px-4 py-2.5 rounded-xl bg-rose-500/20 border border-rose-400/50 text-rose-200 text-xs font-bold">
              {errorMessage}
            </div>
          )}

          {/* 3 Voice Event Cards */}
          <div className="space-y-3" data-store-version={storeVersion}>
            {VOICE_SLOTS.map((slot) => {
              const customMeta = getCustomFighterVoiceMeta(selectedFighter, slot.event);
              const isRecordingThis = recordingEvent === slot.event;

              return (
                <div
                  key={slot.event}
                  className="p-4 rounded-2xl bg-slate-950/70 border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-black text-sm text-white uppercase tracking-wide">
                        {slot.title}
                      </span>
                      {customMeta ? (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-[10px] font-black uppercase tracking-wider">
                          Custom Clip
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-md bg-sky-500/20 border border-sky-400/40 text-sky-200 text-[10px] font-black uppercase tracking-wider">
                          Built-In: &ldquo;{getBuiltInLabel(slot.event)}&rdquo;
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 mt-1 truncate">
                      {customMeta
                        ? `Loaded: ${customMeta.fileName} (plays with stadium echo)`
                        : slot.triggerHint}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    {/* Preview */}
                    <button
                      type="button"
                      onClick={() => {
                        unlockFightingAudio();
                        playFighterSignatureVoice(selectedFighter, slot.event, {
                          withCrowdRoar: true,
                        });
                      }}
                      className="px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Play size={14} className="fill-slate-950" />
                      <span>Test</span>
                    </button>

                    {/* Upload MP3/WAV */}
                    <input
                      ref={(el) => {
                        fileInputRefs.current[slot.event] = el;
                      }}
                      type="file"
                      accept="audio/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        handleUploadFile(slot.event, f);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRefs.current[slot.event]?.click()}
                      className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Upload size={14} />
                      <span>Upload</span>
                    </button>

                    {/* Mic Record */}
                    <button
                      type="button"
                      onClick={() => handleToggleRecord(slot.event)}
                      className={`px-3 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors border ${
                        isRecordingThis
                          ? 'bg-rose-600 hover:bg-rose-500 border-rose-300 text-white'
                          : 'bg-slate-800 hover:bg-slate-700 border-white/15 text-white'
                      }`}
                    >
                      {isRecordingThis ? <Square size={13} className="fill-white" /> : <Mic size={14} />}
                      <span>{isRecordingThis ? 'Stop (5s)' : 'Record'}</span>
                    </button>

                    {/* Reset */}
                    {customMeta && (
                      <button
                        type="button"
                        onClick={() => handleResetSlot(slot.event)}
                        className="p-2 rounded-xl bg-slate-800 hover:bg-rose-600/80 border border-white/15 text-slate-300 hover:text-white cursor-pointer transition-colors"
                        title="Reset to built-in shout"
                      >
                        <RotateCcw size={14} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3.5 bg-slate-950/90 border-t border-white/10 flex items-center justify-between gap-3">
          <span className="text-[11px] text-slate-400">
            Custom clips are saved in your browser and play automatically with stadium reverb during matches.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-white text-slate-950 hover:bg-slate-200 font-black text-xs uppercase tracking-wider cursor-pointer transition-colors shrink-0"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
