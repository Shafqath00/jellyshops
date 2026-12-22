import * as T from "three";
import { INK, asterisk, GRAPE, LILAC, LIME } from "./flat-art";
import { EYE_Y, STRIPE_ANGLE, applyFlatness, buildMascot, clamp, disposeTree, lerp, smooth } from "./mascot-geometry";
import { EMERGE, GESTURES, RETURN_LENGTH, SCENES, type Hop, type LookKey, type MascotGesture, type MascotScene } from "./mascot-moves";

/**
 * The live 3D mascot (three.js). Loaded on demand by mascot-3d.tsx, never from a server file.
 *
 * Units: the app icon is ICON units wide and centred on (0, 0) with y up; `view` is the part of that plane the canvas
 * shows. Under the canvas sits an SVG with the flat icon, so the logo can hand over to the 3D model without a jump.
 */
export const ICON = 260;
export interface MascotView { x: number; y: number; w: number; h: number }

export interface MascotEngineOptions {
  host: HTMLElement;
  view: MascotView;
  /** The purple tile and the flat drawing under the canvas; both optional. */
  tile?: SVGRectElement | null;
  flat?: SVGGElement | null;
  /** Sparkles and the "+1 order" pill are drawn here. */
  overlay?: SVGGElement | null;
  /** Start as the flat logo, or already standing. */
  start: "logo" | "standing";
  /** Follow the pointer when it is near. */
  followPointer?: boolean;
  /** One still picture, no loop (reduced motion). */
  still?: boolean;
  currency?: string;
  fontFamily?: string;
  onLost?: () => void;
}

export interface MascotEngine {
  emerge(): number;
  settle(): number;
  play(scene: MascotScene): number;
  gesture(name: MascotGesture): void;
  /** Look at a point on the screen for a while. */
  lookAt(clientX: number, clientY: number, holdMs?: number): void;
  /** Look in a direction (-1 to 1, up is positive). */
  look(x: number, y: number, holdMs?: number): void;
  destroy(): void;
}

const PI = Math.PI, K = ICON / 1000;
const part = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const out = (x: number) => 1 - Math.pow(1 - x, 3);
const inOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const overshoot = (x: number) => 1 + 2.9 * Math.pow(x - 1, 3) + 1.9 * Math.pow(x - 1, 2);
const windUp = (x: number) => 2.7 * x * x * x - 1.7 * x * x;
const settleTo = (t: number, w: number) => (t <= 0 ? 0 : 1 - (1 + w * t) * Math.exp(-w * t));
const swing = (t: number, size: number, decay: number, speed: number) => (t < 0 ? 0 : size * Math.exp(-decay * t) * Math.cos(speed * t));
const bump = (t: number, a: number, b: number) => { const u = part(t, a, b); return u <= 0 || u >= 1 ? 0 : Math.sin(PI * u); };
const visible = (scale: number) => Math.max(0.001, scale);

function hopHeight(t: number, hops: readonly Hop[]) {
  let height = 0;
  for (const [start, length, top] of hops) { const u = (t - start) / length; if (u > 0 && u < 1) height += top * 4 * u * (1 - u); }
  return height;
}
function hopSquash(t: number, hops: readonly Hop[]) {
  let amount = 0;
  for (const [start, length, top] of hops) {
    amount += 0.1 * (top / 230) * bump(t, start - 0.16, start + 0.02);
    const after = t - start - length;
    if (after > 0) amount += 0.16 * Math.max(0.35, top / 230) * Math.exp(-after * 8) * Math.cos(after * 24);
  }
  return amount;
}
function lookKeys(t: number, keys: readonly LookKey[]): [number, number] {
  if (t <= keys[0][0]) return [keys[0][1], keys[0][2]];
  for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) {
    const a = keys[i - 1], b = keys[i], u = smooth((t - a[0]) / (b[0] - a[0]));
    return [lerp(a[1], b[1], u), lerp(a[2], b[2], u)];
  }
  const last = keys[keys.length - 1];
  return [last[1], last[2]];
}

// The mascot's place in the icon (tilted, cropped by the tile) and standing on its own feet.
const ICON_SCALE = 1.45 * K, STAND_SCALE = 0.4, ICON_TILT = PI / 9;
const ICON_FEET = [100 * K + 335 * ICON_SCALE * Math.sin(ICON_TILT), -140 * K - 335 * ICON_SCALE * Math.cos(ICON_TILT)];
const STAND_FEET = [0, -ICON / 2];

function studioLight(renderer: T.WebGLRenderer, scene: T.Scene) {
  const room = new T.Scene();
  room.add(new T.Mesh(new T.SphereGeometry(60, 32, 16), new T.MeshBasicMaterial({ color: 0xe7e2f4, side: T.BackSide })));
  for (const [w, h, x, y, z, colour] of [[34, 20, -26, 24, 26, 0xffffff], [10, 30, 34, 6, 12, 0xf6f3ff], [46, 12, 0, -34, 12, 0xb3a6ff], [26, 10, 12, 34, -22, 0xffffff]]) {
    const panel = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: colour, side: T.DoubleSide }));
    panel.position.set(x, y, z); panel.lookAt(0, 0, 0); room.add(panel);
  }
  const generator = new T.PMREMGenerator(renderer), target = generator.fromScene(room, 0.04);
  generator.dispose(); disposeTree(room);
  scene.environment = target.texture;
  scene.add(new T.HemisphereLight(0xffffff, 0x5b44e0, 0.5));
  for (const [colour, strength, x, y, z] of [[0xffffff, 0.46, -300, 420, 700], [0xdcd4ff, 0.2, 520, -120, 300], [0xb9adff, 0.55, 420, 260, -520], [0x8f7bff, 0.35, -520, -200, -300]]) {
    const light = new T.DirectionalLight(colour, strength); light.position.set(x, y, z); scene.add(light);
  }
  return target;
}

const SVG = "http://www.w3.org/2000/svg";
function svg(name: string, attributes: Record<string, string | number>, parent: Element) {
  const element = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  parent.appendChild(element);
  return element;
}

type Point = [number, number];
interface Burst { scene: MascotScene | "emerge"; at: number; count: number; spread: number; size: number; length: number; from: () => Point; turn: number; reach: number[] }

/** Throws when WebGL is not available; the caller then keeps the flat mascot. */
export function createMascotEngine(options: MascotEngineOptions): MascotEngine {
  const { host, view, tile, flat, overlay, still = false } = options;
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none";
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setClearColor(0, 0);
  host.appendChild(canvas);

  const scene = new T.Scene(), environment = studioLight(renderer, scene);
  const distance = view.h / (2 * Math.tan((12 * PI) / 180));
  const camera = new T.PerspectiveCamera(24, view.w / view.h, 100, 6000);
  camera.position.set(view.x, view.y, distance);
  const model = buildMascot(options.currency ?? "£", options.fontFamily ?? "system-ui, sans-serif");
  const { props, hands } = model;
  scene.add(model.root);

  let phase: "logo" | "emerge" | "standing" | "return" = options.start;
  let clock = 0, phaseStart = 0;
  let act: { name: MascotScene; start: number } | null = null;
  let gesture: { name: MascotGesture; start: number } | null = null;
  let held: { x: number; y: number; until: number } | null = null;
  let idle = { x: 0, y: 0, until: 2 }, nextBlink = 2.4;
  let lookX = 0, lookY = 0, pointer: { x: number; y: number; at: number } | null = null;

  const point = new T.Vector3();
  const project = (object: T.Object3D, x: number, y: number, z: number): Point => {
    point.set(x, y, z); object.localToWorld(point); point.project(camera);
    return [view.x + (point.x * view.w) / 2, -view.y - (point.y * view.h) / 2];
  };

  /* Sparkles and the pill */
  const colours = [GRAPE, LIME, INK, LILAC];
  const sparks = overlay ? Array.from({ length: 24 }, (_, i) => svg("path", { d: asterisk(11), stroke: colours[i % 4], "stroke-width": 5, "stroke-linecap": "round", fill: "none", opacity: 0 }, overlay)) : [];
  const burst = (name: Burst["scene"], at: number, count: number, spread: number, size: number, from: Burst["from"], length = 0.8): Burst =>
    ({ scene: name, at, count, spread, size, length, from, turn: Math.random() * PI, reach: Array.from({ length: count }, () => 0.6 + 0.5 * Math.random()) });
  const bursts = [
    burst("emerge", 0.26, 10, 200, 1.2, () => [0, ICON / 2 - 10], 0.9),
    burst("open", 1.35, 8, 140, 0.9, () => project(model.propRoot, 0, 170, 400)),
    burst("coin", 1.45, 8, 120, 0.85, () => project(model.propRoot, -330, -20, 180)),
    burst("order", 2.95, 9, 130, 0.9, () => project(model.propRoot, -470, -240, 60)),
    burst("pay", 0.92, 8, 120, 0.85, () => project(model.propRoot, -290, -215, 330)),
    burst("restock", 2.3, 10, 150, 0.95, () => project(model.propRoot, -440, -170, 60)),
    burst("review", 2.2, 10, 160, 0.95, () => project(model.propRoot, 0, 360, 0)),
    burst("sale", 0.45, 12, 190, 1.1, () => project(props.tag, 0, -190, 0), 1),
    burst("spin", 1.05, 12, 230, 1.1, () => project(model.root, 0, 0, 0), 1),
  ];
  let pill: SVGElement | null = null, pillTick: SVGElement | null = null, pillText: SVGElement | null = null;
  if (overlay) {
    pill = svg("g", { opacity: 0 }, overlay);
    svg("rect", { x: -92, y: -30, width: 184, height: 60, rx: 30, fill: LIME, stroke: INK, "stroke-width": 4 }, pill);
    pillTick = svg("path", { d: "M-14,0 L-5,9 L12,-10", fill: "none", stroke: INK, "stroke-width": 7, "stroke-linecap": "round", "stroke-linejoin": "round" }, pill);
    pillText = svg("text", { x: 16, y: 9, "text-anchor": "middle", "font-weight": 800, "font-size": 27, fill: INK }, pill);
  }

  function drawOverlay(name: Burst["scene"] | null, t: number) {
    if (!overlay) return;
    let used = 0;
    for (const b of bursts) {
      const age = t - b.at;
      if (b.scene !== name || age < 0 || age > b.length) continue;
      const [x, y] = b.from(), progress = age / b.length;
      for (let j = 0; j < b.count && used < sparks.length; j++) {
        const angle = b.turn + (j * 2 * PI) / b.count, far = b.spread * out(progress) * b.reach[j], spark = sparks[used++];
        spark.setAttribute("transform", `translate(${x + Math.cos(angle) * far} ${y + Math.sin(angle) * far}) rotate(${progress * 160 + j * 30}) scale(${b.size * (1 - progress * 0.6) * Math.min(1, age * 12)})`);
        spark.setAttribute("opacity", String(1 - progress * progress));
      }
    }
    for (; used < sparks.length; used++) sparks[used].setAttribute("opacity", "0");
    if (!pill || !pillText) return;
    const age = name === "order" ? t - 1.7 : name === "pay" ? t - 0.95 : -1, length = name === "order" ? 1.2 : 1.1;
    if (age <= 0 || age >= length) { pill.setAttribute("opacity", "0"); return; }
    const [x, y] = name === "order" ? project(model.propRoot, props.parcel.position.x, props.parcel.position.y + 110, 60) : project(model.propRoot, 0, 430, 0);
    pillText.textContent = name === "order" ? "+1 order" : "Paid";
    pillTick?.setAttribute("transform", `translate(${name === "order" ? -64 : -42} 0)`);
    pill.setAttribute("transform", `translate(${x} ${y - 24 * part(age, 0, length)}) scale(${visible(0.9 * overshoot(part(age, 0, 0.3)) * (1 - part(age, length - 0.25, length)))})`);
    pill.setAttribute("opacity", "1");
  }

  /** Places props and hands for the current scene (t = seconds into it). */
  function drawScene(name: MascotScene | null, t: number) {
    const left = [0, 0, 0, 0], right = [0, 0, 0, 0];
    const set = (hand: number[], x: number, y: number, z: number, scale: number) => { hand[0] = x; hand[1] = y; hand[2] = z; hand[3] = scale; };
    props.sign.visible = name === "open"; props.coin.visible = name === "coin"; props.parcel.visible = name === "order";
    props.card.visible = name === "pay" && t < 2; props.tag.visible = name === "sale";
    for (const box of props.boxes) box.visible = false;
    for (const star of props.stars) star.visible = false;

    if (name === "open") {
      const flip = inOut(part(t, 0.8, 1.3)) * PI;
      props.sign.position.set(0, lerp(700, 262, overshoot(part(t, 0, 0.45))), 400);
      props.sign.scale.setScalar(visible(part(t, 0, 0.12) * (1 - windUp(part(t, 2.3, 2.55)))));
      props.sign.rotation.set(0, flip, swing(t - 1.35, 0.22, 2.2, 7.5) + swing(t - 0.45, 0.12, 3, 9));
      const grip = overshoot(part(t, 0.5, 0.7)) * (1 - part(t, 1.45, 1.65));
      set(left, -185 * Math.cos(flip), 170, 400 + 185 * Math.sin(flip), grip);
      set(right, 185 * Math.cos(flip), 170, 400 - 185 * Math.sin(flip), grip);
    } else if (name === "coin") {
      const show = overshoot(part(t, 0, 0.22)) * (1 - windUp(part(t, 1.95, 2.2)));
      const y = -150 - 26 * bump(t, 0.28, 0.5) - 30 * bump(t, 1.42, 1.7), u = part(t, 0.45, 1.45);
      set(left, -330, y, 180, show);
      props.coin.position.set(-330 + 40 * bump(t, 0.45, 1.45), y + 125 + 600 * 4 * u * (1 - u), 190);
      props.coin.rotation.set(6 * PI * smooth(u), 0, 0);
      props.coin.scale.setScalar(visible(show));
    } else if (name === "order") {
      const floor = -238, lift = inOut(part(t, 1, 1.6)), drop = inOut(part(t, 2.4, 2.95));
      let x = -470, y = floor;
      if (t < 0.8) x = lerp(-1900, -470, out(part(t, 0, 0.8)));
      else if (t >= 1 && t < 1.6) { x = lerp(-470, 0, lift); y = lerp(floor, 470, lift) + 180 * Math.sin(PI * lift); }
      else if (t >= 1.6 && t < 2.4) { x = 0; y = 470 + 12 * Math.sin((t - 1.6) * 9); }
      else if (t >= 2.4 && t < 3) { x = lerp(0, -470, drop); y = lerp(470, floor, drop) + 140 * Math.sin(PI * drop); }
      else if (t >= 3) x = lerp(-470, -2000, Math.pow(part(t, 3, 3.4), 2));
      props.parcel.position.set(x, y, 60);
      props.parcel.rotation.set(0, 0.25 - 0.25 * part(t, 1, 1.6) + 0.25 * part(t, 2.4, 2.95), 0.05 * Math.sin(t * 7) * bump(t, 1.6, 2.4));
      const grip = overshoot(part(t, 0.82, 1)) * (1 - part(t, 2.95, 3.12));
      set(left, x - 165, y - 6, 90, grip); set(right, x + 165, y - 6, 90, grip);
    } else if (name === "pay") {
      const show = overshoot(part(t, 0, 0.22)) * (1 - windUp(part(t, 1.6, 1.85))), swipe = inOut(part(t, 0.35, 0.9));
      const x = lerp(330, -290, swipe), y = -215 + 30 * Math.sin(PI * swipe) + 12 * bump(t, 0.88, 1.05);
      props.card.position.set(x, y, 330); props.card.rotation.set(-0.1, 0.35 - 0.5 * swipe, 0.08 - 0.16 * swipe); props.card.scale.setScalar(visible(show));
      set(right, x + 140, y - 10, 336, show);
    } else if (name === "restock") props.boxes.forEach((box, j) => {
      const land = 0.55 + 0.35 * j;
      if (t <= land - 0.35) return;
      const rest = -280 + j * 112, fall = part(t, land - 0.35, land), leave = 1 - windUp(part(t, 2.15, 2.45));
      const wobble = t > land ? Math.exp(-(t - land) * 9) * Math.cos((t - land) * 28) : 0;
      box.visible = t < 2.5;
      box.position.set(-440 + 6 * (j - 1), lerp(rest + 900, rest, fall * fall), 60); box.rotation.set(0, 0.22 * (j - 1) + 0.1, 0);
      box.scale.set(visible((1 + 0.12 * wobble) * leave), visible((1 - 0.16 * wobble) * leave), visible((1 + 0.12 * wobble) * leave));
    });
    else if (name === "review") props.stars.forEach((star, j) => {
      const start = 0.1 + 0.14 * j;
      if (t <= start || t >= 2.35) return;
      const angle = PI * (0.86 - (0.72 * j) / 4), home = windUp(part(t, 1.8 + 0.06 * j, 2.25 + 0.02 * j));
      star.visible = true;
      star.position.set(lerp(Math.cos(angle) * 450, 0, home), lerp(300 + Math.sin(angle) * 270 + 10 * Math.sin((t - start) * 6 + j), 330, home), 140);
      star.rotation.set(0, (1 - part(t, start, start + 0.6)) * 2 * PI + 0.25 * Math.sin(t * 3 + j), 0);
      star.scale.setScalar(visible(overshoot(part(t, start, start + 0.28)) * (1 - home)));
    });
    else if (name === "sale") {
      props.tag.position.set(-330, 96, 196);
      props.tag.scale.setScalar(visible(overshoot(part(t, 0, 0.28)) * (1 - windUp(part(t, 1.9, 2.15)))));
      props.tag.rotation.set(0, -0.5 + 0.25 * Math.sin(t * 3), swing(t, 0.55, 1.5, 6.5) + swing(t - 0.95, 0.25, 2, 8));
    }
    [left, right].forEach(([x, y, z, scale], i) => { hands[i].visible = scale > 0.01; hands[i].position.set(x, y, z); hands[i].scale.setScalar(visible(scale)); });
  }

  /** Purple tile <-> soft shadow under the feet, and the flat drawing's turn on stage. */
  function drawTile(open: number, height: number, showFlat: boolean) {
    if (tile) {
      const w = lerp(860, 700, clamp(height / 230)), h = lerp(96, 70, clamp(height / 230));
      const box = { x: lerp(0, 500 - w / 2, open), y: lerp(0, 1000 - h / 2, open), width: lerp(1000, w, open), height: lerp(1000, h, open), rx: lerp(230, w / 2, open), ry: lerp(230, h / 2, open) };
      for (const [key, value] of Object.entries(box)) tile.setAttribute(key, String(value));
      tile.setAttribute("fill-opacity", String(lerp(1, 0.34, smooth(open))));
    }
    flat?.setAttribute("opacity", showFlat ? "1" : "0");
  }

  function clipToTile(open: number) {
    const inset = (from: number) => lerp(from, -60, open);
    const top = view.y + view.h / 2 - ICON / 2, right = view.x + view.w / 2 - ICON / 2, bottom = -ICON / 2 - (view.y - view.h / 2), left = -ICON / 2 - (view.x - view.w / 2);
    const k = host.clientWidth / view.w || 1;
    canvas.style.clipPath = open >= 1 ? "none" : `inset(${inset(top) * k}px ${inset(right) * k}px ${inset(bottom) * k}px ${inset(left) * k}px round ${230 * K * (1 - open) * k}px)`;
  }

  function draw(dt: number) {
    const t = clock - phaseStart, emerging = phase === "emerge", leaving = phase === "return";
    if (phase === "logo") { canvas.style.opacity = "0"; drawTile(0, 0, true); drawOverlay(null, 0); return; }
    const pose = (x: number) => (emerging ? inOut(part(x, 0.12, 1)) : leaving ? 1 - inOut(part(x, 0.05, 0.9)) : 1);
    const round = emerging ? settleTo(t - 0.14, 6.4) : leaving ? 1 - settleTo(t - 0.15, 6.4) : 1;
    const arc = (x: number) => { const u = emerging ? part(x, 0.12, 1) : leaving ? part(x, 0.05, 0.9) : 0; return (emerging ? 150 : 120) * 4 * u * (1 - u); };

    const actTime = act ? clock - act.start : 0, actName = act?.name ?? null;
    const hops: readonly Hop[] = emerging ? EMERGE.hops : act ? SCENES[act.name].hops : [];
    const blinks: readonly number[] = emerging ? EMERGE.blinks : act ? SCENES[act.name].blinks : [];
    const local = emerging ? t : actTime;
    const g = gesture ? { name: gesture.name, u: part(clock - gesture.start, 0, GESTURES[gesture.name]), t: clock - gesture.start } : null;
    const twirl = g?.name === "twirl" ? g.u : 0;
    const helloHops: readonly Hop[] = g?.name === "hello" ? [[0.05, 0.34, 60], [0.5, 0.34, 45]] : [];
    const hopAt = (back: number) => hopHeight(local - back, hops) + (g ? hopHeight(g.t - back, helloHops) : 0) + 200 * 4 * twirl * (1 - twirl);

    const q = pose(t), scale = lerp(ICON_SCALE, STAND_SCALE, q), hop = hopAt(0);
    model.root.position.set(lerp(ICON_FEET[0], STAND_FEET[0], q), lerp(ICON_FEET[1], STAND_FEET[1], q) + arc(t) + hop * scale, 0);
    const spin = actName === "spin" ? 2 * PI * inOut(part(actTime, 0.2, 1.02)) : 0;
    model.root.rotation.set(0, spin + 2 * PI * inOut(twirl), lerp(ICON_TILT, 0, q));
    model.root.scale.setScalar(scale);

    let squash = hopSquash(local, hops) + (g ? hopSquash(g.t, helloHops) : 0) + 0.12 * bump(twirl, 0, 0.12);
    if (emerging) squash += t > 1 ? 0.2 * Math.exp(-(t - 1) * 7) * Math.cos((t - 1) * 22) : 0.08 * bump(t, 0, 0.16);
    if (actName === "restock") for (let j = 0; j < 3; j++) { const after = actTime - 0.55 - 0.35 * j; if (after > 0) squash += 0.05 * Math.exp(-after * 9) * Math.cos(after * 30); }
    const sy = 1 - squash + Math.sin(clock * 2.3) * 0.012 * round, sx = 1 / Math.sqrt(Math.max(0.5, sy));
    model.squash.scale.set(sx, sy, sx * lerp(0.02, 1, round));
    applyFlatness(model.jelly, clamp((1 - round) * 1.15));

    // Where to look: told to > the pointer nearby > the scene > just looking around.
    let [wantX, wantY] = emerging ? lookKeys(t, EMERGE.look) : act ? lookKeys(actTime, SCENES[act.name].look) : [idle.x, idle.y];
    if (options.followPointer && pointer && performance.now() - pointer.at < 2500) {
      const box = canvas.getBoundingClientRect(), k = box.width / view.w || 1;
      const dx = (pointer.x - (box.left + (view.w / 2 - view.x) * k)) / k, dy = (pointer.y - (box.top + (view.h / 2 + view.y) * k)) / k, far = Math.hypot(dx, dy);
      if (far < 420) { const w = clamp(1.4 - far / 300); wantX = lerp(wantX, clamp(dx / 200, -1, 1), w); wantY = lerp(wantY, clamp(-dy / 160, -1, 1), w); }
    }
    if (held && clock < held.until) { wantX = held.x; wantY = held.y; }
    if (g?.name === "think") { wantX = 0.5; wantY = 0.8; }
    const follow = 1 - Math.exp(-dt * 11);
    lookX += (wantX - lookX) * follow; lookY += (wantY - lookY) * follow;
    const lx = lookX * round, ly = lookY * round;

    let nod = 0, turn = 0, roll = 0;
    if (g?.name === "nod") nod = 0.2 * Math.sin(g.u * 4 * PI) * Math.sin(PI * g.u);
    if (g?.name === "shake") turn = 0.42 * Math.sin(g.u * 6 * PI) * Math.sin(PI * g.u);
    if (g?.name === "hello") roll = 0.16 * Math.sin(g.t * 14) * Math.sin(PI * g.u);
    if (g?.name === "think") roll = -0.14 * Math.sin(PI * g.u);
    if (actName === "review") roll += 0.16 * Math.sin((actTime - 0.9) * 14) * bump(actTime, 0.9, 1.7);
    if (actName === "sale") roll += 0.1 * Math.sin((actTime - 0.4) * 12) * bump(actTime, 0.4, 1.4);
    model.tilt.rotation.set(-ly * 0.2 + nod + Math.sin(clock * 0.6) * 0.03 * round, lx * 0.36 + turn + Math.sin(clock * 0.8) * 0.05 * round, roll * round);
    model.shades.position.set(lx * 20, EYE_Y + ly * 14, 0);
    if (clock > nextBlink + 0.08) nextBlink = clock + 2.5 + Math.random() * 3;
    let shut = Math.max(0, 1 - Math.abs(clock - nextBlink) / 0.08) * round;
    for (const at of blinks) shut = Math.max(shut, 1 - Math.abs(local - at) / 0.08);
    model.shades.scale.set(1, 1 - 0.9 * clamp(shut), 1);

    // The awning lags behind the body like hair and flares out in a spin.
    model.crown.scale.set(1, 0.2 * round + 0.001, 1);
    const heightAt = (back: number) => arc(t - back) + hopAt(back) * scale;
    for (const { k, flap, meshes } of model.stripes) {
      const depth = Math.abs(k), lag = 0.03 + 0.022 * depth, speed = (heightAt(lag) - heightAt(lag + 0.04)) / 0.04;
      const flare = (actName === "spin" ? 0.3 * bump(actTime, 0.2, 1.05) : 0) + 0.5 * bump(twirl, 0.05, 0.95);
      const flick = emerging ? 0.35 * bump(t, 0.16, 0.9) * Math.sin((t - 0.16) * 9) : 0;
      const wave = (actName === "review" ? 0.12 * bump(actTime, 0.9, 1.7) : 0) + (g?.name === "hello" ? 0.14 * Math.sin(PI * g.u) : 0);
      flap.rotation.x = round * (Math.sin(clock * 2.6 - depth * 0.75) * 0.035 - clamp(speed * 0.0011, -0.25, 0.25) - flare - flick * 0.6 + wave * Math.sin(clock * 16 - depth));
      flap.rotation.z = round * (Math.sin(clock * 2.1 - k * 0.9) * 0.025 - lx * 0.02 * Math.sin(k * STRIPE_ANGLE));
      for (const mesh of meshes) if (mesh.morphTargetInfluences) mesh.morphTargetInfluences[0] = round;
    }

    drawScene(actName, actTime);
    const open = emerging ? inOut(part(t, 0.2, 0.95)) : leaving ? 1 - inOut(part(t, 0.35, 1.15)) : 1;
    drawTile(open, hop + arc(t) * 1.4, emerging ? t < 0.14 : leaving && t > 1.2);
    clipToTile(emerging ? out(part(t, 0.1, 0.45)) : leaving ? 1 - inOut(part(t, 0.95, 1.2)) : 1);
    canvas.style.opacity = String(emerging ? part(t, 0.02, 0.14) : leaving ? 1 - part(t, 1.2, 1.32) : 1);
    renderer.render(scene, camera);
    drawOverlay(emerging ? "emerge" : actName, local);
  }

  function advance(dt: number) {
    clock += dt;
    if (phase === "emerge" && clock - phaseStart >= EMERGE.length) { phase = "standing"; phaseStart = clock; }
    if (phase === "return" && clock - phaseStart >= RETURN_LENGTH) { phase = "logo"; phaseStart = clock; }
    if (act && clock - act.start >= SCENES[act.name].length) act = null;
    if (gesture && clock - gesture.start >= GESTURES[gesture.name]) gesture = null;
    if (clock > idle.until) idle = { x: Math.random() < 0.35 ? 0 : Math.random() * 1.4 - 0.7, y: Math.random() * 0.7 - 0.25, until: clock + 1.2 + Math.random() * 2.2 };
  }

  /* The loop runs only while the mascot is on screen, the tab is in front and it isn't sitting still as the logo. */
  let frame = 0, last = 0, onScreen = true, dead = false;
  const tick = (now: number) => {
    frame = 0;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now; advance(dt); draw(dt);
    if (phase !== "logo") wake();
  };
  function wake() { if (!frame && !dead && !still && onScreen && !document.hidden) frame = requestAnimationFrame(tick); }
  function rest() { if (frame) cancelAnimationFrame(frame); frame = 0; last = 0; }
  const resize = () => {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(w < 120 ? 3 : 2, (window.devicePixelRatio || 1) * (w < 120 ? 2 : 1)));
    renderer.setSize(w, h, false);
    draw(0);
  };
  const onVisibility = () => { if (document.hidden) rest(); else wake(); };
  const onPointer = (event: PointerEvent) => { pointer = { x: event.clientX, y: event.clientY, at: performance.now() }; };
  const onLost = (event: Event) => { event.preventDefault(); rest(); if (!dead) options.onLost?.(); };
  const sizes = new ResizeObserver(resize); sizes.observe(host);
  const screen = new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; if (onScreen) wake(); else rest(); }); screen.observe(host);
  document.addEventListener("visibilitychange", onVisibility);
  canvas.addEventListener("webglcontextlost", onLost);
  if (options.followPointer && !still) window.addEventListener("pointermove", onPointer, { passive: true });
  resize(); wake();

  const enter = (next: typeof phase) => { phase = next; phaseStart = clock; act = null; gesture = null; last = 0; if (still) draw(0); else wake(); };
  return {
    emerge() { if (phase === "logo") enter(still ? "standing" : "emerge"); return EMERGE.length * 1000; },
    settle() { if (phase === "standing" || phase === "emerge") enter(still ? "logo" : "return"); return RETURN_LENGTH * 1000; },
    play(name) { if (still || phase !== "standing") return 0; act = { name, start: clock }; return SCENES[name].length * 1000; },
    gesture(name) { if (!still && phase === "standing") gesture = { name, start: clock }; },
    look(x, y, holdMs = 1800) { held = { x: clamp(x, -1, 1), y: clamp(y, -1, 1), until: clock + holdMs / 1000 }; },
    lookAt(clientX, clientY, holdMs) {
      const box = canvas.getBoundingClientRect();
      this.look((clientX - box.left - box.width / 2) / 320, -(clientY - box.top - box.height / 2) / 260, holdMs);
    },
    destroy() {
      dead = true; rest(); sizes.disconnect(); screen.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointermove", onPointer);
      disposeTree(scene); environment.dispose(); renderer.dispose(); renderer.forceContextLoss();
      canvas.remove();
      for (const spark of sparks) spark.remove();
      pill?.remove();
    },
  };
}
