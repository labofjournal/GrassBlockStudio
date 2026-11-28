import * as THREE from 'three';
import type { BiomeDefinition } from './biomes';

//! Deterministic seeded pseudo-random generator (Mulberry32)
export function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hexLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return Math.round(0.299 * r + 0.587 * g + 0.114 * b);
}

function configurePixelTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.anisotropy = Math.min(maxAnisotropy, 4);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

export interface SideFaceData {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  overhangProfile: number[]; // length 16, values in [3..5]
}

export interface BlockTextureBundle {
  topColor: THREE.CanvasTexture;
  topBump: THREE.CanvasTexture;
  bottomColor: THREE.CanvasTexture;
  bottomBump: THREE.CanvasTexture;
  sides: [SideFaceData, SideFaceData, SideFaceData, SideFaceData];
  dispose: () => void;
}

//! Procedural 16x16 Pixel Texture Generator
export function generateBlockTextures(
  biome: BiomeDefinition,
  seed: number,
  maxAnisotropy: number,
): BlockTextureBundle {
  const SIZE = 16;

  // 1. Top Face (Grass) + Bump
  const topCanvas = document.createElement('canvas');
  topCanvas.width = SIZE;
  topCanvas.height = SIZE;
  const topCtx = topCanvas.getContext('2d')!;

  const topBumpCanvas = document.createElement('canvas');
  topBumpCanvas.width = SIZE;
  topBumpCanvas.height = SIZE;
  const topBumpCtx = topBumpCanvas.getContext('2d')!;

  const topRng = createRng(seed * 101 + 17);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const r = topRng();
      let color: string;
      if (r < 0.34) color = biome.grassPalette[0];
      else if (r < 0.68) color = biome.grassPalette[1];
      else if (r < 0.86) color = biome.grassPalette[2];
      else color = biome.grassPalette[3];

      topCtx.fillStyle = color;
      topCtx.fillRect(x, y, 1, 1);

      const bumpVal = Math.min(255, Math.max(40, hexLuminance(color) + Math.floor((topRng() - 0.5) * 40)));
      topBumpCtx.fillStyle = `rgb(${bumpVal},${bumpVal},${bumpVal})`;
      topBumpCtx.fillRect(x, y, 1, 1);
    }
  }

  // 2. Bottom Face (Dirt + Dark Gravel Speckles) + Bump
  const bottomCanvas = document.createElement('canvas');
  bottomCanvas.width = SIZE;
  bottomCanvas.height = SIZE;
  const bottomCtx = bottomCanvas.getContext('2d')!;

  const bottomBumpCanvas = document.createElement('canvas');
  bottomBumpCanvas.width = SIZE;
  bottomBumpCanvas.height = SIZE;
  const bottomBumpCtx = bottomBumpCanvas.getContext('2d')!;

  const botRng = createRng(seed * 137 + 53);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const r = botRng();
      let color: string;
      let bumpOffset = 0;
      if (r < 0.08) {
        // Dark gravel pebble
        color = biome.soilShadowPalette[Math.floor(botRng() * biome.soilShadowPalette.length)];
        bumpOffset = -35;
      } else if (r < 0.14) {
        // Embedded tiny gray stone
        color = biome.stonePalette[Math.floor(botRng() * biome.stonePalette.length)];
        bumpOffset = 45;
      } else {
        color = biome.soilPalette[Math.floor(botRng() * biome.soilPalette.length)];
        bumpOffset = Math.floor((botRng() - 0.5) * 30);
      }

      bottomCtx.fillStyle = color;
      bottomCtx.fillRect(x, y, 1, 1);

      const bumpVal = Math.min(255, Math.max(30, hexLuminance(color) + bumpOffset));
      bottomBumpCtx.fillStyle = `rgb(${bumpVal},${bumpVal},${bumpVal})`;
      bottomBumpCtx.fillRect(x, y, 1, 1);
    }
  }

  // 3. Four Side Faces (Jagged Grass Overhang + Soil + Gray Stones)
  const buildSide = (faceIndex: number): SideFaceData => {
    const sideCanvas = document.createElement('canvas');
    sideCanvas.width = SIZE;
    sideCanvas.height = SIZE;
    const sCtx = sideCanvas.getContext('2d')!;

    const sideBumpCanvas = document.createElement('canvas');
    sideBumpCanvas.width = SIZE;
    sideBumpCanvas.height = SIZE;
    const sbCtx = sideBumpCanvas.getContext('2d')!;

    const rng = createRng(seed * 313 + faceIndex * 97 + 11);

    // Smoothly jagged overhang depth per column (3 to 5 pixels)
    const overhangProfile: number[] = [];
    let currentDepth = 3 + Math.floor(rng() * 3);
    for (let x = 0; x < SIZE; x++) {
      const step = rng();
      if (step < 0.3) currentDepth = Math.max(3, currentDepth - 1);
      else if (step > 0.7) currentDepth = Math.min(5, currentDepth + 1);
      overhangProfile.push(currentDepth);
    }

    for (let x = 0; x < SIZE; x++) {
      const grassRows = overhangProfile[x];
      for (let y = 0; y < SIZE; y++) {
        let color: string;
        let bumpVal: number;

        if (y < grassRows) {
          // Grass overhang pixels
          if (y === grassRows - 1 && rng() < 0.55) {
            color = biome.grassDarkEdge;
            bumpVal = 185;
          } else {
            color = biome.grassPalette[Math.floor(rng() * biome.grassPalette.length)];
            bumpVal = 200 + Math.floor(rng() * 45);
          }
          // Snowy biome peeks subtle moss near lower edge
          if (biome.isSnowy && y === grassRows - 1 && rng() < 0.45) {
            color = biome.grassDarkEdge;
            bumpVal = 170;
          }
        } else if (y === grassRows) {
          // Micro-AO shadow directly under grass overhang
          color = biome.soilShadowPalette[Math.floor(rng() * biome.soilShadowPalette.length)];
          bumpVal = 70;
        } else {
          // Soil body with gray stone speckles (#7d7d7d) & dark gravel
          const r = rng();
          if (r < 0.11) {
            color = biome.stonePalette[Math.floor(rng() * biome.stonePalette.length)];
            bumpVal = 195 + Math.floor(rng() * 30);
          } else if (r < 0.22) {
            color = biome.soilShadowPalette[Math.floor(rng() * biome.soilShadowPalette.length)];
            bumpVal = 85;
          } else {
            color = biome.soilPalette[Math.floor(rng() * biome.soilPalette.length)];
            bumpVal = 115 + Math.floor(rng() * 45);
          }
        }

        sCtx.fillStyle = color;
        sCtx.fillRect(x, y, 1, 1);

        sbCtx.fillStyle = `rgb(${bumpVal},${bumpVal},${bumpVal})`;
        sbCtx.fillRect(x, y, 1, 1);
      }
    }

    return {
      colorMap: configurePixelTexture(sideCanvas, true, maxAnisotropy),
      bumpMap: configurePixelTexture(sideBumpCanvas, false, maxAnisotropy),
      overhangProfile,
    };
  };

  const topColor = configurePixelTexture(topCanvas, true, maxAnisotropy);
  const topBump = configurePixelTexture(topBumpCanvas, false, maxAnisotropy);
  const bottomColor = configurePixelTexture(bottomCanvas, true, maxAnisotropy);
  const bottomBump = configurePixelTexture(bottomBumpCanvas, false, maxAnisotropy);

  const sides: [SideFaceData, SideFaceData, SideFaceData, SideFaceData] = [
    buildSide(0),
    buildSide(1),
    buildSide(2),
    buildSide(3),
  ];

  return {
    topColor,
    topBump,
    bottomColor,
    bottomBump,
    sides,
    dispose: () => {
      topColor.dispose();
      topBump.dispose();
      bottomColor.dispose();
      bottomBump.dispose();
      sides.forEach((s) => {
        s.colorMap.dispose();
        s.bumpMap.dispose();
      });
    },
  };
}

//! Soft Radial Contact Shadow Texture
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.06,
    size / 2,
    size / 2,
    size * 0.48,
  );
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.58)');
  grad.addColorStop(0.45, 'rgba(0, 0, 0, 0.28)');
  grad.addColorStop(0.75, 'rgba(0, 0, 0, 0.08)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

//! Soft Glowing Sprite Texture for Fireflies / Dust Motes
export function createParticleGlowTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size / 2,
  );
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.3, 'rgba(255, 255, 255, 0.72)');
  grad.addColorStop(0.7, 'rgba(255, 255, 255, 0.14)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
