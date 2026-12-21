// The aircraft: a vintage twin-engine mail plane drawn big in the chase
// view — cream fuselage, teal cheatline, red tail, glossy canopy, spinning
// propellers with translucent blur discs, riveted panels and a soft shadow
// that slides over the canyon floor. The cockpit is a slim lit panel.

function path(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}
function ellipse(ctx, x, y, rx, ry, rot) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot || 0, 0, Math.PI * 2);
}
function grad(ctx, x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [t, c] of stops) g.addColorStop(t, c);
  return g;
}

// One propeller: blurred disc, hub, and three blades caught mid-spin.
function drawPropeller(ctx, x, y, r, angle, power) {
  const disc = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
  disc.addColorStop(0, "rgba(40,34,30,0.05)");
  disc.addColorStop(0.82, "rgba(40,34,30," + (0.10 + power * 0.10) + ")");
  disc.addColorStop(0.97, "rgba(30,26,24," + (0.22 + power * 0.16) + ")");
  disc.addColorStop(1, "rgba(30,26,24,0)");
  ctx.fillStyle = disc;
  ellipse(ctx, x, y, r * 0.34, r, 0);
  ctx.fill();
  for (let i = 0; i < 3; i++) {
    const a = angle + (i * Math.PI * 2) / 3;
    const bx = Math.sin(a) * r * 0.34, by = -Math.cos(a) * r;
    ctx.strokeStyle = "rgba(52,40,34,0.55)";
    ctx.lineWidth = r * 0.075;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + bx, y + by);
    ctx.stroke();
    ctx.strokeStyle = "rgba(240,214,150,0.8)";
    ctx.lineWidth = r * 0.05;
    ctx.beginPath();
    ctx.moveTo(x + bx * 0.86, y + by * 0.86);
    ctx.lineTo(x + bx, y + by);
    ctx.stroke();
  }
  ctx.fillStyle = grad(ctx, x - 6, y - 8, x + 6, y + 8, [[0, "#f4e3c2"], [0.5, "#c8a06a"], [1, "#7d5c34"]]);
  ellipse(ctx, x, y, r * 0.11, r * 0.13, 0);
  ctx.fill();
}

// Engine nacelle with exhaust stacks, cooling gills and a red cowling ring.
function drawNacelle(ctx, x, y, s, side, propAngle, power, gearDown) {
  ctx.fillStyle = grad(ctx, x, y - 34 * s, x, y + 40 * s,
    [[0, "#fdf3dd"], [0.45, "#f0dcba"], [0.8, "#c9a877"], [1, "#9a7a4e"]]);
  path(ctx, [
    [x - 30 * s, y - 16 * s], [x + 30 * s, y - 16 * s], [x + 36 * s, y + 8 * s],
    [x + 26 * s, y + 38 * s], [x - 4 * s, y + 52 * s], [x - 28 * s, y + 34 * s],
    [x - 36 * s, y + 4 * s],
  ]);
  ctx.fill();
  ctx.strokeStyle = "rgba(120,86,50,0.5)";
  ctx.lineWidth = 1.6 * s;
  ctx.stroke();
  // Cowling ring and intake.
  ctx.fillStyle = "#b3402e";
  ellipse(ctx, x, y - 14 * s, 30 * s, 15 * s, 0);
  ctx.fill();
  ctx.fillStyle = "#3a2c26";
  ellipse(ctx, x, y - 15 * s, 21 * s, 10 * s, 0);
  ctx.fill();
  ctx.fillStyle = "rgba(255,190,120,0.5)";
  ellipse(ctx, x - 8 * s, y - 19 * s, 9 * s, 4 * s, -0.4);
  ctx.fill();
  // Teal cheatline sweeping back along the nacelle.
  ctx.fillStyle = "#1f6f74";
  path(ctx, [
    [x - 34 * s, y + 6 * s], [x + 34 * s, y + 6 * s],
    [x + 26 * s, y + 20 * s], [x - 27 * s, y + 20 * s],
  ]);
  ctx.fill();
  // Exhaust stubs with a warm shimmer.
  ctx.strokeStyle = "#6e4f36";
  ctx.lineWidth = 5 * s;
  ctx.lineCap = "round";
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(x + side * (30 + i * 3) * s, y + (16 + i * 7) * s);
    ctx.lineTo(x + side * (42 + i * 3) * s, y + (24 + i * 7) * s);
    ctx.stroke();
  }
  if (gearDown) {
    ctx.strokeStyle = "#4c4238";
    ctx.lineWidth = 7 * s;
    ctx.beginPath();
    ctx.moveTo(x, y + 44 * s);
    ctx.lineTo(x + side * 13 * s, y + 102 * s);
    ctx.stroke();
    ctx.fillStyle = "#2c2622";
    ellipse(ctx, x + side * 14 * s, y + 116 * s, 14 * s, 19 * s, 0);
    ctx.fill();
    ctx.fillStyle = "#d8c49a";
    ellipse(ctx, x + side * 14 * s, y + 116 * s, 6 * s, 9 * s, 0);
    ctx.fill();
  }
  drawPropeller(ctx, x, y - 18 * s, 92 * s, propAngle, power);
}

// The whole mail plane from behind and slightly above, banked with the turn.
export function drawMailPlane(ctx, cx, cy, scale, bank, pitch, propAngle, power, gearDown, flaps) {
  const s = scale;
  ctx.save();
  ctx.translate(cx, cy + pitch * 26 * s);
  ctx.rotate(bank * 0.92);
  ctx.scale(1, 1 - Math.abs(pitch) * 0.10);

  // Tailplane and red fin with a cream flash.
  ctx.fillStyle = grad(ctx, 0, 118 * s, 0, 168 * s, [[0, "#f6e7c8"], [1, "#c2a173"]]);
  path(ctx, [[-118 * s, 138 * s], [118 * s, 138 * s], [96 * s, 160 * s], [-96 * s, 160 * s]]);
  ctx.fill();
  ctx.fillStyle = "#b3402e";
  path(ctx, [[-16 * s, 96 * s], [14 * s, 82 * s], [20 * s, 150 * s], [-14 * s, 154 * s]]);
  ctx.fill();
  ctx.fillStyle = "#f6e7c8";
  path(ctx, [[-13 * s, 116 * s], [16 * s, 106 * s], [17 * s, 122 * s], [-12 * s, 130 * s]]);
  ctx.fill();
  ctx.fillStyle = "#7e2a1e";
  ctx.font = "700 " + Math.round(17 * s) + "px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("CM", 1 * s, 148 * s);

  // Main wing: long tapered panels with warm sunset light on top.
  const wingGrad = grad(ctx, 0, -46 * s, 0, 66 * s,
    [[0, "#fdf6e2"], [0.4, "#f3e2bc"], [0.78, "#d9ba8a"], [1, "#b28d5c"]]);
  for (const side of [-1, 1]) {
    ctx.fillStyle = wingGrad;
    path(ctx, [
      [side * 26 * s, -34 * s], [side * 318 * s, 6 * s], [side * 330 * s, 26 * s],
      [side * 300 * s, 48 * s], [side * 120 * s, 62 * s], [side * 30 * s, 58 * s],
    ]);
    ctx.fill();
    ctx.strokeStyle = "rgba(130,94,54,0.55)";
    ctx.lineWidth = 2 * s;
    ctx.stroke();
    // Panel lines and aileron hinge.
    ctx.strokeStyle = "rgba(140,102,60,0.35)";
    ctx.lineWidth = 1.4 * s;
    for (const t of [0.38, 0.62, 0.84]) {
      ctx.beginPath();
      ctx.moveTo(side * (40 + 270 * t) * s, (-28 + 44 * t) * s);
      ctx.lineTo(side * (44 + 258 * t) * s, (58 - 12 * t) * s);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(side * 196 * s, 52 * s);
    ctx.lineTo(side * 302 * s, 44 * s);
    ctx.stroke();
    // Flap droop when deployed.
    if (flaps > 0) {
      ctx.fillStyle = "#c8a877";
      path(ctx, [
        [side * 44 * s, 58 * s], [side * 188 * s, 54 * s],
        [side * 188 * s, (54 + flaps * 20) * s], [side * 46 * s, (58 + flaps * 22) * s],
      ]);
      ctx.fill();
    }
    // Wingtip navigation light.
    ctx.fillStyle = side < 0 ? "#ff5a4a" : "#5aff8a";
    ellipse(ctx, side * 326 * s, 24 * s, 5 * s, 5 * s, 0);
    ctx.fill();
    ctx.fillStyle = side < 0 ? "rgba(255,90,74,0.25)" : "rgba(90,255,138,0.25)";
    ellipse(ctx, side * 326 * s, 24 * s, 13 * s, 13 * s, 0);
    ctx.fill();
  }

  // Fuselage: rounded cream body tapering to the tail.
  ctx.fillStyle = grad(ctx, -58 * s, 0, 58 * s, 0,
    [[0, "#a8835c"], [0.22, "#e8d2a8"], [0.5, "#fdf3da"], [0.78, "#ecd6ac"], [1, "#9c7a52"]]);
  path(ctx, [
    [0, -96 * s], [34 * s, -78 * s], [52 * s, -34 * s], [56 * s, 22 * s],
    [42 * s, 84 * s], [20 * s, 138 * s], [0, 156 * s], [-20 * s, 138 * s],
    [-42 * s, 84 * s], [-56 * s, 22 * s], [-52 * s, -34 * s], [-34 * s, -78 * s],
  ]);
  ctx.fill();
  ctx.strokeStyle = "rgba(120,86,50,0.45)";
  ctx.lineWidth = 1.8 * s;
  ctx.stroke();

  // Teal cheatline and cabin windows down each side.
  for (const side of [-1, 1]) {
    ctx.fillStyle = "#1f6f74";
    path(ctx, [
      [side * 53 * s, -6 * s], [side * 55 * s, 14 * s], [side * 42 * s, 80 * s],
      [side * 36 * s, 76 * s], [side * 47 * s, 12 * s], [side * 46 * s, -4 * s],
    ]);
    ctx.fill();
    for (let i = 0; i < 4; i++) {
      const wy = (2 + i * 22) * s, wx = side * (50 - i * 3.4) * s;
      ctx.fillStyle = grad(ctx, wx - 6 * s, wy - 7 * s, wx + 6 * s, wy + 7 * s,
        [[0, "#ffe9bd"], [0.45, "#7fb6bd"], [1, "#2c5a63"]]);
      ellipse(ctx, wx, wy, 5.5 * s, 7.5 * s, side * 0.12);
      ctx.fill();
      ctx.strokeStyle = "rgba(90,64,40,0.6)";
      ctx.lineWidth = 1.2 * s;
      ctx.stroke();
    }
  }

  // Glossy canopy with sunset reflection and a pilot silhouette.
  ctx.fillStyle = grad(ctx, -30 * s, -92 * s, 34 * s, -18 * s,
    [[0, "#ffe3ae"], [0.3, "#a8d4d8"], [0.62, "#3d7d8c"], [1, "#1d4552"]]);
  path(ctx, [
    [0, -94 * s], [26 * s, -80 * s], [34 * s, -44 * s], [26 * s, -16 * s],
    [-26 * s, -16 * s], [-34 * s, -44 * s], [-26 * s, -80 * s],
  ]);
  ctx.fill();
  ctx.strokeStyle = "rgba(70,50,34,0.65)";
  ctx.lineWidth = 2.2 * s;
  ctx.stroke();
  ctx.fillStyle = "rgba(255,244,214,0.55)";
  path(ctx, [[-22 * s, -84 * s], [-6 * s, -90 * s], [-14 * s, -34 * s], [-26 * s, -40 * s]]);
  ctx.fill();
  ctx.fillStyle = "rgba(38,30,28,0.85)";
  ellipse(ctx, 0, -46 * s, 10 * s, 12 * s, 0);
  ctx.fill();
  path(ctx, [[-15 * s, -18 * s], [15 * s, -18 * s], [10 * s, -34 * s], [-10 * s, -34 * s]]);
  ctx.fill();
  ctx.strokeStyle = "rgba(70,50,34,0.7)";
  ctx.lineWidth = 2.4 * s;
  ctx.beginPath();
  ctx.moveTo(0, -93 * s);
  ctx.lineTo(0, -17 * s);
  ctx.stroke();

  // Dorsal stripe, antenna mast and wire to the fin.
  ctx.fillStyle = "#b3402e";
  path(ctx, [[-7 * s, -14 * s], [7 * s, -14 * s], [4 * s, 120 * s], [-4 * s, 120 * s]]);
  ctx.fill();
  // Fin rising behind the fuselage, red with a cream flash and fleet letters.
  ctx.fillStyle = grad(ctx, 0, 58 * s, 0, 158 * s, [[0, "#cf5540"], [1, "#93301f"]]);
  path(ctx, [[-15 * s, 158 * s], [-9 * s, 84 * s], [4 * s, 62 * s], [15 * s, 84 * s], [16 * s, 158 * s]]);
  ctx.fill();
  ctx.strokeStyle = "rgba(110,44,30,0.6)";
  ctx.lineWidth = 1.8 * s;
  ctx.stroke();
  ctx.fillStyle = "#f6e7c8";
  path(ctx, [[-11 * s, 104 * s], [13 * s, 96 * s], [14 * s, 112 * s], [-10 * s, 119 * s]]);
  ctx.fill();
  ctx.fillStyle = "#fff3da";
  ctx.font = "700 " + Math.round(19 * s) + "px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("CM", 1 * s, 142 * s);
  ctx.strokeStyle = "rgba(60,44,34,0.8)";
  ctx.lineWidth = 2 * s;
  ctx.beginPath();
  ctx.moveTo(0, 6 * s);
  ctx.lineTo(0, -16 * s);
  ctx.stroke();
  ctx.strokeStyle = "rgba(60,44,34,0.4)";
  ctx.lineWidth = 1.2 * s;
  ctx.beginPath();
  ctx.moveTo(0, -15 * s);
  ctx.lineTo(2 * s, 88 * s);
  ctx.stroke();

  // Engines last so the propellers sweep over the wing.
  drawNacelle(ctx, -158 * s, -6 * s, s, -1, propAngle, power, gearDown);
  drawNacelle(ctx, 158 * s, -6 * s, s, 1, -propAngle + 1.3, power, gearDown);

  // Warm rim light along the sunward edges.
  ctx.strokeStyle = "rgba(255,196,120,0.75)";
  ctx.lineWidth = 3 * s;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-318 * s, 8 * s);
  ctx.quadraticCurveTo(-160 * s, -26 * s, -40 * s, -36 * s);
  ctx.stroke();
  ctx.restore();
}

// Soft aircraft shadow projected onto the ground below.
export function drawPlaneShadow(ctx, x, y, scale, bank, alpha) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(bank * 0.7);
  ctx.fillStyle = "rgba(52,26,20," + alpha + ")";
  ellipse(ctx, 0, 0, 150 * scale, 26 * scale, 0);
  ctx.fill();
  ellipse(ctx, 0, 34 * scale, 26 * scale, 52 * scale, 0);
  ctx.fill();
  ctx.restore();
}

function gauge(ctx, x, y, r, value, min, max, label, unit, warn) {
  ctx.fillStyle = "#241d1a";
  ellipse(ctx, x, y, r, r, 0);
  ctx.fill();
  ctx.strokeStyle = warn ? "#ff7a5c" : "#c8a877";
  ctx.lineWidth = 2.4;
  ctx.stroke();
  const a0 = Math.PI * 0.78, a1 = Math.PI * 2.22;
  ctx.strokeStyle = "rgba(246,231,200,0.75)";
  ctx.lineWidth = 1.6;
  for (let i = 0; i <= 10; i++) {
    const a = a0 + ((a1 - a0) * i) / 10;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78);
    ctx.lineTo(x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9);
    ctx.stroke();
  }
  const t = Math.max(0, Math.min(1, (value - min) / (max - min)));
  const na = a0 + (a1 - a0) * t;
  ctx.strokeStyle = "#ffd98a";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(na) * r * 0.74, y + Math.sin(na) * r * 0.74);
  ctx.stroke();
  ctx.fillStyle = "#f6e7c8";
  ellipse(ctx, x, y, 4, 4, 0);
  ctx.fill();
  ctx.fillStyle = "#e8d2a8";
  ctx.font = "700 11px ui-monospace, monospace";
  ctx.textAlign = "center";
  ctx.fillText(label, x, y + r * 0.52);
  ctx.fillStyle = "#ffd98a";
  ctx.font = "700 14px ui-monospace, monospace";
  ctx.fillText(Math.round(value) + unit, x, y + r * 0.52 + 15);
}

// Slim cockpit: windshield frame, glareshield, lit gauges, yoke, throttle.
export function drawCockpit(ctx, w, h, flight, bank, pitch) {
  const panelY = h * 0.74;
  // Windshield pillars.
  ctx.fillStyle = "rgba(43,32,28,0.92)";
  path(ctx, [[0, 0], [w * 0.075, 0], [w * 0.16, panelY], [0, h]]);
  ctx.fill();
  path(ctx, [[w, 0], [w * 0.925, 0], [w * 0.84, panelY], [w, h]]);
  ctx.fill();
  path(ctx, [[0, 0], [w, 0], [w, h * 0.045], [w * 0.6, h * 0.075], [w * 0.4, h * 0.075], [0, h * 0.045]]);
  ctx.fill();
  ctx.fillStyle = "rgba(255,196,120,0.35)";
  ctx.fillRect(w * 0.075, 0, 3, panelY * 0.9);
  // Glareshield and panel.
  ctx.fillStyle = grad(ctx, 0, panelY - 14, 0, h, [[0, "#5a4438"], [0.12, "#3d2f28"], [1, "#241c18"]]);
  path(ctx, [[w * 0.1, panelY], [w * 0.9, panelY], [w, h], [0, h]]);
  ctx.fill();
  ctx.fillStyle = "rgba(255,190,110,0.28)";
  ctx.fillRect(w * 0.1, panelY - 3, w * 0.8, 3);
  // Engine nacelles peeking over the nose sides, props spinning.
  for (const side of [-1, 1]) {
    const nx = w / 2 + side * w * 0.295, ny = panelY + 16;
    ctx.fillStyle = grad(ctx, nx, ny - 40, nx, ny + 30, [[0, "#f3e2bc"], [1, "#a8835c"]]);
    ellipse(ctx, nx, ny, 46, 26, 0);
    ctx.fill();
    ctx.fillStyle = "#b3402e";
    ellipse(ctx, nx, ny - 14, 34, 13, 0);
    ctx.fill();
    drawPropeller(ctx, nx, ny - 20, 78, flight.propAngle * side, flight.throttle);
  }
  // Gauges: airspeed, altitude, heading, vertical speed, rpm.
  const gy = panelY + (h - panelY) * 0.46, gr = Math.min(52, (h - panelY) * 0.34);
  gauge(ctx, w * 0.30, gy, gr, flight.speedKt, 0, 180, "SPEED", " kt", flight.stall);
  gauge(ctx, w * 0.415, gy, gr, flight.altFt / 100, 0, 60, "ALT x100", " ft", false);
  // Artificial horizon.
  const hx = w * 0.5, hy = gy;
  ctx.save();
  ctx.beginPath();
  ctx.arc(hx, hy, gr, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(hx, hy);
  ctx.rotate(-bank);
  ctx.fillStyle = "#7fb6bd";
  ctx.fillRect(-gr, -gr + pitch * 60, gr * 2, gr);
  ctx.fillStyle = "#a85a34";
  ctx.fillRect(-gr, pitch * 60, gr * 2, gr);
  ctx.fillStyle = "#f6e7c8";
  ctx.fillRect(-gr, pitch * 60 - 1.5, gr * 2, 3);
  ctx.restore();
  ctx.strokeStyle = "#c8a877";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(hx, hy, gr, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "#ffd98a";
  ctx.lineWidth = 3.4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(hx - 30, hy);
  ctx.lineTo(hx - 9, hy);
  ctx.moveTo(hx + 9, hy);
  ctx.lineTo(hx + 30, hy);
  ctx.stroke();
  ctx.fillStyle = "#ffd98a";
  ellipse(ctx, hx, hy, 3.6, 3.6, 0);
  ctx.fill();
  gauge(ctx, w * 0.585, gy, gr, flight.headingDeg, 0, 360, "HEADING", "°", false);
  gauge(ctx, w * 0.70, gy, gr, flight.vsiFpm / 100, -20, 20, "VSI x100", "", false);
  // Yoke and throttle quadrant.
  ctx.strokeStyle = "#191412";
  ctx.lineWidth = 11;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(w * 0.5, h + 6);
  ctx.lineTo(w * 0.5, gy + gr + 26);
  ctx.stroke();
  ctx.save();
  ctx.translate(w * 0.5, gy + gr + 22);
  ctx.rotate(bank * 0.8);
  ctx.strokeStyle = "#2c2320";
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(-52, 0);
  ctx.quadraticCurveTo(0, -18, 52, 0);
  ctx.stroke();
  ctx.restore();
  const tx = w * 0.79, ty = panelY + (h - panelY) * 0.3;
  ctx.fillStyle = "#191412";
  path(ctx, [[tx - 16, ty + 64], [tx + 16, ty + 64], [tx + 10, ty], [tx - 10, ty]]);
  ctx.fill();
  ctx.strokeStyle = "#c8a877";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(tx, ty + 58);
  ctx.lineTo(tx, ty + 58 - flight.throttle * 46);
  ctx.stroke();
  ctx.fillStyle = "#b3402e";
  ellipse(ctx, tx, ty + 54 - flight.throttle * 46, 10, 8, 0);
  ctx.fill();
  ctx.fillStyle = "#e8d2a8";
  ctx.font = "700 11px ui-monospace, monospace";
  ctx.textAlign = "center";
  ctx.fillText("THR", tx, ty + 80);
  // Gear and flap lamps.
  const lamp = (x, label, on, color) => {
    ctx.fillStyle = on ? color : "#3a322c";
    ellipse(ctx, x, panelY + 22, 7, 7, 0);
    ctx.fill();
    ctx.fillStyle = "#e8d2a8";
    ctx.font = "700 11px ui-monospace, monospace";
    ctx.fillText(label, x, panelY + 44);
  };
  lamp(w * 0.20, "GEAR", flight.gearDown, "#5aff8a");
  lamp(w * 0.245, "FLAP", flight.flaps > 0, "#ffd98a");
  lamp(w * 0.755, "STALL", flight.stall, "#ff5a4a");
}
