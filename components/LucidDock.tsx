'use client';

import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  Atom,
  BookOpen,
  Bot,
  ChevronDown,
  ChevronUp,
  CloudSun,
  Compass,
  Copy,
  Layers,
  MapPin,
  MessageCircle,
  Moon,
  Plus,
  RotateCw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import type { CharacterPromptId } from '@/lib/perceptual-anomalies';
import type {
  AtmospherePreset,
  DockTab,
  DreamEntity,
  DreamEnvironment,
  DreamPhysics,
  EntityKind,
  ExplorationMode,
  MaterialFinish,
  StudioDrawer,
  TerrainMode,
  WeatherMode,
} from '@/lib/dream-types';
import {
  ATMOSPHERE_META,
  BIOME_BLUEPRINTS,
  CREATION_CATALOG,
  MATERIAL_FINISH_META,
  TERRAIN_OPTIONS,
  WEATHER_OPTIONS,
} from '@/lib/dream-presets';

interface LucidDockProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  activeTab: DockTab;
  onSelectTab: (tab: DockTab) => void;
  onOpenDrawer: (drawer: StudioDrawer) => void;
  entities: DreamEntity[];
  selectedEntity: DreamEntity | null;
  onSelectEntity: (id: string | null) => void;
  onConjureEntity: (kind: EntityKind) => void;
  onApplyBiome: (biomeId: string) => void;
  explorationMode: ExplorationMode;
  onSetExplorationMode: (mode: ExplorationMode) => void;
  onResetCamera: () => void;
  onTeleportToEntity: (entity: DreamEntity) => void;
  physics: DreamPhysics;
  onUpdatePhysics: (patch: Partial<DreamPhysics>) => void;
  environment: DreamEnvironment;
  onUpdateEnvironment: (patch: Partial<DreamEnvironment>) => void;
  onUpdateSelectedEntity: (
    id: string,
    patch: Partial<Pick<DreamEntity, 'finish' | 'scale' | 'rotationY'>>
  ) => void;
  onDuplicateEntity: (entity: DreamEntity) => void;
  onRemoveEntity: (id: string) => void;
  onAskCharacter?: (entity: DreamEntity, promptId: CharacterPromptId) => string;
}

export default function LucidDock({
  collapsed,
  onToggleCollapse,
  activeTab,
  onSelectTab,
  onOpenDrawer,
  entities,
  selectedEntity,
  onSelectEntity,
  onConjureEntity,
  onApplyBiome,
  explorationMode,
  onSetExplorationMode,
  onResetCamera,
  onTeleportToEntity,
  physics,
  onUpdatePhysics,
  environment,
  onUpdateEnvironment,
  onUpdateSelectedEntity,
  onDuplicateEntity,
  onRemoveEntity,
  onAskCharacter,
}: LucidDockProps) {
  const [conjureFilter, setConjureFilter] = useState<
    'all' | 'structure' | 'nature' | 'character' | 'biome'
  >('all');
  const [characterReply, setCharacterReply] = useState<{
    entityId: string;
    text: string;
  } | null>(null);

  const filteredCatalog =
    conjureFilter === 'all'
      ? CREATION_CATALOG
      : CREATION_CATALOG.filter(
          (item) =>
            item.category === conjureFilter ||
            (conjureFilter === 'structure' && item.category === 'artifact')
        );

  return (
    <div className="fixed bottom-0 left-1/2 -translate-x-1/2 z-30 w-[min(1140px,96vw)] flex flex-col items-center pointer-events-none">
      {/* Collapse / Expand Handle */}
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-expanded={!collapsed}
        aria-label={collapsed ? 'Show Controls' : 'Hide Controls'}
        className="pointer-events-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-t-xl bg-[#12161f]/95 border border-b-0 border-white/14 text-xs font-medium text-[#d3dae6] hover:text-white transition-colors whitespace-nowrap"
      >
        {collapsed ? (
          <>
            <ChevronUp className="w-3.5 h-3.5 text-[#d99b38]" />
            <span>Show Controls</span>
          </>
        ) : (
          <>
            <ChevronDown className="w-3.5 h-3.5 text-[#d99b38]" />
            <span>Hide Controls</span>
          </>
        )}
      </button>

      {/* Unified Collapsible Bottom Dock */}
      <motion.div
        initial={false}
        animate={{
          y: collapsed ? '105%' : '0%',
          opacity: collapsed ? 0 : 1,
        }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className={`w-full mb-3 rounded-2xl bg-[#12161f]/96 border border-white/14 text-[#f4f5f7] shadow-2xl overflow-hidden ${
          collapsed ? 'pointer-events-none' : 'pointer-events-auto'
        }`}
      >
        {/* Top Row: Workspace Tabs + Studio Drawers */}
        <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-white/10 overflow-x-auto lucid-scroll">
          <div className="flex items-center gap-1 shrink-0" role="tablist" aria-label="Sandbox Controls">
            {(
              [
                { id: 'conjure', label: 'Conjure', icon: Plus },
                { id: 'explore', label: 'Explore', icon: Compass },
                { id: 'physics', label: 'Physics', icon: Atom },
                { id: 'atmosphere', label: 'Atmosphere', icon: CloudSun },
                {
                  id: 'inspect',
                  label: selectedEntity ? `Edit: ${selectedEntity.name.slice(0, 10)}` : 'Inspect',
                  icon: Sliders,
                },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onSelectTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-[#d99b38] text-[#111318] font-semibold'
                      : 'text-[#aeb7c7] hover:text-white hover:bg-white/8'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Studio Tools */}
          <div className="flex items-center gap-1 shrink-0 pl-2 border-l border-white/10">
            <button
              type="button"
              onClick={() => onOpenDrawer('night_arc')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#d6dce8] hover:text-white hover:bg-white/10 whitespace-nowrap shrink-0 transition-colors"
            >
              <Moon className="w-3.5 h-3.5 text-[#d99b38]" />
              <span>6D Night Arc</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenDrawer('vault_lifeos')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#d6dce8] hover:text-white hover:bg-white/10 whitespace-nowrap shrink-0 transition-colors"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#9de3c8]" />
              <span>Vault &amp; LifeOS</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenDrawer('agent')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#d6dce8] hover:text-white hover:bg-white/10 whitespace-nowrap shrink-0 transition-colors"
            >
              <Bot className="w-3.5 h-3.5 text-[#d99b38]" />
              <span>AI Agent</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenDrawer('mind_lab')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#d6dce8] hover:text-white hover:bg-white/10 whitespace-nowrap shrink-0 transition-colors"
            >
              <Wand2 className="w-3.5 h-3.5 text-[#d99b38]" />
              <span>Mind Lab</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenDrawer('layers')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#d6dce8] hover:text-white hover:bg-white/10 whitespace-nowrap shrink-0 transition-colors"
            >
              <Layers className="w-3.5 h-3.5 text-[#d99b38]" />
              <span>Layers</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenDrawer('memory')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#d6dce8] hover:text-white hover:bg-white/10 whitespace-nowrap shrink-0 transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#d99b38]" />
              <span>Memory</span>
            </button>
          </div>
        </div>

        {/* Bottom Row: Active Tab Content */}
        <div className="px-4 py-3">
          {activeTab === 'conjure' && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#0d1018] border border-white/8">
                  {(
                    [
                      { id: 'all', label: 'All Forms' },
                      { id: 'structure', label: 'Architecture' },
                      { id: 'nature', label: 'Nature' },
                      { id: 'character', label: 'Characters' },
                      { id: 'biome', label: 'Full Realms' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setConjureFilter(f.id)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                        conjureFilter === f.id
                          ? 'bg-white/14 text-white'
                          : 'text-[#9ca5b7] hover:text-white'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] text-[#8f99ad] hidden sm:inline">
                  Click any form to manifest it in front of your gaze
                </span>
              </div>

              {conjureFilter === 'biome' ? (
                <div className="flex items-center gap-2 overflow-x-auto lucid-scroll pb-0.5">
                  {BIOME_BLUEPRINTS.map((biome) => (
                    <button
                      key={biome.id}
                      type="button"
                      onClick={() => onApplyBiome(biome.id)}
                      className="flex flex-col items-start px-3.5 py-2 rounded-lg bg-[#1b202d] hover:bg-[#232a3a] border border-white/10 hover:border-[#d99b38]/50 text-left whitespace-nowrap shrink-0 transition-colors"
                    >
                      <span className="text-xs font-semibold text-white">{biome.label}</span>
                      <span className="text-[11px] text-[#9ca5b7]">{biome.subtitle}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex items-center gap-2 overflow-x-auto lucid-scroll pb-0.5">
                  {filteredCatalog.map((item) => (
                    <button
                      key={item.kind}
                      type="button"
                      onClick={() => onConjureEntity(item.kind)}
                      title={item.description}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1b202d] hover:bg-[#242b3c] border border-white/10 hover:border-[#d99b38]/60 text-xs font-medium text-[#edf0f5] whitespace-nowrap shrink-0 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#d99b38]" />
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'explore' && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 flex-wrap">
                {(
                  [
                    { id: 'walk', label: 'Walk' },
                    { id: 'fly', label: 'Free Flight' },
                    { id: 'underwater', label: 'Underwater' },
                    { id: 'orbit', label: 'Orbit View' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSetExplorationMode(m.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                      explorationMode === m.id
                        ? 'bg-[#d99b38] text-[#111318] font-semibold'
                        : 'bg-[#1b202d] text-[#cbd2df] hover:text-white border border-white/10'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={onResetCamera}
                  className="px-3 py-1.5 rounded-lg bg-white/8 hover:bg-white/14 text-xs text-[#d6dce8] whitespace-nowrap"
                >
                  Reset Origin
                </button>
              </div>

              <div className="flex items-center gap-2 overflow-x-auto lucid-scroll">
                {entities.length > 0 ? (
                  <>
                    <span className="text-[11px] text-[#8f99ad] shrink-0">Teleport:</span>
                    {entities.slice(0, 5).map((ent) => (
                      <button
                        key={ent.id}
                        type="button"
                        onClick={() => onTeleportToEntity(ent)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/8 hover:bg-white/15 text-xs text-[#e3e8f0] whitespace-nowrap shrink-0"
                      >
                        <MapPin className="w-3 h-3 text-[#d99b38]" />
                        <span>{ent.name}</span>
                      </button>
                    ))}
                  </>
                ) : (
                  <span className="text-xs text-[#8f99ad]">
                    WASD / Arrows move · Drag to look · Space / Shift ascend in Flight · Shift+Click ground to teleport
                  </span>
                )}
              </div>
            </div>
          )}

          {activeTab === 'physics' && (
            <div className="space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-4">
                <label className="flex flex-col gap-0.5 sm:gap-1">
                  <span className="flex items-center justify-between text-xs text-[#c7cfde]">
                    <span>Gravity</span>
                    <span className="font-mono tabular-nums text-[#d99b38]">
                      {physics.gravity.toFixed(1)}g
                    </span>
                  </span>
                  <input
                    type="range"
                    min={-1.5}
                    max={2.5}
                    step={0.1}
                    value={physics.gravity}
                    onChange={(e) =>
                      onUpdatePhysics({ gravity: parseFloat(e.target.value) })
                    }
                    className="accent-[#d99b38] cursor-pointer"
                  />
                </label>

                <label className="flex flex-col gap-0.5 sm:gap-1">
                  <span className="flex items-center justify-between text-xs text-[#c7cfde]">
                    <span>Time Flow</span>
                    <span className="font-mono tabular-nums text-[#d99b38]">
                      {physics.timeScale.toFixed(1)}x
                    </span>
                  </span>
                  <input
                    type="range"
                    min={-1.0}
                    max={3.0}
                    step={0.1}
                    value={physics.timeScale}
                    onChange={(e) =>
                      onUpdatePhysics({ timeScale: parseFloat(e.target.value) })
                    }
                    className="accent-[#d99b38] cursor-pointer"
                  />
                </label>

                <label className="flex flex-col gap-0.5 sm:gap-1">
                  <span className="flex items-center justify-between text-xs text-[#c7cfde]">
                    <span>Spatial Warp</span>
                    <span className="font-mono tabular-nums text-[#d99b38]">
                      {Math.round(physics.spatialWarp * 100)}%
                    </span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={physics.spatialWarp}
                    onChange={(e) =>
                      onUpdatePhysics({ spatialWarp: parseFloat(e.target.value) })
                    }
                    className="accent-[#d99b38] cursor-pointer"
                  />
                </label>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto lucid-scroll pb-0.5">
                <button
                  type="button"
                  onClick={() => onUpdatePhysics({ gravity: 0, spatialWarp: 0.25 })}
                  className="px-2.5 py-1 rounded-md bg-white/8 hover:bg-white/15 text-xs text-[#e1e6f0] whitespace-nowrap shrink-0"
                >
                  Zero-G Float
                </button>
                <button
                  type="button"
                  onClick={() => onUpdatePhysics({ gravity: -0.8, spatialWarp: 0.35 })}
                  className="px-2.5 py-1 rounded-md bg-white/8 hover:bg-white/15 text-xs text-[#e1e6f0] whitespace-nowrap shrink-0"
                >
                  Inverted Gravity
                </button>
                <button
                  type="button"
                  onClick={() => onUpdatePhysics({ timeScale: 0 })}
                  className="px-2.5 py-1 rounded-md bg-white/8 hover:bg-white/15 text-xs text-[#e1e6f0] whitespace-nowrap shrink-0"
                >
                  Freeze Time
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdatePhysics({ gravity: 1.0, timeScale: 1.0, spatialWarp: 0 })
                  }
                  className="px-2.5 py-1 rounded-md bg-white/8 hover:bg-white/15 text-xs text-[#a3aab8] hover:text-white whitespace-nowrap shrink-0"
                >
                  Reset Earth Laws
                </button>
              </div>
            </div>
          )}

          {activeTab === 'atmosphere' && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-1.5 overflow-x-auto lucid-scroll pb-0.5">
                <span className="text-[11px] text-[#8f99ad] shrink-0 mr-1">Sky:</span>
                {(Object.keys(ATMOSPHERE_META) as AtmospherePreset[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onUpdateEnvironment({ atmosphere: key })}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      environment.atmosphere === key
                        ? 'bg-[#d99b38] text-[#111318] font-semibold'
                        : 'bg-[#1b202d] text-[#cbd2df] hover:text-white border border-white/8'
                    }`}
                  >
                    {ATMOSPHERE_META[key].label}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] text-[#8f99ad] mr-1">Terrain:</span>
                  {TERRAIN_OPTIONS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() =>
                        onUpdateEnvironment({
                          terrain: t.id as TerrainMode,
                          waterLevel: t.id === 'ocean' ? 0.0 : -0.6,
                        })
                      }
                      className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                        environment.terrain === t.id
                          ? 'bg-white/18 text-white'
                          : 'bg-white/6 text-[#9ca5b7] hover:text-white'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] text-[#8f99ad] mr-1">Weather:</span>
                  {WEATHER_OPTIONS.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() =>
                        onUpdateEnvironment({ weather: w.id as WeatherMode })
                      }
                      className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                        environment.weather === w.id
                          ? 'bg-white/18 text-white'
                          : 'bg-white/6 text-[#9ca5b7] hover:text-white'
                      }`}
                    >
                      {w.label}
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={() =>
                      onUpdateEnvironment({
                        spontaneousDrift: !environment.spontaneousDrift,
                      })
                    }
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                      environment.spontaneousDrift
                        ? 'bg-[#2a3833] text-[#9de3c8] border border-[#56b895]/40'
                        : 'bg-white/6 text-[#9ca5b7] hover:text-white'
                    }`}
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>
                      Spontaneous Drift: {environment.spontaneousDrift ? 'On' : 'Off'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'inspect' && (
            <div className="space-y-2.5">
              {selectedEntity ? (
                <>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="text-xs font-semibold text-white">
                        {selectedEntity.name}
                      </span>
                      <div className="flex items-center gap-1">
                        {(Object.keys(MATERIAL_FINISH_META) as MaterialFinish[]).map(
                          (finishKey) => (
                            <button
                              key={finishKey}
                              type="button"
                              onClick={() =>
                                onUpdateSelectedEntity(selectedEntity.id, {
                                  finish: finishKey,
                                })
                              }
                              className={`px-2 py-1 rounded text-[11px] font-medium whitespace-nowrap transition-colors ${
                                selectedEntity.finish === finishKey
                                  ? 'bg-[#d99b38] text-[#111318] font-semibold'
                                  : 'bg-white/8 text-[#cbd2df] hover:text-white'
                              }`}
                            >
                              {MATERIAL_FINISH_META[finishKey].label}
                            </button>
                          )
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <label className="inline-flex items-center gap-2 text-xs text-[#b7c0d1]">
                        <span>Scale</span>
                        <input
                          type="range"
                          min={0.5}
                          max={2.2}
                          step={0.1}
                          value={selectedEntity.scale}
                          onChange={(e) =>
                            onUpdateSelectedEntity(selectedEntity.id, {
                              scale: parseFloat(e.target.value),
                            })
                          }
                          className="w-20 accent-[#d99b38]"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSelectedEntity(selectedEntity.id, {
                            rotationY: selectedEntity.rotationY + Math.PI / 4,
                          })
                        }
                        aria-label={`Rotate ${selectedEntity.name}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/16 text-xs text-white"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                        <span>Rotate</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDuplicateEntity(selectedEntity)}
                        aria-label={`Duplicate ${selectedEntity.name}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/16 text-xs text-white"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>Clone</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveEntity(selectedEntity.id)}
                        aria-label={`Dissolve ${selectedEntity.name}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#3c1e23] hover:bg-[#52272f] text-xs text-[#f8b4ba]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Dissolve</span>
                      </button>
                    </div>
                  </div>

                  {selectedEntity.isCharacter && onAskCharacter && (
                    <div className="rounded-lg bg-[#171c28] border border-white/10 px-3 py-2 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#e6b35a]">
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>Ask Dream Character ({selectedEntity.name})</span>
                        </span>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {(
                            [
                              { id: 'are_we_dreaming', label: 'Are we dreaming?' },
                              { id: 'place_meaning', label: 'What does this place mean?' },
                              { id: 'dream_sign', label: "Show tonight's dream sign" },
                            ] as const
                          ).map((prompt) => (
                            <button
                              key={prompt.id}
                              type="button"
                              onClick={() => {
                                const reply = onAskCharacter(selectedEntity, prompt.id);
                                setCharacterReply({ entityId: selectedEntity.id, text: reply });
                              }}
                              className="px-2 py-0.5 rounded bg-white/8 hover:bg-white/16 border border-white/10 text-[11px] text-[#dce2ee] hover:text-white transition-colors"
                            >
                              {prompt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      {characterReply && characterReply.entityId === selectedEntity.id && (
                        <p className="text-xs text-[#cfd6e3] leading-snug pt-0.5">
                          {characterReply.text}
                        </p>
                      )}
                    </div>
                  )}
                </>
              ) : entities.length === 0 ? (
                <p className="text-xs text-[#9ca5b7]">
                  The canvas is completely blank. Conjure an object first, then click it in 3D space to transform its material, scale, or rotation.
                </p>
              ) : (
                <div className="flex items-center gap-2 overflow-x-auto lucid-scroll">
                  <span className="text-xs text-[#9ca5b7] shrink-0">
                    Click an object in 3D or pick here:
                  </span>
                  {entities.map((ent) => (
                    <button
                      key={ent.id}
                      type="button"
                      onClick={() => onSelectEntity(ent.id)}
                      className="px-2.5 py-1 rounded-md bg-white/8 hover:bg-white/16 text-xs text-white whitespace-nowrap shrink-0"
                    >
                      {ent.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
