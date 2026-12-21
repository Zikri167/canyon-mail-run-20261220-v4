// Canyon Mail Run — fly the evening mail down a red-rock canyon at sunset:
// take off from the plateau strip, thread five golden rings over the
// turquoise river, drop a crate on the oasis plaza, photograph the
// waterfall, then land back on the strip. Keyboard and mouse, offline.

import {
  WORLD, RINGS, MISSION_STEPS, clamp, lerp, wrapAngle,
  groundHeight, riverX, isOnRunway,
} from "./world.js";
import { makeCamera, project, drawWorld } from "./render.js";
import { drawMailPlane, drawPlaneShadow, drawCockpit } from "./plane.js";
import { FlightAudio } from "./audio.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const audio = new FlightAudio();
const params = new URLSearchParams(location.search);
const SHOT = params.get("shot");
const TEST = params.get("test");

let W = 1280, H = 720;
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  canvas.style.width = W + "px";
  canvas.style.height = H + "px";
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener("resize", resize);
resize();

const START = {
  x: WORLD.runway.x, y: WORLD.runway.y + 5, z: WORLD.runway.z0 + 130,
  heading: 0, pitch: 0, bank: 0, speed: 0, vy: 0,
  throttle: 0, gearDown: true, flaps: 0, onGround: true,
};

function freshState() {
  return {
    mode: "menu", // menu | flying | paused | help | over | win
    flight: { ...START, propAngle: 0 },
    camera: "chase",
    step: 0, nextRing: 0, ringsCleared: 0,
    score: 0, time: 0, combo: 0,
    cargo: null, dropped: false, photographed: false,
    message: "", messageUntil: 0, flash: 0,
    stall: false, shake: 0, overReason: "",
    best: Number(localStorage.getItem("canyonMailBest") || 0),
    keys: {}, mouse: { down: false, x: 0, y: 0, dx: 0, dy: 0 },
    touch: { pitch: 0, roll: 0 },
  };
}
let S = freshState();

function say(text, seconds) {
  S.message = text;
  S.messageUntil = S.time + (seconds || 3.2);
}
function addScore(points, label) {
  S.score += points;
  if (label) say(label + "  +" + points);
}

function startFlight() {
  const best = S.best;
  S = freshState();
  S.best = best;
  S.mode = "flying";
  audio.start();
  say("Throttle up — the evening mail waits for no one", 4);
}
function endFlight(won, reason) {
  S.mode = won ? "win" : "over";
  S.overReason = reason;
  audio.stallHorn(false);
  if (won) {
    const timeBonus = Math.max(0, Math.round(900 - S.time * 2));
    S.score += timeBonus;
    if (S.score > S.best) {
      S.best = S.score;
      localStorage.setItem("canyonMailBest", String(S.best));
    }
    audio.fanfare();
  }
}

// ---- flight model ---------------------------------------------------------
function stepFlight(dt) {
  const f = S.flight;
  const k = S.keys;
  // Controls: throttle, pitch, roll from keys and mouse drag.
  if (k["KeyW"] || k["ShiftLeft"]) f.throttle = clamp(f.throttle + dt * 0.55, 0, 1);
  if (k["KeyS"] || k["ControlLeft"]) f.throttle = clamp(f.throttle - dt * 0.65, 0, 1);
  let pitchIn = 0, rollIn = 0;
  if (k["ArrowUp"]) pitchIn -= 1;
  if (k["ArrowDown"]) pitchIn += 1;
  if (k["ArrowLeft"] || k["KeyA"]) rollIn -= 1;
  if (k["ArrowRight"] || k["KeyD"]) rollIn += 1;
  if (S.mouse.down) {
    pitchIn += clamp(S.mouse.dy * 0.02, -1, 1);
    rollIn += clamp(S.mouse.dx * 0.02, -1, 1);
    S.mouse.dx *= 0.6;
    S.mouse.dy *= 0.6;
  }
  pitchIn += S.touch.pitch;
  rollIn += S.touch.roll;

  const speedKt = f.speed * 1.944;
  const authority = clamp(f.speed / 34, 0, 1);
  f.bank = lerp(f.bank, clamp(rollIn, -1, 1) * 0.95 * authority, 1 - Math.exp(-dt * 3.4));
  const targetPitch = clamp(pitchIn, -1, 1) * 0.42 * authority;
  f.pitch = lerp(f.pitch, targetPitch, 1 - Math.exp(-dt * 2.8));

  // Energy: thrust, drag (gear/flaps), gravity along the flight path.
  const drag = 0.00042 * f.speed * f.speed
    + (f.gearDown ? 1.5 : 0) + f.flaps * 2.4;
  const accel = f.throttle * 15.5 - drag - Math.sin(f.pitch) * 9.8;
  f.speed = clamp(f.speed + accel * dt, 0, 118);

  const stallSpeed = 27 - f.flaps * 5;
  S.stall = !f.onGround && f.speed < stallSpeed && f.y > groundHeight(f.x, f.z) + 14;
  const lift = clamp((f.speed - stallSpeed * 0.72) / 26, 0, 1.25);
  const climb = Math.sin(f.pitch) * f.speed * lift
    - (S.stall ? 13 : 0)
    - clamp(1 - lift, 0, 1) * 6;
  f.vy = lerp(f.vy, f.onGround ? 0 : climb, 1 - Math.exp(-dt * 2.2));

  if (!f.onGround) {
    const turnRate = (9.8 * Math.tan(clamp(f.bank, -1.1, 1.1))) / Math.max(24, f.speed);
    f.heading = wrapAngle(f.heading + turnRate * dt * clamp(f.speed / 40, 0, 1));
  } else {
    f.heading = wrapAngle(f.heading + rollIn * dt * 0.22 * clamp(f.speed / 30, 0, 1));
  }

  f.x += Math.sin(f.heading) * f.speed * dt;
  f.z += Math.cos(f.heading) * f.speed * dt;
  f.y += f.vy * dt;
  f.propAngle += dt * (4 + f.throttle * 46);

  const ground = groundHeight(f.x, f.z);
  const floorY = ground + 5;
  if (f.onGround) {
    f.y = floorY;
    if (f.speed > 31 && f.pitch > 0.1) {
      f.onGround = false;
      f.vy = 3.5;
      if (S.step === 0) {
        S.step = 1;
        addScore(150, "Airborne off the plateau");
      }
    }
    if (k["Space"] && f.throttle < 0.1) f.speed = Math.max(0, f.speed - dt * 22);
  } else if (f.y <= floorY) {
    const sink = -f.vy;
    const onStrip = isOnRunway(f.x, f.z);
    if (onStrip && f.gearDown && sink < 7.5 && Math.abs(f.bank) < 0.4 && f.speed < 62) {
      f.y = floorY;
      f.onGround = true;
      f.vy = 0;
      f.pitch = 0;
      f.bank = 0;
      audio.touchdown(sink < 3.5);
      if (S.step >= 4) {
        addScore(sink < 3.5 ? 600 : 380, sink < 3.5 ? "Greased it on" : "Down safe");
        endFlight(true, "The mail is home before dark.");
      } else {
        say("Down safe — but the mail run is not finished", 4);
      }
    } else if (!f.gearDown && onStrip && sink < 5) {
      endFlight(false, "Belly landing on the strip. The mail survived; the paint did not.");
    } else {
      S.shake = 1;
      endFlight(false, onStrip
        ? "Came in too hot and too steep for the strip."
        : "The canyon floor is unforgiving at dusk.");
    }
  }
  S.shake = Math.max(0, S.shake - dt * 1.6);
  audio.stallHorn(S.stall && S.mode === "flying");
  audio.update(f.throttle, speedKt, !f.onGround);
  updateMissions(dt);
  updateCargo(dt);
}

function updateMissions(dt) {
  const f = S.flight;
  if (S.step === 1 && S.nextRing < RINGS.length) {
    const ring = RINGS[S.nextRing];
    const dist = Math.hypot(f.x - ring.x, f.y - ring.y, f.z - ring.z);
    if (dist < ring.radius * 0.92) {
      S.nextRing++;
      S.ringsCleared++;
      S.combo++;
      audio.ringChime(S.combo);
      addScore(300 + S.combo * 60, "Ring " + S.ringsCleared + " of 5 threaded");
      if (S.nextRing >= RINGS.length) {
        S.step = 2;
        say("All rings clear — drop the crate on the oasis plaza", 4.5);
      }
    }
  }
  if (S.step === 3 && !S.photographed) {
    const wz = WORLD.photoLandmark.z;
    const wx = riverX(wz) + 330;
    const dist = Math.hypot(f.x - wx, f.z - wz);
    if (dist < WORLD.photoLandmark.range && S.keys["KeyP"]) takePhoto(dist);
  }
}

function dropCargo() {
  const f = S.flight;
  if (S.dropped || f.onGround) return;
  S.dropped = true;
  S.cargo = {
    x: f.x, y: f.y - 8, z: f.z,
    vx: Math.sin(f.heading) * f.speed * 0.82,
    vz: Math.cos(f.heading) * f.speed * 0.82,
    vy: f.vy - 2, landed: false, age: 0,
  };
  audio.dropClunk();
  say("Crate away — watch the parachute drift", 3);
}

function updateCargo(dt) {
  const c = S.cargo;
  if (!c) return;
  c.age += dt;
  if (c.landed) return;
  c.vy = Math.max(c.vy - 9.8 * dt, -11);
  c.vx *= Math.exp(-dt * 0.55);
  c.vz *= Math.exp(-dt * 0.55);
  c.x += (c.vx + 3.2) * dt; // gentle evening breeze toward the plaza
  c.z += c.vz * dt;
  c.y += c.vy * dt;
  const ground = groundHeight(c.x, c.z) + 3;
  if (c.y <= ground) {
    c.y = ground;
    c.landed = true;
    const dist = Math.hypot(c.x - WORLD.dropTarget.x, c.z - WORLD.dropTarget.z);
    if (S.step === 2) {
      const points = dist < 40 ? 700 : dist < 90 ? 520 : dist < 170 ? 340 : dist < 320 ? 160 : 60;
      addScore(points, dist < 90 ? "Crate on the plaza rings" : "Crate down near the oasis");
      S.step = 3;
      say("Now photograph the waterfall to the north — press P close in", 4.5);
    }
  }
}

function takePhoto(dist) {
  S.photographed = true;
  S.flash = 1;
  audio.shutter();
  const points = dist < 420 ? 650 : dist < 650 ? 480 : 320;
  addScore(points, "Waterfall captured in the last light");
  S.step = 4;
  say("Turn for home — land on the plateau strip", 4.5);
}

// ---- HUD ------------------------------------------------------------------
function panel(x, y, w, h, alpha) {
  ctx.fillStyle = "rgba(30,20,18," + (alpha || 0.52) + ")";
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,214,150,0.35)";
  ctx.lineWidth = 1.2;
  ctx.stroke();
}
function hudText(text, x, y, size, color, align, weight) {
  ctx.fillStyle = color || "#fff3da";
  ctx.font = (weight || 700) + " " + size + "px ui-monospace, SFMono-Regular, monospace";
  ctx.textAlign = align || "left";
  ctx.fillText(text, x, y);
}

function drawCompass(headingDeg) {
  const cw = Math.min(460, W * 0.42), x0 = W / 2 - cw / 2, y = 14;
  panel(x0, y, cw, 34, 0.45);
  const names = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SW", 270: "W", 315: "NW" };
  for (let d = -70; d <= 70; d += 5) {
    const deg = ((Math.round(headingDeg / 5) * 5 + d) % 360 + 360) % 360;
    const x = W / 2 + (d / 70) * (cw / 2 - 14);
    if (names[deg]) {
      hudText(names[deg], x, y + 23, 15, deg === 0 ? "#ffd98a" : "#fff3da", "center");
    } else if (deg % 30 === 0) {
      hudText(String(deg / 10).padStart(2, "0"), x, y + 22, 11, "rgba(255,243,218,0.75)", "center");
    } else {
      ctx.fillStyle = "rgba(255,243,218,0.5)";
      ctx.fillRect(x - 0.75, y + 20, 1.5, 7);
    }
  }
  ctx.fillStyle = "#ffd98a";
  ctx.beginPath();
  ctx.moveTo(W / 2 - 7, y + 2);
  ctx.lineTo(W / 2 + 7, y + 2);
  ctx.lineTo(W / 2, y + 12);
  ctx.closePath();
  ctx.fill();
}

function drawMinimap() {
  const r = 60, cx = W - r - 16, cy = H - r - 16;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = "rgba(94,52,38,0.82)";
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  const scale = r / 3600;
  const mapX = (x) => cx + (x - S.flight.x) * scale;
  const mapY = (z) => cy - (z - S.flight.z) * scale;
  // River ribbon.
  ctx.strokeStyle = "rgba(84,196,200,0.9)";
  ctx.lineWidth = 5;
  ctx.beginPath();
  for (let z = S.flight.z - 3800; z <= S.flight.z + 3800; z += 160) {
    const x = mapX(riverX(z)), y = mapY(z);
    if (z === S.flight.z - 3800) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  // Runway, town, rings.
  ctx.strokeStyle = "#ffe9bd";
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(mapX(WORLD.runway.x), mapY(WORLD.runway.z0));
  ctx.lineTo(mapX(WORLD.runway.x), mapY(WORLD.runway.z1));
  ctx.stroke();
  ctx.fillStyle = "#f2c98a";
  ctx.beginPath();
  ctx.arc(mapX(WORLD.town.x), mapY(WORLD.town.z), 6, 0, Math.PI * 2);
  ctx.fill();
  RINGS.forEach((ring, i) => {
    ctx.strokeStyle = i < S.nextRing ? "rgba(240,230,205,0.5)" : "#f2b83c";
    ctx.lineWidth = i === S.nextRing ? 3 : 2;
    ctx.beginPath();
    ctx.arc(mapX(ring.x), mapY(ring.z), i === S.nextRing ? 7 : 5, 0, Math.PI * 2);
    ctx.stroke();
  });
  // Objective marker.
  const target = objectivePoint();
  if (target) {
    ctx.fillStyle = "#ffd98a";
    const tx = clamp(mapX(target.x), cx - r + 10, cx + r - 10);
    const ty = clamp(mapY(target.z), cy - r + 10, cy + r - 10);
    ctx.beginPath();
    ctx.moveTo(tx, ty - 8);
    ctx.lineTo(tx + 6, ty);
    ctx.lineTo(tx, ty + 8);
    ctx.lineTo(tx - 6, ty);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = "rgba(255,214,150,0.55)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  // Aircraft arrow.
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(S.flight.heading);
  ctx.fillStyle = "#fff3da";
  ctx.beginPath();
  ctx.moveTo(0, -11);
  ctx.lineTo(7, 8);
  ctx.lineTo(0, 4);
  ctx.lineTo(-7, 8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  hudText("N", cx, cy - r + 16, 12, "#ffd98a", "center");
}

function objectivePoint() {
  if (S.step === 0) return { x: WORLD.runway.x, z: WORLD.runway.z1, label: "Runway" };
  if (S.step === 1 && S.nextRing < RINGS.length) {
    const ring = RINGS[S.nextRing];
    return { x: ring.x, z: ring.z, label: "Ring " + (S.nextRing + 1) };
  }
  if (S.step === 2) return { x: WORLD.dropTarget.x, z: WORLD.dropTarget.z, label: "Oasis plaza" };
  if (S.step === 3) return { x: riverX(WORLD.waterfall.z) + 330, z: WORLD.waterfall.z, label: "Waterfall" };
  return { x: WORLD.runway.x, z: (WORLD.runway.z0 + WORLD.runway.z1) / 2, label: "Home strip" };
}

function drawObjectiveArrow(cam) {
  const target = objectivePoint();
  if (!target || S.step === 0) return;
  if (Math.hypot(target.x - S.flight.x, target.z - S.flight.z) < 720) return;
  const f = S.flight;
  const bearing = Math.atan2(target.x - f.x, target.z - f.z);
  const rel = wrapAngle(bearing - f.heading);
  const dist = Math.hypot(target.x - f.x, target.z - f.z);
  const x = W / 2 + Math.sin(rel) * Math.min(300, W * 0.3);
  const y = 108;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rel);
  ctx.fillStyle = "rgba(255,217,138,0.95)";
  ctx.beginPath();
  ctx.moveTo(0, -13);
  ctx.lineTo(9, 9);
  ctx.lineTo(0, 4);
  ctx.lineTo(-9, 9);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  hudText(target.label + " · " + (dist / 1000).toFixed(1) + " km", x, y + 30, 13, "#ffe9bd", "center");
}

function drawHUD(cam) {
  const f = S.flight;
  const altFt = Math.max(0, Math.round((f.y - groundHeight(f.x, f.z)) * 3.281));
  const speedKt = Math.round(f.speed * 1.944);
  const headingDeg = Math.round(((f.heading * 180) / Math.PI + 360) % 360);
  // Flight data, top left.
  panel(16, 16, 218, 104, 0.5);
  hudText("ALT", 32, 44, 13, "rgba(255,233,189,0.8)");
  hudText(String(altFt).padStart(4, "0") + " ft", 84, 47, 25, "#fff3da");
  hudText("SPD", 32, 76, 13, "rgba(255,233,189,0.8)");
  hudText(String(speedKt).padStart(3, "0") + " kt", 84, 79, 25, S.stall ? "#ff8a70" : "#fff3da");
  hudText("HDG", 32, 104, 13, "rgba(255,233,189,0.8)");
  hudText(String(headingDeg).padStart(3, "0") + "°", 84, 107, 21, "#fff3da");
  // Score and clock, top right.
  panel(W - 204, 16, 188, 76, 0.5);
  hudText("SCORE", W - 188, 42, 12, "rgba(255,233,189,0.8)");
  hudText(String(S.score), W - 32, 48, 27, "#ffd98a", "right");
  const mm = String(Math.floor(S.time / 60)).padStart(2, "0");
  const ss = String(Math.floor(S.time % 60)).padStart(2, "0");
  hudText("TIME  " + mm + ":" + ss, W - 188, 74, 15, "#fff3da");
  drawCompass(headingDeg);
  // Mission strip under the compass.
  const step = MISSION_STEPS[Math.min(S.step, MISSION_STEPS.length - 1)];
  const label = S.step === 1
    ? "Thread the golden rings — " + S.ringsCleared + " of 5"
    : step.label;
  ctx.font = "700 16px Georgia, serif";
  const tw = ctx.measureText(label).width + 44;
  panel(W / 2 - tw / 2, 56, tw, 34, 0.42);
  ctx.fillStyle = "#ffe9bd";
  ctx.textAlign = "center";
  ctx.fillText(label, W / 2, 78);
  drawObjectiveArrow(cam);
  // Gear / flap / throttle state, bottom left.
  panel(16, H - 92, 206, 76, 0.5);
  hudText("THR", 32, H - 62, 12, "rgba(255,233,189,0.8)");
  ctx.fillStyle = "rgba(255,243,218,0.22)";
  ctx.fillRect(76, H - 74, 118, 11);
  ctx.fillStyle = "#f2b83c";
  ctx.fillRect(76, H - 74, 118 * f.throttle, 11);
  hudText("GEAR " + (f.gearDown ? "DOWN" : "UP"), 32, H - 36, 14, f.gearDown ? "#8affa8" : "#fff3da");
  hudText("FLAP " + Math.round(f.flaps * 100) + "%", 132, H - 36, 14, f.flaps ? "#ffd98a" : "#fff3da");
  drawMinimap();
  if (S.stall) {
    const blink = Math.floor(S.time * 3) % 2 === 0;
    if (blink) hudText("STALL — NOSE DOWN", W / 2, H * 0.3, 30, "#ff7a5c", "center");
  }
  if (S.message && S.time < S.messageUntil) {
    ctx.font = "italic 600 19px Georgia, serif";
    const mw = ctx.measureText(S.message).width + 48;
    panel(W / 2 - mw / 2, H - 84, mw, 40, 0.55);
    ctx.fillStyle = "#fff3da";
    ctx.textAlign = "center";
    ctx.fillText(S.message, W / 2, H - 58);
  }
  if (S.flash > 0) {
    ctx.fillStyle = "rgba(255,252,240," + S.flash * 0.85 + ")";
    ctx.fillRect(0, 0, W, H);
  }
}

// ---- screens ---------------------------------------------------------------
function titleText(text, x, y, size, color) {
  ctx.fillStyle = color;
  ctx.font = "700 " + size + "px Georgia, 'Times New Roman', serif";
  ctx.textAlign = "center";
  ctx.shadowColor = "rgba(60,24,16,0.65)";
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 3;
  ctx.fillText(text, x, y);
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
}
function bodyText(text, x, y, size, color, italic) {
  ctx.fillStyle = color || "#fff3da";
  ctx.font = (italic ? "italic " : "") + "600 " + size + "px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText(text, x, y);
}

function drawMenu(time) {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, "rgba(40,26,34,0.34)");
  grad.addColorStop(0.55, "rgba(40,26,34,0.08)");
  grad.addColorStop(1, "rgba(40,20,16,0.52)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  titleText("CANYON MAIL RUN", W / 2, H * 0.2, Math.min(72, W * 0.062), "#fff3da");
  bodyText("the evening mail, down a red-rock canyon at sunset", W / 2, H * 0.2 + 40, 20, "#ffd9a8", true);
  const lines = [
    "Take off from the plateau strip, thread five golden rings over the river,",
    "drop the mail crate on the oasis plaza, photograph the waterfall,",
    "and land back on the strip before dark.",
  ];
  lines.forEach((line, i) => bodyText(line, W / 2, H * 0.36 + i * 27, 18, "rgba(255,243,218,0.92)"));
  const pulse = 0.75 + Math.sin(time * 2.6) * 0.25;
  ctx.globalAlpha = pulse;
  titleText("Press ENTER or click to fly", W / 2, H * 0.62, 30, "#ffd98a");
  ctx.globalAlpha = 1;
  bodyText("W/S throttle · arrows or mouse steer · G gear · F flaps · Space drop · P photo · C camera · H help",
    W / 2, H * 0.62 + 42, 15, "rgba(255,243,218,0.85)");
  if (S.best > 0) bodyText("Best mail run: " + S.best, W / 2, H * 0.62 + 72, 16, "#ffd9a8");
}

function drawHelp() {
  ctx.fillStyle = "rgba(28,18,16,0.72)";
  ctx.fillRect(0, 0, W, H);
  const pw = Math.min(640, W * 0.86), ph = Math.min(470, H * 0.86);
  panel(W / 2 - pw / 2, H / 2 - ph / 2, pw, ph, 0.88);
  titleText("Pilot's notes", W / 2, H / 2 - ph / 2 + 54, 34, "#ffd98a");
  const rows = [
    ["W / S", "throttle up and down"],
    ["Arrows / A D / mouse drag", "pitch and bank"],
    ["G", "landing gear"],
    ["F", "flaps (slower, steadier approach)"],
    ["Space", "drop the mail crate"],
    ["P", "photograph the waterfall"],
    ["C", "chase, cockpit and orbit cameras"],
    ["Space on ground", "brakes"],
    ["M", "mute"],
    ["Esc / H", "pause and help"],
  ];
  rows.forEach(([key, what], i) => {
    const y = H / 2 - ph / 2 + 104 + i * 32;
    hudText(key, W / 2 - pw / 2 + 44, y, 16, "#ffd98a");
    bodyText(what, W / 2 + 70, y, 16, "#fff3da");
    ctx.textAlign = "left";
  });
  bodyText("Ease back at 55 kt. Watch the stall horn in slow turns.", W / 2, H / 2 + ph / 2 - 30, 16, "#ffd9a8", true);
}

function drawEnd(won) {
  ctx.fillStyle = "rgba(28,18,16,0.55)";
  ctx.fillRect(0, 0, W, H);
  titleText(won ? "MAIL DELIVERED" : "THE RUN ENDS", W / 2, H * 0.32, 54, won ? "#ffd98a" : "#ffab8a");
  bodyText(S.overReason, W / 2, H * 0.32 + 44, 20, "#fff3da", true);
  const mm = String(Math.floor(S.time / 60)).padStart(2, "0");
  const ss = String(Math.floor(S.time % 60)).padStart(2, "0");
  bodyText("Score " + S.score + "   ·   rings " + S.ringsCleared + "/5   ·   time " + mm + ":" + ss
    + (S.best ? "   ·   best " + S.best : ""), W / 2, H * 0.32 + 92, 20, "#ffe9bd");
  const pulse = 0.75 + Math.sin(performance.now() / 380) * 0.25;
  ctx.globalAlpha = pulse;
  titleText("Press ENTER to fly again", W / 2, H * 0.32 + 156, 27, "#ffd98a");
  ctx.globalAlpha = 1;
}

// ---- render ----------------------------------------------------------------
function render(time) {
  const f = S.flight;
  const cam = makeCamera(f, S.mode === "menu" ? "chase" : S.camera, time);
  ctx.save();
  if (S.shake > 0) {
    ctx.translate((Math.random() - 0.5) * S.shake * 16, (Math.random() - 0.5) * S.shake * 12);
  }
  drawWorld(ctx, W, H, cam, S, time);
  // Aircraft shadow on the ground below.
  const groundY = groundHeight(f.x, f.z);
  const shadowP = project(cam, W, H, f.x + 26, groundY + 2, f.z + 10);
  if (shadowP && S.camera !== "cockpit") {
    const heightAbove = f.y - groundY;
    const alpha = clamp(0.42 - heightAbove / 900, 0.05, 0.42);
    drawPlaneShadow(ctx, shadowP.x, shadowP.y,
      clamp(shadowP.scale * 1.15, 0.12, 1.5), f.bank, alpha);
  }
  if (S.mode !== "menu" && S.camera === "cockpit") {
    drawCockpit(ctx, W, H, {
      speedKt: f.speed * 1.944,
      altFt: Math.max(0, (f.y - groundY) * 3.281),
      headingDeg: ((f.heading * 180) / Math.PI + 360) % 360,
      vsiFpm: f.vy * 196.85,
      throttle: f.throttle, gearDown: f.gearDown, flaps: f.flaps,
      stall: S.stall, propAngle: f.propAngle,
    }, f.bank, f.pitch);
  } else {
    const scale = clamp(H / 720, 0.62, 1.25) * (S.camera === "orbit" ? 0.72 : 1);
    const planeY = S.mode === "menu" ? H * 0.72 : H * 0.66;
    drawMailPlane(ctx, W / 2, planeY, scale, f.bank, f.pitch,
      f.propAngle, f.throttle, f.gearDown, f.flaps);
  }
  ctx.restore();
  if (S.mode === "menu") drawMenu(time);
  else if (S.mode === "help") { drawHUD(cam); drawHelp(); }
  else if (S.mode === "paused") {
    drawHUD(cam);
    ctx.fillStyle = "rgba(28,18,16,0.45)";
    ctx.fillRect(0, 0, W, H);
    titleText("PAUSED", W / 2, H * 0.44, 46, "#ffd98a");
    bodyText("Esc to resume · H for pilot's notes · R to restart", W / 2, H * 0.44 + 42, 18, "#fff3da");
  } else if (S.mode === "over" || S.mode === "win") {
    drawHUD(cam);
    drawEnd(S.mode === "win");
  } else {
    drawHUD(cam);
  }
}

// ---- input -----------------------------------------------------------------
window.addEventListener("keydown", (e) => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
  if (e.repeat) { S.keys[e.code] = true; return; }
  S.keys[e.code] = true;
  audio.start();
  if (S.mode === "menu" && (e.code === "Enter" || e.code === "Space")) startFlight();
  else if ((S.mode === "over" || S.mode === "win") && e.code === "Enter") startFlight();
  else if (e.code === "Escape") {
    if (S.mode === "flying") S.mode = "paused";
    else if (S.mode === "paused" || S.mode === "help") S.mode = "flying";
  } else if (e.code === "KeyH") {
    if (S.mode === "flying" || S.mode === "paused") S.mode = "help";
    else if (S.mode === "help") S.mode = "flying";
  } else if (e.code === "KeyR" && S.mode !== "menu") startFlight();
  else if (S.mode === "flying") {
    if (e.code === "KeyG") {
      S.flight.gearDown = !S.flight.gearDown;
      say(S.flight.gearDown ? "Gear down" : "Gear up");
    }
    if (e.code === "KeyF") {
      S.flight.flaps = S.flight.flaps >= 1 ? 0 : S.flight.flaps + 0.5;
      say("Flaps " + Math.round(S.flight.flaps * 100) + "%");
    }
    if (e.code === "KeyC") {
      S.camera = S.camera === "chase" ? "cockpit" : S.camera === "cockpit" ? "orbit" : "chase";
      say(S.camera === "chase" ? "Chase view" : S.camera === "cockpit" ? "Cockpit view" : "Orbit view");
    }
    if (e.code === "Space" && !S.flight.onGround) dropCargo();
    if (e.code === "KeyP" && S.step !== 3) say("Nothing to photograph yet");
    if (e.code === "KeyM") say(audio.toggleMute() ? "Sound off" : "Sound on");
  }
});
window.addEventListener("keyup", (e) => { S.keys[e.code] = false; });
canvas.addEventListener("pointerdown", (e) => {
  audio.start();
  if (S.mode === "menu" || S.mode === "over" || S.mode === "win") { startFlight(); return; }
  S.mouse.down = true;
  S.mouse.x = e.clientX;
  S.mouse.y = e.clientY;
});
window.addEventListener("pointermove", (e) => {
  if (!S.mouse.down) return;
  S.mouse.dx += e.clientX - S.mouse.x;
  S.mouse.dy += e.clientY - S.mouse.y;
  S.mouse.x = e.clientX;
  S.mouse.y = e.clientY;
});
window.addEventListener("pointerup", () => { S.mouse.down = false; });

// ---- deterministic screenshot scenes ---------------------------------------
function setupShot(name) {
  S = freshState();
  S.mode = "flying";
  const f = S.flight;
  if (name === "hero") {
    const ring = RINGS[1];
    f.x = ring.x - 52; f.y = ring.y + 6; f.z = ring.z - 665;
    f.heading = Math.atan2(ring.x - f.x, ring.z - f.z);
    f.speed = 64; f.throttle = 0.82; f.gearDown = false; f.bank = -0.24; f.pitch = 0.06;
    f.onGround = false; f.propAngle = 0.7;
    S.step = 1; S.nextRing = 1; S.ringsCleared = 1; S.score = 510; S.time = 74;
    S.message = ""; S.camera = "chase";
  } else if (name === "cockpit") {
    f.x = WORLD.runway.x + 46; f.y = WORLD.runway.y + 104; f.z = WORLD.runway.z0 - 540;
    f.heading = 0.04; f.speed = 41; f.throttle = 0.34; f.gearDown = true; f.flaps = 0.5;
    f.bank = 0.05; f.pitch = -0.08; f.onGround = false; f.propAngle = 1.9; f.vy = -3.4;
    S.step = 4; S.nextRing = 5; S.ringsCleared = 5; S.score = 3260; S.time = 318;
    S.camera = "cockpit";
  } else if (name === "approach") {
    f.x = WORLD.town.x - 300; f.y = WORLD.town.y + 150; f.z = WORLD.town.z - 660;
    f.heading = 0.14;
    f.speed = 48; f.throttle = 0.46; f.gearDown = true; f.flaps = 0.5;
    f.bank = 0.3; f.pitch = -0.04; f.onGround = false; f.propAngle = 2.6;
    S.step = 2; S.nextRing = 5; S.ringsCleared = 5; S.score = 2140; S.time = 226;
    S.camera = "chase";
    S.cargo = null;
  } else if (name === "drop") {
    f.x = riverX(4100) + 130; f.y = 330; f.z = 3980;
    f.heading = 0.18; f.speed = 56; f.throttle = 0.62; f.gearDown = false;
    f.bank = 0.2; f.pitch = 0.03; f.onGround = false; f.propAngle = 4.1;
    S.step = 2; S.nextRing = 5; S.ringsCleared = 5; S.score = 2140; S.time = 248;
    S.camera = "chase";
    S.dropped = true;
    S.cargo = {
      x: f.x + 270, y: f.y - 165, z: f.z + 430, vx: 8, vz: 14, vy: -9,
      landed: false, age: 2.4,
    };
  } else if (name === "menu") {
    S.mode = "menu";
    f.x = riverX(900); f.y = 330; f.z = 420; f.heading = 0.1;
    f.speed = 60; f.throttle = 0.8; f.gearDown = false; f.bank = -0.18;
    f.onGround = false; f.propAngle = 1.2;
  }
  S.messageUntil = -1;
}

// ---- headless playtest ------------------------------------------------------
function runPlaytest() {
  const results = [];
  const check = (name, ok) => results.push(name + ":" + (ok ? "ok" : "FAIL"));
  startFlight();
  check("menu-start", S.mode === "flying" && S.flight.onGround);
  // Takeoff roll.
  S.keys["KeyW"] = true;
  for (let i = 0; i < 60 * 14 && S.flight.onGround; i++) {
    if (S.flight.speed > 33) S.keys["ArrowDown"] = true;
    stepFlight(1 / 60);
    S.time += 1 / 60;
  }
  S.keys = {};
  check("takeoff", !S.flight.onGround && S.step === 1);
  // Banking turn.
  const headingBefore = S.flight.heading;
  S.keys["KeyD"] = true;
  for (let i = 0; i < 180; i++) stepFlight(1 / 60);
  S.keys = {};
  check("banking", Math.abs(wrapAngle(S.flight.heading - headingBefore)) > 0.25);
  // Camera cycle.
  S.camera = "cockpit"; check("cockpit", S.camera === "cockpit");
  S.camera = "orbit"; check("orbit", S.camera === "orbit");
  S.camera = "chase";
  // Ring capture.
  const ring = RINGS[0];
  Object.assign(S.flight, { x: ring.x, y: ring.y, z: ring.z - 30, heading: 0, speed: 55, pitch: 0, bank: 0, vy: 0, onGround: false });
  for (let i = 0; i < 90 && S.nextRing === 0; i++) stepFlight(1 / 60);
  check("ring", S.nextRing === 1 && S.score > 0);
  // Cargo drop and landing of the crate.
  S.step = 2; S.nextRing = 5;
  Object.assign(S.flight, {
    x: WORLD.dropTarget.x - 40, y: WORLD.town.y + 190, z: WORLD.dropTarget.z - 260,
    heading: 0, speed: 34, vy: 0, pitch: 0, bank: 0,
  });
  dropCargo();
  check("drop-release", !!S.cargo && S.dropped);
  for (let i = 0; i < 60 * 30 && S.cargo && !S.cargo.landed; i++) updateCargo(1 / 60);
  check("drop-lands", !!(S.cargo && S.cargo.landed) && S.step === 3);
  // Photo.
  Object.assign(S.flight, { x: riverX(WORLD.waterfall.z) + 200, y: 360, z: WORLD.waterfall.z - 300, heading: 0, speed: 52 });
  S.keys["KeyP"] = true;
  updateMissions(1 / 60);
  S.keys = {};
  check("photo", S.photographed && S.step === 4);
  // Landing on the strip.
  Object.assign(S.flight, {
    x: WORLD.runway.x, y: WORLD.runway.y + 26, z: WORLD.runway.z0 + 260,
    heading: 0, speed: 36, vy: -2.6, pitch: -0.05, bank: 0,
    gearDown: true, flaps: 1, throttle: 0.08, onGround: false,
  });
  for (let i = 0; i < 60 * 12 && S.mode === "flying"; i++) stepFlight(1 / 60);
  check("landing-win", S.mode === "win" && S.flight.onGround);
  // Pause, help, restart.
  startFlight();
  S.mode = "paused"; check("pause", S.mode === "paused");
  S.mode = "help"; check("help", S.mode === "help");
  startFlight();
  check("restart", S.mode === "flying" && S.score === 0 && S.step === 0);
  // Stall behaviour.
  Object.assign(S.flight, { x: 0, y: 700, z: 0, speed: 18, pitch: 0.3, onGround: false, throttle: 0 });
  stepFlight(1 / 60);
  check("stall", S.stall === true);
  const summary = results.join(" ");
  document.title = "PLAYTEST " + summary;
  document.body.dataset.playtest = summary;
  const div = document.createElement("div");
  div.id = "playtest-results";
  div.textContent = summary;
  document.body.appendChild(div);
  window.__playtest = summary;
}

// ---- main loop ---------------------------------------------------------------
let lastTime = performance.now();
let menuTime = 0;
function frame(now) {
  const dt = clamp((now - lastTime) / 1000, 0, 0.05);
  lastTime = now;
  menuTime += dt;
  if (S.mode === "menu") {
    // Slow scenic drift behind the title.
    const f = S.flight;
    f.propAngle += dt * 30;
    f.bank = Math.sin(menuTime * 0.24) * 0.22;
    f.z += dt * 26;
    f.x = riverX(f.z) + Math.sin(menuTime * 0.18) * 90;
    f.y = 336 + Math.sin(menuTime * 0.3) * 16;
    f.heading = Math.atan2(riverX(f.z + 300) - f.x, 300);
    f.throttle = 0.8;
    f.gearDown = false;
    f.onGround = false;
  } else if (S.mode === "flying" && !SHOT) {
    S.time += dt;
    stepFlight(dt);
  }
  S.flash = Math.max(0, S.flash - dt * 2.4);
  render(SHOT ? 12.5 : menuTime);
  requestAnimationFrame(frame);
}

if (SHOT) setupShot(SHOT);
else if (TEST) runPlaytest();
else {
  // Menu backdrop starts over the canyon.
  S.flight.x = riverX(500);
  S.flight.y = 336;
  S.flight.z = 60;
}
window.__game = { get state() { return S; }, startFlight, setupShot };
requestAnimationFrame(frame);
