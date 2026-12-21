// Sunset renderer: a heightfield canyon mesh projected in camera space,
// turquoise river ribbon, terraced mesas fading into peach haze, golden
// rings, the oasis town, suspension bridge, waterfall and balloons.
// Pure Canvas 2D, painter-sorted, no libraries and no image assets.

import {
  WORLD, RINGS, BUILDINGS, PALMS, BALLOONS,
  clamp, lerp, groundHeight, riverX, riverDistance, strataColor, valueNoise,
} from "./world.js";

const FOG = [246, 183, 138];

export function makeCamera(flight, mode, time) {
  const heading = flight.heading;
  const fwd = { x: Math.sin(heading), z: Math.cos(heading) };
  const right = { x: Math.cos(heading), z: -Math.sin(heading) };
  let back = 118, up = 27, lookDown = 0.105;
  if (mode === "cockpit") { back = -6; up = 7; lookDown = 0.05; }
  if (mode === "orbit") {
    const a = heading + Math.sin(time * 0.16) * 0.9 + 0.7;
    return {
      x: flight.x - Math.sin(a) * 190, y: flight.y + 58,
      z: flight.z - Math.cos(a) * 190,
      heading: a, fwd: { x: Math.sin(a), z: Math.cos(a) },
      right: { x: Math.cos(a), z: -Math.sin(a) }, lookDown: 0.22,
    };
  }
  return {
    x: flight.x - fwd.x * back, y: flight.y + up, z: flight.z - fwd.z * back,
    heading, fwd, right, lookDown: lookDown + flight.pitch * 0.35,
  };
}

export function project(cam, w, h, x, y, z) {
  const rx = x - cam.x, rz = z - cam.z;
  const cz = rx * cam.fwd.x + rz * cam.fwd.z;
  if (cz < 8) return null;
  const cx = rx * cam.right.x + rz * cam.right.z;
  const f = h * 1.18;
  return {
    x: w / 2 + (f * cx) / cz,
    y: h * 0.46 - f * ((y - cam.y) / cz + Math.tan(cam.lookDown)),
    depth: cz, scale: f / cz,
  };
}

function fogMix(rgb, depth) {
  const t = clamp(1 - Math.exp(-depth / 1900), 0, 0.90);
  return "rgb(" + Math.round(lerp(rgb[0], FOG[0], t)) + ","
    + Math.round(lerp(rgb[1], FOG[1], t)) + ","
    + Math.round(lerp(rgb[2], FOG[2], t)) + ")";
}

function drawSky(ctx, w, h, cam, time) {
  const g = ctx.createLinearGradient(0, 0, 0, h * 0.72);
  g.addColorStop(0, "#3d5a8a");
  g.addColorStop(0.34, "#7d7fae");
  g.addColorStop(0.58, "#d98a7a");
  g.addColorStop(0.8, "#f6b183");
  g.addColorStop(1, "#ffd9a0");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // Sun low over the canyon rim, with a warm halo.
  const sunA = -0.46 - cam.heading;
  const sx = w / 2 + Math.sin(sunA) * w * 0.62;
  const sy = h * 0.235;
  if (sx > -260 && sx < w + 260) {
    const halo = ctx.createRadialGradient(sx, sy, 10, sx, sy, 330);
    halo.addColorStop(0, "rgba(255,236,190,0.95)");
    halo.addColorStop(0.16, "rgba(255,205,140,0.55)");
    halo.addColorStop(1, "rgba(255,180,120,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(sx - 340, sy - 340, 680, 680);
    ctx.fillStyle = "#fff3d0";
    ctx.beginPath();
    ctx.arc(sx, sy, 34, 0, Math.PI * 2);
    ctx.fill();
  }
  // High cirrus: layered translucent strokes, never flat ellipses.
  ctx.lineCap = "round";
  for (let i = 0; i < 26; i++) {
    const seed = i * 37.7;
    const cx = ((seed * 173 + time * (2 + (i % 5))) % (w + 420)) - 210;
    const cy = 26 + (i % 7) * 26 + Math.sin(seed) * 12;
    const len = 130 + (i % 5) * 70;
    ctx.strokeStyle = "rgba(255,214,190," + (0.10 + (i % 4) * 0.045) + ")";
    ctx.lineWidth = 5 + (i % 3) * 4;
    ctx.beginPath();
    ctx.moveTo(cx - len / 2, cy);
    ctx.quadraticCurveTo(cx, cy - 9 - (i % 3) * 5, cx + len / 2, cy + 3);
    ctx.stroke();
  }
  // Distant mesa silhouettes in two haze layers.
  for (const [base, amp, color, off] of [
    [0.455, 0.075, "rgba(176,104,96,0.55)", 1400],
    [0.485, 0.06, "rgba(156,82,66,0.7)", 700],
  ]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, h * base + 40);
    for (let x = 0; x <= w; x += 32) {
      const wx = cam.x + (x / w - 0.5) * 9000 + off;
      const n = valueNoise(wx, off, 1500);
      const step = Math.floor(n * 4) / 4;
      ctx.lineTo(x, h * (base - step * amp));
    }
    ctx.lineTo(w, h * base + 60);
    ctx.lineTo(0, h * base + 60);
    ctx.closePath();
    ctx.fill();
  }
}

// Terrain mesh sampled in camera space: rows grow with distance so the
// canyon floor near the aircraft stays crisp and the horizon stays cheap.
function drawTerrain(ctx, w, h, cam, time) {
  const rows = [];
  let cz = 20;
  while (cz < 5600) { rows.push(cz); cz *= 1.07; }
  const cols = 148;
  const grid = rows.map((depth) => {
    const half = depth * 1.45 + 60;
    const pts = [];
    for (let i = 0; i <= cols; i++) {
      const cx = -half + (2 * half * i) / cols;
      const wx = cam.x + cam.fwd.x * depth + cam.right.x * cx;
      const wz = cam.z + cam.fwd.z * depth + cam.right.z * cx;
      const wy = groundHeight(wx, wz);
      const p = project(cam, w, h, wx, wy, wz);
      pts.push({ p, wx, wz, wy, depth });
    }
    return pts;
  });
  for (let r = grid.length - 2; r >= 0; r--) {
    const near = grid[r], far = grid[r + 1];
    for (let i = 0; i < cols; i++) {
      const a = near[i], b = near[i + 1], c = far[i + 1], d = far[i];
      if (!a.p || !b.p || !c.p || !d.p) continue;
      if (Math.max(a.p.y, b.p.y, c.p.y, d.p.y) < -40) continue;
      const mx = (a.wx + c.wx) / 2, mz = (a.wz + c.wz) / 2;
      const mh = (a.wy + b.wy + c.wy + d.wy) / 4;
      const slope = Math.abs(c.wy - a.wy) / Math.max(24, c.depth - a.depth)
        + Math.abs(b.wy - a.wy) / 90;
      ctx.beginPath();
      ctx.moveTo(a.p.x, a.p.y);
      ctx.lineTo(b.p.x, b.p.y);
      ctx.lineTo(c.p.x, c.p.y);
      ctx.lineTo(d.p.x, d.p.y);
      ctx.closePath();
      const rd = riverDistance(mx, mz);
      if (mh < 26 && rd < 112) {
        // Turquoise river with sun glitter and flowing foam streaks.
        const flow = 0.5 + 0.5 * Math.sin(mz * 0.032 - time * 2.2 + Math.sin(mx * 0.018) * 1.6);
        const bank = clamp(rd / 112, 0, 1);
        const rgb = [
          lerp(54, 66, flow) + bank * 46,
          lerp(170, 188, flow),
          lerp(176, 188, flow) - bank * 22,
        ];
        ctx.fillStyle = fogMix(rgb, a.depth);
      } else if (mh < 40 && rd < 175) {
        ctx.fillStyle = fogMix([226, 190, 138], a.depth); // sandy shore
      } else {
        const seed = valueNoise(mx, mz, 760);
        let rgb = strataColor(mh, slope, seed);
        if (mh > 300 && slope < 0.16) {
          // Sage scrub tinting the flat mesa tops.
          const scrub = valueNoise(mx + 8000, mz, 150);
          if (scrub > 0.55) {
            rgb = [lerp(rgb[0], 128, 0.35), lerp(rgb[1], 132, 0.35), lerp(rgb[2], 84, 0.35)];
          }
        }
        ctx.fillStyle = fogMix(rgb, a.depth);
      }
      ctx.fill();
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
  }
}

function poly(ctx, pts, fill, stroke) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.4; ctx.stroke(); }
}

// A projected adobe block: sunlit wall, shaded wall, flat roof with parapet.
function drawBlock(ctx, cam, w, h, b) {
  const baseY = groundHeight(b.x, b.z);
  const corners = [];
  for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    corners.push({
      lo: project(cam, w, h, b.x + (dx * b.w) / 2, baseY, b.z + (dz * b.d) / 2),
      hi: project(cam, w, h, b.x + (dx * b.w) / 2, baseY + b.h, b.z + (dz * b.d) / 2),
    });
  }
  if (corners.some((c) => !c.lo || !c.hi)) return;
  const warm = 0.85 + b.tone * 0.3;
  const wall = fogMix([232 * warm, 196 * warm, 152 * warm], corners[0].lo.depth);
  const shade = fogMix([186 * warm, 142 * warm, 106 * warm], corners[0].lo.depth);
  const roof = fogMix(b.roof > 0.6 ? [178, 92, 60] : [214, 172, 128], corners[0].lo.depth);
  for (let i = 0; i < 4; i++) {
    const a = corners[i], c = corners[(i + 1) % 4];
    poly(ctx, [a.lo, c.lo, c.hi, a.hi], i % 2 ? shade : wall);
  }
  poly(ctx, corners.map((c) => c.hi), roof);
  // Lit windows on the sunward face.
  const a = corners[1], c = corners[2];
  ctx.fillStyle = "rgba(255,214,140,0.9)";
  for (let i = 0; i < 3; i++) {
    const t = 0.22 + i * 0.28;
    const wx = lerp(a.lo.x, c.lo.x, t), wy = lerp(a.hi.y, c.hi.y, t) + (a.lo.y - a.hi.y) * 0.4;
    const s = Math.max(1.6, a.lo.scale * 4.5);
    ctx.fillRect(wx - s / 2, wy - s / 2, s, s * 1.3);
  }
}

function drawTown(ctx, cam, w, h) {
  const sorted = [...BUILDINGS].sort((a, b) =>
    Math.hypot(b.x - cam.x, b.z - cam.z) - Math.hypot(a.x - cam.x, a.z - cam.z));
  for (const b of sorted) {
    if (Math.hypot(b.x - cam.x, b.z - cam.z) > 2500) continue;
    drawBlock(ctx, cam, w, h, b);
  }
  const t = WORLD.town;
  // Mission bell tower.
  drawBlock(ctx, cam, w, h, { x: t.x - 30, z: t.z + 40, w: 34, d: 34, h: 118, tone: 0.9, roof: 0.9 });
  const bell = project(cam, w, h, t.x - 30, t.y + 132, t.z + 40);
  if (bell) {
    ctx.fillStyle = "#8a4a34";
    ctx.beginPath();
    ctx.moveTo(bell.x - 16 * bell.scale, bell.y + 14 * bell.scale);
    ctx.lineTo(bell.x, bell.y - 20 * bell.scale);
    ctx.lineTo(bell.x + 16 * bell.scale, bell.y + 14 * bell.scale);
    ctx.closePath();
    ctx.fill();
  }
  // Water tower on stilts with a conical cap.
  const wt = { x: t.x + 150, z: t.z - 90 };
  const wtBase = groundHeight(wt.x, wt.z);
  const tank = project(cam, w, h, wt.x, wtBase + 128, wt.z);
  if (tank) {
    ctx.strokeStyle = "rgba(90,62,44,0.9)";
    ctx.lineWidth = Math.max(1.5, tank.scale * 3);
    for (const [dx, dz] of [[-26, -26], [26, -26], [26, 26], [-26, 26]]) {
      const foot = project(cam, w, h, wt.x + dx, wtBase, wt.z + dz);
      if (foot) { ctx.beginPath(); ctx.moveTo(foot.x, foot.y); ctx.lineTo(tank.x, tank.y + 18 * tank.scale); ctx.stroke(); }
    }
    ctx.fillStyle = fogMix([196, 120, 78], tank.depth);
    ctx.beginPath();
    ctx.ellipse(tank.x, tank.y, 40 * tank.scale, 30 * tank.scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = fogMix([150, 82, 54], tank.depth);
    ctx.beginPath();
    ctx.moveTo(tank.x - 42 * tank.scale, tank.y - 16 * tank.scale);
    ctx.lineTo(tank.x, tank.y - 52 * tank.scale);
    ctx.lineTo(tank.x + 42 * tank.scale, tank.y - 16 * tank.scale);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(255,240,210,0.85)";
    ctx.font = "700 " + Math.max(8, Math.round(17 * tank.scale)) + "px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText("OASIS", tank.x, tank.y + 5 * tank.scale);
  }
  // Drop target: painted rings on the plaza.
  for (const [r, color] of [[120, "rgba(255,240,210,0.85)"], [78, "rgba(179,64,46,0.85)"], [38, "rgba(255,240,210,0.9)"]]) {
    const pts = [];
    for (let i = 0; i <= 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const px = WORLD.dropTarget.x + Math.cos(a) * r;
      const pz = WORLD.dropTarget.z + Math.sin(a) * r;
      const p = project(cam, w, h, px, groundHeight(px, pz) + 2, pz);
      if (!p) { pts.length = 0; break; }
      pts.push(p);
    }
    if (pts.length) poly(ctx, pts, color);
  }
}

function drawPalms(ctx, cam, w, h, time) {
  for (const palm of PALMS) {
    const dist = Math.hypot(palm.x - cam.x, palm.z - cam.z);
    if (dist > 2400) continue;
    const baseY = groundHeight(palm.x, palm.z);
    const base = project(cam, w, h, palm.x, baseY, palm.z);
    const top = project(cam, w, h, palm.x + palm.lean * 22, baseY + 44 * palm.s, palm.z);
    if (!base || !top) continue;
    ctx.strokeStyle = fogMix([110, 82, 54], dist);
    ctx.lineWidth = Math.max(1.2, base.scale * 3.4);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.quadraticCurveTo(base.x + palm.lean * 14 * base.scale, (base.y + top.y) / 2, top.x, top.y);
    ctx.stroke();
    ctx.strokeStyle = fogMix([74, 128, 74], dist);
    ctx.lineWidth = Math.max(1.2, base.scale * 2.6);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + palm.lean;
      const len = 30 * palm.s * base.scale;
      const sway = Math.sin(time * 1.3 + palm.x * 0.05 + i) * 3 * base.scale;
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.quadraticCurveTo(
        top.x + Math.cos(a) * len * 0.7, top.y - len * 0.42,
        top.x + Math.cos(a) * len, top.y - len * 0.1 + sway);
      ctx.stroke();
    }
  }
}

function drawRunway(ctx, cam, w, h, time) {
  const r = WORLD.runway;
  const strip = [
    project(cam, w, h, r.x - r.halfWidth, r.y + 1.5, r.z0),
    project(cam, w, h, r.x + r.halfWidth, r.y + 1.5, r.z0),
    project(cam, w, h, r.x + r.halfWidth, r.y + 1.5, r.z1),
    project(cam, w, h, r.x - r.halfWidth, r.y + 1.5, r.z1),
  ];
  if (strip.every(Boolean)) {
    poly(ctx, strip, fogMix([176, 138, 102], strip[0].depth));
    // Edge lines and threshold bars.
    ctx.strokeStyle = "rgba(255,244,214,0.9)";
    for (const side of [-1, 1]) {
      const a = project(cam, w, h, r.x + side * (r.halfWidth - 3), r.y + 2, r.z0 + 14);
      const b = project(cam, w, h, r.x + side * (r.halfWidth - 3), r.y + 2, r.z1 - 14);
      if (a && b) {
        ctx.lineWidth = Math.max(1.4, a.scale * 2.2);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    }
    // Centreline dashes.
    ctx.fillStyle = "rgba(255,244,214,0.92)";
    for (let z = r.z0 + 60; z < r.z1 - 40; z += 92) {
      const a = project(cam, w, h, r.x - 3.4, r.y + 2, z);
      const b = project(cam, w, h, r.x + 3.4, r.y + 2, z);
      const c = project(cam, w, h, r.x + 3.4, r.y + 2, z + 46);
      const d = project(cam, w, h, r.x - 3.4, r.y + 2, z + 46);
      if (a && b && c && d) poly(ctx, [a, b, c, d], "rgba(255,244,214,0.92)");
    }
    // Threshold piano keys at both ends.
    for (const zEnd of [r.z0 + 16, r.z1 - 58]) {
      for (let i = -2; i <= 2; i++) {
        const a = project(cam, w, h, r.x + i * 12 - 3.6, r.y + 2, zEnd);
        const b = project(cam, w, h, r.x + i * 12 + 3.6, r.y + 2, zEnd);
        const c = project(cam, w, h, r.x + i * 12 + 3.6, r.y + 2, zEnd + 42);
        const d = project(cam, w, h, r.x + i * 12 - 3.6, r.y + 2, zEnd + 42);
        if (a && b && c && d) poly(ctx, [a, b, c, d], "rgba(255,244,214,0.95)");
      }
    }
  }
  // Edge lamps glowing in the dusk and a windsock by the threshold.
  for (let z = r.z0 + 30; z < r.z1; z += 130) {
    for (const side of [-1, 1]) {
      const p = project(cam, w, h, r.x + side * (r.halfWidth + 7), r.y + 4, z);
      if (!p) continue;
      ctx.fillStyle = "rgba(255,205,120,0.35)";
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(3, p.scale * 7), 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ffe2a8";
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.4, p.scale * 2.6), 0, Math.PI * 2); ctx.fill();
    }
  }
  const sockBase = project(cam, w, h, r.x + 78, r.y, r.z0 + 120);
  const sockTop = project(cam, w, h, r.x + 78, r.y + 34, r.z0 + 120);
  if (sockBase && sockTop) {
    ctx.strokeStyle = "#e8dcc4";
    ctx.lineWidth = Math.max(1.4, sockBase.scale * 2.4);
    ctx.beginPath(); ctx.moveTo(sockBase.x, sockBase.y); ctx.lineTo(sockTop.x, sockTop.y); ctx.stroke();
    const flap = Math.sin(time * 3.1) * 0.16;
    const tipX = sockTop.x + 30 * sockTop.scale, tipY = sockTop.y + (6 + flap * 22) * sockTop.scale;
    ctx.fillStyle = "#e07a3c";
    ctx.beginPath();
    ctx.moveTo(sockTop.x, sockTop.y - 5 * sockTop.scale);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(sockTop.x, sockTop.y + 6 * sockTop.scale);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#f6e7c8";
    ctx.beginPath();
    ctx.moveTo(sockTop.x + 11 * sockTop.scale, sockTop.y - 3.4 * sockTop.scale + flap * 6 * sockTop.scale);
    ctx.lineTo(sockTop.x + 19 * sockTop.scale, sockTop.y - 1.4 * sockTop.scale + flap * 10 * sockTop.scale);
    ctx.lineTo(sockTop.x + 19 * sockTop.scale, sockTop.y + 3.6 * sockTop.scale + flap * 10 * sockTop.scale);
    ctx.lineTo(sockTop.x + 11 * sockTop.scale, sockTop.y + 4.4 * sockTop.scale + flap * 6 * sockTop.scale);
    ctx.closePath();
    ctx.fill();
  }
  // Small hangar and fuel drums beside the strip.
  drawBlock(ctx, cam, w, h, { x: r.x + 150, z: r.z0 + 260, w: 120, d: 90, h: 42, tone: 0.75, roof: 0.9 });
}

function drawBridge(ctx, cam, w, h) {
  const z = WORLD.bridge.z;
  const cx = riverX(z);
  const deckY = WORLD.bridge.deckY;
  const x0 = cx - 430, x1 = cx + 430;
  const a = project(cam, w, h, x0, deckY, z);
  const b = project(cam, w, h, x1, deckY, z);
  if (!a || !b) return;
  const sag = (t) => deckY - Math.sin(t * Math.PI) * 26;
  // Deck.
  ctx.strokeStyle = fogMix([122, 88, 60], a.depth);
  ctx.lineWidth = Math.max(2, a.scale * 7);
  ctx.beginPath();
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const p = project(cam, w, h, lerp(x0, x1, t), sag(t), z);
    if (!p) continue;
    if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
  // Towers and main cables.
  for (const tx of [cx - 250, cx + 250]) {
    const foot = project(cam, w, h, tx, groundHeight(tx, z), z);
    const top = project(cam, w, h, tx, deckY + 118, z);
    if (foot && top) {
      ctx.strokeStyle = fogMix([150, 66, 48], foot.depth);
      ctx.lineWidth = Math.max(2, foot.scale * 8);
      ctx.beginPath(); ctx.moveTo(foot.x, foot.y); ctx.lineTo(top.x, top.y); ctx.stroke();
    }
  }
  ctx.strokeStyle = "rgba(70,48,40,0.85)";
  ctx.lineWidth = Math.max(1.2, a.scale * 2.2);
  for (const sideZ of [-9, 9]) {
    ctx.beginPath();
    for (let i = 0; i <= 32; i++) {
      const t = i / 32;
      const x = lerp(x0, x1, t);
      const towerLift = Math.pow(Math.abs(t - 0.5) * 2, 2.4) * 104;
      const p = project(cam, w, h, x, sag(t) + 8 + towerLift * Math.sin(t * Math.PI), z + sideZ);
      if (!p) continue;
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    // Hangers.
    ctx.lineWidth = Math.max(0.8, a.scale * 1.1);
    for (let i = 2; i < 32; i += 2) {
      const t = i / 32;
      const x = lerp(x0, x1, t);
      const towerLift = Math.pow(Math.abs(t - 0.5) * 2, 2.4) * 104;
      const top = project(cam, w, h, x, sag(t) + 8 + towerLift * Math.sin(t * Math.PI), z + sideZ);
      const bot = project(cam, w, h, x, sag(t), z + sideZ);
      if (top && bot) { ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(bot.x, bot.y); ctx.stroke(); }
    }
  }
}

function drawWaterfall(ctx, cam, w, h, time) {
  const z = WORLD.waterfall.z;
  const x = riverX(z) + 330;
  const topY = groundHeight(x, z);
  const top = project(cam, w, h, x, topY, z);
  const bot = project(cam, w, h, x - 60, WORLD.riverLevel + 6, z + 30);
  if (!top || !bot) return;
  const width = Math.max(3, top.scale * 46);
  const g = ctx.createLinearGradient(top.x, top.y, bot.x, bot.y);
  g.addColorStop(0, "rgba(220,246,250,0.95)");
  g.addColorStop(0.6, "rgba(140,216,224,0.85)");
  g.addColorStop(1, "rgba(240,252,252,0.95)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(top.x - width / 2, top.y);
  ctx.quadraticCurveTo(top.x - width * 0.2, (top.y + bot.y) / 2, bot.x - width * 0.75, bot.y);
  ctx.lineTo(bot.x + width * 0.75, bot.y);
  ctx.quadraticCurveTo(top.x + width * 0.2, (top.y + bot.y) / 2, top.x + width / 2, top.y);
  ctx.closePath();
  ctx.fill();
  // Falling streaks and plunge-pool mist.
  ctx.strokeStyle = "rgba(255,255,255,0.65)";
  ctx.lineWidth = Math.max(1, top.scale * 2.4);
  for (let i = 0; i < 7; i++) {
    const off = (i / 6 - 0.5) * width * 0.8;
    const phase = (time * 0.7 + i * 0.37) % 1;
    const y0 = lerp(top.y, bot.y, phase);
    ctx.beginPath();
    ctx.moveTo(lerp(top.x, bot.x, phase) + off, y0);
    ctx.lineTo(lerp(top.x, bot.x, phase + 0.16) + off * 1.15, lerp(top.y, bot.y, phase + 0.16));
    ctx.stroke();
  }
  const mist = ctx.createRadialGradient(bot.x, bot.y, 2, bot.x, bot.y, width * 1.7);
  mist.addColorStop(0, "rgba(245,252,252,0.75)");
  mist.addColorStop(1, "rgba(245,252,252,0)");
  ctx.fillStyle = mist;
  ctx.beginPath();
  ctx.ellipse(bot.x, bot.y, width * 1.7, width * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawBalloons(ctx, cam, w, h, time) {
  for (const balloon of BALLOONS) {
    const bx = balloon.x + Math.sin(time * balloon.drift * 10) * 60;
    const by = balloon.y + Math.sin(time * 0.24 + balloon.z) * 14;
    const p = project(cam, w, h, bx, by, balloon.z);
    if (!p || p.x < -120 || p.x > w + 120) continue;
    const r = Math.max(7, p.scale * 58);
    for (let i = -3; i <= 3; i++) {
      ctx.fillStyle = i % 2 ? balloon.hue : "#f6e7c8";
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r * Math.abs(Math.cos((i / 3.6) * Math.PI / 2)) + 1, r * 1.16, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = "rgba(70,48,40,0.8)";
    ctx.lineWidth = Math.max(1, p.scale * 2);
    ctx.beginPath();
    ctx.moveTo(p.x - r * 0.4, p.y + r * 0.95);
    ctx.lineTo(p.x - r * 0.2, p.y + r * 1.5);
    ctx.moveTo(p.x + r * 0.4, p.y + r * 0.95);
    ctx.lineTo(p.x + r * 0.2, p.y + r * 1.5);
    ctx.stroke();
    ctx.fillStyle = "#8a5c38";
    ctx.fillRect(p.x - r * 0.24, p.y + r * 1.48, r * 0.48, r * 0.4);
  }
}

// Golden rings: thick torus look with a bright rim, sparkle and a soft glow.
// The next ring pulses; cleared rings fade to a pale echo.
export function drawRings(ctx, cam, w, h, nextRing, time) {
  const order = RINGS.map((ring, i) => ({ ring, i }))
    .sort((a, b) => Math.hypot(b.ring.x - cam.x, b.ring.z - cam.z)
      - Math.hypot(a.ring.x - cam.x, a.ring.z - cam.z));
  for (const { ring, i } of order) {
    if (Math.hypot(ring.x - cam.x, ring.z - cam.z) > 2700) continue;
    const pts = [];
    let ok = true;
    for (let k = 0; k <= 44; k++) {
      const a = (k / 44) * Math.PI * 2;
      const p = project(cam, w, h,
        ring.x + Math.cos(a) * ring.radius,
        ring.y + Math.sin(a) * ring.radius, ring.z);
      if (!p) { ok = false; break; }
      pts.push(p);
    }
    if (!ok) continue;
    const centre = project(cam, w, h, ring.x, ring.y, ring.z);
    const done = i < nextRing;
    if (done) continue;
    const active = i === nextRing;
    const pulse = active ? 1 + Math.sin(time * 3.2) * 0.06 : 1;
    if (active && centre) {
      const glow = ctx.createRadialGradient(centre.x, centre.y, 4, centre.x, centre.y, ring.radius * centre.scale * 1.5);
      glow.addColorStop(0, "rgba(255,205,90,0.20)");
      glow.addColorStop(1, "rgba(255,205,90,0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(centre.x, centre.y, ring.radius * centre.scale * 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
    const trace = (scaleAboutCentre) => {
      ctx.beginPath();
      pts.forEach((p, k) => {
        const x = centre.x + (p.x - centre.x) * scaleAboutCentre;
        const y = centre.y + (p.y - centre.y) * scaleAboutCentre;
        if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.closePath();
    };
    ctx.lineJoin = "round";
    trace(pulse);
    ctx.strokeStyle = done ? "rgba(240,230,205,0.35)" : "rgba(146,92,20,0.9)";
    ctx.lineWidth = Math.max(3, centre.scale * 13);
    ctx.stroke();
    trace(pulse);
    ctx.strokeStyle = done ? "rgba(240,230,205,0.4)" : "#f2b83c";
    ctx.lineWidth = Math.max(2, centre.scale * 9);
    ctx.stroke();
    trace(pulse);
    ctx.strokeStyle = done ? "rgba(255,250,235,0.35)" : "#ffe9a8";
    ctx.lineWidth = Math.max(1.2, centre.scale * 3.6);
    ctx.stroke();
    if (active) {
      // Sparkles travelling around the rim.
      ctx.fillStyle = "#fff6d8";
      for (let k = 0; k < 5; k++) {
        const a = time * 1.7 + (k * Math.PI * 2) / 5;
        const p = project(cam, w, h,
          ring.x + Math.cos(a) * ring.radius,
          ring.y + Math.sin(a) * ring.radius, ring.z);
        if (!p) continue;
        const s = Math.max(2, p.scale * 6);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - s);
        ctx.lineTo(p.x + s * 0.32, p.y);
        ctx.lineTo(p.x, p.y + s);
        ctx.lineTo(p.x - s * 0.32, p.y);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
}

// The mail crate under its parachute, drifting toward the plaza.
export function drawCargo(ctx, cam, w, h, cargo, time) {
  if (!cargo || cargo.landed && cargo.age > 14) return;
  const p = project(cam, w, h, cargo.x, cargo.y, cargo.z);
  if (!p) return;
  const s = Math.max(0.5, p.scale);
  if (!cargo.landed) {
    const sway = Math.sin(time * 1.8) * 8 * s;
    ctx.fillStyle = "#e8e0cc";
    ctx.beginPath();
    ctx.ellipse(p.x + sway, p.y - 34 * s, 34 * s, 15 * s, 0, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#b3402e";
    for (const t of [-0.66, 0, 0.66]) {
      ctx.beginPath();
      ctx.ellipse(p.x + sway + t * 30 * s, p.y - 34 * s, 10 * s, 15 * s, 0, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = "rgba(70,52,40,0.85)";
    ctx.lineWidth = Math.max(1, 1.6 * s);
    for (const t of [-1, -0.4, 0.4, 1]) {
      ctx.beginPath();
      ctx.moveTo(p.x + sway + t * 32 * s, p.y - 34 * s);
      ctx.lineTo(p.x, p.y - 6 * s);
      ctx.stroke();
    }
  }
  ctx.fillStyle = "#9a6c40";
  ctx.fillRect(p.x - 13 * s, p.y - 8 * s, 26 * s, 20 * s);
  ctx.strokeStyle = "#6e4a28";
  ctx.lineWidth = Math.max(1, 2 * s);
  ctx.strokeRect(p.x - 13 * s, p.y - 8 * s, 26 * s, 20 * s);
  ctx.beginPath();
  ctx.moveTo(p.x - 13 * s, p.y + 2 * s);
  ctx.lineTo(p.x + 13 * s, p.y + 2 * s);
  ctx.moveTo(p.x, p.y - 8 * s);
  ctx.lineTo(p.x, p.y + 12 * s);
  ctx.stroke();
  ctx.fillStyle = "#f6e7c8";
  ctx.font = "700 " + Math.max(7, Math.round(11 * s)) + "px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("MAIL", p.x, p.y + 6 * s);
}

export function drawWorld(ctx, w, h, cam, state, time) {
  drawSky(ctx, w, h, cam, time);
  drawTerrain(ctx, w, h, cam, time);
  drawRunway(ctx, cam, w, h, time);
  drawBridge(ctx, cam, w, h);
  drawWaterfall(ctx, cam, w, h, time);
  drawTown(ctx, cam, w, h);
  drawPalms(ctx, cam, w, h, time);
  drawBalloons(ctx, cam, w, h, time);
  drawRings(ctx, cam, w, h, state.nextRing, time);
  drawCargo(ctx, cam, w, h, state.cargo, time);
  // Warm dusk grade and gentle vignette to seat the scene.
  const grade = ctx.createLinearGradient(0, 0, 0, h);
  grade.addColorStop(0, "rgba(80,60,120,0.10)");
  grade.addColorStop(0.55, "rgba(255,170,100,0.05)");
  grade.addColorStop(1, "rgba(120,50,30,0.14)");
  ctx.fillStyle = grade;
  ctx.fillRect(0, 0, w, h);
  const vig = ctx.createRadialGradient(w / 2, h / 2, h * 0.42, w / 2, h / 2, h * 0.98);
  vig.addColorStop(0, "rgba(40,18,12,0)");
  vig.addColorStop(1, "rgba(40,18,12,0.30)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
}
