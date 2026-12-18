import * as THREE from 'three';

export function createCarpetTexture(anisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Dark QFX multiplex cinema carpet with subtle woven texture
  ctx.fillStyle = '#0c0d14';
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.04)';
  ctx.lineWidth = 2;
  for (let i = -512; i < 1024; i += 24) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 512, 512);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(i + 512, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(255, 255, 255, 0.02)';
  for (let y = 0; y < 512; y += 8) {
    for (let x = 0; x < 512; x += 8) {
      if ((x + y) % 16 === 0) {
        ctx.fillRect(x, y, 2, 2);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 10);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

export function createWoodPanelTexture(anisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Deep espresso-walnut architectural acoustic baffles (dark QFX multiplex style)
  const baseGrad = ctx.createLinearGradient(0, 0, 512, 0);
  baseGrad.addColorStop(0, '#2c170b');
  baseGrad.addColorStop(0.5, '#3b1f10');
  baseGrad.addColorStop(1, '#241209');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 512, 512);

  const stripWidth = 32;
  for (let x = 0; x < 512; x += stripWidth) {
    const tone = ((x / stripWidth) % 4) * 3 - 4;
    ctx.fillStyle = `rgba(${56 + tone}, ${30 + tone}, ${15 + tone}, 0.55)`;
    ctx.fillRect(x, 0, stripWidth - 2, 512);

    ctx.fillStyle = 'rgba(8, 4, 2, 0.72)';
    ctx.fillRect(x + stripWidth - 2, 0, 2, 512);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

export function createCeilingCanopyTexture(anisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Dark slatted cinema acoustic ceiling baffles
  ctx.fillStyle = '#090a10';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 16) {
    ctx.fillStyle = '#141620';
    ctx.fillRect(0, y, 256, 10);
    ctx.fillStyle = '#05060a';
    ctx.fillRect(0, y + 10, 256, 6);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

export function createAcousticWallTexture(anisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Dark charcoal acoustic fabric ribbed wall texture
  ctx.fillStyle = '#0f1119';
  ctx.fillRect(0, 0, 256, 256);

  for (let x = 0; x < 256; x += 16) {
    const grad = ctx.createLinearGradient(x, 0, x + 16, 0);
    grad.addColorStop(0, '#090a0f');
    grad.addColorStop(0.5, '#191c28');
    grad.addColorStop(1, '#090a0f');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, 14, 256);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

export function createExitSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#042618';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 4, 248, 88);

  ctx.fillStyle = '#6ee7b7';
  ctx.font = 'bold 46px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EXIT', 128, 50);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createEntryDoorSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#18100a';
  ctx.fillRect(0, 0, 320, 96);
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 4, 312, 88);

  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ENTRY · EXIT', 160, 50);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createHallSignTexture(anisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;

  // Warm sandstone / teak architectural plaque backdrop so dark brown letters pop richly
  const bg = ctx.createRadialGradient(512, 160, 40, 512, 160, 560);
  bg.addColorStop(0, '#ead8bc');
  bg.addColorStop(0.65, '#d4b78c');
  bg.addColorStop(1, '#b59264');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 320);

  // Subtle horizontal wood/stone architectural grain
  ctx.fillStyle = 'rgba(68, 34, 14, 0.045)';
  for (let y = 0; y < 320; y += 6) {
    ctx.fillRect(0, y, 1024, 2);
  }

  // Outer carved dark-brown architectural frame
  ctx.strokeStyle = '#3d1c0a';
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, 1004, 300);

  // Inner ornamental filigree border
  ctx.strokeStyle = '#5c2d12';
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 28, 968, 264);

  // Ornamental corner diamond flourishes
  const corners = [
    [42, 42],
    [982, 42],
    [42, 278],
    [982, 278],
  ];
  ctx.fillStyle = '#3b1908';
  corners.forEach(([cx, cy]) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-8, -8, 16, 16);
    ctx.restore();
  });

  // Top Himalayan peak & cinema emblem silhouette in dark brown
  ctx.beginPath();
  ctx.moveTo(430, 82);
  ctx.lineTo(468, 52);
  ctx.lineTo(492, 70);
  ctx.lineTo(512, 44);
  ctx.lineTo(532, 70);
  ctx.lineTo(556, 52);
  ctx.lineTo(594, 82);
  ctx.closePath();
  ctx.fillStyle = '#4a230d';
  ctx.fill();

  // Main dark-brown designed lettering
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Soft warm highlight + deep dark brown carved shadow for depth
  ctx.fillStyle = 'rgba(255, 245, 225, 0.5)';
  ctx.font = '700 45px Georgia, "Times New Roman", serif';
  ctx.fillText('Phidim Cinema Hall, Panchthar', 513, 146);

  ctx.fillStyle = '#2d1305';
  ctx.font = '700 45px Georgia, "Times New Roman", serif';
  ctx.fillText('Phidim Cinema Hall, Panchthar', 512, 144);

  // Ornamental divider line with center diamond
  ctx.strokeStyle = '#4a230d';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(190, 192);
  ctx.lineTo(486, 192);
  ctx.moveTo(538, 192);
  ctx.lineTo(834, 192);
  ctx.stroke();

  ctx.save();
  ctx.translate(512, 192);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#3b1908';
  ctx.fillRect(-7, -7, 14, 14);
  ctx.restore();

  // Subtle decorative subtitle in dark brown
  ctx.fillStyle = '#3b1908';
  ctx.font = '700 24px Georgia, "Times New Roman", serif';
  ctx.fillText('KOSHI PROVINCE · NEPAL', 512, 236);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

export function createDynamicScreenTexture(
  movieTitle: string,
  format: string,
  accentHex: string,
  posterUrl?: string
) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  let posterImg: HTMLImageElement | null = null;
  let posterLoaded = false;

  if (posterUrl) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      posterImg = img;
      posterLoaded = true;
    };
    img.src = posterUrl;
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  const draw = (t: number) => {
    const w = canvas.width;
    const h = canvas.height;

    const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 40, w * 0.5, h * 0.5, w * 0.65);
    bg.addColorStop(0, '#161428');
    bg.addColorStop(0.55, '#0b0d17');
    bg.addColorStop(1, '#040508');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    if (posterLoaded && posterImg) {
      ctx.save();
      ctx.globalAlpha = 0.52;
      const scale = Math.max(w / posterImg.width, h / posterImg.height);
      const dw = posterImg.width * scale;
      const dh = posterImg.height * scale;
      ctx.drawImage(posterImg, (w - dw) / 2, (h - dh) / 2, dw, dh);
      ctx.restore();
    }

    const sweepX = w * (0.5 + Math.sin(t * 0.45) * 0.25);
    const glow = ctx.createRadialGradient(sweepX, h * 0.4, 20, sweepX, h * 0.4, 340);
    glow.addColorStop(0, `${accentHex}50`);
    glow.addColorStop(0.5, 'rgba(56, 189, 248, 0.14)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = 'rgba(2, 3, 6, 0.62)';
    ctx.fillRect(0, 0, w, 28);
    ctx.fillRect(0, h - 28, w, 28);

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.font = '600 18px sans-serif';
    ctx.fillText(`${format.toUpperCase()}  ·  PHIDIM CINEMA HALL`, w / 2, h * 0.38);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 48px sans-serif';
    ctx.fillText(movieTitle.toUpperCase(), w / 2, h * 0.52);

    ctx.fillStyle = 'rgba(203, 213, 225, 0.78)';
    ctx.font = '500 16px sans-serif';
    ctx.fillText('Loading YouTube Trailer & Cinema Hall Sound...', w / 2, h * 0.64);

    texture.needsUpdate = true;
  };

  draw(0);
  return { texture, draw };
}
