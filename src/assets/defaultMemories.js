// Generates 16 bespoke, warm illustrated winter/Christmas memory artworks on offscreen canvases
// so the experience looks lush and complete out of the box with zero external URL dependencies.

function seeded(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function drawBokeh(ctx, w, h, rand, colors, count = 26) {
  for (let i = 0; i < count; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 6 + rand() * 34;
    const col = colors[Math.floor(rand() * colors.length)];
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawStars(ctx, w, h, rand, count = 48, maxY = 0.65) {
  ctx.save();
  for (let i = 0; i < count; i++) {
    const x = rand() * w;
    const y = rand() * h * maxY;
    const r = 0.8 + rand() * 2.1;
    ctx.fillStyle = `rgba(255, 248, 224, ${0.35 + rand() * 0.65})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    if (rand() > 0.8) {
      ctx.strokeStyle = 'rgba(255, 244, 210, 0.55)';
      ctx.lineWidth = 1;
      const len = 4 + rand() * 7;
      ctx.beginPath();
      ctx.moveTo(x - len, y);
      ctx.lineTo(x + len, y);
      ctx.moveTo(x, y - len);
      ctx.lineTo(x, y + len);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawPine(ctx, x, baseY, height, width, color) {
  ctx.fillStyle = color;
  const tiers = 4;
  for (let t = 0; t < tiers; t++) {
    const frac = t / tiers;
    const yTop = baseY - height * (1 - frac * 0.66);
    const yBot = baseY - height * (0.55 - frac * 0.56);
    const halfW = width * (0.28 + frac * 0.36);
    ctx.beginPath();
    ctx.moveTo(x, yTop);
    ctx.lineTo(x - halfW, yBot);
    ctx.lineTo(x + halfW, yBot);
    ctx.closePath();
    ctx.fill();
  }
}

const SCENES = [
  {
    title: '雪夜木屋',
    date: 'DEC 24 · SNOWY CABIN',
    paint(ctx, w, h, rand) {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#071426');
      bg.addColorStop(0.58, '#16324f');
      bg.addColorStop(1, '#1d2d3d');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      drawStars(ctx, w, h, rand, 65, 0.6);

      // Moon glow
      const mg = ctx.createRadialGradient(w * 0.76, h * 0.22, 8, w * 0.76, h * 0.22, 110);
      mg.addColorStop(0, '#fff9e6');
      mg.addColorStop(0.28, 'rgba(255,233,173,0.45)');
      mg.addColorStop(1, 'rgba(255,233,173,0)');
      ctx.fillStyle = mg;
      ctx.fillRect(0, 0, w, h);

      // Snow hill
      ctx.fillStyle = '#d9e6f2';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.74);
      ctx.quadraticCurveTo(w * 0.45, h * 0.64, w, h * 0.75);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      // Pines
      drawPine(ctx, w * 0.16, h * 0.74, 150, 96, '#0d2633');
      drawPine(ctx, w * 0.85, h * 0.75, 165, 105, '#0b222e');

      // Cabin
      ctx.fillStyle = '#3d2419';
      ctx.fillRect(w * 0.34, h * 0.56, w * 0.32, h * 0.2);
      ctx.fillStyle = '#eef4fa';
      ctx.beginPath();
      ctx.moveTo(w * 0.29, h * 0.57);
      ctx.lineTo(w * 0.5, h * 0.42);
      ctx.lineTo(w * 0.71, h * 0.57);
      ctx.closePath();
      ctx.fill();

      // Warm glowing windows
      const wg = ctx.createRadialGradient(w * 0.5, h * 0.65, 6, w * 0.5, h * 0.65, 115);
      wg.addColorStop(0, 'rgba(255,205,105,0.65)');
      wg.addColorStop(1, 'rgba(255,180,70,0)');
      ctx.fillStyle = wg;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ffd573';
      ctx.fillRect(w * 0.39, h * 0.61, 44, 42);
      ctx.fillRect(w * 0.53, h * 0.61, 44, 42);
      drawBokeh(ctx, w, h, rand, ['rgba(255,255,255,0.45)', 'rgba(255,224,150,0.35)'], 28);
    },
  },
  {
    title: '极光松林',
    date: 'DEC 25 · AURORA PINES',
    paint(ctx, w, h, rand) {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#040a16');
      bg.addColorStop(0.6, '#092432');
      bg.addColorStop(1, '#08151d');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      drawStars(ctx, w, h, rand, 70, 0.7);

      // Aurora ribbons
      for (let i = 0; i < 4; i++) {
        const ag = ctx.createLinearGradient(0, h * 0.12, w, h * 0.52);
        ag.addColorStop(0, 'rgba(46,232,175,0)');
        ag.addColorStop(0.35, i % 2 === 0 ? 'rgba(66,245,188,0.38)' : 'rgba(130,210,255,0.32)');
        ag.addColorStop(0.7, 'rgba(196,120,255,0.28)');
        ag.addColorStop(1, 'rgba(46,232,175,0)');
        ctx.fillStyle = ag;
        ctx.beginPath();
        ctx.moveTo(0, h * (0.28 + i * 0.05));
        ctx.bezierCurveTo(w * 0.3, h * (0.1 + i * 0.03), w * 0.7, h * (0.45 - i * 0.04), w, h * (0.2 + i * 0.05));
        ctx.lineTo(w, h * (0.48 + i * 0.04));
        ctx.bezierCurveTo(w * 0.65, h * 0.58, w * 0.32, h * 0.32, 0, h * (0.46 + i * 0.04));
        ctx.closePath();
        ctx.fill();
      }
      for (let i = 0; i < 9; i++) {
        drawPine(ctx, w * (0.06 + i * 0.115), h * 0.98, 120 + rand() * 110, 86, '#040f15');
      }
    },
  },
  {
    title: '暖冬热可可',
    date: 'WINTER · HOT COCOA',
    paint(ctx, w, h, rand) {
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.42, 30, w * 0.5, h * 0.5, w * 0.75);
      bg.addColorStop(0, '#5c2d1d');
      bg.addColorStop(0.55, '#2b120e');
      bg.addColorStop(1, '#120708');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      drawBokeh(ctx, w, h, rand, ['rgba(255,212,120,0.45)', 'rgba(255,146,94,0.35)', 'rgba(255,245,215,0.3)'], 34);

      // Mug
      ctx.fillStyle = '#c43238';
      ctx.beginPath();
      ctx.roundRect(w * 0.3, h * 0.44, w * 0.4, h * 0.35, 28);
      ctx.fill();
      ctx.strokeStyle = '#e5b769';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(w * 0.71, h * 0.6, 36, -Math.PI * 0.45, Math.PI * 0.45);
      ctx.stroke();

      // Cocoa & marshmallows
      ctx.fillStyle = '#4e2715';
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.46, w * 0.19, 24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff5e4';
      for (const [mx, my] of [[0.43, 0.45], [0.51, 0.47], [0.57, 0.44], [0.47, 0.43]]) {
        ctx.beginPath();
        ctx.roundRect(w * mx - 16, h * my - 10, 30, 20, 8);
        ctx.fill();
      }
      // Steam
      ctx.strokeStyle = 'rgba(255,244,225,0.42)';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      for (const sx of [0.42, 0.5, 0.58]) {
        ctx.beginPath();
        ctx.moveTo(w * sx, h * 0.39);
        ctx.bezierCurveTo(w * (sx - 0.04), h * 0.31, w * (sx + 0.05), h * 0.24, w * sx, h * 0.16);
        ctx.stroke();
      }
    },
  },
  {
    title: '街角暖灯',
    date: 'DEC 24 · LANTERN WALK',
    paint(ctx, w, h, rand) {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#09111f');
      bg.addColorStop(0.55, '#1c2838');
      bg.addColorStop(1, '#121821');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Streetlamp glow
      const lg = ctx.createRadialGradient(w * 0.5, h * 0.33, 8, w * 0.5, h * 0.33, 210);
      lg.addColorStop(0, '#fff9db');
      lg.addColorStop(0.25, 'rgba(255,213,120,0.68)');
      lg.addColorStop(0.6, 'rgba(242,168,72,0.22)');
      lg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = lg;
      ctx.fillRect(0, 0, w, h);

      // Lamp post
      ctx.fillStyle = '#0e1318';
      ctx.fillRect(w * 0.485, h * 0.38, w * 0.03, h * 0.62);
      ctx.beginPath();
      ctx.moveTo(w * 0.43, h * 0.27);
      ctx.lineTo(w * 0.57, h * 0.27);
      ctx.lineTo(w * 0.54, h * 0.39);
      ctx.lineTo(w * 0.46, h * 0.39);
      ctx.closePath();
      ctx.fillStyle = '#ffe9a6';
      ctx.fill();
      ctx.strokeStyle = '#141920';
      ctx.lineWidth = 6;
      ctx.stroke();

      drawBokeh(ctx, w, h, rand, ['rgba(255,255,255,0.55)', 'rgba(255,218,130,0.45)'], 42);
    },
  },
  {
    title: '水晶雪球',
    date: 'MAGIC · SNOWGLOBE',
    paint(ctx, w, h, rand) {
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.44, 20, w * 0.5, h * 0.5, w * 0.72);
      bg.addColorStop(0, '#18374a');
      bg.addColorStop(0.6, '#091521');
      bg.addColorStop(1, '#03070c');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Globe glass
      ctx.save();
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.45, w * 0.32, 0, Math.PI * 2);
      ctx.clip();
      const gg = ctx.createLinearGradient(0, h * 0.13, 0, h * 0.78);
      gg.addColorStop(0, '#112a42');
      gg.addColorStop(0.7, '#224a68');
      gg.addColorStop(1, '#e6f1fa');
      ctx.fillStyle = gg;
      ctx.fillRect(0, 0, w, h);
      drawPine(ctx, w * 0.5, h * 0.69, 170, 120, '#175438');
      drawBokeh(ctx, w, h, rand, ['rgba(255,255,255,0.75)', 'rgba(255,228,150,0.55)'], 32);
      ctx.restore();

      ctx.strokeStyle = 'rgba(230,242,255,0.65)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.45, w * 0.32, 0, Math.PI * 2);
      ctx.stroke();

      // Gold wooden stand
      const sg = ctx.createLinearGradient(w * 0.28, 0, w * 0.72, 0);
      sg.addColorStop(0, '#6e491c');
      sg.addColorStop(0.5, '#e8c26b');
      sg.addColorStop(1, '#6e491c');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.roundRect(w * 0.3, h * 0.73, w * 0.4, h * 0.11, 14);
      ctx.fill();
    },
  },
  {
    title: '金色许愿星',
    date: 'WISH · STARLIGHT',
    paint(ctx, w, h, rand) {
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.48, 12, w * 0.5, h * 0.5, w * 0.7);
      bg.addColorStop(0, '#3a2b10');
      bg.addColorStop(0.55, '#12100a');
      bg.addColorStop(1, '#040507');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      drawStars(ctx, w, h, rand, 80, 1.0);

      // Glowing 5-point star
      const cx = w * 0.5;
      const cy = h * 0.48;
      const sg = ctx.createRadialGradient(cx, cy, 5, cx, cy, 185);
      sg.addColorStop(0, 'rgba(255,248,215,0.95)');
      sg.addColorStop(0.35, 'rgba(255,212,102,0.5)');
      sg.addColorStop(1, 'rgba(255,212,102,0)');
      ctx.fillStyle = sg;
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = '#fff5cc';
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const r = i % 2 === 0 ? 105 : 44;
        ctx[i === 0 ? 'moveTo' : 'lineTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
    },
  },
  {
    title: '冬日新月',
    date: 'MIDNIGHT · CRESCENT',
    paint(ctx, w, h, rand) {
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#0a1026');
      bg.addColorStop(0.55, '#1b1d3d');
      bg.addColorStop(1, '#09121e');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      drawStars(ctx, w, h, rand, 85, 0.9);

      // Crescent moon
      ctx.save();
      ctx.shadowColor = '#ffe59c';
      ctx.shadowBlur = 45;
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath();
      ctx.arc(w * 0.52, h * 0.44, 96, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = '#141733';
      ctx.beginPath();
      ctx.arc(w * 0.59, h * 0.4, 86, 0, Math.PI * 2);
      ctx.fill();

      drawBokeh(ctx, w, h, rand, ['rgba(255,210,150,0.3)', 'rgba(170,210,255,0.28)'], 22);
    },
  },
  {
    title: '圣诞礼盒',
    date: 'GIFT · RED VELVET',
    paint(ctx, w, h, rand) {
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 25, w * 0.5, h * 0.5, w * 0.72);
      bg.addColorStop(0, '#20422e');
      bg.addColorStop(0.65, '#0c1f16');
      bg.addColorStop(1, '#050b08');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      drawBokeh(ctx, w, h, rand, ['rgba(255,215,110,0.45)', 'rgba(255,105,115,0.3)'], 30);

      // Box
      ctx.fillStyle = '#b91f2a';
      ctx.beginPath();
      ctx.roundRect(w * 0.28, h * 0.42, w * 0.44, h * 0.38, 16);
      ctx.fill();
      ctx.fillStyle = '#d42935';
      ctx.beginPath();
      ctx.roundRect(w * 0.25, h * 0.36, w * 0.5, h * 0.1, 12);
      ctx.fill();

      // Gold ribbon
      ctx.fillStyle = '#f0cc72';
      ctx.fillRect(w * 0.465, h * 0.36, w * 0.07, h * 0.44);
      ctx.fillRect(w * 0.28, h * 0.57, w * 0.44, h * 0.065);

      // Bow loops
      ctx.strokeStyle = '#f5d784';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.ellipse(w * 0.42, h * 0.31, 38, 22, -0.35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(w * 0.58, h * 0.31, 38, 22, 0.35, 0, Math.PI * 2);
      ctx.stroke();
    },
  },
  {
    title: '炉火微光',
    date: 'COZY · HEARTH GLOW',
    paint(ctx, w, h, rand) {
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.68, 20, w * 0.5, h * 0.55, w * 0.72);
      bg.addColorStop(0, '#ffae42');
      bg.addColorStop(0.32, '#9e3818');
      bg.addColorStop(0.7, '#2a100c');
      bg.addColorStop(1, '#0e0606');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Flame petals
      for (let i = 0; i < 6; i++) {
        const fx = w * (0.36 + i * 0.055);
        const fh = 95 + rand() * 85;
        const fg = ctx.createLinearGradient(fx, h * 0.78, fx, h * 0.78 - fh);
        fg.addColorStop(0, '#fff7d4');
        fg.addColorStop(0.5, '#ff9d3b');
        fg.addColorStop(1, 'rgba(255,90,30,0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.moveTo(fx - 26, h * 0.78);
        ctx.quadraticCurveTo(fx, h * 0.78 - fh, fx + 26, h * 0.78);
        ctx.fill();
      }
      drawBokeh(ctx, w, h, rand, ['rgba(255,220,120,0.55)', 'rgba(255,140,60,0.4)'], 32);
    },
  },
  {
    title: '烟火辞岁',
    date: 'DEC 31 · GOLDEN FIREWORKS',
    paint(ctx, w, h, rand) {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#070817');
      bg.addColorStop(0.7, '#151934');
      bg.addColorStop(1, '#0c0e1c');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const bursts = [
        [w * 0.36, h * 0.36, '#ffd875', 110],
        [w * 0.67, h * 0.46, '#ff9ec7', 95],
        [w * 0.5, h * 0.25, '#9ce0ff', 80],
      ];
      for (const [bx, by, col, rad] of bursts) {
        for (let i = 0; i < 36; i++) {
          const a = (i / 36) * Math.PI * 2;
          const len = rad * (0.55 + rand() * 0.55);
          ctx.strokeStyle = col;
          ctx.globalAlpha = 0.55 + rand() * 0.4;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + Math.cos(a) * len, by + Math.sin(a) * len);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
      drawStars(ctx, w, h, rand, 50, 0.9);
    },
  },
  {
    title: '霜花窗景',
    date: 'FROST · WINDOW PANE',
    paint(ctx, w, h, rand) {
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 20, w * 0.5, h * 0.5, w * 0.72);
      bg.addColorStop(0, '#1e425e');
      bg.addColorStop(0.65, '#0b1e30');
      bg.addColorStop(1, '#050c14');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      drawBokeh(ctx, w, h, rand, ['rgba(255,220,130,0.45)', 'rgba(180,225,255,0.4)', 'rgba(255,150,180,0.3)'], 36);

      // Large geometric snowflake
      ctx.save();
      ctx.translate(w * 0.5, h * 0.5);
      ctx.strokeStyle = 'rgba(235,248,255,0.85)';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -130);
        ctx.moveTo(0, -65);
        ctx.lineTo(-28, -90);
        ctx.moveTo(0, -65);
        ctx.lineTo(28, -90);
        ctx.moveTo(0, -100);
        ctx.lineTo(-20, -118);
        ctx.moveTo(0, -100);
        ctx.lineTo(20, -118);
        ctx.stroke();
      }
      ctx.restore();
    },
  },
  {
    title: '林间麋鹿',
    date: 'FOREST · WINTER DEER',
    paint(ctx, w, h, rand) {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#0f1f36');
      bg.addColorStop(0.55, '#2b4764');
      bg.addColorStop(1, '#101d2b');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      drawStars(ctx, w, h, rand, 60, 0.55);

      const mg = ctx.createRadialGradient(w * 0.5, h * 0.44, 15, w * 0.5, h * 0.44, 165);
      mg.addColorStop(0, '#fff7dc');
      mg.addColorStop(0.45, 'rgba(210,235,255,0.35)');
      mg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = mg;
      ctx.fillRect(0, 0, w, h);

      // Snow ridge & pines
      ctx.fillStyle = '#0d1a26';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.72);
      ctx.quadraticCurveTo(w * 0.5, h * 0.62, w, h * 0.74);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();
      drawPine(ctx, w * 0.18, h * 0.78, 170, 95, '#08121b');
      drawPine(ctx, w * 0.84, h * 0.78, 160, 95, '#08121b');

      // Minimal silhouette stag
      ctx.fillStyle = '#0a141f';
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.62, 46, 22, -0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(w * 0.44, h * 0.63, 9, 55);
      ctx.fillRect(w * 0.54, h * 0.63, 9, 55);
      ctx.beginPath();
      ctx.moveTo(w * 0.54, h * 0.6);
      ctx.lineTo(w * 0.58, h * 0.49);
      ctx.lineTo(w * 0.63, h * 0.49);
      ctx.lineTo(w * 0.58, h * 0.61);
      ctx.fill();
      ctx.strokeStyle = '#0a141f';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(w * 0.58, h * 0.49);
      ctx.lineTo(w * 0.55, h * 0.39);
      ctx.moveTo(w * 0.58, h * 0.49);
      ctx.lineTo(w * 0.64, h * 0.4);
      ctx.stroke();
      drawBokeh(ctx, w, h, rand, ['rgba(255,255,255,0.45)'], 24);
    },
  },
  {
    title: '圣诞花环',
    date: 'WREATH · HOLLY & GOLD',
    paint(ctx, w, h, rand) {
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 25, w * 0.5, h * 0.5, w * 0.75);
      bg.addColorStop(0, '#1e3528');
      bg.addColorStop(0.65, '#0a1610');
      bg.addColorStop(1, '#040806');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = '#1f6e44';
      ctx.lineWidth = 34;
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.48, 118, 0, Math.PI * 2);
      ctx.stroke();

      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const x = w * 0.5 + Math.cos(a) * 118;
        const y = h * 0.48 + Math.sin(a) * 118;
        ctx.fillStyle = i % 3 === 0 ? '#d82834' : i % 3 === 1 ? '#f4d06f' : '#32965e';
        ctx.beginPath();
        ctx.arc(x, y, i % 3 === 0 ? 10 : 8, 0, Math.PI * 2);
        ctx.fill();
      }
      drawBokeh(ctx, w, h, rand, ['rgba(255,220,120,0.4)'], 24);
    },
  },
  {
    title: '玫瑰香槟夜',
    date: 'TOAST · CHAMPAGNE',
    paint(ctx, w, h, rand) {
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 16, w * 0.5, h * 0.5, w * 0.74);
      bg.addColorStop(0, '#4f243b');
      bg.addColorStop(0.6, '#1c0c19');
      bg.addColorStop(1, '#08040a');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      drawBokeh(ctx, w, h, rand, ['rgba(255,216,138,0.55)', 'rgba(255,160,204,0.45)', 'rgba(255,248,230,0.35)'], 48);
      drawStars(ctx, w, h, rand, 40, 0.9);
    },
  },
  {
    title: '雪落长桥',
    date: 'SNOWFALL · BRIDGE',
    paint(ctx, w, h, rand) {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#0a1829');
      bg.addColorStop(0.58, '#1b3550');
      bg.addColorStop(1, '#0a1522');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      drawStars(ctx, w, h, rand, 55, 0.5);

      // Bridge arch
      ctx.strokeStyle = '#d4e2f0';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(w * 0.08, h * 0.68);
      ctx.quadraticCurveTo(w * 0.5, h * 0.48, w * 0.92, h * 0.68);
      ctx.stroke();

      // Glowing reflection lamps along bridge
      for (const lx of [0.22, 0.5, 0.78]) {
        const ly = lx === 0.5 ? h * 0.53 : h * 0.6;
        const g = ctx.createRadialGradient(w * lx, ly, 2, w * lx, ly, 45);
        g.addColorStop(0, '#fff4c7');
        g.addColorStop(1, 'rgba(255,212,110,0)');
        ctx.fillStyle = g;
        ctx.fillRect(w * lx - 45, ly - 45, 90, 90);
      }
      drawBokeh(ctx, w, h, rand, ['rgba(255,255,255,0.48)', 'rgba(255,222,140,0.35)'], 32);
    },
  },
  {
    title: '星光圣诞夜',
    date: 'DEC 25 · MERRY CHRISTMAS',
    paint(ctx, w, h, rand) {
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 16, w * 0.5, h * 0.5, w * 0.72);
      bg.addColorStop(0, '#133a2a');
      bg.addColorStop(0.6, '#071712');
      bg.addColorStop(1, '#020605');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      drawStars(ctx, w, h, rand, 65, 0.9);
      drawPine(ctx, w * 0.5, h * 0.84, 290, 210, '#18593c');
      drawBokeh(ctx, w, h, rand, ['rgba(255,224,120,0.65)', 'rgba(255,255,255,0.55)', 'rgba(240,90,100,0.45)'], 42);
    },
  },
];

export function generateDefaultMemories() {
  const size = 512;
  return SCENES.map((scene, idx) => {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const rand = seeded((idx + 1) * 9973);

    scene.paint(ctx, size, size, rand);

    // Subtle cinematic vignette & warm film polish
    const vig = ctx.createRadialGradient(size * 0.5, size * 0.5, size * 0.25, size * 0.5, size * 0.5, size * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(4,8,12,0.46)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, size, size);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    return {
      id: `default-${idx}`,
      title: scene.title,
      date: scene.date,
      url: dataUrl,
      isDefault: true,
    };
  });
}
