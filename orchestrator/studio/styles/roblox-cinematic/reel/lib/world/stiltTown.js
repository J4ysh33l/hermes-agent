// World: the stilt town from "The Eye" — houses on stilts with their windows on the underside, every street under a
// striped canopy, a plaza (fountain, clock tower, town hall, market) at the north end, farms and hills around.
// state (per shot): { houseGone: true } swaps the man's house for a hole; { lampsOn: true } is implied by night grades.
// anchors: plaza, manHouse, mainStreet, dogStreet …  (use them in shots.json as "@plaza" etc.? no: plain coordinates)
import { THREE, Kit, M, makeRng, mat, withCloudShadow, U } from "../core.js";
import { T, PROPS, streetClutter } from "../props.js";
import { stiltHouse, clockTower, townHall, PALETTE } from "../buildings.js";
import { smoke, flags, dust } from "../life.js";
import { avatar, pose, PRESETS, SKINS } from "../cast.js";
import { landscape } from "./landscape.js";

export function stiltTown(ctx, o = {}) {
  const seed = o.seed ?? 4242, r = makeRng(seed);
  const STREETS_X = [-60, 0, 60], STREETS_Z = [-75, 0, 75], X0 = -126, X1 = 126, Z0 = -156, Z1 = 140;
  const HOLE = o.hole ?? [-18, 127];
  const land = landscape(ctx, {
    seed: 3, zones: [{ x: 0, z: 10, w: 300, d: 380, h: -0.25 }],
    roads: [[[0, -160], [0, -420], [60, -700], [40, -1100], [-120, -1700]], [[130, 40], [420, 60], [700, 180], [1200, 120], [1800, 300]], [[-130, -40], [-500, -90], [-900, 40], [-1600, -60]]],
    farms: 18, farmR: [280, 950], waterTower: [170, -120], birdCenter: [0, 80, -40], hills: 30,
    villages: [{ x: 70, z: -330, n: 9, r: 55 }, { x: -110, z: -470, n: 10, r: 70 }, { x: 160, z: -620, n: 8, r: 60 }, { x: -250, z: 260, n: 7 }, { x: 330, z: 140, n: 7 }],
  });
  const { group, heightAt } = land;
  const kit = new Kit({ chunk: 100 });
  const chimneys = [...land.chimneys], flagPts = [];

  // ---------- ground: streets (cobbles), sidewalks with curbs, lots (grass), plaza ----------
  const SW = 10, WALK = 3; // street width, sidewalk width
  for (const x of STREETS_X) { kit.box(SW, 0.2, Z1 - Z0, 0xc8c0b4, { x, y: 0.1, z: (Z0 + Z1) / 2, mat: T.cobble(), tile: [3, 3], noShadow: true }); for (const s of [-1, 1]) { kit.box(WALK, 0.4, Z1 - Z0, 0xe6e0d6, { x: x + s * (SW / 2 + WALK / 2), y: 0.2, z: (Z0 + Z1) / 2, mat: T.tiles(), tile: [2, 2], noShadow: true }); kit.box(0.4, 0.45, Z1 - Z0, 0xb8b4ac, { x: x + s * SW / 2, y: 0.22, z: (Z0 + Z1) / 2, noShadow: true }); } }
  for (const z of STREETS_Z) { kit.box(X1 - X0, 0.21, SW, 0xc8c0b4, { x: 0, y: 0.1, z, mat: T.cobble(), tile: [3, 3], noShadow: true }); for (const s of [-1, 1]) kit.box(X1 - X0, 0.41, WALK, 0xe6e0d6, { y: 0.2, z: z + s * (SW / 2 + WALK / 2), mat: T.tiles(), tile: [2, 2], noShadow: true }); }
  // ring road round the town
  for (const x of [X0 - 6, X1 + 6]) kit.box(10, 0.2, Z1 - Z0 + 22, 0x8a8f98, { x, y: 0.1, z: (Z0 + Z1) / 2 + 10, noShadow: true });
  kit.box(X1 - X0 + 22, 0.2, 10, 0x8a8f98, { x: 0, y: 0.1, z: Z0 - 6, noShadow: true });

  // ---------- houses: 4 per block, doors to the nearest street, gardens, fences, shops on the main street ----------
  const SHOPS = o.shops ?? ["BAKERY", "HATS FOR DOGS", "TOOLS", "CAFE", "BOOKS", "PETS", "TOYS", "MARKET", "SHOES", "PIZZA"];
  let shopK = 0;
  const lots = [];
  for (const bx of [-90, -30, 30, 90]) for (const bz of [-112, -37, 37, 112]) for (const [ox, oz] of [[-12, -15], [12, -15], [-12, 15], [12, 15]]) {
    const x = bx + ox, z = bz + oz;
    const toStreetX = STREETS_X.reduce((a, s) => (Math.abs(s - x) < Math.abs(a - x) ? s : a));
    const ry = x < toStreetX ? Math.PI / 2 : -Math.PI / 2;
    lots.push({ x, z, ry, onMain: toStreetX === 0, man: Math.hypot(x - HOLE[0], z - HOLE[1]) < 1 });
  }
  let manHouse = null;
  const manKit = new Kit(); // the man's house is its own mesh, so a shot can remove it
  for (const lot of lots) {
    const k = lot.man ? manKit : kit;
    // grass lot with a garden
    if (!lot.man) kit.box(24, 0.3, 30, 0x7fd06a, { x: lot.x, y: 0.15, z: lot.z, noShadow: true });
    else manKit.box(24, 0.3, 30, 0x7fd06a, { x: lot.x, y: 0.15, z: lot.z, noShadow: true });
    const w = r.range(13, 17), d = r.range(11, 12.5), h = r.range(7.5, 13.5), lift = r.range(4.2, 6.5);
    const out = stiltHouse(k, { x: lot.x, z: lot.z, ry: lot.ry, w, d, h, lift, seed: r.int(1, 9999), roofType: lot.man ? "pyramid" : undefined, wall: lot.man ? 0xfff0d6 : undefined, roof: lot.man ? 0xb8433a : undefined });
    chimneys.push(...out.chimneys);
    if (lot.onMain && shopK < SHOPS.length && r() < 0.75 && !lot.man) { // shop sign over the deck, facing the street
      const sx = lot.x + Math.sin(lot.ry) * (d / 2 + 0.6), sz = lot.z;
      PROPS.shopSign(kit, { x: sx, y: lift + h * 0.55 + 2.2, z: sz, ry: lot.ry, w: 6.5, h: 1.5, text: SHOPS[shopK++], bg: r.pick(["#d8433a", "#2f6f6a", "#3b6fd1", "#e8a020", "#8a3b8a"]) });
      PROPS.stall(kit, { x: lot.x + Math.sin(lot.ry) * 10.5, z: lot.z + 7, ry: lot.ry, seed: r.int(1, 99), color: r.pick(["#d8433a", "#2f8a8a", "#e8a020"]) });
    }
    // garden: trees, beds, fences, sheds, doghouse — on the back half of the lot
    const back = -Math.sin(lot.ry); // x direction away from the street
    const gk = lot.man ? manKit : kit;
    for (let i = 0; i < 2; i++) PROPS.tree(gk, { x: lot.x + back * r.range(8, 10.5), z: lot.z + r.range(-12, 12), size: r.range(0.8, 1.15), color: r.pick([0x5cbf4a, 0x79d35a, 0x4aa84a, 0x8ad96a]) });
    PROPS.flowerBed(gk, { x: lot.x - back * 9, z: lot.z + (r() < 0.5 ? -11 : 11), ry: Math.PI / 2, w: 4, d: 1.2, seed: r.int(1, 99) });
    PROPS.fence(gk, { x: lot.x, z: lot.z + 14.6, len: 23 }); PROPS.fence(gk, { x: lot.x, z: lot.z - 14.6, len: 23 });
    PROPS.mailbox(gk, { x: lot.x - back * 10.8, z: lot.z - 4, ry: lot.ry });
    if (r() < 0.45) PROPS.bush(gk, { x: lot.x + back * 4, z: lot.z + r.range(-12, 12), size: r.range(0.8, 1.3) });
    if (r() < 0.3) { gk.box(4, 3, 3.4, r.pick(PALETTE.WALLS), { x: lot.x + back * 8, y: 1.5, z: lot.z - 10, mat: T.planks(), tile: [1.5, 1.5] }); gk.gable(4.6, 1.6, 4, r.pick(PALETTE.ROOFS), { x: lot.x + back * 8, y: 3, z: lot.z - 10, ry: Math.PI / 2 }); }
    if (r() < 0.25) PROPS.laundry(gk, { a: [lot.x + back * 2, 3.4, lot.z - 13], b: [lot.x + back * 2, 3.4, lot.z - 4], seed: r.int(1, 99) });
    if (r() < 0.3) PROPS.crates(gk, { x: lot.x - back * 3, z: lot.z + 11, seed: r.int(1, 99) });
    if (r() < 0.25) PROPS.bicycle(gk, { x: lot.x - back * 8.5, z: lot.z + 3, ry: 0.2 });
    if (lot.man) manHouse = lot;
  }
  const manGroup = manKit.build(group);

  // ---------- canopies over every street: corrugated roof, striped valance, posts, hanging lamps, bunting ----------
  const canopyColors = [0xd8433a, 0x2f8a8a, 0xe8a020, 0x3b6fd1, 0x8a3b8a];
  const canopy = (x, z, len, alongZ, color) => {
    kit.push({ x, z, ry: alongZ ? 0 : Math.PI / 2 });
    for (const s of [-1, 1]) {
      kit.box(7.6, 0.35, len, color, { x: s * 3.5, y: 10.6, rz: s * 0.3, mat: T.corrugated(), tile: [3, 3] });
      kit.box(0.12, 1.0, len, 0xffffff, { x: s * 7.0, y: 9.15, mat: T.stripes(["#d8433a", "#2f8a8a", "#e8a020", "#3b6fd1", "#8a3b8a"][canopyColors.indexOf(color)] || "#d8433a"), tile: [2, 1], noShadow: true });
      for (let k = -len / 2 + 4; k <= len / 2 - 4; k += 12) { kit.box(0.5, 9.6, 0.5, 0x3a3f4a, { x: s * 6.8, y: 4.8, z: k, mat: M.metal() }); kit.box(1.0, 0.4, 1.0, 0x3a3f4a, { x: s * 6.8, y: 0.2, z: k, mat: M.metal() }); }
    }
    kit.box(0.7, 0.7, len, 0x3a3f4a, { y: 11.75, mat: M.metal() });
    for (let k = -len / 2 + 6; k <= len / 2 - 6; k += 12) { PROPS.hangingLamp(kit, { y: 11.4, z: k, cord: 2.2 }); kit.box(13.8, 0.25, 0.25, 0x3a3f4a, { y: 9.5, z: k + 6, mat: M.metal() }); }
    kit.pop();
    // bunting zig-zag under the roof
    for (let k = -len / 2 + 8; k < len / 2 - 8; k += 24) {
      const a = alongZ ? [x - 6.6, 9.4, z + k] : [x + k, 9.4, z - 6.6], b = alongZ ? [x + 6.6, 9.4, z + k + 12] : [x + k + 12, 9.4, z + 6.6];
      PROPS.bunting(kit, { a, b, sag: 1.0, seed: k + x });
    }
  };
  STREETS_X.forEach((x, i) => canopy(x, (Z0 + Z1) / 2, Z1 - Z0, true, canopyColors[i]));
  STREETS_Z.forEach((z, i) => { for (const [a, b] of [[X0, -66], [-54, -6], [6, 54], [66, X1]]) canopy((a + b) / 2, z, b - a, false, canopyColors[(i + 3) % 5]); });

  // ---------- street clutter along every sidewalk ----------
  STREETS_X.forEach((x, i) => { for (const s of [-1, 1]) streetClutter(kit, { from: [x + s * 7, Z0 + 4], to: [x + s * 7, Z1 - 4], side: 1, offset: 0, every: 8, seed: 31 + i * 7 + s }); });
  STREETS_Z.forEach((z, i) => { for (const s of [-1, 1]) streetClutter(kit, { from: [X0 + 4, z + s * 7], to: [X1 - 4, z + s * 7], side: 1, offset: 0, every: 10, seed: 71 + i * 5 + s, mix: ["bin", "planter", "crates", "bench", "pot", "barrel", "hydrant"] }); });

  // ---------- plaza (z > 140): paving, fountain, clock tower, town hall, market, benches, lamps, trees ----------
  const PZ = 165;
  kit.box(110, 0.35, 70, 0xc8bca8, { x: 0, y: 0.17, z: PZ + 8, mat: T.tiles(), tile: [3, 3], noShadow: true });
  kit.box(40, 0.36, 40, 0xb8a890, { x: 0, y: 0.18, z: PZ, mat: T.cobble(), tile: [2.5, 2.5], noShadow: true });
  PROPS.fountain(kit, { x: 0, z: PZ });
  const ct = clockTower(kit, { x: -38, z: PZ + 22, h: 36 }); flagPts.push(...ct.flags);
  const th = townHall(kit, { x: 8, z: PZ + 46, ry: Math.PI }); flagPts.push(...th.flags);
  for (let i = 0; i < 6; i++) { const x = -48 + i * 19; PROPS.lamp(kit, { x, z: PZ - 22, ry: 0 }); PROPS.lamp(kit, { x, z: PZ + 34, ry: Math.PI }); }
  for (let i = 0; i < 5; i++) PROPS.bunting(kit, { a: [-48 + i * 19 + 1.2, 6.6, PZ - 22], b: [-48 + (i + 1) * 19 + 1.2, 6.6, PZ - 22], sag: 1.3, seed: i });
  for (let i = 0; i < 5; i++) PROPS.stall(kit, { x: 36 + (i % 2) * 7, z: PZ - 14 + i * 7, ry: -Math.PI / 2, seed: i + 3, color: ["#d8433a", "#2f8a8a", "#e8a020", "#3b6fd1", "#8a3b8a"][i] });
  for (const [x, z] of [[-14, PZ - 12], [14, PZ - 12], [-14, PZ + 12], [14, PZ + 12]]) PROPS.bench(kit, { x, z, ry: Math.atan2(-x, PZ - z) });
  for (const [x, z] of [[-24, PZ - 14], [24, PZ - 14], [-24, PZ + 16], [24, PZ + 16], [-50, PZ + 8], [52, PZ + 22]]) { kit.box(3, 0.8, 3, 0xd8d0c0, { x, y: 0.4, z }); PROPS.tree(kit, { x, y: 0.6, z, size: 0.9 }); }
  for (let i = 0; i < 8; i++) PROPS.flowerBed(kit, { x: -30 + i * 8.5, z: PZ + 30, w: 5, d: 1.4, seed: i + 40 });
  PROPS.phoneBooth(kit, { x: -24, z: PZ + 26, ry: Math.PI }); PROPS.busStop(kit, { x: 46, z: PZ + 30, ry: Math.PI }); PROPS.signpost(kit, { x: 20, z: PZ - 20 });
  // warning signs: nobody looks up (a down-arrow pictogram painted on boards)
  for (const [x, z] of [[-6, Z1 - 2], [54, Z1 - 2], [-66, Z1 - 2]]) PROPS.shopSign(kit, { x, y: 3, z, w: 4.4, h: 1.2, text: "EYES DOWN", bg: "#ffd23a", fg: "#1a1a1a", border: "#1a1a1a" });

  // ---------- the hole (hidden until the house is gone) ----------
  const hole = new THREE.Group(); hole.position.set(HOLE[0], 0, HOLE[1]); hole.visible = false; group.add(hole);
  {
    const pit = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 6.5, 16, 32, 4, true), new THREE.MeshStandardMaterial({ color: 0x3a2a1e, side: THREE.BackSide, roughness: 1, map: T.planks().map }));
    pit.position.y = -8; hole.add(pit);
    const bottom = new THREE.Mesh(new THREE.CircleGeometry(7, 28), M.dark()); bottom.rotation.x = -Math.PI / 2; bottom.position.y = -15.5; hole.add(bottom);
    const shape = new THREE.Shape().moveTo(-12, -15).lineTo(12, -15).lineTo(12, 15).lineTo(-12, 15).lineTo(-12, -15); shape.holes.push(new THREE.Path().absarc(0, 0, 9.4, 0, Math.PI * 2, true));
    const lip = new THREE.Mesh(new THREE.ShapeGeometry(shape, 32), new THREE.MeshStandardMaterial({ color: 0x7a5a3a, roughness: 1 })); lip.rotation.x = -Math.PI / 2; lip.position.y = 0.32; lip.receiveShadow = true; hole.add(lip);
    const hk = new Kit();
    PROPS.rubble(hk, { r0: 9.6, r1: 13.5, n: 26, seed: 9 });
    for (const [x, z] of [[-5.5, -5.5], [5.5, -5.5], [-5.5, 5.5], [5.5, 5.5]]) hk.box(1.1, 1.4, 1.1, 0x8a5a3b, { x, y: 0.7, z, rz: 0.3, mat: T.planks(), tile: [1, 1] });
    PROPS.policeTape(hk, { pts: [[-12, -14], [12, -14], [12, 14], [-12, 14]] });
    PROPS.trafficCone(hk, { x: 11, z: 15 }); PROPS.trafficCone(hk, { x: -11, z: 15.5 }); PROPS.signpost(hk, { x: 13, z: -12 });
    hk.build(hole);
  }

  kit.build(group);

  // ---------- life ----------
  const life = [...land.life];
  life.push(smoke({ points: chimneys.filter((c) => Math.abs(c.x) < 200 && Math.abs(c.z) < 220), perChimney: 5, rise: 13, size: 1.1 }));
  life.push(flags({ points: flagPts, size: 2.4 }));
  const motes = dust({ count: 220 });
  life.push(motes);
  for (const l of life.slice(land.life.length)) group.add(l.object);

  // ---------- walkers: townsfolk walking the streets, heads down ----------
  const walkers = [];
  const wr = makeRng(seed + 9), presets = ["townsman", "grandma", "farmer", "starKid", "police", null, null, null];
  for (let i = 0; i < (o.walkers ?? 22); i++) {
    const p = wr.pick(presets);
    const a = avatar(p ? { preset: p, face: "worried", seed: i } : { shirt: wr.pick([0x7c96bf, 0xe0485a, 0x9ad23b, 0xf7c516, 0x6a3b8a, 0xe94b8a, 0x2bb4d9, 0xffffff]), pants: wr.pick([0x22262e, 0x3b4a6b, 0x4a3b2b]), skin: wr.pick(SKINS), hair: wr.pick(["short", "curly", "side", "long", "bald"]), hairColor: wr.pick([0x3b2a1a, 0x111111, 0xd9a441, 0x8a4a2a]), hat: wr() < 0.3 ? wr.pick(["cap", "beanie"]) : null, hatColor: wr.pick([0x3a5a8a, 0x8a3b2f, 0x2f8a4a]), face: "worried", seed: i, backpack: wr() < 0.2 });
    const street = wr.pick([0, 0, 0, -60, 60]);
    a.userData.walk = { street, lane: (wr() < 0.5 ? -1 : 1) * wr.range(1.5, 3.8), z0: wr.range(Z0, Z1), dir: wr() < 0.5 ? 1 : -1, v: wr.range(2.4, 3.6), ph: wr() * 3 };
    group.add(a); walkers.push(a);
  }

  const windowMats = [T.under(), T.facade()];
  return {
    group, heightAt,
    anchors: { plaza: new THREE.Vector3(0, 0, PZ), hole: new THREE.Vector3(HOLE[0], 0, HOLE[1]), manHouse: new THREE.Vector3(HOLE[0], 0, HOLE[1]) },
    haze: 0.00036,
    update(t, state = {}, c = {}) {
      manGroup.visible = !state.houseGone; hole.visible = !!state.houseGone;
      U.hole.value.set(HOLE[0], HOLE[1], 9.4, state.houseGone ? 1 : 0);
      for (const l of life) l.update(t, c.camera);
      const span = Z1 - Z0;
      for (const a of walkers) {
        const w = a.userData.walk;
        const z = ((w.z0 - Z0 + w.dir * w.v * t) % span + span) % span + Z0;
        a.position.set(w.street + w.lane, 0.4, z); a.rotation.y = w.dir > 0 ? 0 : Math.PI;
        const far = c.camera ? a.position.distanceTo(c.camera.position) > 170 : false;
        a.visible = !state.noWalkers && !far && !(state.hideWalkersNear && a.position.distanceTo(new THREE.Vector3(...state.hideWalkersNear)) < (state.hideWalkersR ?? 8));
        if (a.visible) { pose(a, "walk", t + w.ph, { rate: 1.6, amp: 0.5 }); a.userData.neck.rotation.x = state.headsUp ? -0.9 : 0.55; }
      }
    },
  };
}
