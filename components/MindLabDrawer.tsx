'use client';

import React, { useEffect, useState } from 'react';
import { Atom, Compass, Sparkles, Wand2, X } from 'lucide-react';
import { parseDreamIntention, type LocalDreamBlueprint } from '@/lib/dream-math';

interface MindLabDrawerProps {
  onClose: () => void;
  onManifestBlueprint: (blueprint: LocalDreamBlueprint) => void;
}

interface MentalExperiment {
  id: string;
  title: string;
  domain: string;
  question: string;
  prompt: string;
}

const MENTAL_EXPERIMENTS: MentalExperiment[] = [
  {
    id: 'inverted-architecture',
    title: 'Inverted Gravity Sanctuary',
    domain: 'Alternative Physics',
    question: 'How does architectural form feel when stone rises slowly skyward under -0.7g?',
    prompt: 'A twilight mountain temple with a brass threshold arch, inverted gravity, and glowing motes',
  },
  {
    id: 'harmonic-orrery',
    title: 'Zero-G Mathematical Observatory',
    domain: 'Geometry & Thought',
    question: 'Suspend an orbital orrery and ringed planet in weightless cosmos to contemplate symmetry.',
    prompt: 'A cosmos observatory with a gold mathematical geometry orrery, ringed planet, symbolic guide, and zero-g float',
  },
  {
    id: 'pelagic-stillness',
    title: 'Frozen-Time Ocean Horizon',
    domain: 'Time Distortion',
    question: 'Suspend time at 0.0x over a quiet pelagic basin with a solitary wanderer.',
    prompt: 'A calm ocean sanctuary with an ancient tree, dream wanderer, mist, and frozen time',
  },
  {
    id: 'non-euclidean-city',
    title: 'Breathing Skyline Experiment',
    domain: 'Spatial Distortion',
    question: 'Observe how non-Euclidean spatial warp alters perspective across tall obsidian spires.',
    prompt: 'A twilight modern city of obsidian spires, a village cottage, wanderer, and surreal spatial warp',
  },
];

export default function MindLabDrawer({
  onClose,
  onManifestBlueprint,
}: MindLabDrawerProps) {
  const [prompt, setPrompt] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<LocalDreamBlueprint | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleCompose = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = prompt.trim();
    if (!trimmed) {
      setError('Describe the environment, forms, or physical laws you want to imagine.');
      return;
    }
    const blueprint = parseDreamIntention(trimmed);
    setPreview(blueprint);
  };

  return (
    <div
      role="dialog"
      aria-label="Mind Lab and Mental Experiments"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4"
    >
      <div className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl bg-[#131720] text-[#f4f5f7] border border-white/12 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-white/10">
          <div>
            <h2 className="font-display text-xl font-semibold text-white">
              Mind Lab &amp; Mental Experiments
            </h2>
            <p className="text-xs text-[#9ca5b7] mt-0.5">
              Translate written imagination into 3D space or launch self-contained physics and geometry experiments
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Mind Lab"
            className="p-2 rounded-lg text-[#a3aab8] hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleCompose} className="px-6 py-4 space-y-3 border-b border-white/10 bg-[#171c27]">
          <label htmlFor="mind-lab-prompt" className="block text-xs font-medium text-[#cbd2df]">
            Imagine by Intention
          </label>
          <textarea
            id="mind-lab-prompt"
            rows={2}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe any dream environment (e.g., 'a golden dawn forest temple with a spirit stag, mathematical orrery, and zero-g float')..."
            className="w-full rounded-lg bg-[#0e1118] border border-white/12 px-3.5 py-2.5 text-sm text-white placeholder-[#7d879b] focus:outline-none focus:border-[#d99b38]"
          />
          {error && (
            <p role="alert" className="text-xs text-[#f8b4ba]">
              {error}
            </p>
          )}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <span className="text-xs text-[#8f99ad]">
              Runs instantaneously in your local lucid sandbox
            </span>
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#d99b38] hover:bg-[#e5aa48] text-[#111318] text-xs font-semibold whitespace-nowrap"
            >
              <Wand2 className="w-3.5 h-3.5" />
              <span>Compose Blueprint</span>
            </button>
          </div>
        </form>

        <div className="flex-1 min-h-0 overflow-y-auto lucid-scroll p-6 space-y-6">
          {preview && (
            <div className="rounded-xl border border-[#d99b38]/40 bg-[#191f2b] p-5 space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="font-display text-lg font-semibold text-white">
                    Ready to Manifest
                  </h3>
                  <p className="text-sm text-[#c7cfde] mt-1">{preview.interpretation}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onManifestBlueprint(preview);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#d99b38] hover:bg-[#e5aa48] text-[#111318] text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Manifest in 3D World</span>
                </button>
              </div>
              <div className="text-xs text-[#9ca5b7] font-mono tabular-nums">
                Sky: {preview.atmosphere} · Terrain: {preview.terrain} · Gravity:{' '}
                {preview.gravity.toFixed(1)}g · Time: {preview.timeScale.toFixed(1)}x
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {preview.entities.map((ent, idx) => (
                  <div
                    key={idx}
                    className="px-3 py-2 rounded-lg bg-[#11151f] border border-white/8 text-xs"
                  >
                    <div className="font-semibold text-white">{ent.name}</div>
                    <div className="text-[#9ca5b7] mt-0.5">
                      {ent.kind} · {ent.finish}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Atom className="w-4 h-4 text-[#d99b38]" />
              <span>Guided Mental Experiments</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {MENTAL_EXPERIMENTS.map((exp) => (
                <div
                  key={exp.id}
                  className="flex flex-col justify-between gap-3 p-4 rounded-xl bg-[#181d28] border border-white/10"
                >
                  <div>
                    <div className="text-[11px] font-mono text-[#d99b38]">
                      {exp.domain}
                    </div>
                    <h4 className="text-sm font-semibold text-white mt-0.5">
                      {exp.title}
                    </h4>
                    <p className="text-xs text-[#a3aab8] mt-1.5 leading-relaxed">
                      {exp.question}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const blueprint = parseDreamIntention(exp.prompt);
                      onManifestBlueprint(blueprint);
                      onClose();
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/18 text-xs font-medium text-white whitespace-nowrap transition-colors"
                  >
                    <Compass className="w-3.5 h-3.5 text-[#d99b38]" />
                    <span>Launch Experiment</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
