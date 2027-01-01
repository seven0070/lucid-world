'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2, Eye, Scale, X } from 'lucide-react';
import type { DreamPhysics } from '@/lib/dream-types';

interface RealityDistinctionModalProps {
  lucidityScore: number;
  realityChecksCompleted: number;
  physics: DreamPhysics;
  entityCount: number;
  onConfirmRealityCheck: () => void;
  onClose: () => void;
}

export default function RealityDistinctionModal({
  lucidityScore,
  realityChecksCompleted,
  physics,
  entityCount,
  onConfirmRealityCheck,
  onClose,
}: RealityDistinctionModalProps) {
  const [checkedClock, setCheckedClock] = useState(false);
  const [checkedGravity, setCheckedGravity] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleAnchorLucidity = () => {
    onConfirmRealityCheck();
    setConfirmed(true);
  };

  return (
    <div
      role="dialog"
      aria-label="Conscious Awareness and Reality Distinction"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4"
    >
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl bg-[#131720] text-[#f4f5f7] border border-white/12 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-white/10">
          <div>
            <h2 className="font-display text-xl font-semibold text-white">
              Conscious Awareness &amp; Reality Distinction
            </h2>
            <p className="text-xs text-[#9ca5b7] mt-0.5">
              Lucidity Check #{realityChecksCompleted + 1} · Awareness {lucidityScore}%
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Reality Distinction"
            className="p-2 rounded-lg text-[#a3aab8] hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto lucid-scroll space-y-5">
          {/* Interactive Lucidity Verification */}
          <div className="rounded-xl bg-[#181d28] border border-white/10 p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Eye className="w-4 h-4 text-[#d99b38]" />
              <span>Run In-Dream Reality Check</span>
            </div>
            <p className="text-xs text-[#a3aab8] leading-relaxed">
              In lucid dreaming, deliberate observation confirms you are inside an internally generated mental simulation rather than the external waking world.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setCheckedClock(true)}
                className={`text-left p-3 rounded-lg border text-xs transition-colors ${
                  checkedClock
                    ? 'bg-[#1e2c26] border-[#56b895]/40 text-[#c9f0e1]'
                    : 'bg-[#11151e] border-white/10 text-[#cbd2df] hover:border-white/25'
                }`}
              >
                <div className="font-semibold">1. Text &amp; Time Stability Test</div>
                <div className="mt-1 opacity-80">
                  {checkedClock
                    ? `Confirmed: Time dilation is currently ${physics.timeScale.toFixed(1)}x — malleable by intention.`
                    : 'Click to inspect whether time and symbols stay invariant.'}
                </div>
              </button>
              <button
                type="button"
                onClick={() => setCheckedGravity(true)}
                className={`text-left p-3 rounded-lg border text-xs transition-colors ${
                  checkedGravity
                    ? 'bg-[#1e2c26] border-[#56b895]/40 text-[#c9f0e1]'
                    : 'bg-[#11151e] border-white/10 text-[#cbd2df] hover:border-white/25'
                }`}
              >
                <div className="font-semibold">2. Physical Law Test</div>
                <div className="mt-1 opacity-80">
                  {checkedGravity
                    ? `Confirmed: Gravity is ${physics.gravity.toFixed(1)}g across ${entityCount} imagined creations.`
                    : 'Click to test whether physical constants respond to thought.'}
                </div>
              </button>
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-[#9ca5b7]">
                {confirmed
                  ? 'Conscious lucidity anchored for this session.'
                  : 'Complete both checks or anchor awareness directly.'}
              </span>
              <button
                type="button"
                onClick={handleAnchorLucidity}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#d99b38] hover:bg-[#e5aa48] text-[#111318] text-xs font-semibold whitespace-nowrap"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{confirmed ? 'Lucidity Anchored' : 'Confirm Lucid State'}</span>
              </button>
            </div>
          </div>

          {/* Epistemic Distinction Table */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Scale className="w-4 h-4 text-[#3898b8]" />
              <span>Subjective Dream World vs. Verified External Reality</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl bg-[#181c26] border border-[#d99b38]/25 p-4 space-y-2">
                <div className="text-xs font-semibold text-[#e6b35c]">
                  Lucid Dream Simulation (Subjective)
                </div>
                <ul className="text-xs text-[#b8c0d0] space-y-1.5 leading-relaxed">
                  <li>Generated internally by neural imagery and conscious intention.</li>
                  <li>Physical laws (gravity, time flow, geometry) are freely alterable.</li>
                  <li>Dream characters reflect internal memory, imagination, and archetypes.</li>
                  <li>Ideal for risk-free prototyping, art, problem-solving, and reflection.</li>
                </ul>
              </div>
              <div className="rounded-xl bg-[#161e28] border border-[#3898b8]/30 p-4 space-y-2">
                <div className="text-xs font-semibold text-[#6ec4df]">
                  Waking External Reality (Scientifically Verified)
                </div>
                <ul className="text-xs text-[#b8c0d0] space-y-1.5 leading-relaxed">
                  <li>Exists independently of observation with shared consensus evidence.</li>
                  <li>Governed by invariant physical constants (9.81 m/s² gravity, arrow of time).</li>
                  <li>Requires empirical verification, peer review, and reproducible measurement.</li>
                  <li>Insights from Lucid World must be tested empirically upon waking.</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
