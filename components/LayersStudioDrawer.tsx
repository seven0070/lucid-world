'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import DOMPurify from 'dompurify';
import {
  ArrowDown,
  ArrowUp,
  Box,
  Download,
  Eye,
  EyeOff,
  Layers,
  Palette,
  Type,
  X,
} from 'lucide-react';
import { STARTER_LAYERED_SVGS } from '@/lib/dream-presets';

interface ParsedLayer {
  uid: string;
  id: string;
  label: string;
  visible: boolean;
  fillColor: string;
}

interface ParsedTextNode {
  index: number;
  text: string;
}

interface LayersStudioDrawerProps {
  onClose: () => void;
  onProjectToWorld: (svgMarkup: string, title: string) => void;
}

function sanitizeSvg(raw: string): string {
  if (typeof window === 'undefined') return raw;
  return DOMPurify.sanitize(raw, { USE_PROFILES: { svg: true } });
}

function parseSvgStructure(svgMarkup: string): {
  layers: ParsedLayer[];
  texts: ParsedTextNode[];
} {
  if (typeof window === 'undefined' || !svgMarkup.trim()) {
    return { layers: [], texts: [] };
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgMarkup, 'image/svg+xml');
  const svgEl = doc.querySelector('svg');
  if (!svgEl) return { layers: [], texts: [] };

  const groups = Array.from(svgEl.children).filter(
    (el) => el.tagName.toLowerCase() === 'g'
  );

  const layers: ParsedLayer[] = groups.map((g, idx) => {
    const id = g.getAttribute('id') || `layer-${idx + 1}`;
    const label = g.getAttribute('data-name') || id.replace(/^layer-/, '').replace(/-/g, ' ');
    const hidden =
      g.getAttribute('display') === 'none' || g.getAttribute('visibility') === 'hidden';
    const coloredChild = g.querySelector('[fill]:not([fill="none"])');
    const fillAttr = coloredChild?.getAttribute('fill') || '#d99b38';
    return {
      uid: `${idx}-${id}`,
      id,
      label,
      visible: !hidden,
      fillColor: /^#[0-9a-fA-F]{6}$/.test(fillAttr) ? fillAttr : '#d99b38',
    };
  });

  const textEls = Array.from(svgEl.querySelectorAll('text'));
  const texts: ParsedTextNode[] = textEls.map((el, index) => ({
    index,
    text: el.textContent ?? '',
  }));

  return { layers, texts };
}

export default function LayersStudioDrawer({
  onClose,
  onProjectToWorld,
}: LayersStudioDrawerProps) {
  const [title, setTitle] = useState(STARTER_LAYERED_SVGS[0].title);
  const [svgMarkup, setSvgMarkup] = useState(() =>
    sanitizeSvg(STARTER_LAYERED_SVGS[0].svg)
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const parsed = useMemo(() => parseSvgStructure(svgMarkup), [svgMarkup]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const mutateSvg = useCallback((mutator: (svgEl: SVGSVGElement) => void) => {
    setSvgMarkup((current) => {
      const parser = new DOMParser();
      const doc = parser.parseFromString(current, 'image/svg+xml');
      const svgEl = doc.querySelector('svg');
      if (!svgEl) return current;
      mutator(svgEl);
      const serialized = new XMLSerializer().serializeToString(svgEl);
      return sanitizeSvg(serialized);
    });
  }, []);

  const handleToggleLayer = (layerIndex: number) => {
    mutateSvg((svgEl) => {
      const groups = Array.from(svgEl.children).filter(
        (el) => el.tagName.toLowerCase() === 'g'
      );
      const target = groups[layerIndex];
      if (!target) return;
      if (target.getAttribute('display') === 'none') {
        target.removeAttribute('display');
      } else {
        target.setAttribute('display', 'none');
      }
    });
  };

  const handleMoveLayer = (layerIndex: number, direction: -1 | 1) => {
    mutateSvg((svgEl) => {
      const groups = Array.from(svgEl.children).filter(
        (el) => el.tagName.toLowerCase() === 'g'
      );
      const swapIndex = layerIndex + direction;
      if (swapIndex < 0 || swapIndex >= groups.length) return;
      const current = groups[layerIndex];
      const sibling = groups[swapIndex];
      if (direction === -1) {
        svgEl.insertBefore(current, sibling);
      } else {
        svgEl.insertBefore(sibling, current);
      }
    });
  };

  const handleRestyleLayer = (layerIndex: number, color: string) => {
    mutateSvg((svgEl) => {
      const groups = Array.from(svgEl.children).filter(
        (el) => el.tagName.toLowerCase() === 'g'
      );
      const target = groups[layerIndex];
      if (!target) return;
      const shapeNodes = target.querySelectorAll(
        'path, rect, circle, ellipse, polygon, polyline, line'
      );
      shapeNodes.forEach((node) => {
        const fill = node.getAttribute('fill');
        const stroke = node.getAttribute('stroke');
        if (fill && fill !== 'none') {
          node.setAttribute('fill', color);
        } else if (stroke && stroke !== 'none') {
          node.setAttribute('stroke', color);
        }
      });
    });
  };

  const handleEditText = (textIndex: number, nextValue: string) => {
    mutateSvg((svgEl) => {
      const textEls = Array.from(svgEl.querySelectorAll('text'));
      const node = textEls[textIndex];
      if (node) {
        node.textContent = nextValue;
      }
    });
  };

  const handleExportSvg = () => {
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'lucid-layer'}.svg`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setStatusMessage('Exported sanitized .svg file.');
  };

  return (
    <div
      role="dialog"
      aria-label="Editable Layered SVG Studio"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4"
    >
      <div className="w-full max-w-5xl max-h-[88vh] flex flex-col rounded-2xl bg-[#131720] text-[#f4f5f7] border border-white/12 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-white/10">
          <div>
            <h2 className="font-display text-xl font-semibold text-white">
              Editable Dream Layers
            </h2>
            <p className="text-xs text-[#9ca5b7] mt-0.5">
              Toggle &amp; reorder vector groups · Edit copy &amp; colors live · Export .svg or project onto the 3D canvas
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Editable Dream Layers"
            className="p-2 rounded-lg text-[#a3aab8] hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {statusMessage && (
          <div className="mx-6 mt-3 px-4 py-2 rounded-lg bg-[#1c2824] border border-[#56b895]/30 text-xs text-[#9de3c8]">
            {statusMessage}
          </div>
        )}

        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          <div className="lg:col-span-7 p-6 flex flex-col gap-4 border-b lg:border-b-0 lg:border-r border-white/10 overflow-y-auto lucid-scroll">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 text-xs text-[#a3aab8] flex-wrap">
                <span>Blueprints:</span>
                {STARTER_LAYERED_SVGS.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      setSvgMarkup(sanitizeSvg(tpl.svg));
                      setTitle(tpl.title);
                      setStatusMessage(`Loaded blueprint: ${tpl.title}`);
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      title === tpl.title
                        ? 'bg-white/15 text-white'
                        : 'bg-white/5 text-[#a3aab8] hover:text-white'
                    }`}
                  >
                    {tpl.title}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportSvg}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export .svg</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onProjectToWorld(svgMarkup, title);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#d99b38] hover:bg-[#e5aa48] text-xs font-semibold text-[#111318] whitespace-nowrap"
                >
                  <Box className="w-3.5 h-3.5" />
                  <span>Place in 3D World</span>
                </button>
              </div>
            </div>

            <div
              data-testid="svg-layer-preview"
              className="w-full aspect-[16/10] rounded-xl border border-white/12 bg-[#0c0f16] flex items-center justify-center overflow-hidden p-3 [&>svg]:w-full [&>svg]:h-full [&>svg]:max-h-full"
              dangerouslySetInnerHTML={{ __html: svgMarkup }}
            />
          </div>

          <div className="lg:col-span-5 p-6 overflow-y-auto lucid-scroll space-y-6">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-white mb-3">
                <Layers className="w-4 h-4 text-[#d99b38]" />
                <span>Layer Stack ({parsed.layers.length})</span>
              </div>
              <div className="space-y-2">
                {parsed.layers.map((layer, idx) => (
                  <div
                    key={layer.uid}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#1a1f2b] border border-white/8"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={() => handleToggleLayer(idx)}
                        aria-label={
                          layer.visible
                            ? `Hide layer ${layer.label}`
                            : `Show layer ${layer.label}`
                        }
                        className="p-1.5 rounded text-[#cbd2df] hover:bg-white/10"
                      >
                        {layer.visible ? (
                          <Eye className="w-4 h-4 text-[#d99b38]" />
                        ) : (
                          <EyeOff className="w-4 h-4 text-[#6d768a]" />
                        )}
                      </button>
                      <span
                        className={`text-xs font-medium capitalize truncate ${
                          layer.visible ? 'text-white' : 'text-[#6d768a] line-through'
                        }`}
                      >
                        {layer.label}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <label
                        className="inline-flex items-center gap-1 px-1.5 py-1 rounded hover:bg-white/10 cursor-pointer"
                        title={`Recolor ${layer.label}`}
                      >
                        <Palette className="w-3.5 h-3.5 text-[#9ca5b7]" />
                        <input
                          type="color"
                          aria-label={`Color for layer ${layer.label}`}
                          value={layer.fillColor}
                          onChange={(e) => handleRestyleLayer(idx, e.target.value)}
                          className="w-4 h-4 bg-transparent border-0 cursor-pointer p-0"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => handleMoveLayer(idx, -1)}
                        disabled={idx === 0}
                        aria-label={`Move ${layer.label} backward`}
                        className="p-1 rounded text-[#a3aab8] hover:text-white hover:bg-white/10 disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveLayer(idx, 1)}
                        disabled={idx === parsed.layers.length - 1}
                        aria-label={`Move ${layer.label} forward`}
                        className="p-1 rounded text-[#a3aab8] hover:text-white hover:bg-white/10 disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-white mb-3">
                <Type className="w-4 h-4 text-[#d99b38]" />
                <span>Live Text Copy ({parsed.texts.length})</span>
              </div>
              <div className="space-y-2.5">
                {parsed.texts.map((t) => (
                  <div key={t.index}>
                    <label
                      htmlFor={`svg-text-${t.index}`}
                      className="block text-xs text-[#9ca5b7] mb-1"
                    >
                      Text Element {t.index + 1}
                    </label>
                    <input
                      id={`svg-text-${t.index}`}
                      type="text"
                      value={t.text}
                      onChange={(e) => handleEditText(t.index, e.target.value)}
                      className="w-full rounded-lg bg-[#0e1118] border border-white/12 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#d99b38]"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
