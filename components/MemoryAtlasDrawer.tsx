'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  BookmarkPlus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { DreamEventEntry, DreamSnapshot } from '@/lib/dream-types';

interface MemoryAtlasDrawerProps {
  snapshots: DreamSnapshot[];
  events: DreamEventEntry[];
  currentEntityCount: number;
  onSaveSnapshot: (title: string, summary: string) => void;
  onLoadSnapshot: (snapshot: DreamSnapshot) => void;
  onDeleteSnapshot: (id: string) => void;
  onClose: () => void;
}

export default function MemoryAtlasDrawer({
  snapshots,
  events,
  currentEntityCount,
  onSaveSnapshot,
  onLoadSnapshot,
  onDeleteSnapshot,
  onClose,
}: MemoryAtlasDrawerProps) {
  const [saveTitle, setSaveTitle] = useState('');
  const [saveSummary, setSaveSummary] = useState('');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [filterQuery, setFilterQuery] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    const trimmed = saveTitle.trim();
    if (!trimmed) {
      setSaveError('Give this dream state a memorable title before saving.');
      return;
    }
    onSaveSnapshot(
      trimmed,
      saveSummary.trim() ||
        `Saved lucid dream containing ${currentEntityCount} creation${currentEntityCount === 1 ? '' : 's'}.`
    );
    setSaveTitle('');
    setSaveSummary('');
  };

  const normalizedQuery = filterQuery.trim().toLowerCase();

  const filteredSnapshots = useMemo(() => {
    if (!normalizedQuery) return snapshots;
    return snapshots.filter((snap) => {
      const haystack = `${snap.title} ${snap.summary} ${snap.environment.atmosphere} ${snap.environment.terrain} ${snap.entities.map((e) => e.name).join(' ')}`.toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [snapshots, normalizedQuery]);

  const filteredEvents = useMemo(() => {
    if (!normalizedQuery) return events;
    return events.filter((ev) => ev.text.toLowerCase().includes(normalizedQuery));
  }, [events, normalizedQuery]);

  return (
    <div
      role="dialog"
      aria-label="Dream Memory Atlas"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4"
    >
      <div className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl bg-[#131720] text-[#f4f5f7] border border-white/12 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-white/10">
          <div>
            <h2 className="font-display text-xl font-semibold text-white">
              Dream Memory &amp; Continuity Atlas
            </h2>
            <p className="text-xs text-[#9ca5b7] mt-0.5">
              Preserve &amp; revisit dream realms across sessions in local browser storage
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Dream Memory Atlas"
            className="p-2 rounded-lg text-[#a3aab8] hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Left Column: Save + Saved Realms */}
          <div className="lg:col-span-7 p-6 border-b lg:border-b-0 lg:border-r border-white/10 overflow-y-auto lucid-scroll space-y-6">
            <form onSubmit={handleSave} className="space-y-3 pb-5 border-b border-white/10">
              <h3 className="text-sm font-semibold text-white">
                Preserve Current Lucid Dream ({currentEntityCount} creation
                {currentEntityCount === 1 ? '' : 's'})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="memory-title-input" className="sr-only">
                    Dream Memory Title
                  </label>
                  <input
                    id="memory-title-input"
                    type="text"
                    value={saveTitle}
                    onChange={(e) => setSaveTitle(e.target.value)}
                    placeholder="Realm name (e.g., Alabaster Dawn)"
                    className="w-full rounded-lg bg-[#0e1118] border border-white/12 px-3 py-2 text-xs text-white placeholder-[#7d879b] focus:outline-none focus:border-[#d99b38]"
                  />
                </div>
                <div>
                  <label htmlFor="memory-summary-input" className="sr-only">
                    Dream Memory Note
                  </label>
                  <input
                    id="memory-summary-input"
                    type="text"
                    value={saveSummary}
                    onChange={(e) => setSaveSummary(e.target.value)}
                    placeholder="Optional reflection or landmark note"
                    className="w-full rounded-lg bg-[#0e1118] border border-white/12 px-3 py-2 text-xs text-white placeholder-[#7d879b] focus:outline-none focus:border-[#d99b38]"
                  />
                </div>
              </div>
              {saveError && (
                <p role="alert" className="text-xs text-[#f8b4ba]">
                  {saveError}
                </p>
              )}
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#d99b38] hover:bg-[#e5aa48] text-[#111318] text-xs font-semibold whitespace-nowrap"
              >
                <BookmarkPlus className="w-4 h-4" />
                <span>Save Dream Snapshot</span>
              </button>
            </form>

            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-white">
                Revisit Saved Dreams ({filteredSnapshots.length})
              </h3>
              {filteredSnapshots.length === 0 ? (
                <p className="text-xs text-[#8f99ad]">
                  {snapshots.length === 0
                    ? 'No dream snapshots saved yet. Conjure a scene on the blank canvas and save it to test memory continuity.'
                    : 'No saved dreams match your current filter.'}
                </p>
              ) : (
                <div className="space-y-2.5">
                  {filteredSnapshots.map((snap) => (
                    <div
                      key={snap.id}
                      className="flex items-start justify-between gap-3 p-3.5 rounded-xl bg-[#181d28] border border-white/8"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">
                          {snap.title}
                        </div>
                        <p className="text-xs text-[#a3aab8] mt-0.5 line-clamp-2">
                          {snap.summary}
                        </p>
                        <div className="text-[11px] text-[#7f899d] mt-1.5 font-mono tabular-nums">
                          {snap.entities.length} creations · {snap.environment.atmosphere} · Gravity{' '}
                          {snap.physics.gravity.toFixed(1)}g
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onLoadSnapshot(snap);
                            onClose();
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium text-white whitespace-nowrap"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Revisit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSnapshot(snap.id)}
                          aria-label={`Delete saved dream ${snap.title}`}
                          className="p-1.5 rounded-lg text-[#9ca5b7] hover:text-[#f8b4ba] hover:bg-white/10"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Local Search & Session Dream Log */}
          <div className="lg:col-span-5 p-6 overflow-y-auto lucid-scroll space-y-5">
            <div className="space-y-2.5">
              <h3 className="text-sm font-semibold text-white">
                Search Dream Memories
              </h3>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#8f99ad] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <label htmlFor="memory-filter-input" className="sr-only">
                  Filter dream memories and journal
                </label>
                <input
                  id="memory-filter-input"
                  type="text"
                  value={filterQuery}
                  onChange={(e) => setFilterQuery(e.target.value)}
                  placeholder="Filter realms, landmarks, or journal..."
                  className="w-full rounded-lg bg-[#0e1118] border border-white/12 pl-8 pr-3 py-2 text-xs text-white placeholder-[#7d879b] focus:outline-none focus:border-[#d99b38]"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-white/10 space-y-2">
              <h4 className="text-xs font-semibold text-white">
                Session Dream Log ({filteredEvents.length})
              </h4>
              {filteredEvents.length === 0 ? (
                <p className="text-xs text-[#8f99ad]">
                  {events.length === 0
                    ? 'Your lucid dream log is empty. Begin imagining on the blank canvas.'
                    : 'No log entries match your search.'}
                </p>
              ) : (
                <div className="space-y-1.5 max-h-72 overflow-y-auto lucid-scroll pr-1">
                  {filteredEvents.slice(0, 20).map((ev) => (
                    <div
                      key={ev.id}
                      className="text-xs text-[#a3aab8] py-1.5 border-b border-white/6 last:border-0"
                    >
                      {ev.text}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
