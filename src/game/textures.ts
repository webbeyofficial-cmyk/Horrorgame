import * as THREE from 'three';

export interface MaterialLibrary {
  ground: THREE.MeshStandardMaterial;
  asphalt: THREE.MeshStandardMaterial;
  asphaltSideRoad: THREE.MeshStandardMaterial;
  gravelShoulder: THREE.MeshStandardMaterial;
  concreteCurb: THREE.MeshStandardMaterial;
  chapelStone: THREE.MeshStandardMaterial;
  graveStone: THREE.MeshStandardMaterial;
  weatheredWood: THREE.MeshStandardMaterial;
  darkWood: THREE.MeshStandardMaterial;
  slateRoof: THREE.MeshStandardMaterial;
  rustedMetal: THREE.MeshStandardMaterial;
  paintedSteel: THREE.MeshStandardMaterial;
  wroughtIron: THREE.MeshStandardMaterial;
  pineBark: THREE.MeshStandardMaterial;
  pineFoliage: THREE.MeshStandardMaterial;
  fernFoliage: THREE.MeshStandardMaterial;
  windowDark: THREE.MeshStandardMaterial;
  windowGlass: THREE.MeshPhysicalMaterial;
  water: THREE.MeshPhysicalMaterial;
  mistSprite: THREE.SpriteMaterial;
  sparkSprite: THREE.SpriteMaterial;
  dispose: () => void;
}

function seededNoise(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createEarthTextures(anisotropy: number) {
  const [cColor, ctx] = makeCanvas(512, 512);
  const [cRough, rCtx] = makeCanvas(512, 512);
  const rand = seededNoise(101);

  ctx.fillStyle = '#20261e';
  ctx.fillRect(0, 0, 512, 512);
  rCtx.fillStyle = '#dcdcdc';
  rCtx.fillRect(0, 0, 512, 512);

  // Damp soil, pine needle litter & moss blotches
  for (let i = 0; i < 460; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 8 + rand() * 34;
    const damp = rand() > 0.76;
    ctx.fillStyle = damp
      ? `rgba(14, 18, 15, ${0.22 + rand() * 0.28})`
      : rand() > 0.48
        ? `rgba(36, 42, 28, ${0.16 + rand() * 0.22})`
        : `rgba(34, 26, 20, ${0.18 + rand() * 0.22})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    if (damp) {
      rCtx.fillStyle = `rgba(75, 75, 75, ${0.38 + rand() * 0.34})`;
      rCtx.beginPath();
      rCtx.arc(x, y, r * 0.85, 0, Math.PI * 2);
      rCtx.fill();
    }
  }

  // Fallen pine needles, twigs & pebbles
  for (let i = 0; i < 2800; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const v = Math.floor(24 + rand() * 38);
    ctx.fillStyle = `rgb(${v + 6}, ${v + 7}, ${v})`;
    ctx.fillRect(x, y, 1 + rand() * 3.2, 1 + rand() * 1.8);
  }

  // Repeat 56x56 across the larger 640m valley terrain
  const map = finalizeTexture(cColor, true, anisotropy, 56, 56);
  const roughnessMap = finalizeTexture(cRough, false, anisotropy, 56, 56);
  return { map, roughnessMap };
}

/**
 * Photorealistic rain-soaked highway asphalt with aggregate grit, worn wheel-track gloss,
 * tar crack repairs, crisp weathered double-yellow center line, and white shoulder stripes.
 */
function createAsphaltTextures(anisotropy: number, withCenterLine: boolean) {
  const [cColor, ctx] = makeCanvas(512, 512);
  const [cRough, rCtx] = makeCanvas(512, 512);
  const [cBump, bCtx] = makeCanvas(512, 512);
  const rand = seededNoise(withCenterLine ? 202 : 219);

  ctx.fillStyle = '#20242a';
  ctx.fillRect(0, 0, 512, 512);
  rCtx.fillStyle = '#a8a8a8';
  rCtx.fillRect(0, 0, 512, 512);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 512, 512);

  // Worn dark wet tire tracks (lower roughness = realistic wet sheen!)
  const drawTrack = (cx: number, w: number) => {
    const grad = ctx.createLinearGradient(cx - w, 0, cx + w, 0);
    grad.addColorStop(0, 'rgba(10,12,16,0)');
    grad.addColorStop(0.5, 'rgba(10,12,16,0.34)');
    grad.addColorStop(1, 'rgba(10,12,16,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - w, 0, w * 2, 512);

    const rGrad = rCtx.createLinearGradient(cx - w, 0, cx + w, 0);
    rGrad.addColorStop(0, 'rgba(42,42,42,0)');
    rGrad.addColorStop(0.5, 'rgba(34,34,34,0.72)');
    rGrad.addColorStop(1, 'rgba(42,42,42,0)');
    rCtx.fillStyle = rGrad;
    rCtx.fillRect(cx - w, 0, w * 2, 512);
  };
  drawTrack(140, 54);
  drawTrack(372, 54);

  // Coarse asphalt mineral aggregate speckle + micro-bump
  for (let i = 0; i < 9500; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const shade = 22 + Math.floor(rand() * 38);
    ctx.fillStyle = `rgb(${shade}, ${shade + 2}, ${shade + 5})`;
    ctx.fillRect(x, y, 1.6, 1.6);

    const b = 95 + Math.floor(rand() * 75);
    bCtx.fillStyle = `rgb(${b},${b},${b})`;
    bCtx.fillRect(x, y, 1.5, 1.5);
  }

  // Glossy wet rain puddles embedded directly in road surface
  for (let i = 0; i < 20; i++) {
    const x = 40 + rand() * 432;
    const y = rand() * 512;
    const rx = 20 + rand() * 52;
    const ry = 18 + rand() * 48;
    const rot = rand() * Math.PI;
    ctx.fillStyle = 'rgba(11, 14, 20, 0.36)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
    ctx.fill();

    rCtx.fillStyle = 'rgba(24, 24, 24, 0.78)';
    rCtx.beginPath();
    rCtx.ellipse(x, y, rx * 0.92, ry * 0.92, rot, 0, Math.PI * 2);
    rCtx.fill();
  }

  // Tar-sealed cracks & fractured asphalt veins
  for (let i = 0; i < 16; i++) {
    let x = rand() * 512;
    let y = rand() * 512;
    ctx.strokeStyle = 'rgba(8, 10, 13, 0.85)';
    ctx.lineWidth = 1.4 + rand() * 1.4;
    bCtx.strokeStyle = 'rgba(20, 20, 20, 0.9)';
    bCtx.lineWidth = 2.0;
    ctx.beginPath();
    bCtx.beginPath();
    ctx.moveTo(x, y);
    bCtx.moveTo(x, y);
    for (let s = 0; s < 12; s++) {
      x += (rand() - 0.5) * 32;
      y += (rand() - 0.5) * 36;
      ctx.lineTo(x, y);
      bCtx.lineTo(x, y);
    }
    ctx.stroke();
    bCtx.stroke();
  }

  // Dirt & wet leaf accumulation along road edges
  const leftDirt = ctx.createLinearGradient(0, 0, 48, 0);
  leftDirt.addColorStop(0, 'rgba(30, 32, 24, 0.78)');
  leftDirt.addColorStop(1, 'rgba(30, 32, 24, 0)');
  ctx.fillStyle = leftDirt;
  ctx.fillRect(0, 0, 48, 512);

  const rightDirt = ctx.createLinearGradient(512, 0, 464, 0);
  rightDirt.addColorStop(0, 'rgba(30, 32, 24, 0.78)');
  rightDirt.addColorStop(1, 'rgba(30, 32, 24, 0)');
  ctx.fillStyle = rightDirt;
  ctx.fillRect(464, 0, 48, 512);

  // Weathered white edge fog-lines
  const paintWeatheredStripe = (x: number, w: number, color: string, dashed = false) => {
    ctx.fillStyle = color;
    for (let y = 0; y < 512; y += 4) {
      if (dashed && Math.floor(y / 96) % 2 === 1) continue;
      if (rand() > 0.14) {
        ctx.fillRect(x, y, w, 4);
      }
    }
  };
  paintWeatheredStripe(34, 7, 'rgba(182, 188, 194, 0.42)', false);
  paintWeatheredStripe(471, 7, 'rgba(182, 188, 194, 0.42)', false);

  if (withCenterLine) {
    // Classic weathered double-yellow highway centerline
    paintWeatheredStripe(246, 6, 'rgba(196, 158, 66, 0.54)', false);
    paintWeatheredStripe(260, 6, 'rgba(196, 158, 66, 0.50)', true);
  }

  const map = finalizeTexture(cColor, true, anisotropy, 1, 1);
  const roughnessMap = finalizeTexture(cRough, false, anisotropy, 1, 1);
  const bumpMap = finalizeTexture(cBump, false, anisotropy, 1, 1);
  return { map, roughnessMap, bumpMap };
}

function createGravelTextures(anisotropy: number) {
  const [cColor, ctx] = makeCanvas(256, 256);
  const [cBump, bCtx] = makeCanvas(256, 256);
  const rand = seededNoise(255);

  ctx.fillStyle = '#252623';
  ctx.fillRect(0, 0, 256, 256);
  bCtx.fillStyle = '#707070';
  bCtx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 3600; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const sz = 1.2 + rand() * 3.2;
    const v = 26 + Math.floor(rand() * 44);
    ctx.fillStyle = `rgb(${v + 3}, ${v + 2}, ${v - 2})`;
    ctx.fillRect(x, y, sz, sz);
    const bv = 90 + Math.floor(rand() * 110);
    bCtx.fillStyle = `rgb(${bv}, ${bv}, ${bv})`;
    bCtx.fillRect(x, y, sz, sz);
  }

  const map = finalizeTexture(cColor, true, anisotropy, 2, 16);
  const bumpMap = finalizeTexture(cBump, false, anisotropy, 2, 16);
  return { map, bumpMap };
}

function createStoneTextures(anisotropy: number) {
  const [cColor, ctx] = makeCanvas(512, 512);
  const [cBump, bCtx] = makeCanvas(512, 512);
  const rand = seededNoise(303);

  ctx.fillStyle = '#25282c';
  ctx.fillRect(0, 0, 512, 512);
  bCtx.fillStyle = '#202020';
  bCtx.fillRect(0, 0, 512, 512);

  const rows = 10;
  const rowH = 512 / rows;
  for (let r = 0; r < rows; r++) {
    let x = r % 2 === 0 ? 0 : -32;
    while (x < 512) {
      const w = 52 + Math.floor(rand() * 56);
      const shade = 52 + Math.floor(rand() * 34);
      const moss = rand() > 0.72;
      ctx.fillStyle = moss
        ? `rgb(${shade - 6}, ${shade + 4}, ${shade - 4})`
        : `rgb(${shade}, ${shade + 2}, ${shade + 5})`;
      ctx.fillRect(x + 3, r * rowH + 3, w - 6, rowH - 6);

      const bVal = 155 + Math.floor(rand() * 65);
      bCtx.fillStyle = `rgb(${bVal}, ${bVal}, ${bVal})`;
      bCtx.fillRect(x + 4, r * rowH + 4, w - 8, rowH - 8);

      for (let g = 0; g < 18; g++) {
        const gx = x + 4 + rand() * (w - 8);
        const gy = r * rowH + 4 + rand() * (rowH - 8);
        ctx.fillStyle = rand() > 0.5 ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.06)';
        ctx.fillRect(gx, gy, 3, 3);
      }
      x += w;
    }
  }

  for (let i = 0; i < 45; i++) {
    const sx = rand() * 512;
    ctx.fillStyle = `rgba(12, 16, 14, ${0.12 + rand() * 0.2})`;
    ctx.fillRect(sx, 0, 2 + rand() * 8, 512);
  }

  const map = finalizeTexture(cColor, true, anisotropy, 3, 3);
  const bumpMap = finalizeTexture(cBump, false, anisotropy, 3, 3);
  return { map, bumpMap };
}

function createWoodTextures(anisotropy: number, darkTone = false) {
  const [cColor, ctx] = makeCanvas(512, 512);
  const [cBump, bCtx] = makeCanvas(512, 512);
  const rand = seededNoise(darkTone ? 409 : 404);

  ctx.fillStyle = darkTone ? '#1d1713' : '#352b22';
  ctx.fillRect(0, 0, 512, 512);
  bCtx.fillStyle = '#303030';
  bCtx.fillRect(0, 0, 512, 512);

  const planks = 8;
  const pw = 512 / planks;
  for (let p = 0; p < planks; p++) {
    const x = p * pw;
    const base = darkTone ? 26 + rand() * 14 : 46 + rand() * 22;
    ctx.fillStyle = `rgb(${Math.floor(base * 1.15)}, ${Math.floor(base * 0.94)}, ${Math.floor(base * 0.74)})`;
    ctx.fillRect(x + 2, 0, pw - 4, 512);

    bCtx.fillStyle = `rgb(${150 + Math.floor(rand() * 45)}, ${150 + Math.floor(rand() * 45)}, ${150 + Math.floor(rand() * 45)})`;
    bCtx.fillRect(x + 3, 0, pw - 6, 512);

    for (let g = 0; g < 26; g++) {
      const gx = x + 3 + rand() * (pw - 6);
      ctx.fillStyle = rand() > 0.5 ? 'rgba(0,0,0,0.22)' : 'rgba(210,190,165,0.06)';
      ctx.fillRect(gx, 0, 1 + rand() * 1.5, 512);
      bCtx.fillStyle = 'rgba(0,0,0,0.18)';
      bCtx.fillRect(gx, 0, 1, 512);
    }

    ctx.fillStyle = '#121212';
    ctx.fillRect(x + 10, 48, 3, 3);
    ctx.fillRect(x + pw - 13, 48, 3, 3);
    ctx.fillRect(x + 10, 310, 3, 3);
    ctx.fillRect(x + pw - 13, 310, 3, 3);
  }

  const map = finalizeTexture(cColor, true, anisotropy, 2, 2);
  const bumpMap = finalizeTexture(cBump, false, anisotropy, 2, 2);
  return { map, bumpMap };
}

function createRustedMetalTextures(anisotropy: number) {
  const [cColor, ctx] = makeCanvas(512, 512);
  const [cRough, rCtx] = makeCanvas(512, 512);
  const rand = seededNoise(505);

  ctx.fillStyle = '#383d42';
  ctx.fillRect(0, 0, 512, 512);
  rCtx.fillStyle = '#888888';
  rCtx.fillRect(0, 0, 512, 512);

  for (let x = 0; x < 512; x += 16) {
    ctx.fillStyle = 'rgba(0,0,0,0.24)';
    ctx.fillRect(x, 0, 6, 512);
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.fillRect(x + 6, 0, 4, 512);
  }

  for (let i = 0; i < 240; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 6 + rand() * 28;
    ctx.fillStyle = `rgba(${78 + Math.floor(rand() * 35)}, ${38 + Math.floor(rand() * 20)}, ${22 + Math.floor(rand() * 14)}, ${0.22 + rand() * 0.35})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    rCtx.fillStyle = `rgba(230, 230, 230, ${0.45 + rand() * 0.35})`;
    rCtx.beginPath();
    rCtx.arc(x, y, r, 0, Math.PI * 2);
    rCtx.fill();
  }

  const map = finalizeTexture(cColor, true, anisotropy, 2, 2);
  const roughnessMap = finalizeTexture(cRough, false, anisotropy, 2, 2);
  return { map, roughnessMap };
}

function createSlateRoofTextures(anisotropy: number) {
  const [cColor, ctx] = makeCanvas(512, 512);
  const [cBump, bCtx] = makeCanvas(512, 512);
  const rand = seededNoise(606);

  ctx.fillStyle = '#1b1f26';
  ctx.fillRect(0, 0, 512, 512);
  bCtx.fillStyle = '#252525';
  bCtx.fillRect(0, 0, 512, 512);

  const rows = 16;
  const cols = 12;
  const rh = 512 / rows;
  const cw = 512 / cols;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * cw + offset;
      const y = r * rh;
      const s = 28 + Math.floor(rand() * 22);
      ctx.fillStyle = `rgb(${s}, ${s + 3}, ${s + 8})`;
      ctx.fillRect(x + 1, y + 1, cw - 2, rh - 2);
      bCtx.fillStyle = `rgb(${150 + Math.floor(rand() * 55)}, ${150 + Math.floor(rand() * 55)}, ${150 + Math.floor(rand() * 55)})`;
      bCtx.fillRect(x + 2, y + 2, cw - 4, rh - 4);
    }
  }

  const map = finalizeTexture(cColor, true, anisotropy, 3, 3);
  const bumpMap = finalizeTexture(cBump, false, anisotropy, 3, 3);
  return { map, bumpMap };
}

/**
 * Deeply furrowed realistic conifer bark with mossy patches and vertical ridges.
 */
function createBarkTextures(anisotropy: number) {
  const [cColor, ctx] = makeCanvas(512, 512);
  const [cBump, bCtx] = makeCanvas(512, 512);
  const rand = seededNoise(707);

  ctx.fillStyle = '#221a14';
  ctx.fillRect(0, 0, 512, 512);
  bCtx.fillStyle = '#383838';
  bCtx.fillRect(0, 0, 512, 512);

  // Vertical bark fissures and plates
  for (let i = 0; i < 620; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const w = 3 + rand() * 9;
    const h = 28 + rand() * 95;
    const s = 22 + Math.floor(rand() * 34);
    const mossy = rand() > 0.86;
    ctx.fillStyle = mossy
      ? `rgb(${s - 4}, ${s + 12}, ${s - 2})`
      : `rgb(${s + 10}, ${s + 3}, ${s - 4})`;
    ctx.fillRect(x, y, w, h);

    const bv = 120 + Math.floor(rand() * 105);
    bCtx.fillStyle = `rgb(${bv}, ${bv}, ${bv})`;
    bCtx.fillRect(x + 1, y, Math.max(1, w - 2), h);
  }

  // Deep dark vertical bark cracks
  ctx.strokeStyle = 'rgba(6, 5, 4, 0.72)';
  bCtx.strokeStyle = 'rgba(10, 10, 10, 0.9)';
  for (let i = 0; i < 95; i++) {
    let x = rand() * 512;
    ctx.lineWidth = 1.5 + rand() * 2;
    bCtx.lineWidth = 2.5;
    ctx.beginPath();
    bCtx.beginPath();
    ctx.moveTo(x, 0);
    bCtx.moveTo(x, 0);
    for (let y = 32; y <= 512; y += 32) {
      x += (rand() - 0.5) * 8;
      ctx.lineTo(x, y);
      bCtx.lineTo(x, y);
    }
    ctx.stroke();
    bCtx.stroke();
  }

  const map = finalizeTexture(cColor, true, anisotropy, 2, 4);
  const bumpMap = finalizeTexture(cBump, false, anisotropy, 2, 4);
  return { map, bumpMap };
}

/**
 * Alpha-cutout realistic Pacific Northwest pine needle & spruce bough texture!
 * UVs map from inner trunk (v=1) to jagged drooping outer needle tips (v=0).
 */
function createPineNeedleTexture(anisotropy: number) {
  const [canvas, ctx] = makeCanvas(512, 512);
  const rand = seededNoise(818);

  ctx.clearRect(0, 0, 512, 512);

  // Dense inner core near top of UV (v=1 -> y=0) tapering into jagged overhanging fronds toward y=512
  for (let branch = 0; branch < 38; branch++) {
    const bx = (branch / 38) * 512 + (rand() - 0.5) * 14;
    const branchLen = 300 + rand() * 198;

    // Woody twig spine
    ctx.strokeStyle = 'rgba(34, 25, 18, 0.9)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(bx, 0);
    ctx.lineTo(bx + (rand() - 0.5) * 18, branchLen * 0.85);
    ctx.stroke();

    // Dense radiating pine needles along each frond
    const needles = 140;
    for (let n = 0; n < needles; n++) {
      const t = n / needles;
      const ny = t * branchLen;
      const spread = (1 - t * 0.62) * (24 + rand() * 22);
      const side = n % 2 === 0 ? 1 : -1;
      const nx = bx + (rand() - 0.5) * 8;
      const tipX = nx + side * spread * (0.6 + rand() * 0.55);
      const tipY = ny + 14 + rand() * 24;

      const light = 0.65 + (1 - t * 0.45) * 0.45 + rand() * 0.25;
      const r = Math.floor(19 * light);
      const g = Math.floor(38 * light);
      const b = Math.floor(24 * light);
      ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.96)`;
      ctx.lineWidth = 2.0 + rand() * 1.8;
      ctx.beginPath();
      ctx.moveTo(nx, ny);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();
    }
  }

  // Fill upper crown seam solid so no gaps show around the trunk
  const coreGrad = ctx.createLinearGradient(0, 0, 0, 170);
  coreGrad.addColorStop(0, 'rgba(18, 31, 21, 1.0)');
  coreGrad.addColorStop(0.7, 'rgba(20, 34, 23, 0.92)');
  coreGrad.addColorStop(1, 'rgba(20, 34, 23, 0)');
  ctx.fillStyle = coreGrad;
  ctx.fillRect(0, 0, 512, 170);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Alpha-cutout woodland fern / forest floor shrub card texture.
 */
function createFernTexture(anisotropy: number) {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rand = seededNoise(929);
  ctx.clearRect(0, 0, 256, 256);

  const fronds = 9;
  for (let f = 0; f < fronds; f++) {
    const angle = -Math.PI * 0.5 + ((f / (fronds - 1)) - 0.5) * 1.65;
    const len = 145 + rand() * 75;
    const sx = 128;
    const sy = 248;

    ctx.strokeStyle = 'rgba(28, 42, 24, 0.95)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    const ex = sx + Math.cos(angle) * len;
    const ey = sy + Math.sin(angle) * len;
    ctx.lineTo(ex, ey);
    ctx.stroke();

    const leaflets = 18;
    for (let l = 2; l < leaflets; l++) {
      const t = l / leaflets;
      const lx = sx + Math.cos(angle) * len * t;
      const ly = sy + Math.sin(angle) * len * t;
      const w = (1 - t * 0.72) * 20;
      const perpX = -Math.sin(angle);
      const perpY = Math.cos(angle);
      const shade = 24 + Math.floor(rand() * 22);
      ctx.strokeStyle = `rgba(${shade}, ${shade + 18}, ${shade - 4}, 0.95)`;
      ctx.lineWidth = 4.5 * (1 - t * 0.5);
      ctx.beginPath();
      ctx.moveTo(lx - perpX * w, ly - perpY * w);
      ctx.lineTo(lx + perpX * w, ly + perpY * w);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createRadialSpriteTexture(innerColor: string, midColor: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.42, midColor);
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createMaterialLibrary(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean,
): MaterialLibrary {
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const textures: THREE.Texture[] = [];
  const materials: THREE.Material[] = [];

  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const earth = createEarthTextures(anisotropy);
  trackTex(earth.map);
  trackTex(earth.roughnessMap);

  const asphaltMain = createAsphaltTextures(anisotropy, true);
  trackTex(asphaltMain.map);
  trackTex(asphaltMain.roughnessMap);
  trackTex(asphaltMain.bumpMap);

  const asphaltSide = createAsphaltTextures(anisotropy, false);
  trackTex(asphaltSide.map);
  trackTex(asphaltSide.roughnessMap);
  trackTex(asphaltSide.bumpMap);

  const gravel = createGravelTextures(anisotropy);
  trackTex(gravel.map);
  trackTex(gravel.bumpMap);

  const stone = createStoneTextures(anisotropy);
  trackTex(stone.map);
  trackTex(stone.bumpMap);

  const wood = createWoodTextures(anisotropy, false);
  trackTex(wood.map);
  trackTex(wood.bumpMap);

  const darkWoodTex = createWoodTextures(anisotropy, true);
  trackTex(darkWoodTex.map);
  trackTex(darkWoodTex.bumpMap);

  const rust = createRustedMetalTextures(anisotropy);
  trackTex(rust.map);
  trackTex(rust.roughnessMap);

  const slate = createSlateRoofTextures(anisotropy);
  trackTex(slate.map);
  trackTex(slate.bumpMap);

  const bark = createBarkTextures(anisotropy);
  trackTex(bark.map);
  trackTex(bark.bumpMap);

  const pineNeedleTex = trackTex(createPineNeedleTexture(anisotropy));
  const fernTex = trackTex(createFernTexture(anisotropy));

  const mistTex = trackTex(
    createRadialSpriteTexture('rgba(165, 184, 206, 0.22)', 'rgba(115, 134, 158, 0.08)'),
  );
  const sparkTex = trackTex(
    createRadialSpriteTexture('rgba(255, 210, 160, 1.0)', 'rgba(235, 65, 38, 0.72)'),
  );

  const ground = trackMat(
    new THREE.MeshStandardMaterial({
      map: earth.map,
      roughnessMap: earth.roughnessMap,
      roughness: 0.9,
      metalness: 0.04,
    }),
  );

  const asphaltMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: asphaltMain.map,
      roughnessMap: asphaltMain.roughnessMap,
      bumpMap: asphaltMain.bumpMap,
      bumpScale: 0.035,
      roughness: 0.56,
      metalness: 0.14,
      envMapIntensity: 0.55,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );

  const asphaltSideRoad = trackMat(
    new THREE.MeshStandardMaterial({
      map: asphaltSide.map,
      roughnessMap: asphaltSide.roughnessMap,
      bumpMap: asphaltSide.bumpMap,
      bumpScale: 0.04,
      roughness: 0.62,
      metalness: 0.12,
      envMapIntensity: 0.45,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );

  const gravelShoulder = trackMat(
    new THREE.MeshStandardMaterial({
      map: gravel.map,
      bumpMap: gravel.bumpMap,
      bumpScale: 0.05,
      roughness: 0.94,
      metalness: 0.03,
    }),
  );

  const concreteCurb = trackMat(
    new THREE.MeshStandardMaterial({
      map: stone.map,
      bumpMap: stone.bumpMap,
      bumpScale: 0.03,
      color: 0x7d838a,
      roughness: 0.86,
      metalness: 0.06,
    }),
  );

  const chapelStone = trackMat(
    new THREE.MeshStandardMaterial({
      map: stone.map,
      bumpMap: stone.bumpMap,
      bumpScale: 0.06,
      roughness: 0.88,
      metalness: 0.05,
    }),
  );

  const graveStone = trackMat(
    new THREE.MeshStandardMaterial({
      map: stone.map,
      bumpMap: stone.bumpMap,
      bumpScale: 0.04,
      color: 0xaab0b6,
      roughness: 0.9,
      metalness: 0.04,
    }),
  );

  const weatheredWood = trackMat(
    new THREE.MeshStandardMaterial({
      map: wood.map,
      bumpMap: wood.bumpMap,
      bumpScale: 0.05,
      roughness: 0.86,
      metalness: 0.03,
    }),
  );

  const darkWood = trackMat(
    new THREE.MeshStandardMaterial({
      map: darkWoodTex.map,
      bumpMap: darkWoodTex.bumpMap,
      bumpScale: 0.04,
      roughness: 0.88,
      metalness: 0.04,
    }),
  );

  const slateRoof = trackMat(
    new THREE.MeshStandardMaterial({
      map: slate.map,
      bumpMap: slate.bumpMap,
      bumpScale: 0.04,
      roughness: 0.72,
      metalness: 0.12,
    }),
  );

  const rustedMetal = trackMat(
    new THREE.MeshStandardMaterial({
      map: rust.map,
      roughnessMap: rust.roughnessMap,
      roughness: 0.75,
      metalness: 0.65,
    }),
  );

  const paintedSteel = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b444b,
      roughness: 0.42,
      metalness: 0.72,
      envMapIntensity: 0.55,
    }),
  );

  const wroughtIron = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1b1e22,
      roughness: 0.36,
      metalness: 0.84,
      envMapIntensity: 0.65,
    }),
  );

  const pineBark = trackMat(
    new THREE.MeshStandardMaterial({
      map: bark.map,
      bumpMap: bark.bumpMap,
      bumpScale: 0.08,
      roughness: 0.94,
      metalness: 0.02,
    }),
  );

  const pineFoliage = trackMat(
    new THREE.MeshStandardMaterial({
      map: pineNeedleTex,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      roughness: 0.86,
      metalness: 0.03,
    }),
  );

  const fernFoliage = trackMat(
    new THREE.MeshStandardMaterial({
      map: fernTex,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      roughness: 0.82,
      metalness: 0.02,
    }),
  );

  const windowDark = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x090d14,
      roughness: 0.16,
      metalness: 0.35,
      envMapIntensity: 0.6,
    }),
  );

  const windowGlass = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x1b2633,
      roughness: 0.12,
      metalness: 0.1,
      transmission: isSoftwareGl ? 0 : 0.45,
      transparent: true,
      opacity: isSoftwareGl ? 0.45 : 0.9,
      ior: 1.5,
      depthWrite: false,
    }),
  );

  const water = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x09131c,
      roughness: 0.14,
      metalness: 0.25,
      clearcoat: 0.85,
      clearcoatRoughness: 0.15,
      envMapIntensity: 0.6,
    }),
  );

  const mistSprite = trackMat(
    new THREE.SpriteMaterial({
      map: mistTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.35,
      fog: true,
    }),
  );

  const sparkSprite = trackMat(
    new THREE.SpriteMaterial({
      map: sparkTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.92,
      fog: false,
    }),
  );

  return {
    ground,
    asphalt: asphaltMat,
    asphaltSideRoad,
    gravelShoulder,
    concreteCurb,
    chapelStone,
    graveStone,
    weatheredWood,
    darkWood,
    slateRoof,
    rustedMetal,
    paintedSteel,
    wroughtIron,
    pineBark,
    pineFoliage,
    fernFoliage,
    windowDark,
    windowGlass,
    water,
    mistSprite,
    sparkSprite,
    dispose: () => {
      textures.forEach((t) => t.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
