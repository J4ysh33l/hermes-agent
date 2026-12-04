// A container port: a concrete quay on blue water, stacks of coloured shipping containers, two gantry cranes and a
// customs gate with a barrier arm, on the landscape's horizon.
export default function build(kit, o) {
  const { THREE, Kit, group, M, solid, signTex, rand } = kit;
  const k = new Kit({ chunk: 0 }), r = rand(o.seed ?? 5);
  k.box(260, 1, 200, 0xb8b4aa, { y: -0.5 });                                // the quay
  k.box(600, 0.4, 400, 0x3a8ad0, { y: -1.2, z: -300, mat: solid(0x3a8ad0, { roughness: 0.2 }) }); // the sea
  const COLS = [0xd8433a, 0x2b6fd1, 0x2b9a4a, 0xe8a23a, 0x7a3b8a, 0xd0d0d0];
  for (let row = 0; row < 6; row++) for (let col = 0; col < 8; col++) {
    const h = 1 + Math.floor(r() * 4), x = -50 + col * 13, z = -20 - row * 6;
    for (let y = 0; y < h; y++) k.box(12, 2.6, 2.6 * 2, COLS[Math.floor(r() * COLS.length)], { x, y: 1.3 + y * 2.6, z, r: 0.08 });
  }
  for (const x of [-30, 30]) { // gantry cranes over the water's edge
    for (const s of [-1, 1]) k.box(1.6, 40, 1.6, 0xe8b923, { x: x + s * 9, y: 20, z: -60 });
    k.box(22, 2.4, 2.4, 0xe8b923, { x, y: 40, z: -60 }); k.box(2.4, 2.4, 50, 0xe8b923, { x, y: 41, z: -75 });
    k.box(3, 4, 3, 0x30343c, { x, y: 36, z: -70 });
  }
  // the customs gate: a booth, a striped barrier arm and a sign
  k.box(4, 3.2, 4, 0xf4f4f4, { x: 14, y: 1.6, z: 10 }); k.box(4.4, 0.4, 4.4, 0x2b6fd1, { x: 14, y: 3.4, z: 10 });
  for (let i = 0; i < 6; i++) k.box(1.6, 0.4, 0.4, i % 2 ? 0xffffff : 0xd8433a, { x: 3 + i * 1.6, y: 1.2, z: 10 });
  k.build(group);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(10, 2.5), new THREE.MeshBasicMaterial({ map: signTex(o.sign ?? "CUSTOMS") }));
  sign.position.set(8, 6.5, 10.2); group.add(sign);
  for (const x of [3, 13]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6.5, 0.4), solid(0x30343c)); p.position.set(x, 3.25, 10); group.add(p); }
  return { anchors: { gate: [8, 0, 14], quay: [0, 0, -10], stacks: [0, 6, -35], cranes: [0, 30, -60] }, haze: 0.0006 };
}
