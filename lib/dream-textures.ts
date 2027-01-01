import * as THREE from 'three';

/**
 * Procedural grayscale bump/roughness micro-grain texture for tactile stone, plaster, and metal surfaces.
 * Zero external image dependencies (zero 404 risk).
 */
export function createMicroGrainTexture(size = 256): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);
    const img = ctx.getImageData(0, 0, size, size);
    const data = img.data;
    // Deterministic pseudo-random LCG for subtle plaster/stone grain
    let seed = 1337;
    for (let i = 0; i < data.length; i += 4) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const n = ((seed >>> 24) - 128) * 0.28;
      const v = Math.max(0, Math.min(255, Math.round(128 + n)));
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Subtle procedural blank-canvas ground texture:
 * luminous neutral drafting studio floor with hairline meter ticks that softly fade into fog.
 */
export function createCanvasGroundTexture(
  maxAnisotropy: number,
  mode: 'blank' | 'meadow' | 'ocean' | 'alpine' | 'dunes'
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const palettes: Record<
    typeof mode,
    { base: string; grain: string; major: string; minor: string }
  > = {
    blank: {
      base: '#eceef2',
      grain: 'rgba(130, 140, 158, 0.045)',
      major: 'rgba(120, 132, 150, 0.16)',
      minor: 'rgba(120, 132, 150, 0.06)',
    },
    meadow: {
      base: '#6f8769',
      grain: 'rgba(42, 62, 38, 0.09)',
      major: 'rgba(220, 232, 210, 0.07)',
      minor: 'rgba(220, 232, 210, 0.03)',
    },
    ocean: {
      base: '#5a7882',
      grain: 'rgba(28, 52, 64, 0.11)',
      major: 'rgba(210, 235, 244, 0.08)',
      minor: 'rgba(210, 235, 244, 0.03)',
    },
    alpine: {
      base: '#959ca6',
      grain: 'rgba(54, 62, 74, 0.12)',
      major: 'rgba(245, 247, 250, 0.08)',
      minor: 'rgba(245, 247, 250, 0.03)',
    },
    dunes: {
      base: '#ccb494',
      grain: 'rgba(132, 98, 62, 0.09)',
      major: 'rgba(255, 245, 228, 0.09)',
      minor: 'rgba(255, 245, 228, 0.03)',
    },
  };

  const p = palettes[mode];
  if (ctx) {
    ctx.fillStyle = p.base;
    ctx.fillRect(0, 0, size, size);

    // Subtle organic speckle grain
    ctx.fillStyle = p.grain;
    let seed = 4201;
    for (let i = 0; i < 1800; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const x = (seed % size);
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const y = (seed % size);
      ctx.fillRect(x, y, 2, 2);
    }

    // Subtle spatial coordinate ticks (crisp architectural blank-canvas reference)
    ctx.strokeStyle = p.minor;
    ctx.lineWidth = 1;
    const step = size / 4;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(i * step, 0);
      ctx.lineTo(i * step, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * step);
      ctx.lineTo(size, i * step);
      ctx.stroke();
    }

    ctx.strokeStyle = p.major;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(0.75, 0.75, size - 1.5, size - 1.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(36, 36);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  tex.needsUpdate = true;
  return tex;
}

/**
 * Soft radial contact shadow texture placed directly beneath grounded props and characters.
 */
export function createContactShadowTexture(size = 128): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.08,
      size / 2,
      size / 2,
      size * 0.5
    );
    grad.addColorStop(0, 'rgba(15, 20, 30, 0.52)');
    grad.addColorStop(0.55, 'rgba(15, 20, 30, 0.22)');
    grad.addColorStop(1, 'rgba(15, 20, 30, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Render an SVG string onto a crisp CanvasTexture for projecting layered SVG art inside the 3D world.
 */
export function createSvgCanvasTexture(
  svgMarkup: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 800;
  canvas.height = 500;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#182032';
    ctx.fillRect(0, 0, 800, 500);
    ctx.fillStyle = '#d99b38';
    ctx.font = '600 26px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('LUCID LAYER PROJECTION', 400, 258);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));

  if (typeof window !== 'undefined' && svgMarkup.trim()) {
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      if (ctx) {
        ctx.clearRect(0, 0, 800, 500);
        ctx.drawImage(img, 0, 0, 800, 500);
        texture.needsUpdate = true;
      }
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
    };
    img.src = url;
  }

  return texture;
}
