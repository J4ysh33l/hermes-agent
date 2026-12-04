// News sets for ink-head reels (Look B): the places news stories keep needing, so a hearing is a hearing room and an
// export ban is a port, not the nearest office. Each is a world like sets.js's (group, look, anchors {pos, rot},
// grades, grade, update); makeNews(H) gets sets.js's helpers (room, tiles, bricks, lights, desk, chair, fogTo).
// Figures face +z at rot 0; an anchor's rot is the facing an actor placed there takes.
import * as THREE from "three";
import { look, textTex, canvasTex, rng } from "./core.js";

const L = look(true);
const box = (group, [w, h, d], color, [x, y, z], o = {}) => {
  const m = L.mesh(new THREE.BoxGeometry(w, h, d), L.mat(color, o.mat)); m.position.set(x, y, z);
  if (o.ry) m.rotation.y = o.ry; group.add(m); return m;
};
const cyl = (group, r, h, color, [x, y, z], o = {}) => {
  const m = L.mesh(new THREE.CylinderGeometry(o.r2 ?? r, r, h, o.seg ?? 12), L.mat(color)); m.position.set(x, y, z);
  if (o.rx) m.rotation.x = o.rx; group.add(m); return m;
};
const flat = (group, [w, h], map, [x, y, z], ry = 0) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide }));
  m.position.set(x, y, z); m.rotation.y = ry; group.add(m); return m;
};
const glowMat = (color) => new THREE.MeshBasicMaterial({ color });
const wood = (bg = "#8a5a36", line = "#5a3820") => canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = line; g.lineWidth = 6;
  for (let k = 0; k < 4; k++) { g.strokeRect(k * w / 4 + 18, 18, w / 4 - 36, h - 36); }
}, [3, 1]);
const chart = (up, bg = "#10161f") => canvasTex(256, 160, (g, w, h) => { // a stock chart on a screen
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = "#2a3646"; g.lineWidth = 2;
  for (let y = 20; y < h; y += 30) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  const r = rng(up ? 7 : 11); g.strokeStyle = up ? "#3ddc97" : "#ff5d73"; g.lineWidth = 7; g.beginPath();
  for (let x = 0, y = up ? 130 : 30; x <= w; x += 16) { y += (up ? -1 : 1) * 6 + (r() - 0.5) * 22; g.lineTo(x, Math.max(10, Math.min(h - 10, y))); }
  g.stroke();
});

export function makeNews(H) {
  const { room, tiles, bricks, lights, desk, chair } = H;

  // ------------------------------------------------ hearing: a Senate/Congress hearing room
  function hearing(scene, o = {}) {
    const group = new THREE.Group();
    room(group, true, { w: 11, d: 11, h: 4.2, floor: tiles("#3f5d8a", "#2e4568", 6, [3, 3]), wall: wood(), ceiling: 0xe8e2d0 });
    const D = -6.6; // the dais: raised platform, long front with a rail, five senators' seats with nameplates and mics
    box(group, [9.6, 0.55, 2.4], 0x6b4426, [0, 0.275, D]);
    box(group, [9.6, 1.3, 0.16], 0x9a6a40, [0, 0.65, D + 1.12]);
    box(group, [9.8, 0.08, 0.75], 0x5a3820, [0, 1.32, D + 0.92]);
    const names = o.names ?? ["SEN. KANE", "SEN. ORTIZ", "CHAIR", "SEN. WU", "SEN. BELL"], anchors = {};
    names.forEach((name, i) => {
      const x = (i - 2) * 1.85;
      const c = chair(true, 0x7a1f2b); c.position.set(x, 0.55, D - 0.2); group.add(c);
      flat(group, [0.9, 0.24], textTex(name, { w: 512, h: 140 }), [x, 1.08, D + 1.21]);
      cyl(group, 0.016, 0.38, 0x222222, [x + 0.28, 1.5, D + 0.78], { rx: 0.5, seg: 8 });
      anchors[`seat${i}`] = { pos: [x, 0.55, D - 0.2], rot: 0 };
    });
    Object.assign(anchors, { chair: anchors.seat2, senL: anchors.seat1, senR: anchors.seat3 });
    flat(group, [1.5, 1.5], canvasTex(256, 256, (g) => { // the seal
      g.fillStyle = "#1f3a6b"; g.beginPath(); g.arc(128, 128, 124, 0, 7); g.fill(); g.strokeStyle = "#e0b84a"; g.lineWidth = 12; g.stroke();
      g.fillStyle = "#e0b84a"; g.font = "800 40px Montserrat, sans-serif"; g.textAlign = "center"; g.fillText(o.seal ?? "U.S.", 128, 118); g.fillText(o.sealLine ?? "SENATE", 128, 162);
    }), [0, 3.1, -9.98]);
    for (const x of [-3.4, 3.4]) { // flags on gold poles
      cyl(group, 0.03, 2.8, 0xc9a040, [x, 1.9, -9.4], { seg: 8 });
      flat(group, [1.0, 0.66], canvasTex(192, 128, (g) => {
        for (let k = 0; k < 7; k++) { g.fillStyle = k % 2 ? "#f4efe2" : "#b8262e"; g.fillRect(0, k * 128 / 7, 192, 128 / 7 + 1); }
        g.fillStyle = "#1f3a6b"; g.fillRect(0, 0, 80, 64);
      }), [x + 0.52, 2.95, -9.4]);
    }
    // the witness table facing the dais (its sitter faces -z), green baize skirt, nameplate and mic; the gallery behind
    box(group, [2.0, 0.08, 0.85], 0x5a3820, [0, 0.76, -2.6]);
    box(group, [2.0, 0.7, 0.05], 0x3a5a3a, [0, 0.38, -3.0]);
    flat(group, [0.8, 0.2], textTex(o.witness ?? "WITNESS", { w: 512, h: 140 }), [0, 0.92, -2.98], Math.PI);
    cyl(group, 0.016, 0.32, 0x222222, [0.2, 0.96, -2.8], { rx: -0.5, seg: 8 });
    const wc = chair(true, 0x3b4a5e); wc.position.set(0, 0, -1.9); wc.rotation.y = Math.PI; group.add(wc);
    for (let row = 0; row < 2; row++) for (let k = -2; k <= 2; k++) {
      if (k === 0 && row === 0) continue;
      const c = chair(true, 0x5e5a4f); c.position.set(k * 1.0, 0, -0.6 + row * 1.0); c.rotation.y = Math.PI; group.add(c);
    }
    Object.assign(anchors, {
      witness: { pos: [0, 0, -1.9], rot: Math.PI }, // sitting, facing the dais
      table: { pos: [0, 0.8, -2.6] }, dais: { pos: [0, 1.7, D] }, gallery: { pos: [1.0, 0, 0.4], rot: Math.PI },
      aisle: { pos: [0, 0, -4.4], rot: Math.PI }, // standing between the table and the dais
    });
    return { group, look: "B", grade: "office", anchors, post: { bloom: 0, exposure: 1.1 },
      grades: lights(scene, group, { key: [-4, 9, 3], target: [0, 0, -4], extent: 12, fog: 0xd8d0c0 }), update() {} };
  }

  // ------------------------------------------------ port: a container port with a customs gate (exports, bans, tariffs)
  function port(scene, o = {}) {
    const group = new THREE.Group(), r = rng(o.seed ?? 5);
    box(group, [80, 0.2, 60], 0xb8b4aa, [0, -0.1, -10]); // the quay
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(400, 200), L.mat(0x3a8ad0)); sea.rotation.x = -Math.PI / 2; sea.position.set(0, -0.6, -140); group.add(sea);
    const COLS = [0xd8433a, 0x2b6fd1, 0x2b9a4a, 0xe8a23a, 0x7a3b8a, 0xd0d0d0];
    const ribs = canvasTex(256, 128, (g, w, h) => { g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); g.fillStyle = "rgba(0,0,0,0.22)"; for (let x = 0; x < w; x += 16) g.fillRect(x, 0, 6, h); });
    for (let row = 0; row < 4; row++) for (let col = 0; col < 7; col++) { // container stacks behind the gate
      const n = 1 + Math.floor(r() * 3), x = -15 + col * 5, z = -14 - row * 3;
      for (let y = 0; y < n; y++) box(group, [4.6, 1.3, 2.4], COLS[Math.floor(r() * COLS.length)], [x, 0.65 + y * 1.32, z], { mat: { map: ribs } });
    }
    for (const x of [-10, 10]) { // gantry cranes at the water's edge
      for (const s of [-1, 1]) box(group, [0.5, 14, 0.5], 0xe8b923, [x + s * 3.5, 7, -28]);
      box(group, [8, 0.8, 0.8], 0xe8b923, [x, 14, -28]); box(group, [0.8, 0.8, 16], 0xe8b923, [x, 14.6, -33]);
      box(group, [1.2, 1.4, 1.2], 0x30343c, [x, 13, -31]);
    }
    // the customs gate across the road: booth, barrier arm (down), sign gantry
    box(group, [8, 0.02, 30], 0x50545c, [3, 0.01, 4]);
    box(group, [1.8, 2.4, 1.8], 0xf4f4f4, [-2.2, 1.2, 0]); box(group, [2.1, 0.2, 2.1], 0x2b6fd1, [-2.2, 2.5, 0]);
    flat(group, [1.0, 0.6], canvasTex(64, 40, (g) => { g.fillStyle = "#9fd0ff"; g.fillRect(0, 0, 64, 40); }), [-2.2, 1.6, 0.91]);
    for (let i = 0; i < 6; i++) box(group, [0.9, 0.18, 0.18], i % 2 ? 0xffffff : 0xd8433a, [-0.8 + i * 0.9, 1.05, 0.4]);
    box(group, [0.25, 1.1, 0.25], 0x30343c, [-1.1, 0.55, 0.4]);
    for (const x of [-1.6, 7.6]) box(group, [0.3, 4.6, 0.3], 0x30343c, [x, 2.3, -0.6]);
    flat(group, [9.2, 1.2], textTex(o.sign ?? "CUSTOMS", { w: 1024, h: 140, bg: "#d8433a", fg: "#fff6d8" }), [3, 4.2, -0.45]);
    fogBox(group);
    return { group, look: "B", grade: o.grade ?? "daylight", post: { bloom: 0, exposure: 1.1 },
      anchors: { gate: { pos: [1.8, 0, 2.2], rot: Math.PI }, booth: { pos: [-2.2, 0, 1.4], rot: 0 }, barrier: { pos: [1.4, 1.0, 0.4] },
        stacks: { pos: [0, 2, -16] }, road: { pos: [3, 0, 8], rot: Math.PI }, quay: { pos: [0, 0, -22], rot: 0 }, crane: { pos: [10, 12, -28] } },
      grades: lights(scene, group, { key: [-12, 20, 10], target: [0, 0, -8], extent: 26, fog: 0xcfe4f2 }), update() {} };
  }
  // an outdoor Look B sky: a big back plane in soft blue (the fog colour carries the rest)
  function fogBox(group) {
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(600, 200), glowMat(0xbfdcf0)); sky.position.set(0, 60, -220); group.add(sky);
  }

  // ------------------------------------------------ newsroom: a TV news desk with a BREAKING NEWS wall
  function newsroom(scene, o = {}) {
    const group = new THREE.Group();
    room(group, true, { w: 10, d: 9, h: 4, floor: tiles("#2a2f3a", "#1c2028", 4, [3, 3]), wall: tiles("#1f2a44", "#16203a", 4, [3, 1]), ceiling: 0x2a2f3a });
    const wall = new THREE.Group(); group.add(wall);
    flat(wall, [7, 3], canvasTex(700, 300, (g, w, h) => { // the video wall
      g.fillStyle = "#0e2a5a"; g.fillRect(0, 0, w, h); g.fillStyle = "#16407e"; for (let x = 0; x < w; x += 70) g.fillRect(x, 0, 3, h);
      g.fillStyle = "#c8262e"; g.fillRect(0, h - 90, w, 60); g.fillStyle = "#fff"; g.font = "900 40px Montserrat, sans-serif"; g.textAlign = "center";
      g.fillText(o.banner ?? "BREAKING NEWS", w / 2, h - 46); g.font = "800 64px Montserrat, sans-serif"; g.fillText(o.headline ?? "", w / 2, 120);
    }), [0, 2.2, -7.88]);
    box(group, [3.6, 0.95, 1.0], 0xe8e8ee, [0, 0.475, -4.2]); box(group, [3.8, 0.08, 1.1], 0x1f3a6b, [0, 0.99, -4.2]);
    flat(group, [3.2, 0.5], textTex(o.logo ?? "NEWS 24", { w: 1024, h: 160, bg: "#1f3a6b", fg: "#ffffff" }), [0, 0.55, -3.69]);
    const c = chair(true, 0x22262e); c.position.set(0, 0, -4.95); group.add(c);
    for (const x of [-2.4, 2.4]) { // studio cameras on tripods, facing the desk
      const cam = new THREE.Group(); cam.position.set(x, 0, -0.6); cam.rotation.y = Math.atan2(-x, -3.6); group.add(cam);
      for (let k = 0; k < 3; k++) { const leg = cyl(cam, 0.025, 1.4, 0x22262e, [Math.cos(k * 2.1) * 0.25, 0.65, Math.sin(k * 2.1) * 0.25], { seg: 6 }); leg.rotation.z = Math.cos(k * 2.1) * 0.25; }
      box(cam, [0.4, 0.4, 0.7], 0x30343c, [0, 1.45, 0]); cyl(cam, 0.12, 0.25, 0x111111, [0, 1.45, -0.45], { rx: Math.PI / 2 });
      const tally = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), glowMat(0xff3030)); tally.position.set(0, 1.7, -0.3); cam.add(tally);
    }
    for (const x of [-3, 0, 3]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.25, 0.4), glowMat(0xfff3c8)); l.position.set(x, 3.85, -3); group.add(l); }
    return { group, look: "B", grade: "office", post: { bloom: 0, exposure: 1.1 },
      anchors: { anchor: { pos: [0, 0, -4.95], rot: 0 }, desk: { pos: [0, 1.0, -4.2] }, wall: { pos: [0, 2.2, -7.8] },
        floor: { pos: [-1.8, 0, -2.2], rot: Math.PI / 4 }, camera: { pos: [2.4, 1.45, -0.6] } },
      grades: lights(scene, group, { key: [3, 8, 4], target: [0, 0.8, -4.2], extent: 9, fog: 0x1f2a44 }), update() {} };
  }

  // ------------------------------------------------ street: a city street at night (deals, smuggling, a phone call)
  function street(scene, o = {}) {
    const group = new THREE.Group(), r = rng(o.seed ?? 9);
    box(group, [8, 0.1, 60], 0x3a3e46, [0, -0.05, -20]);                // road
    for (const x of [-5.5, 5.5]) box(group, [3, 0.2, 60], 0x8a8a8a, [x, 0.1, -20]); // pavements
    for (let z = 5; z > -45; z -= 4) box(group, [0.15, 0.02, 1.6], 0xf4f1ea, [0, 0.01, z]);
    const lit = (on) => canvasTex(128, 128, (g, w, h) => { g.fillStyle = "#2a2f3a"; g.fillRect(0, 0, w, h); for (let y = 10; y < h; y += 40) for (let x = 10; x < w; x += 40) { g.fillStyle = r() < on ? "#ffd87a" : "#151922"; g.fillRect(x, y, 22, 26); } }, [2, 3]);
    for (const s of [-1, 1]) for (let k = 0; k < 6; k++) { // façades with lit windows
      const h = 6 + Math.floor(r() * 8), z = 4 - k * 8;
      box(group, [6, h, 7.6], [0x4a3a5a, 0x3a4a5a, 0x5a4a3a][k % 3], [s * 10, h / 2, z], { mat: { map: lit(0.45) } });
    }
    flat(group, [3, 0.8], textTex(o.sign ?? "24H", { w: 512, h: 140, bg: "#141210", fg: "#ff5d73" }), [-6.95, 3.2, -4], Math.PI / 2);
    for (const [x, z] of [[-4.4, 0], [4.4, -10], [-4.4, -20], [4.4, -30]]) { // lamps with glowing heads
      cyl(group, 0.06, 4.2, 0x22262e, [x, 2.1, z], { seg: 8 });
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), glowMat(0xffe3a0)); head.position.set(x, 4.25, z); group.add(head);
      const pool = new THREE.Mesh(new THREE.CircleGeometry(1.8, 24), new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.18, depthWrite: false }));
      pool.rotation.x = -Math.PI / 2; pool.position.set(x, 0.22, z); group.add(pool);
    }
    const van = new THREE.Group(); van.position.set(2, 0, -6); group.add(van); // a parked van with its back open
    box(van, [2, 2, 4.4], 0xe8e8ee, [0, 1.25, 0]); box(van, [1.9, 0.9, 1.2], 0x9fd0ff, [0, 1.85, 2.0]);
    for (const [x, z] of [[-1, 1.4], [1, 1.4], [-1, -1.4], [1, -1.4]]) cyl(van, 0.4, 0.3, 0x141210, [x, 0.4, z], { rx: 0, seg: 14 }).rotation.z = Math.PI / 2;
    fogBox(group);
    return { group, look: "B", grade: o.grade ?? "night", post: { bloom: 0, exposure: 1.1 },
      anchors: { pavement: { pos: [-5, 0.2, 0], rot: Math.PI / 2 }, lamp: { pos: [-4, 0.2, -0.5], rot: Math.PI / 2 }, van: { pos: [2, 0, -3.4], rot: Math.PI },
        door: { pos: [-6.4, 0.2, -4], rot: Math.PI / 2 }, road: { pos: [0, 0, -2], rot: 0 }, far: { pos: [0, 2, -40] } },
      grades: lights(scene, group, { key: [-6, 12, 6], target: [0, 0, -6], extent: 20, fog: 0x2a3050 }), update() {} };
  }

  // ------------------------------------------------ fab: a chip clean room in yellow lithography light
  function fab(scene, o = {}) {
    const group = new THREE.Group();
    room(group, true, { w: 9, d: 14, h: 3.6, floor: tiles("#efe4b0", "#d4c890", 8, [4, 6]), wall: tiles("#f6e69a", "#dcc878", 2, [3, 1]), ceiling: 0xffe680 });
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { // tools in rows along both walls, each with a screen and a status light
      const z = -1.5 - k * 3;
      box(group, [1.6, 2.2, 2.2], 0xeee6c0, [s * 3.3, 1.1, z]); box(group, [1.62, 0.3, 2.22], 0x2b6fd1, [s * 3.3, 2.05, z]);
      flat(group, [0.7, 0.45], canvasTex(70, 45, (g) => { g.fillStyle = "#10161f"; g.fillRect(0, 0, 70, 45); g.fillStyle = "#3ddc97"; g.fillRect(6, 30, 40, 6); }), [s * 2.49, 1.4, z], s * -Math.PI / 2);
      const st = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), glowMat(k % 3 ? 0x3ddc97 : 0xf2c230)); st.position.set(s * 2.5, 2.0, z + 0.7); group.add(st);
    }
    for (const x of [-1.2, 1.2]) box(group, [0.12, 0.12, 13], 0xb8bcc6, [x, 3.3, -6]); // overhead rail
    const pod = box(group, [0.5, 0.4, 0.5], 0xf4f4f4, [1.2, 3.0, -4]); // a wafer pod riding the rail
    box(group, [0.9, 0.05, 0.9], 0x9fd0ff, [0, 1.0, -6.5]); cyl(group, 0.4, 0.02, 0x9aa3b8, [0, 1.04, -6.5], { seg: 32 }); // a wafer on a stand
    box(group, [0.4, 1.0, 0.4], 0xdadbe0, [0, 0.5, -6.5]);
    return { group, look: "B", grade: "fab", post: { bloom: 0, exposure: 1.1 },
      anchors: { aisle: { pos: [0, 0, -3], rot: 0 }, wafer: { pos: [0, 1.06, -6.5] }, tool: { pos: [-2.2, 0, -4.5], rot: -Math.PI / 2 },
        end: { pos: [0, 0, -11], rot: 0 }, door: { pos: [0, 0, 0.5], rot: Math.PI } },
      grades: fabGrades(scene, group), update(t) { pod.position.z = -1.5 - ((t * 0.8) % 9); } };
  }
  function fabGrades(scene, group) { // the lights' grades plus "fab": the yellow lithography light
    const g = lights(scene, group, { key: [-3, 8, 3], target: [0, 0, -6], extent: 10, fog: 0xf6e7a0 });
    return { ...g, fab: () => { g.office(); scene.fog.color.setHex(0xf6e7a0); scene.background.setHex(0xf6e7a0); } };
  }

  // ------------------------------------------------ trading: a trading floor with screens and a ticker
  function trading(scene, o = {}) {
    const group = new THREE.Group(), anchors = {};
    room(group, true, { w: 12, d: 14, h: 3.6, floor: tiles("#4a4f5c", "#3a3f4a", 6, [4, 5]), wall: tiles("#2a2f3a", "#1f232c", 3, [4, 1]), ceiling: 0x3a3f4a });
    let n = 0;
    for (let row = 0; row < 3; row++) for (const x of [-3.6, -1.2, 1.2, 3.6]) { // desks with two screens each, red or green
      const z = -2.5 - row * 3.2, d = desk(true, { monitor: false, seed: n }); d.position.set(x, 0, z); group.add(d);
      for (const s of [-1, 1]) { box(group, [0.5, 0.34, 0.04], 0x2b2f36, [x + s * 0.3, 1.02, z - 0.62]); flat(group, [0.46, 0.3], chart((n + s) % 3 !== 0), [x + s * 0.3, 1.02, z - 0.597]); }
      const c = chair(true, 0x22262e); c.position.set(x, 0, z + 0.42); c.rotation.y = Math.PI; group.add(c);
      anchors[`desk${n}`] = { pos: [x, 0, z + 0.42], rot: Math.PI }; n++;
    }
    anchors.desk = anchors.desk1;
    const ticker = canvasTex(1024, 96, (g, w, h) => {
      g.fillStyle = "#0a0d14"; g.fillRect(0, 0, w, h); g.font = "800 52px Montserrat, sans-serif"; g.textBaseline = "middle";
      const items = o.ticker ?? [["NVDA", "-4.2%"], ["SPX", "-1.1%"], ["AMD", "-2.7%"], ["TSM", "-3.0%"], ["INTC", "+0.8%"]]; let x = 20;
      for (const [t, v] of items) { g.fillStyle = "#f5f7fb"; g.fillText(t, x, h / 2); x += g.measureText(t).width + 16; g.fillStyle = v.startsWith("-") ? "#ff5d73" : "#3ddc97"; g.fillText(v, x, h / 2); x += g.measureText(v).width + 50; }
    });
    ticker.wrapS = THREE.RepeatWrapping; ticker.repeat.set(1, 1);
    flat(group, [10, 0.95], ticker, [0, 3.0, -12.85]);
    flat(group, [4.5, 2.0], chart(false, "#0a0d14"), [0, 1.8, -12.85]);
    Object.assign(anchors, { aisle: { pos: [0, 0, -3], rot: 0 }, board: { pos: [0, 2.4, -12.8] }, front: { pos: [0, 0, 0.5], rot: Math.PI } });
    return { group, look: "B", grade: "office", anchors, post: { bloom: 0, exposure: 1.1 },
      grades: lights(scene, group, { key: [-4, 9, 3], target: [0, 0, -6], extent: 12, fog: 0x2a2f3a }),
      update(t) { ticker.offset.x = (t * 0.06) % 1; } };
  }

  return { hearing, port, newsroom, street, fab, trading };
}
