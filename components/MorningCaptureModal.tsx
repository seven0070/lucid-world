'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Mic,
  MicOff,
  Plus,
  Sparkles,
  Sunrise,
  Volume2,
  X,
} from 'lucide-react';
import { extractDreamSignsFromText, type LucidityLevel } from '@/lib/neuro-ledger';
import type { TlrCueOutcome } from '@/lib/lucid-wave-engine';

export interface MorningCaptureSubmission {
  text: string;
  lucidityLevel: LucidityLevel;
  skipped: boolean;
  anomalies: string[];
  places: string[];
  figures: string[];
  themes: string[];
  emotion: string | null;
  tlrOutcome: TlrCueOutcome | null;
}

interface MorningCaptureModalProps {
  onClose: () => void;
  onSubmit: (submission: MorningCaptureSubmission) => void;
  showTlrFeedback: boolean;
  lastChainCount: number;
}

const EMOTION_PILLS = ['Wonder', 'Calm', 'Urgent', 'Uncanny', 'Nostalgic', 'Joy'] as const;

interface SpeechRecognitionResultLike {
  isFinal?: boolean;
  readonly length: number;
  [index: number]: { transcript: string } | undefined;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult:
    | ((ev: { resultIndex?: number; results: ArrayLike<SpeechRecognitionResultLike> }) => void)
    | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type ChipCategory = 'anomaly' | 'place' | 'figure';

interface DreamSignChip {
  key: string;
  kind: ChipCategory;
  text: string;
}

export default function MorningCaptureModal({
  onClose,
  onSubmit,
  showTlrFeedback,
  lastChainCount,
}: MorningCaptureModalProps) {
  const [text, setText] = useState('');
  const [lucidityLevel, setLucidityLevel] = useState<LucidityLevel>('none');
  const [emotion, setEmotion] = useState<string | null>(null);
  const [customSigns, setCustomSigns] = useState<string[]>([]);
  const [excludedChipKeys, setExcludedChipKeys] = useState<string[]>([]);
  const [customSign, setCustomSign] = useState('');
  const [tlrOutcome, setTlrOutcome] = useState<TlrCueOutcome | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const textAreaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    textAreaRef.current?.focus();
    if (typeof window !== 'undefined') {
      const w = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionLike;
        webkitSpeechRecognition?: new () => SpeechRecognitionLike;
      };
      setSpeechSupported(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition));
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      recognitionRef.current?.stop();
    };
  }, [onClose]);

  const detected = useMemo(() => extractDreamSignsFromText(text), [text]);
  const suggestedChips = useMemo<DreamSignChip[]>(() => {
    const out: DreamSignChip[] = [];
    const seen = new Set<string>();
    const push = (kind: ChipCategory, val: string) => {
      const key = `${kind}:${val.toLowerCase()}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ key, kind, text: val });
    };
    detected.anomalies.forEach((s) => push('anomaly', s));
    detected.places.forEach((s) => push('place', s));
    detected.figures.forEach((s) => push('figure', s));
    customSigns.forEach((s) => push('anomaly', s));
    return out.slice(0, 14);
  }, [detected, customSigns]);

  const toggleChip = (key: string) => {
    setExcludedChipKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleAddCustomSign = () => {
    const cleaned = customSign.trim();
    if (!cleaned) return;
    const key = `anomaly:${cleaned.toLowerCase()}`;
    setExcludedChipKeys((prev) => prev.filter((k) => k !== key));
    if (!customSigns.some((s) => s.toLowerCase() === cleaned.toLowerCase())) {
      setCustomSigns((prev) => [...prev, cleaned]);
    }
    setCustomSign('');
  };

  const handleToggleDictate = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = 'en-US';
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (ev) => {
      const parts: string[] = [];
      const startIndex = typeof ev.resultIndex === 'number' ? ev.resultIndex : 0;
      for (let i = startIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        if (res && res.isFinal === false) continue;
        const t = res?.[0]?.transcript;
        if (t) parts.push(t.trim());
      }
      if (parts.length > 0) {
        setText((prev) => (prev.trim() ? `${prev.trim()} ${parts.join(' ')}` : parts.join(' ')));
      }
    };
    rec.onerror = () => setIsListening(false);
    rec.onend = () => setIsListening(false);
    recognitionRef.current = rec;
    setIsListening(true);
    rec.start();
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const activeChips = suggestedChips.filter((c) => !excludedChipKeys.includes(c.key));
    const anomalies = activeChips.filter((c) => c.kind === 'anomaly').map((c) => c.text);
    const places = activeChips.filter((c) => c.kind === 'place').map((c) => c.text);
    const figures = activeChips.filter((c) => c.kind === 'figure').map((c) => c.text);
    onSubmit({
      text: text.trim() || '(Morning dream fragment logged)',
      lucidityLevel,
      skipped: false,
      anomalies,
      places,
      figures,
      themes: detected.themes,
      emotion,
      tlrOutcome,
    });
    onClose();
  };

  const handleMarkSkipped = () => {
    onSubmit({
      text: '',
      lucidityLevel: 'none',
      skipped: true,
      anomalies: [],
      places: [],
      figures: [],
      themes: [],
      emotion: null,
      tlrOutcome,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-label="15-Second Morning Dream Quick-Capture"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-4"
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-[#12161f] text-[#f4f5f7] border border-white/14 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Sunrise className="w-5 h-5 text-[#d99b38]" />
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                15-Second Morning Dream Capture
              </h2>
              <p className="text-xs text-[#9ca5b7]">
                Close the 5D → 4D memory bridge before fragments fade · NeuroVault chain #{lastChainCount + 1}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Morning Capture"
            className="p-2 rounded-lg text-[#a3aab8] hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 overflow-y-auto lucid-scroll space-y-4">
          {/* Quick Dream Text + Optional Voice Dictation */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="morning-quick-text" className="text-xs font-semibold text-white">
                What do you remember right now?
              </label>
              {speechSupported && (
                <button
                  type="button"
                  onClick={handleToggleDictate}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                    isListening
                      ? 'bg-[#3b2025] border border-[#f87171]/50 text-[#fecaca]'
                      : 'bg-white/8 hover:bg-white/15 text-[#dce2ee]'
                  }`}
                >
                  {isListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-[#d99b38]" />}
                  <span>{isListening ? 'Stop Dictation' : 'Voice Dictate'}</span>
                </button>
              )}
            </div>
            <textarea
              ref={textAreaRef}
              id="morning-quick-text"
              rows={3}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Write 1–3 quick fragments (places, people, glitches, feelings)..."
              className="w-full rounded-xl bg-[#0d1018] border border-white/14 px-3.5 py-2.5 text-sm text-white placeholder-[#7c869a] focus:outline-none focus:border-[#d99b38]"
            />
          </div>

          {/* 3-Way Lucidity Picker */}
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-[#cbd2df]">Lucidity Level</div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'none', label: 'Not Lucid', sub: 'Normal dream' },
                  { id: 'semi', label: 'Almost / Semi', sub: '+0.03 anchor' },
                  { id: 'full', label: 'Fully Lucid', sub: '+0.08 anchor' },
                ] as const
              ).map((opt) => {
                const active = lucidityLevel === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLucidityLevel(opt.id)}
                    className={`rounded-xl px-3 py-2.5 border text-left transition-colors ${
                      active
                        ? 'bg-[#2a2315] border-[#d99b38] text-white'
                        : 'bg-[#161b26] border-white/10 text-[#b8c1d1] hover:border-white/25'
                    }`}
                  >
                    <div className="text-xs font-semibold">{opt.label}</div>
                    <div className="text-[11px] text-[#9ca5b7] mt-0.5">{opt.sub}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Auto-Detected & Custom Dream Sign Chips */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#cbd2df]">
                Dream Signs (click to include/exclude · seeded at weight 3.0)
              </span>
            </div>
            {suggestedChips.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {suggestedChips.map((chip) => {
                  const picked = !excludedChipKeys.includes(chip.key);
                  return (
                    <button
                      key={chip.key}
                      type="button"
                      aria-pressed={picked}
                      onClick={() => toggleChip(chip.key)}
                      className={`px-2.5 py-1 rounded-full text-xs border transition-colors ${
                        picked
                          ? 'bg-[#19332a] border-[#56b895]/50 text-[#9de3c8]'
                          : 'bg-[#161b26] border-white/12 text-[#8f99ad] line-through hover:border-white/25'
                      }`}
                    >
                      <span className="opacity-70 mr-1">{chip.kind}:</span>
                      {chip.text}
                    </button>
                  );
                })}
              </div>
            )}
            <div className="flex gap-2">
              <input
                type="text"
                value={customSign}
                onChange={(e) => setCustomSign(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustomSign();
                  }
                }}
                placeholder="Add a custom dream sign (e.g., floating elevator, childhood house)..."
                className="flex-1 rounded-lg bg-[#0d1018] border border-white/12 px-3 py-1.5 text-xs text-white placeholder-[#7c869a] focus:outline-none focus:border-[#d99b38]"
              />
              <button
                type="button"
                onClick={handleAddCustomSign}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/18 text-xs font-medium text-white"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
          </div>

          {/* 1-Tap Emotion Pills */}
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-[#cbd2df]">Dominant Emotion</div>
            <div className="flex flex-wrap gap-1.5">
              {EMOTION_PILLS.map((em) => {
                const active = emotion === em;
                return (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setEmotion(active ? null : em)}
                    className={`px-3 py-1 rounded-full text-xs border transition-colors ${
                      active
                        ? 'bg-[#d99b38] border-[#d99b38] text-[#111318] font-semibold'
                        : 'bg-[#161b26] border-white/10 text-[#b8c1d1] hover:border-white/25'
                    }`}
                  >
                    {em}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional Closed-Loop TLR Auto-Tuning Feedback */}
          {showTlrFeedback && (
            <div className="rounded-xl bg-[#161c28] border border-[#d99b38]/30 p-3 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#e6b35a]">
                <Volume2 className="w-3.5 h-3.5" />
                <span>Overnight TLR Cue Feedback (auto-tunes volume &amp; REM window)</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'heard_in_dream', label: 'Heard in Dream' },
                    { id: 'woke_me_up', label: 'Woke Me Up' },
                    { id: 'missed', label: 'Never Heard' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTlrOutcome(tlrOutcome === opt.id ? null : opt.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs border transition-colors ${
                      tlrOutcome === opt.id
                        ? 'bg-[#2a2315] border-[#d99b38] text-white font-semibold'
                        : 'bg-[#10141e] border-white/10 text-[#b8c1d1] hover:border-white/25'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-between gap-2 flex-wrap pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={handleMarkSkipped}
              className="px-3 py-2 rounded-lg bg-white/6 hover:bg-white/12 text-xs text-[#9ca5b7] hover:text-white transition-colors"
            >
              Skip (No Recall — log broken return)
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#d99b38] hover:bg-[#e5aa49] text-[#111318] text-xs font-semibold whitespace-nowrap"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Save to NeuroVault &amp; Prime Tonight</span>
              <Sparkles className="w-3.5 h-3.5" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
