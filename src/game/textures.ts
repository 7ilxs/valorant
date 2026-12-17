import * as THREE from 'three';

export interface ProceduralTextureSet {
  floorTexture: THREE.CanvasTexture;
  floorBump: THREE.CanvasTexture;
  floorRoughness: THREE.CanvasTexture;
  wallTexture: THREE.CanvasTexture;
  wallBump: THREE.CanvasTexture;
  wallRoughness: THREE.CanvasTexture;
  crateTexture: THREE.CanvasTexture;
  crateBump: THREE.CanvasTexture;
  crateRoughness: THREE.CanvasTexture;
  radianiteCrateTexture: THREE.CanvasTexture;
  woodTexture: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  smokePatternTexture: THREE.CanvasTexture;
  gunMetalTexture: THREE.CanvasTexture;
  gunMetalBump: THREE.CanvasTexture;
  carbonFiberTexture: THREE.CanvasTexture;
  walnutWoodTexture: THREE.CanvasTexture;
  tacticalFabricTexture: THREE.CanvasTexture;
  tacticalFabricBump: THREE.CanvasTexture;
  siteATexture: THREE.CanvasTexture;
  siteBTexture: THREE.CanvasTexture;
  siteCTexture: THREE.CanvasTexture;
  markNeedsUpdate: () => void;
  setAnisotropy: (anisotropy: number) => void;
  dispose: () => void;
}

function configureTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(4, Math.max(1, anisotropy));
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.userData.sharedCache = true;
  tex.needsUpdate = true;
  return tex;
}

function seededRand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const rand = seededRand(202607);

  // 1. Tactical Stone Paving Floor (Clean VALORANT readability + subtle bevel mortar)
  const floorCanvas = document.createElement('canvas');
  floorCanvas.width = 512;
  floorCanvas.height = 512;
  const fCtx = floorCanvas.getContext('2d')!;
  fCtx.fillStyle = '#d3cbbd';
  fCtx.fillRect(0, 0, 512, 512);

  const floorBumpCanvas = document.createElement('canvas');
  floorBumpCanvas.width = 512;
  floorBumpCanvas.height = 512;
  const fbCtx = floorBumpCanvas.getContext('2d')!;
  fbCtx.fillStyle = '#9a9a9a';
  fbCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 4800; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const v = 192 + Math.floor(rand() * 34);
    fCtx.fillStyle = `rgb(${v},${v - 4},${v - 11})`;
    fCtx.fillRect(x, y, 2, 2);

    const b = 128 + Math.floor(rand() * 44);
    fbCtx.fillStyle = `rgb(${b},${b},${b})`;
    fbCtx.fillRect(x, y, 2, 2);
  }

  const floorRoughCanvas = document.createElement('canvas');
  floorRoughCanvas.width = 512;
  floorRoughCanvas.height = 512;
  const frCtx = floorRoughCanvas.getContext('2d')!;
  frCtx.fillStyle = '#d4d4d4';
  frCtx.fillRect(0, 0, 512, 512);

  // Stylized Ashlar Stone / Courtyard Tile Slabs with specular grout & beveled highlights
  const slabs = [
    [0, 0, 256, 128],
    [256, 0, 256, 128],
    [0, 128, 128, 128],
    [128, 128, 256, 128],
    [384, 128, 128, 128],
    [0, 256, 256, 128],
    [256, 256, 256, 128],
    [0, 384, 128, 128],
    [128, 384, 256, 128],
    [384, 384, 128, 128],
  ];
  slabs.forEach(([sx, sy, sw, sh], idx) => {
    const shade = idx % 2 === 0 ? 'rgba(255,252,245,0.08)' : 'rgba(55,50,44,0.07)';
    fCtx.fillStyle = shade;
    fCtx.fillRect(sx + 3, sy + 3, sw - 6, sh - 6);
    // Subtle sunlit top-left bevel highlight on tile edge
    fCtx.strokeStyle = 'rgba(255, 250, 240, 0.22)';
    fCtx.lineWidth = 2;
    fCtx.beginPath();
    fCtx.moveTo(sx + 2, sy + sh - 2);
    fCtx.lineTo(sx + 2, sy + 2);
    fCtx.lineTo(sx + sw - 2, sy + 2);
    fCtx.stroke();

    fCtx.strokeStyle = 'rgba(52, 46, 40, 0.34)';
    fCtx.lineWidth = 3;
    fCtx.strokeRect(sx, sy, sw, sh);

    fbCtx.strokeStyle = '#2d2d2d';
    fbCtx.lineWidth = 5;
    fbCtx.strokeRect(sx, sy, sw, sh);

    // Tile interiors slightly smoother than rough matte mortar seams
    const rVal = idx % 2 === 0 ? 182 : 204;
    frCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
    frCtx.fillRect(sx + 4, sy + 4, sw - 8, sh - 8);
    frCtx.strokeStyle = '#f2f2f2';
    frCtx.lineWidth = 5;
    frCtx.strokeRect(sx, sy, sw, sh);
  });

  // 2. Crisp VALORANT Architectural Stucco & Concrete Wall + Trim
  const wallCanvas = document.createElement('canvas');
  wallCanvas.width = 512;
  wallCanvas.height = 512;
  const wCtx = wallCanvas.getContext('2d')!;
  const wallGrad = wCtx.createLinearGradient(0, 0, 0, 512);
  wallGrad.addColorStop(0, '#ebe2d2');
  wallGrad.addColorStop(0.7, '#dfd4bf');
  wallGrad.addColorStop(0.72, '#695d52');
  wallGrad.addColorStop(1, '#443b34');
  wCtx.fillStyle = wallGrad;
  wCtx.fillRect(0, 0, 512, 512);

  const wallBumpCanvas = document.createElement('canvas');
  wallBumpCanvas.width = 512;
  wallBumpCanvas.height = 512;
  const wbCtx = wallBumpCanvas.getContext('2d')!;
  wbCtx.fillStyle = '#888888';
  wbCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 3600; i++) {
    const x = rand() * 512;
    const y = rand() * 365;
    wCtx.fillStyle = `rgba(55, 45, 36, ${rand() * 0.06})`;
    wCtx.fillRect(x, y, 3, 2);
    const bv = 120 + Math.floor(rand() * 36);
    wbCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    wbCtx.fillRect(x, y, 2, 2);
  }

  // Architectural concrete pour seams, formwork tie holes, trim panels & base plinth
  const wallRoughCanvas = document.createElement('canvas');
  wallRoughCanvas.width = 512;
  wallRoughCanvas.height = 512;
  const wrCtx = wallRoughCanvas.getContext('2d')!;
  wrCtx.fillStyle = '#cfcfcf';
  wrCtx.fillRect(0, 0, 512, 512);

  wCtx.strokeStyle = 'rgba(72, 62, 54, 0.30)';
  wCtx.lineWidth = 3;
  wCtx.strokeRect(14, 14, 230, 342);
  wCtx.strokeRect(268, 14, 230, 342);
  // Subtle concrete horizontal pour joint + formwork anchor recesses
  wCtx.strokeStyle = 'rgba(58, 50, 44, 0.22)';
  wCtx.lineWidth = 2;
  wCtx.beginPath();
  wCtx.moveTo(0, 184);
  wCtx.lineTo(512, 184);
  wCtx.stroke();
  const tiePts = [
    [48, 58], [210, 58], [302, 58], [464, 58],
    [48, 308], [210, 308], [302, 308], [464, 308],
  ];
  for (const [tx, ty] of tiePts) {
    wCtx.fillStyle = 'rgba(42, 36, 32, 0.38)';
    wCtx.beginPath();
    wCtx.arc(tx, ty, 4, 0, Math.PI * 2);
    wCtx.fill();
    wbCtx.fillStyle = '#303030';
    wbCtx.beginPath();
    wbCtx.arc(tx, ty, 5, 0, Math.PI * 2);
    wbCtx.fill();
  }

  wCtx.fillStyle = '#a8473b';
  wCtx.fillRect(0, 366, 512, 12);
  wrCtx.fillStyle = '#929292'; // Accent stripe slightly satin
  wrCtx.fillRect(0, 366, 512, 12);
  wrCtx.fillStyle = '#e5e5e5'; // Lower stone plinth rougher
  wrCtx.fillRect(0, 378, 512, 134);

  wbCtx.strokeStyle = '#484848';
  wbCtx.lineWidth = 4;
  wbCtx.strokeRect(14, 14, 230, 342);
  wbCtx.strokeRect(268, 14, 230, 342);
  wbCtx.fillStyle = '#d4d4d4';
  wbCtx.fillRect(0, 366, 512, 12);

  // 3. Kingdom Industries Corrugated Steel Container / Cargo Crate + Bump + Roughness
  const crateCanvas = document.createElement('canvas');
  crateCanvas.width = 256;
  crateCanvas.height = 256;
  const cCtx = crateCanvas.getContext('2d')!;
  cCtx.fillStyle = '#1b2636';
  cCtx.fillRect(0, 0, 256, 256);

  cCtx.fillStyle = '#273549';
  cCtx.fillRect(16, 16, 224, 224);

  const crateBumpCanvas = document.createElement('canvas');
  crateBumpCanvas.width = 256;
  crateBumpCanvas.height = 256;
  const cbCtx = crateBumpCanvas.getContext('2d')!;
  cbCtx.fillStyle = '#707070';
  cbCtx.fillRect(0, 0, 256, 256);

  const crateRoughCanvas = document.createElement('canvas');
  crateRoughCanvas.width = 256;
  crateRoughCanvas.height = 256;
  const crCtx = crateRoughCanvas.getContext('2d')!;
  crCtx.fillStyle = '#828282';
  crCtx.fillRect(0, 0, 256, 256);

  // Corrugated vertical container ribs & panel seams
  for (let rx = 24; rx <= 228; rx += 18) {
    cCtx.fillStyle = '#33455e';
    cCtx.fillRect(rx, 20, 7, 216);
    cCtx.fillStyle = '#17202e';
    cCtx.fillRect(rx + 7, 20, 4, 216);
    cbCtx.fillStyle = '#c0c0c0';
    cbCtx.fillRect(rx, 20, 7, 216);
    cbCtx.fillStyle = '#3a3a3a';
    cbCtx.fillRect(rx + 7, 20, 4, 216);
    crCtx.fillStyle = '#626262';
    crCtx.fillRect(rx, 20, 7, 216);
  }

  // Diagonal structural X-ribs
  cCtx.strokeStyle = '#3e516b';
  cCtx.lineWidth = 11;
  cCtx.beginPath();
  cCtx.moveTo(22, 22);
  cCtx.lineTo(234, 234);
  cCtx.moveTo(234, 22);
  cCtx.lineTo(22, 234);
  cCtx.stroke();

  // Horizontal locking bar + Teal Kingdom accent
  cCtx.fillStyle = '#0f172a';
  cCtx.fillRect(18, 108, 220, 40);
  cCtx.fillStyle = '#14b8a6';
  cCtx.fillRect(34, 122, 188, 10);

  // Corner Hazard Stripes & Rivets
  cCtx.fillStyle = '#f59e0b';
  cCtx.fillRect(16, 16, 24, 6);
  cCtx.fillRect(216, 16, 24, 6);
  cCtx.fillRect(16, 234, 24, 6);
  cCtx.fillRect(216, 234, 24, 6);

  cCtx.strokeStyle = '#475569';
  cCtx.lineWidth = 12;
  cCtx.strokeRect(6, 6, 244, 244);

  // Corner industrial bolts on frame
  for (let b = 26; b <= 230; b += 40) {
    for (const [bx, by] of [[b, 8], [b, 248], [8, b], [248, b]]) {
      cCtx.fillStyle = '#64748b';
      cCtx.beginPath();
      cCtx.arc(bx, by, 2.5, 0, Math.PI * 2);
      cCtx.fill();
      cbCtx.fillStyle = '#f0f0f0';
      cbCtx.beginPath();
      cbCtx.arc(bx, by, 3, 0, Math.PI * 2);
      cbCtx.fill();
    }
  }

  cbCtx.strokeStyle = '#d4d4d4';
  cbCtx.lineWidth = 12;
  cbCtx.beginPath();
  cbCtx.moveTo(22, 22);
  cbCtx.lineTo(234, 234);
  cbCtx.moveTo(234, 22);
  cbCtx.lineTo(22, 234);
  cbCtx.stroke();
  cbCtx.strokeRect(6, 6, 244, 244);
  cbCtx.fillStyle = '#e8e8e8';
  cbCtx.fillRect(18, 108, 220, 40);

  // 3b. Iconic VALORANT Emerald Radianite Crate ('K' Emblem + Glowing Core Slit)
  const radCanvas = document.createElement('canvas');
  radCanvas.width = 256;
  radCanvas.height = 256;
  const rCtx = radCanvas.getContext('2d')!;
  rCtx.fillStyle = '#0d4f49';
  rCtx.fillRect(0, 0, 256, 256);
  rCtx.fillStyle = '#11695f';
  rCtx.fillRect(18, 18, 220, 220);

  // Glowing Radianite Core Window
  rCtx.fillStyle = '#071f1d';
  rCtx.fillRect(92, 34, 72, 188);
  const radGrad = rCtx.createLinearGradient(104, 0, 152, 0);
  radGrad.addColorStop(0, '#0d9488');
  radGrad.addColorStop(0.5, '#5eead4');
  radGrad.addColorStop(1, '#0d9488');
  rCtx.fillStyle = radGrad;
  rCtx.fillRect(108, 44, 40, 168);

  // Horizontal Cage Bars over Core
  rCtx.fillStyle = '#1e293b';
  for (let y = 56; y <= 196; y += 34) {
    rCtx.fillRect(88, y, 80, 9);
  }
  // Caution border
  rCtx.strokeStyle = '#1f2937';
  rCtx.lineWidth = 14;
  rCtx.strokeRect(7, 7, 242, 242);
  rCtx.fillStyle = '#facc15';
  rCtx.fillRect(22, 22, 26, 8);
  rCtx.fillRect(208, 22, 26, 8);

  // 4. Timber / Hardwood Crate with Grain, Reinforced Edge Framing & Corner Brackets + Bump
  const woodCanvas = document.createElement('canvas');
  woodCanvas.width = 256;
  woodCanvas.height = 256;
  const tCtx = woodCanvas.getContext('2d')!;
  const woodBumpCanvas = document.createElement('canvas');
  woodBumpCanvas.width = 256;
  woodBumpCanvas.height = 256;
  const tbCtx = woodBumpCanvas.getContext('2d')!;

  tCtx.fillStyle = '#8a5d3e';
  tCtx.fillRect(0, 0, 256, 256);
  tbCtx.fillStyle = '#787878';
  tbCtx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 32) {
    tCtx.fillStyle = y % 64 === 0 ? '#794f33' : '#926344';
    tCtx.fillRect(0, y, 256, 30);
    // Fine organic wood grain streaks along each plank
    for (let g = 0; g < 12; g++) {
      const gy = y + 2 + rand() * 26;
      tCtx.strokeStyle = g % 2 === 0 ? 'rgba(50,28,14,0.22)' : 'rgba(178,132,92,0.16)';
      tCtx.lineWidth = 1 + rand() * 1.4;
      tCtx.beginPath();
      tCtx.moveTo(0, gy);
      tCtx.bezierCurveTo(85, gy + (rand() - 0.5) * 5, 170, gy + (rand() - 0.5) * 5, 256, gy);
      tCtx.stroke();
      tbCtx.strokeStyle = g % 2 === 0 ? '#606060' : '#969696';
      tbCtx.lineWidth = 1;
      tbCtx.beginPath();
      tbCtx.moveTo(0, gy);
      tbCtx.lineTo(256, gy);
      tbCtx.stroke();
    }
    // Deep plank seam groove
    tCtx.fillStyle = '#402614';
    tCtx.fillRect(0, y + 29, 256, 3);
    tbCtx.fillStyle = '#242424';
    tbCtx.fillRect(0, y + 29, 256, 3);
  }
  // Raised reinforced outer timber frame + diagonal cross-brace
  tCtx.strokeStyle = '#603d24';
  tCtx.lineWidth = 18;
  tCtx.strokeRect(9, 9, 238, 238);
  tCtx.strokeStyle = '#6e462a';
  tCtx.lineWidth = 14;
  tCtx.beginPath();
  tCtx.moveTo(18, 18);
  tCtx.lineTo(238, 238);
  tCtx.stroke();

  // Steel reinforced corner brackets & nail heads
  tCtx.fillStyle = '#2a3340';
  const corners = [[0, 0], [224, 0], [0, 224], [224, 224]];
  for (const [cx, cy] of corners) {
    tCtx.fillRect(cx, cy, 32, 10);
    tCtx.fillRect(cx, cy, 10, 32);
    tbCtx.fillStyle = '#ededed';
    tbCtx.fillRect(cx, cy, 32, 10);
    tbCtx.fillRect(cx, cy, 10, 32);
  }
  tbCtx.strokeStyle = '#d0d0d0';
  tbCtx.lineWidth = 18;
  tbCtx.strokeRect(9, 9, 238, 238);
  tbCtx.lineWidth = 14;
  tbCtx.beginPath();
  tbCtx.moveTo(18, 18);
  tbCtx.lineTo(238, 238);
  tbCtx.stroke();

  // 4b. Swirling VALORANT Hollow Smoke Dome Pattern Texture
  const smokeCanvas = document.createElement('canvas');
  smokeCanvas.width = 256;
  smokeCanvas.height = 256;
  const sCtx = smokeCanvas.getContext('2d')!;
  sCtx.fillStyle = '#9db4c8';
  sCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 48; i++) {
    const sx = rand() * 256;
    const sy = rand() * 256;
    const sr = 24 + rand() * 48;
    const sg = sCtx.createRadialGradient(sx, sy, 2, sx, sy, sr);
    const bright = i % 2 === 0;
    sg.addColorStop(0, bright ? 'rgba(235, 248, 255, 0.34)' : 'rgba(22, 34, 52, 0.36)');
    sg.addColorStop(1, 'rgba(0, 0, 0, 0)');
    sCtx.fillStyle = sg;
    sCtx.beginPath();
    sCtx.arc(sx, sy, sr, 0, Math.PI * 2);
    sCtx.fill();
  }
  // Subtle geometric energy rings across the smoke exterior (authentic VALORANT dome aesthetic)
  sCtx.strokeStyle = 'rgba(224, 242, 254, 0.22)';
  sCtx.lineWidth = 2;
  for (let y = 32; y < 256; y += 48) {
    sCtx.beginPath();
    sCtx.moveTo(0, y);
    sCtx.bezierCurveTo(85, y - 14, 170, y + 14, 256, y);
    sCtx.stroke();
  }

  // 5. Brushed Gunmetal Alloy & Machining Lines (Weapons)
  const gmCanvas = document.createElement('canvas');
  gmCanvas.width = 256;
  gmCanvas.height = 256;
  const gCtx = gmCanvas.getContext('2d')!;
  gCtx.fillStyle = '#253142';
  gCtx.fillRect(0, 0, 256, 256);
  const gmBumpCanvas = document.createElement('canvas');
  gmBumpCanvas.width = 256;
  gmBumpCanvas.height = 256;
  const gmbCtx = gmBumpCanvas.getContext('2d')!;
  gmbCtx.fillStyle = '#808080';
  gmbCtx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 2) {
    const alpha = 0.04 + rand() * 0.06;
    gCtx.fillStyle = `rgba(255,255,255,${alpha})`;
    gCtx.fillRect(0, y, 256, 1);
    const bv = 115 + Math.floor(rand() * 35);
    gmbCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    gmbCtx.fillRect(0, y, 256, 1);
  }
  // Machined seam & vent slots
  gCtx.strokeStyle = '#111827';
  gCtx.lineWidth = 2;
  gCtx.strokeRect(12, 12, 232, 232);
  gCtx.fillStyle = '#0f172a';
  for (let i = 0; i < 4; i++) {
    gCtx.fillRect(42 + i * 22, 118, 12, 20);
    gmbCtx.fillStyle = '#202020';
    gmbCtx.fillRect(42 + i * 22, 118, 12, 20);
  }

  // 6. Woven Carbon Fiber Polymer (Phantom / Spectre / Gloves)
  const cfCanvas = document.createElement('canvas');
  cfCanvas.width = 128;
  cfCanvas.height = 128;
  const cfCtx = cfCanvas.getContext('2d')!;
  cfCtx.fillStyle = '#0e141f';
  cfCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 8) {
    for (let x = 0; x < 128; x += 8) {
      cfCtx.fillStyle = (x + y) % 16 === 0 ? '#182233' : '#101826';
      cfCtx.fillRect(x, y, 7, 4);
      cfCtx.fillStyle = '#090d14';
      cfCtx.fillRect(x, y + 4, 4, 4);
    }
  }

  // 7. Laminated Walnut Wood Grain (Vandal & Sheriff Grip)
  const walCanvas = document.createElement('canvas');
  walCanvas.width = 256;
  walCanvas.height = 256;
  const wlCtx = walCanvas.getContext('2d')!;
  wlCtx.fillStyle = '#6b3e22';
  wlCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) {
    const y = rand() * 256;
    wlCtx.strokeStyle = i % 2 === 0 ? 'rgba(42, 21, 9, 0.35)' : 'rgba(138, 88, 52, 0.28)';
    wlCtx.lineWidth = 2 + rand() * 3;
    wlCtx.beginPath();
    wlCtx.moveTo(0, y);
    wlCtx.bezierCurveTo(85, y + (rand() - 0.5) * 16, 170, y + (rand() - 0.5) * 16, 256, y);
    wlCtx.stroke();
  }

  // 8. Tactical Ripstop / Kevlar Weave (Agent Clothing & 1P Sleeves)
  const fabCanvas = document.createElement('canvas');
  fabCanvas.width = 128;
  fabCanvas.height = 128;
  const fb2Ctx = fabCanvas.getContext('2d')!;
  fb2Ctx.fillStyle = '#e5e7eb';
  fb2Ctx.fillRect(0, 0, 128, 128);
  const fabBumpCanvas = document.createElement('canvas');
  fabBumpCanvas.width = 128;
  fabBumpCanvas.height = 128;
  const fbbCtx = fabBumpCanvas.getContext('2d')!;
  fbbCtx.fillStyle = '#808080';
  fbbCtx.fillRect(0, 0, 128, 128);

  fb2Ctx.strokeStyle = 'rgba(0,0,0,0.08)';
  fb2Ctx.lineWidth = 1;
  fbbCtx.strokeStyle = '#606060';
  fbbCtx.lineWidth = 1;
  for (let p = 0; p < 128; p += 8) {
    fb2Ctx.beginPath();
    fb2Ctx.moveTo(p, 0);
    fb2Ctx.lineTo(p, 128);
    fb2Ctx.moveTo(0, p);
    fb2Ctx.lineTo(128, p);
    fb2Ctx.stroke();

    fbbCtx.beginPath();
    fbbCtx.moveTo(p, 0);
    fbbCtx.lineTo(p, 128);
    fbbCtx.moveTo(0, p);
    fbbCtx.lineTo(128, p);
    fbbCtx.stroke();
  }

  // 9. Site Floor Decals ('A' / 'B' / 'C')
  const makeSiteDecal = (letter: 'A' | 'B' | 'C', accent: string) => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, 512, 512);

    ctx.strokeStyle = accent;
    ctx.lineWidth = 12;
    ctx.setLineDash([28, 14]);
    ctx.strokeRect(20, 20, 472, 472);
    ctx.setLineDash([]);

    ctx.fillStyle = accent;
    const bLen = 68;
    const bThick = 14;
    ctx.fillRect(12, 12, bLen, bThick);
    ctx.fillRect(12, 12, bThick, bLen);
    ctx.fillRect(512 - 12 - bLen, 12, bLen, bThick);
    ctx.fillRect(512 - 12 - bThick, 12, bThick, bLen);
    ctx.fillRect(12, 512 - 12 - bThick, bLen, bThick);
    ctx.fillRect(12, 512 - 12 - bLen, bThick, bLen);
    ctx.fillRect(512 - 12 - bLen, 512 - 12 - bThick, bLen, bThick);
    ctx.fillRect(512 - 12 - bThick, 512 - 12 - bLen, bThick, bLen);

    ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.beginPath();
    ctx.arc(256, 256, 126, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = accent;
    ctx.font = 'bold 180px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(letter, 256, 266);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(4, Math.max(1, maxAnisotropy));
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.userData.sharedCache = true;
    tex.needsUpdate = true;
    return tex;
  };

  const floorTexture = configureTexture(floorCanvas, maxAnisotropy, 16, 14, true);
  const floorBump = configureTexture(floorBumpCanvas, maxAnisotropy, 16, 14, false);
  const floorRoughness = configureTexture(floorRoughCanvas, maxAnisotropy, 16, 14, false);
  const wallTexture = configureTexture(wallCanvas, maxAnisotropy, 2, 1, true);
  const wallBump = configureTexture(wallBumpCanvas, maxAnisotropy, 2, 1, false);
  const wallRoughness = configureTexture(wallRoughCanvas, maxAnisotropy, 2, 1, false);
  const crateTexture = configureTexture(crateCanvas, maxAnisotropy, 1, 1, true);
  const crateBump = configureTexture(crateBumpCanvas, maxAnisotropy, 1, 1, false);
  const crateRoughness = configureTexture(crateRoughCanvas, maxAnisotropy, 1, 1, false);
  const radianiteCrateTexture = configureTexture(radCanvas, maxAnisotropy, 1, 1, true);
  const woodTexture = configureTexture(woodCanvas, maxAnisotropy, 1, 1, true);
  const woodBump = configureTexture(woodBumpCanvas, maxAnisotropy, 1, 1, false);
  const smokePatternTexture = configureTexture(smokeCanvas, maxAnisotropy, 2, 2, true);
  const gunMetalTexture = configureTexture(gmCanvas, maxAnisotropy, 2, 1, true);
  const gunMetalBump = configureTexture(gmBumpCanvas, maxAnisotropy, 2, 1, false);
  const carbonFiberTexture = configureTexture(cfCanvas, maxAnisotropy, 3, 2, true);
  const walnutWoodTexture = configureTexture(walCanvas, maxAnisotropy, 1, 1, true);
  const tacticalFabricTexture = configureTexture(fabCanvas, maxAnisotropy, 4, 4, true);
  const tacticalFabricBump = configureTexture(fabBumpCanvas, maxAnisotropy, 4, 4, false);
  const siteATexture = makeSiteDecal('A', 'rgba(255, 70, 85, 0.92)');
  const siteBTexture = makeSiteDecal('B', 'rgba(20, 184, 166, 0.92)');
  const siteCTexture = makeSiteDecal('C', 'rgba(250, 204, 21, 0.92)');

  const allTextures: THREE.CanvasTexture[] = [
    floorTexture,
    floorBump,
    floorRoughness,
    wallTexture,
    wallBump,
    wallRoughness,
    crateTexture,
    crateBump,
    crateRoughness,
    radianiteCrateTexture,
    woodTexture,
    woodBump,
    smokePatternTexture,
    gunMetalTexture,
    gunMetalBump,
    carbonFiberTexture,
    walnutWoodTexture,
    tacticalFabricTexture,
    tacticalFabricBump,
    siteATexture,
    siteBTexture,
    siteCTexture,
  ];

  return {
    floorTexture,
    floorBump,
    floorRoughness,
    wallTexture,
    wallBump,
    wallRoughness,
    crateTexture,
    crateBump,
    crateRoughness,
    radianiteCrateTexture,
    woodTexture,
    woodBump,
    smokePatternTexture,
    gunMetalTexture,
    gunMetalBump,
    carbonFiberTexture,
    walnutWoodTexture,
    tacticalFabricTexture,
    tacticalFabricBump,
    siteATexture,
    siteBTexture,
    siteCTexture,
    markNeedsUpdate: () => {
      for (const t of allTextures) {
        t.needsUpdate = true;
      }
    },
    setAnisotropy: (aniso: number) => {
      const capped = Math.min(4, Math.max(1, aniso));
      for (const t of allTextures) {
        if (t.anisotropy !== capped) {
          t.anisotropy = capped;
          t.needsUpdate = true;
        }
      }
    },
    dispose: () => {
      for (const t of allTextures) {
        t.dispose();
      }
    },
  };
}
