import * as T from "three";
import { AWNING, GRAPE, INK, LENS_SCALE, LENS_X, LIME, SCALLOP } from "./flat-art";

/**
 * Shapes, materials and props of the 3D mascot. Everything uses the design units of the flat art (flat-art.ts) with the
 * origin at design point (500, 600) and y pointing up. The awning stripes keep two shapes (flat and round) and morph
 * between them, which is how the logo inflates into the mascot.
 */
const PI = Math.PI;
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (x: number) => x * x * (3 - 2 * x);

const colour = (hex: string) => new T.Color(hex).getHex();

interface Look { base: T.Color; flat: T.Color; glow: number; coat: number; env: number }
export type JellyMaterial = T.MeshPhysicalMaterial & { userData: Look };

function jelly(hex: string, lit: number, { rough = 0.42, coat = 0.7, coatRough = 0.18, env = 0.55, glow = 0 } = {}): JellyMaterial {
  const material = new T.MeshPhysicalMaterial({ color: colour(hex), roughness: rough, metalness: 0, clearcoat: coat, clearcoatRoughness: coatRough, envMapIntensity: env });
  material.userData = { base: new T.Color(lit), flat: new T.Color(hex), glow, coat, env } satisfies Look;
  return material as JellyMaterial;
}

function buildMaterials() {
  const body = jelly("#ffffff", 0xe4def7, { glow: 0.06 });
  const grape = jelly(GRAPE, 0x5634ee, { glow: 0.12, rough: 0.36, coat: 0.85, env: 0.45 });
  const white = jelly("#ffffff", 0xebe7f9, { glow: 0.07, rough: 0.4, coat: 0.85 });
  for (const striped of [grape, white]) { striped.morphTargets = true; striped.morphNormals = true; }
  const eye = jelly(INK, 0x020202, { rough: 0.14, coat: 1, coatRough: 0.04, env: 0.75 });
  const lime = jelly(LIME, 0xc9ff18, { glow: 0.28, rough: 0.38, coat: 0.8 });
  const ink = colour(INK);
  return {
    body, grape, white, eye, lime,
    glint: new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.88 }),
    inkStripe: new T.MeshBasicMaterial({ color: ink, morphTargets: true, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 8 }),
    inkBody: new T.MeshBasicMaterial({ color: ink, transparent: true, depthWrite: false, side: T.BackSide }),
    inkHand: new T.MeshBasicMaterial({ color: ink, side: T.BackSide }),
  };
}

/** 1 = the exact flat colours of the logo, 0 = lit glossy jelly. */
export function applyFlatness(materials: JellyMaterial[], flat: number) {
  for (const material of materials) {
    const look = material.userData;
    material.color.copy(look.base).multiplyScalar(1 - flat);
    material.emissive.copy(look.flat).multiplyScalar(flat + (1 - flat) * look.glow);
    material.clearcoat = look.coat * (1 - flat);
    material.envMapIntensity = look.env * (1 - flat);
  }
}

/* Body: a tapered superellipsoid. */
const Y0 = -335, Y1 = 342, MID = (Y0 + Y1) / 2, HALF = (Y1 - Y0) / 2, NX = 2.7, NV = 3.1;
const halfWidth = (y: number) => 287 - 52 * smooth(clamp((y + 180) / 480));
const signedPow = (v: number, e: number) => (v < 0 ? -1 : 1) * Math.pow(Math.abs(v), e);

/** Depth of the body's front at a point, so the shades hug it. */
function frontZ(x: number, y: number) {
  const v = Math.abs((y - MID) / HALF);
  const h = Math.pow(Math.max(0, 1 - Math.pow(v, NV)), 1 / NV);
  const a = halfWidth(y) * h;
  return a <= 1 ? 0 : 0.82 * halfWidth(y) * h * Math.pow(Math.max(0, 1 - Math.pow(Math.min(1, Math.abs(x) / a), NX)), 1 / NX);
}

function bodyGeometry() {
  const geometry = new T.SphereGeometry(1, 96, 72);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), ring = Math.hypot(x, z);
    const y = MID + HALF * signedPow(p.getY(i), 2 / NV);
    const h = Math.pow(ring, 2 / NV);
    const sin = ring > 1e-6 ? x / ring : 0, cos = ring > 1e-6 ? z / ring : 1;
    p.setXYZ(i, halfWidth(y) * h * signedPow(sin, 2 / NX), y, 0.82 * halfWidth(y) * h * signedPow(cos, 2 / NX));
  }
  geometry.computeVertexNormals();
  return geometry;
}

/* Awning: stripes on a cone, each hinged at the top ring so they swing like hair. */
export const TOP_Y = 330, STRIPE_ANGLE = (2 * PI) / 14;
const BOTTOM_Y = 130, TOP_R = 244, BOTTOM_R = 338, SLANT = Math.hypot(BOTTOM_R - TOP_R, TOP_Y - BOTTOM_Y);
export const STRIPES = Array.from({ length: 14 }, (_, i) => i - 6);

function stripeGeometry(k: number, outline: boolean) {
  const { tx0, tx1, bx0, bx1, ty, by, stripes } = AWNING;
  const front = Math.abs(k) <= 2, i = k + 2, angle = k * STRIPE_ANGLE;
  const top = TOP_R * STRIPE_ANGLE, bottom = BOTTOM_R * STRIPE_ANGLE, radius = bottom / 2;
  const shape = new T.Shape();
  shape.moveTo(-top / 2, 0); shape.lineTo(top / 2, 0); shape.lineTo(bottom / 2, -SLANT);
  shape.absarc(0, -SLANT, radius, 0, PI, true); shape.lineTo(-top / 2, 0);
  const depth = 10;
  const geometry = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 9, bevelSize: outline ? 14 : 6, bevelSegments: 4, curveSegments: 24 });
  const inset = outline ? 6 : 14;
  const p = geometry.attributes.position as T.BufferAttribute;
  const nr = (TOP_Y - BOTTOM_Y) / SLANT, nu = (BOTTOM_R - TOP_R) / SLANT;
  const cx = TOP_R * Math.sin(angle), cz = TOP_R * Math.cos(angle), cos = Math.cos(-angle), sin = Math.sin(-angle);
  const round = new Float32Array(p.count * 3), flat = new Float32Array(p.count * 3);
  const x = (from: number, to: number, n: number) => from + ((to - from) * n) / stripes;
  const tl = x(tx0, tx1, i), tr = x(tx0, tx1, i + 1), bl = x(bx0, bx1, i), br = x(bx0, bx1, i + 1);
  const put = (target: Float32Array, n: number, X: number, Y: number, Z: number) => {
    X -= cx; Y -= TOP_Y; Z -= cz;
    target[n * 3] = X * cos + Z * sin; target[n * 3 + 1] = Y; target[n * 3 + 2] = -X * sin + Z * cos;
  };
  for (let n = 0; n < p.count; n++) {
    const sx = p.getX(n), d = -p.getY(n), sz = p.getZ(n) - depth / 2, v = clamp(d / SLANT);
    const r = TOP_R + ((BOTTOM_R - TOP_R) * d) / SLANT, y = TOP_Y - ((TOP_Y - BOTTOM_Y) * d) / SLANT, wide = lerp(top, bottom, v);
    // A little narrower than its ink backing, so dark seams show between the stripes.
    const phi = angle + (outline ? sx : (sx * (wide - 24)) / wide) / r;
    put(round, n, (r + sz * nr) * Math.sin(phi), y + sz * nu, (r + sz * nr) * Math.cos(phi));
    // The same point where the flat logo draws this stripe; stripes behind the head grow out of nothing.
    const flatWidth = lerp(tr - tl, br - bl, v) - 2 * inset, centre = lerp((tl + tr) / 2, (bl + br) / 2, v);
    const down = d <= SLANT ? ty + inset + ((by - ty - inset) * d) / SLANT : by + (d - SLANT) * ((SCALLOP - inset) / radius);
    if (front) put(flat, n, centre + (sx * flatWidth) / wide - 500, 600 - down, BOTTOM_R + (outline ? 4 : 12) + sz * 0.3);
    else put(flat, n, cx + sx * 0.001, TOP_Y, cz);
  }
  (p.array as Float32Array).set(flat); p.needsUpdate = true; geometry.computeVertexNormals();
  const cone = geometry.clone(), cp = cone.attributes.position as T.BufferAttribute;
  (cp.array as Float32Array).set(round); cp.needsUpdate = true; cone.computeVertexNormals();
  geometry.morphAttributes.position = [cp];
  geometry.morphAttributes.normal = [cone.attributes.normal as T.BufferAttribute];
  return geometry;
}

/* Shades: two pills shaped to the front of the body. */
export const EYE_Y = -78.4;
function pill(w: number, h: number) {
  const r = h / 2, shape = new T.Shape();
  shape.moveTo(-w / 2 + r, -h / 2); shape.lineTo(w / 2 - r, -h / 2); shape.absarc(w / 2 - r, 0, r, -PI / 2, PI / 2, false);
  shape.lineTo(-w / 2 + r, h / 2); shape.absarc(-w / 2 + r, 0, r, PI / 2, 1.5 * PI, false);
  return shape;
}
function hug(geometry: T.BufferGeometry, offset: number, lift: number) {
  const p = geometry.attributes.position, cos = Math.cos(PI / 18), sin = Math.sin(PI / 18);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), X = offset + x * cos - y * sin, Y = EYE_Y + x * sin + y * cos;
    p.setXYZ(i, X, Y - EYE_Y, frontZ(X, Y) + lift + p.getZ(i));
  }
  geometry.computeVertexNormals();
  return geometry;
}
/** One rounded lens: rings from its middle to its rim, each point laid on the body, so the body never shows through. */
function lensShape(offset: number) {
  const K = LENS_SCALE, rim = pill(35 * K + 10, 27 * K + 10).getSpacedPoints(96).slice(0, 96), rings = 14, positions: number[] = [], index: number[] = [];
  for (let ring = 0; ring <= rings; ring++) {
    const s = Math.sin((ring / rings) * (PI / 2));
    for (const point of rim) positions.push(point.x * s, point.y * s, 17 * Math.sqrt(Math.max(0, 1 - s ** 6)));
  }
  for (let ring = 0; ring < rings; ring++) for (let j = 0; j < rim.length; j++) {
    const a = ring * rim.length + j, b = ring * rim.length + ((j + 1) % rim.length), c = a + rim.length, d = b + rim.length;
    index.push(a, c, b, b, c, d);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  return hug(geometry, offset, -2);
}
function buildShades(lens: T.Material, glint: T.Material) {
  const group = new T.Group(), K = LENS_SCALE;
  for (const ex of LENS_X) {
    group.add(new T.Mesh(lensShape(ex * K), lens));
    for (const [ax, ay, bx, by] of [[-7, -5, 1, 5], [-1, -7, 4, -1]].map((line) => line.map((value) => value * K))) {
      const length = Math.hypot(bx - ax, by - ay), angle = Math.atan2(by - ay, bx - ax), cos = Math.cos(angle), sin = Math.sin(angle);
      const line = new T.ExtrudeGeometry(pill(length + 14, 14), { depth: 1, bevelEnabled: false, curveSegments: 12 }), p = line.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setXYZ(i, (ax + bx) / 2 + x * cos - y * sin, (ay + by) / 2 + x * sin + y * cos, p.getZ(i)); }
      group.add(new T.Mesh(hug(line, ex * K, 17), glint));
    }
  }
  return group;
}

/* Props */
type Draw = (context: CanvasRenderingContext2D, w: number, h: number) => void;
function texture(w: number, h: number, draw: Draw) {
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const context = canvas.getContext("2d");
  if (context) draw(context, w, h);
  const result = new T.CanvasTexture(canvas);
  result.anisotropy = 8;
  return result;
}
const solid = (hex: string | number) => new T.MeshPhysicalMaterial({ color: typeof hex === "string" ? colour(hex) : hex, roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.2, envMapIntensity: 0.5 });
const printed = (map: T.Texture) => new T.MeshPhysicalMaterial({ map, roughness: 0.45, clearcoat: 0.5, clearcoatRoughness: 0.25, envMapIntensity: 0.45, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.06 });
function star8(c: CanvasRenderingContext2D, x: number, y: number, r: number, width: number) {
  c.strokeStyle = "#fff"; c.lineWidth = width; c.lineCap = "round";
  for (let k = 0; k < 4; k++) { const a = (k * PI) / 4; c.beginPath(); c.moveTo(x - r * Math.cos(a), y - r * Math.sin(a)); c.lineTo(x + r * Math.cos(a), y + r * Math.sin(a)); c.stroke(); }
}
function border(c: CanvasRenderingContext2D, w: number, h: number) { c.lineWidth = 16; c.strokeStyle = INK; c.strokeRect(8, 8, w - 16, h - 16); }

function buildProps(root: T.Group, lime: T.Material, inkHand: T.Material, currency: string, family: string) {
  const ink = solid(INK), font = (size: number) => `800 ${size}px ${family}`;
  const word = (text: string, background: string, fill: string): Draw => (c, w, h) => {
    c.fillStyle = background; c.fillRect(0, 0, w, h); c.lineWidth = 10; c.strokeStyle = INK; c.strokeRect(14, 14, w - 28, h - 28);
    c.fillStyle = fill; c.font = font(120); c.font = font(Math.min(120, (120 * (w - 96)) / (c.measureText(text).width || 1)));
    c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(text, w / 2, h / 2 + 8);
  };
  const sign = new T.Group();
  const board = new T.Mesh(new T.BoxGeometry(310, 150, 16), [ink, ink, ink, ink, printed(texture(512, 256, word("CLOSED", "#fff", GRAPE))), printed(texture(512, 256, word("OPEN", LIME, INK)))]);
  board.position.y = -92;
  sign.add(board, new T.Mesh(new T.SphereGeometry(7, 16, 12), ink));
  for (const side of [-1, 1]) {
    const string = new T.Mesh(new T.CylinderGeometry(3.2, 3.2, 40, 8), ink);
    string.position.set(side * 20, -10, 0); string.rotation.z = side * 0.9; sign.add(string);
  }

  const face = texture(256, 256, (c, w, h) => {
    c.fillStyle = LIME; c.fillRect(0, 0, w, h); c.beginPath(); c.arc(128, 128, 104, 0, 2 * PI); c.lineWidth = 12; c.strokeStyle = INK; c.stroke();
    c.fillStyle = INK; c.font = font(150); c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(currency, 128, 138);
  });
  const coin = new T.Mesh(new T.CylinderGeometry(82, 82, 18, 64), [solid(0xa8d80f), printed(face), printed(face)]);
  coin.geometry.rotateX(PI / 2);

  const wrap = printed(texture(512, 512, (c, w, h) => {
    c.fillStyle = "#B3A6FF"; c.fillRect(0, 0, w, h); c.fillStyle = LIME; c.fillRect(w / 2 - 50, 0, 100, h);
    c.fillStyle = INK; c.fillRect(w / 2 - 54, 0, 8, h); c.fillRect(w / 2 + 46, 0, 8, h);
    c.beginPath(); c.arc(140, 150, 62, 0, 2 * PI); c.fillStyle = GRAPE; c.fill(); star8(c, 140, 150, 36, 14); border(c, w, h);
  }));
  const parcel = new T.Mesh(new T.BoxGeometry(250, 190, 210), wrap);
  const smallBox = new T.BoxGeometry(150, 110, 130);
  const boxes = [0, 1, 2].map(() => new T.Mesh(smallBox, wrap));

  const card = new T.Mesh(new T.BoxGeometry(230, 145, 9), [ink, ink, ink, ink, printed(texture(512, 320, (c, w, h) => {
    c.fillStyle = GRAPE; c.fillRect(0, 0, w, h); c.fillStyle = LIME; c.fillRect(56, 110, 100, 76); c.strokeStyle = INK; c.lineWidth = 6; c.strokeRect(56, 110, 100, 76);
    star8(c, 440, 74, 34, 13); c.fillStyle = "#fff"; c.font = font(40); c.fillText("•••• ••••", 56, 262); border(c, w, h);
  })), solid(GRAPE)]);

  const outline = new T.Shape();
  for (let k = 0; k < 10; k++) { const a = PI / 2 + (k * PI) / 5, r = k % 2 ? 28 : 66; if (k) outline.lineTo(Math.cos(a) * r, Math.sin(a) * r); else outline.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  outline.closePath();
  const starShape = new T.ExtrudeGeometry(outline, { depth: 14, bevelEnabled: true, bevelThickness: 8, bevelSize: 6, bevelSegments: 3 });
  starShape.center();
  const stars = [0, 1, 2, 3, 4].map(() => {
    const star = new T.Mesh(starShape, lime), hull = new T.Mesh(starShape, inkHand);
    hull.scale.set(1.2, 1.2, 1.4); star.add(hull);
    return star;
  });

  const tag = new T.Group();
  const label = printed(texture(256, 320, (c) => {
    c.beginPath(); c.moveTo(128, 14); c.lineTo(236, 96); c.lineTo(236, 306); c.lineTo(20, 306); c.lineTo(20, 96); c.closePath();
    c.fillStyle = LIME; c.fill(); c.lineWidth = 12; c.strokeStyle = INK; c.lineJoin = "round"; c.stroke();
    c.beginPath(); c.arc(128, 76, 16, 0, 2 * PI); c.fillStyle = INK; c.fill();
    c.textAlign = "center"; c.font = font(62); c.fillText("SALE", 128, 186); c.fillStyle = GRAPE; c.font = font(54); c.fillText("-20%", 128, 258);
  }));
  label.side = T.DoubleSide; label.alphaTest = 0.5;
  const paper = new T.Mesh(new T.PlaneGeometry(230, 288), label); paper.position.y = -190;
  const cord = new T.Mesh(new T.CylinderGeometry(3.5, 3.5, 70, 8), ink); cord.position.y = -34;
  tag.add(paper, cord, new T.Mesh(new T.SphereGeometry(8, 16, 12), ink));

  const props = { sign, coin, parcel, boxes, card, stars, tag };
  for (const prop of [sign, coin, parcel, card, tag, ...boxes, ...stars]) { prop.visible = false; root.add(prop); }
  return props;
}

/** The whole mascot. `root` moves it, `squash` stretches it, `tilt` turns the head, `propRoot` holds hands and props. */
export function buildMascot(currency: string, fontFamily: string) {
  const materials = buildMaterials();
  const root = new T.Group(), squash = new T.Group(), inner = new T.Group(), tilt = new T.Group(), propRoot = new T.Group();
  inner.position.y = 335; propRoot.position.y = 335;
  root.add(squash, propRoot); squash.add(inner); inner.add(tilt);

  const body = bodyGeometry(), hull = body.clone(), p = hull.attributes.position, n = hull.attributes.normal;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * 9, p.getY(i) + n.getY(i) * 9, p.getZ(i) + n.getZ(i) * 9);
  const behind = new T.Mesh(hull, materials.inkBody); behind.renderOrder = -1;
  tilt.add(new T.Mesh(body, materials.body), behind);

  const stripes = STRIPES.map((k) => {
    const pivot = new T.Group(), flap = new T.Group(), angle = k * STRIPE_ANGLE;
    pivot.position.set(TOP_R * Math.sin(angle), TOP_Y, TOP_R * Math.cos(angle)); pivot.rotation.y = angle;
    const cloth = new T.Mesh(stripeGeometry(k, false), k % 2 ? materials.white : materials.grape);
    const edge = new T.Mesh(stripeGeometry(k, true), materials.inkStripe); edge.renderOrder = -1;
    flap.add(cloth, edge); pivot.add(flap); tilt.add(pivot);
    return { k, flap, meshes: [cloth, edge] };
  });

  // Closes the top of the awning ring, so it reads as a head of hair from any angle.
  const crown = new T.Group(); crown.position.y = TOP_Y - 2;
  const crownEdge = new T.Mesh(new T.SphereGeometry(TOP_R + 20, 64, 20, 0, 2 * PI, 0, PI / 2), materials.inkBody); crownEdge.renderOrder = -1;
  crown.add(new T.Mesh(new T.SphereGeometry(TOP_R + 10, 64, 20, 0, 2 * PI, 0, PI / 2), materials.body), crownEdge);
  const shades = buildShades(materials.eye, materials.glint);
  tilt.add(crown, shades);

  const palm = new T.SphereGeometry(44, 32, 24), palmEdge = new T.SphereGeometry(52, 28, 18);
  const hands = [0, 1].map(() => { const hand = new T.Mesh(palm, materials.lime); hand.add(new T.Mesh(palmEdge, materials.inkHand)); hand.visible = false; propRoot.add(hand); return hand; });

  return {
    root, squash, tilt, propRoot, stripes, crown, shades, hands,
    props: buildProps(propRoot, materials.lime, materials.inkHand, currency, fontFamily),
    jelly: [materials.body, materials.grape, materials.white, materials.eye, materials.lime],
  };
}
export type MascotModel = ReturnType<typeof buildMascot>;

/** Frees every geometry, material and texture under an object. */
export function disposeTree(object: T.Object3D) {
  object.traverse((node) => {
    if (!(node instanceof T.Mesh)) return;
    node.geometry.dispose();
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
      (material as { map?: T.Texture | null }).map?.dispose();
      material.dispose();
    }
  });
}
