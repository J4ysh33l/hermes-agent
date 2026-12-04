// A US Senate hearing room (Look B): a raised curved wooden dais with nameplates and microphones for the senators,
// the seal and flags on the panelled back wall, and one witness table facing the dais.
export default function build(kit, o) {
  const { THREE, group, L, room, tiles, chair, textTex, canvas } = kit;
  const wood = canvas(512, 512, (g, w, h) => {
    g.fillStyle = "#8a5a36"; g.fillRect(0, 0, w, h); g.strokeStyle = "#5a3820"; g.lineWidth = 6;
    for (let x = 0; x <= w; x += w / 4) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    g.strokeRect(20, 20, w / 4 - 40, h - 40); g.strokeRect(w / 4 + 20, 20, w / 4 - 40, h - 40); g.strokeRect(w / 2 + 20, 20, w / 4 - 40, h - 40); g.strokeRect(3 * w / 4 + 20, 20, w / 4 - 40, h - 40);
  }, [3, 1]);
  room(group, true, { w: 10, d: 10, h: 4, floor: tiles("#3f5d8a", "#2e4568", 6, [3, 3]), wall: wood, ceiling: 0xe8e2d0 });
  // the dais: a raised platform and a long front panel, three senator seats with nameplates and mics
  const D = -6.2;
  const plat = L.mesh(new THREE.BoxGeometry(8, 0.5, 2.2), L.mat(0x6b4426)); plat.position.set(0, 0.25, D); group.add(plat);
  const front = L.mesh(new THREE.BoxGeometry(8, 1.25, 0.15), L.mat(0x9a6a40)); front.position.set(0, 0.62, D + 1.05); group.add(front);
  const top = L.mesh(new THREE.BoxGeometry(8.2, 0.08, 0.7), L.mat(0x5a3820)); top.position.set(0, 1.28, D + 0.85); group.add(top);
  const seats = {};
  [["SEN. A", -2.4], ["CHAIR", 0], ["SEN. B", 2.4]].forEach(([name, x], i) => {
    const c = chair(true, 0x7a1f2b); c.position.set(x, 0.5, D - 0.15); group.add(c);
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.22), new THREE.MeshBasicMaterial({ map: textTex(name, { w: 512, h: 140 }) }));
    plate.position.set(x, 1.05, D + 1.14); group.add(plate);
    const mic = L.mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.35, 8), L.mat(0x222222)); mic.position.set(x + 0.25, 1.45, D + 0.75); mic.rotation.x = 0.5; group.add(mic);
    seats[["senL", "senC", "senR"][i]] = { pos: [x, 0.5, D - 0.15], rot: 0 };
  });
  // the seal and two flags on the back wall
  const seal = new THREE.Mesh(new THREE.CircleGeometry(0.7, 40), new THREE.MeshBasicMaterial({ map: canvas(256, 256, (g, w, h) => {
    g.fillStyle = "#1f3a6b"; g.beginPath(); g.arc(128, 128, 124, 0, 7); g.fill(); g.strokeStyle = "#e0b84a"; g.lineWidth = 12; g.stroke();
    g.fillStyle = "#e0b84a"; g.font = "800 40px Montserrat, sans-serif"; g.textAlign = "center"; g.fillText("U.S.", 128, 118); g.fillText("SENATE", 128, 162);
  }) }));
  seal.position.set(0, 2.9, -9.08); group.add(seal);
  for (const x of [-3.2, 3.2]) {
    const pole = L.mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.6, 8), L.mat(0xc9a040)); pole.position.set(x, 1.8, -8.6); group.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.6), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, map: canvas(192, 128, (g) => {
      for (let k = 0; k < 7; k++) { g.fillStyle = k % 2 ? "#f4efe2" : "#b8262e"; g.fillRect(0, k * 128 / 7, 192, 128 / 7 + 1); }
      g.fillStyle = "#1f3a6b"; g.fillRect(0, 0, 80, 64);
    }) }));
    flag.position.set(x + 0.47, 2.75, -8.6); group.add(flag);
  }
  // the witness table, facing the dais (its sitter faces -z), with a nameplate and one mic
  const table = L.mesh(new THREE.BoxGeometry(1.8, 0.08, 0.8), L.mat(0x5a3820)); table.position.set(0, 0.76, -2.4); group.add(table);
  const skirt = L.mesh(new THREE.BoxGeometry(1.8, 0.7, 0.05), L.mat(0x3a5a3a)); skirt.position.set(0, 0.38, -2.78); group.add(skirt);
  const wc = chair(true, 0x3b4a5e); wc.position.set(0, 0, -1.7); wc.rotation.y = Math.PI; group.add(wc);
  const wmic = L.mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.3, 8), L.mat(0x222222)); wmic.position.set(0.15, 0.95, -2.55); wmic.rotation.x = -0.5; group.add(wmic);
  return {
    anchors: { witness: { pos: [0, 0, -1.7], rot: Math.PI }, ...seats, gallery: { pos: [0, 0, 1.5], rot: Math.PI }, dais: [0, 1.6, D] },
    light: { key: [-4, 9, 3], target: [0, 0, -4], extent: 11, fog: 0xd8d0c0 },
  };
}
