import * as THREE from 'three';

export interface ShaftTextures {
  diamondPlateMap: THREE.CanvasTexture;
  concreteFloorMap: THREE.CanvasTexture;
  wallPanelMap: THREE.CanvasTexture;
  mineFloorMap: THREE.CanvasTexture;
  mineWallMap: THREE.CanvasTexture;
  hazardStripeMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  particleMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeColorTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  rx = 1,
  ry = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  if (rx !== 1 || ry !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(rx, ry);
  }
  tex.needsUpdate = true;
  return tex;
}

export function createShaftTextures(maxAnisotropy: number): ShaftTextures {
  const aniso = Math.max(1, Math.min(maxAnisotropy, 4));

  // 1. Ornate Hotel Elevator Parquet & Brass Medallion Deck
  const dpCanvas = document.createElement('canvas');
  dpCanvas.width = 256;
  dpCanvas.height = 256;
  const dpCtx = dpCanvas.getContext('2d')!;
  dpCtx.fillStyle = '#361a12';
  dpCtx.fillRect(0, 0, 256, 256);
  // Subtle wood planks
  for (let y = 0; y < 256; y += 32) {
    dpCtx.fillStyle = (y / 32) % 2 === 0 ? '#3f1f16' : '#311710';
    dpCtx.fillRect(0, y, 256, 30);
    dpCtx.fillStyle = 'rgba(0,0,0,0.35)';
    dpCtx.fillRect(0, y + 30, 256, 2);
  }
  // Crimson velvet center runner + gold border
  dpCtx.fillStyle = '#5c1420';
  dpCtx.fillRect(28, 28, 200, 200);
  dpCtx.strokeStyle = '#c89b44';
  dpCtx.lineWidth = 4;
  dpCtx.strokeRect(26, 26, 204, 204);
  dpCtx.strokeStyle = 'rgba(200, 155, 68, 0.45)';
  dpCtx.lineWidth = 2;
  dpCtx.strokeRect(38, 38, 180, 180);
  const diamondPlateMap = makeColorTexture(dpCanvas, aniso, 1, 1);

  // 2. Luxury Hotel Burgundy & Gold Geometric Carpet
  const cfCanvas = document.createElement('canvas');
  cfCanvas.width = 512;
  cfCanvas.height = 512;
  const cfCtx = cfCanvas.getContext('2d')!;
  cfCtx.fillStyle = '#47121b';
  cfCtx.fillRect(0, 0, 512, 512);

  // Repeating hotel diamond trellis pattern
  cfCtx.strokeStyle = '#9e7634';
  cfCtx.lineWidth = 4;
  const step = 128;
  for (let r = -1; r <= 4; r++) {
    for (let c = -1; c <= 4; c++) {
      const cx = c * step + step / 2;
      const cy = r * step + step / 2;
      cfCtx.beginPath();
      cfCtx.moveTo(cx, cy - 48);
      cfCtx.lineTo(cx + 48, cy);
      cfCtx.lineTo(cx, cy + 48);
      cfCtx.lineTo(cx - 48, cy);
      cfCtx.closePath();
      cfCtx.stroke();

      cfCtx.fillStyle = '#2d0a10';
      cfCtx.beginPath();
      cfCtx.arc(cx, cy, 16, 0, Math.PI * 2);
      cfCtx.fill();

      cfCtx.fillStyle = '#b98d42';
      cfCtx.beginPath();
      cfCtx.arc(cx, cy, 6, 0, Math.PI * 2);
      cfCtx.fill();
    }
  }
  // Subtle carpet border trim
  cfCtx.strokeStyle = 'rgba(201, 152, 70, 0.32)';
  cfCtx.lineWidth = 6;
  cfCtx.strokeRect(10, 10, 492, 492);
  // Fabric weave texture
  for (let i = 0; i < 1800; i++) {
    cfCtx.fillStyle =
      Math.random() > 0.5 ? 'rgba(255,230,200,0.03)' : 'rgba(10,0,4,0.18)';
    cfCtx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  const concreteFloorMap = makeColorTexture(cfCanvas, aniso, 1, 1);

  // 3. Hotel Striped Wallpaper + Brass Chair Rail + Mahogany Wainscoting
  const wpCanvas = document.createElement('canvas');
  wpCanvas.width = 256;
  wpCanvas.height = 256;
  const wpCtx = wpCanvas.getContext('2d')!;
  // Upper damask-striped wallpaper
  wpCtx.fillStyle = '#361920';
  wpCtx.fillRect(0, 0, 256, 168);
  for (let x = 0; x < 256; x += 32) {
    wpCtx.fillStyle = (x / 32) % 2 === 0 ? '#421e26' : '#2d1319';
    wpCtx.fillRect(x, 0, 16, 168);
    wpCtx.fillStyle = 'rgba(205, 160, 82, 0.14)';
    wpCtx.fillRect(x + 15, 0, 2, 168);
  }
  // Crown molding at top
  wpCtx.fillStyle = '#24120c';
  wpCtx.fillRect(0, 0, 256, 14);
  wpCtx.fillStyle = '#b8893a';
  wpCtx.fillRect(0, 14, 256, 4);

  // Brass chair rail molding
  wpCtx.fillStyle = '#c89b44';
  wpCtx.fillRect(0, 164, 256, 7);

  // Lower mahogany wood wainscoting
  wpCtx.fillStyle = '#351b11';
  wpCtx.fillRect(0, 171, 256, 85);
  for (let x = 8; x < 256; x += 64) {
    wpCtx.strokeStyle = '#4e2a1b';
    wpCtx.lineWidth = 3;
    wpCtx.strokeRect(x, 180, 48, 60);
    wpCtx.strokeStyle = '#1e0e08';
    wpCtx.lineWidth = 2;
    wpCtx.strokeRect(x + 3, 183, 42, 54);
  }
  // Baseboard
  wpCtx.fillStyle = '#1c0e09';
  wpCtx.fillRect(0, 244, 256, 12);
  const wallPanelMap = makeColorTexture(wpCanvas, aniso, 1, 1);

  // 4. Brass & Mahogany Ornate Gate Trim
  const hzCanvas = document.createElement('canvas');
  hzCanvas.width = 256;
  hzCanvas.height = 64;
  const hzCtx = hzCanvas.getContext('2d')!;
  hzCtx.fillStyle = '#2e160d';
  hzCtx.fillRect(0, 0, 256, 64);
  hzCtx.strokeStyle = '#d4a348';
  hzCtx.lineWidth = 4;
  hzCtx.strokeRect(4, 4, 248, 56);
  for (let x = 16; x < 256; x += 32) {
    hzCtx.fillStyle = '#b98937';
    hzCtx.fillRect(x, 8, 6, 48);
  }
  const hazardStripeMap = makeColorTexture(hzCanvas, aniso, 2, 1);

  // 5. Soft Radial Contact Shadow
  const shCanvas = document.createElement('canvas');
  shCanvas.width = 128;
  shCanvas.height = 128;
  const shCtx = shCanvas.getContext('2d')!;
  const shGrad = shCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
  shGrad.addColorStop(0, 'rgba(6, 3, 4, 0.78)');
  shGrad.addColorStop(0.55, 'rgba(6, 3, 4, 0.35)');
  shGrad.addColorStop(1, 'rgba(6, 3, 4, 0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadowMap = new THREE.CanvasTexture(shCanvas);
  contactShadowMap.colorSpace = THREE.SRGBColorSpace;
  contactShadowMap.needsUpdate = true;

  // 6. Soft Spark / Glow Particle Sprite
  const pCanvas = document.createElement('canvas');
  pCanvas.width = 64;
  pCanvas.height = 64;
  const pCtx = pCanvas.getContext('2d')!;
  const pGrad = pCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  pGrad.addColorStop(0, 'rgba(255,255,255,1)');
  pGrad.addColorStop(0.45, 'rgba(255,255,255,0.8)');
  pGrad.addColorStop(1, 'rgba(255,255,255,0)');
  pCtx.fillStyle = pGrad;
  pCtx.fillRect(0, 0, 64, 64);
  const particleMap = new THREE.CanvasTexture(pCanvas);
  particleMap.colorSpace = THREE.SRGBColorSpace;
  particleMap.needsUpdate = true;

  // 7. Chapter 2 THE MINE: Damp Slate Stone & Wooden Minecart Rail Sleepers
  const mfCanvas = document.createElement('canvas');
  mfCanvas.width = 512;
  mfCanvas.height = 512;
  const mfCtx = mfCanvas.getContext('2d')!;
  mfCtx.fillStyle = '#1e2228';
  mfCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2400; i++) {
    const shade = 24 + Math.floor(Math.random() * 24);
    mfCtx.fillStyle = `rgba(${shade}, ${shade + 4}, ${shade + 9}, 0.55)`;
    mfCtx.fillRect(Math.random() * 512, Math.random() * 512, 6 + Math.random() * 14, 5 + Math.random() * 12);
  }
  // Wooden track sleepers & rusted rails down center
  for (let y = 16; y < 512; y += 64) {
    mfCtx.fillStyle = '#332114';
    mfCtx.fillRect(148, y, 216, 22);
    mfCtx.fillStyle = '#1d120a';
    mfCtx.fillRect(148, y + 20, 216, 3);
  }
  mfCtx.fillStyle = '#5a4e46';
  mfCtx.fillRect(184, 0, 12, 512);
  mfCtx.fillRect(316, 0, 12, 512);
  mfCtx.fillStyle = '#8b7968';
  mfCtx.fillRect(188, 0, 4, 512);
  mfCtx.fillRect(320, 0, 4, 512);
  const mineFloorMap = makeColorTexture(mfCanvas, aniso, 1, 1);

  // 8. Chapter 2 THE MINE: Rough Cavern Rock & Timber Support Bracing
  const mwCanvas = document.createElement('canvas');
  mwCanvas.width = 256;
  mwCanvas.height = 256;
  const mwCtx = mwCanvas.getContext('2d')!;
  mwCtx.fillStyle = '#20242c';
  mwCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 650; i++) {
    const v = 22 + Math.floor(Math.random() * 34);
    mwCtx.fillStyle = `rgba(${v}, ${v + 3}, ${v + 8}, 0.65)`;
    mwCtx.fillRect(Math.random() * 256, Math.random() * 256, 10 + Math.random() * 26, 8 + Math.random() * 18);
  }
  // Rough timber vertical & horizontal mine bracing
  mwCtx.fillStyle = '#3a2414';
  mwCtx.fillRect(0, 0, 22, 256);
  mwCtx.fillRect(234, 0, 22, 256);
  mwCtx.fillRect(0, 0, 256, 20);
  mwCtx.fillRect(0, 232, 256, 24);
  mwCtx.fillStyle = '#211309';
  mwCtx.fillRect(20, 0, 3, 256);
  mwCtx.fillRect(231, 0, 3, 256);
  const mineWallMap = makeColorTexture(mwCanvas, aniso, 1, 1);

  return {
    diamondPlateMap,
    concreteFloorMap,
    wallPanelMap,
    mineFloorMap,
    mineWallMap,
    hazardStripeMap,
    contactShadowMap,
    particleMap,
    dispose: () => {
      diamondPlateMap.dispose();
      concreteFloorMap.dispose();
      wallPanelMap.dispose();
      mineFloorMap.dispose();
      mineWallMap.dispose();
      hazardStripeMap.dispose();
      contactShadowMap.dispose();
      particleMap.dispose();
    },
  };
}
