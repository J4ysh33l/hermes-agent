// World: the endless highway through patchwork fields (the snail convoy). A straight road along z, the convoy of
// house trucks / school bus / hospital & pool trailers / police car driving toward -z, rolling hills, farms, forests.
// options: convoy (true), speed (units/s, 7), length of the road. state: { convoyStopped: true } halts the convoy.
// The convoy group moves; place giants (the snail) with "giants" and cameras with TRACK_FOLLOW on "convoy".
import { THREE, Kit, makeRng } from "../core.js";
import { PROPS } from "../props.js";
import { landscape } from "./landscape.js";
import { houseTruck, schoolBus, hospitalTrailer, poolTrailer, policeCar } from "../vehicles.js";
import { smoke } from "../life.js";

export function highway(ctx, o = {}) {
  const speed = o.speed ?? 7, r = makeRng(o.seed ?? 12);
  const land = landscape(ctx, {
    seed: o.seed ?? 12, zones: [{ x: 0, z: -600, w: 60, d: 4400, h: 0 }], roads: [[[-260, 400], [-400, -300], [-300, -1400]], [[300, 200], [900, -100], [1700, -500]]],
    farms: 22, farmR: [120, 1100], hills: 26, fade: 90, cars: 8, treeClusters: 140,
  });
  const { group, heightAt } = land;
  const kit = new Kit({ chunk: 300 });
  // the highway itself: 4 lanes, verges, crash barrier, signs
  kit.box(26, 0.3, 4400, 0x5f6470, { y: 0.12, z: -600, noShadow: true });
  for (const x of [-12.4, 12.4]) kit.box(0.5, 0.34, 4400, 0xf2f2f2, { x, y: 0.13, z: -600, noShadow: true });
  for (let z = 1500; z > -2800; z -= 10) { kit.box(0.5, 0.34, 4.6, 0xffd23a, { y: 0.14, z, noShadow: true }); }
  for (let z = 1500; z > -2800; z -= 70) { PROPS.signpost(kit, { x: 16, z, ry: Math.PI / 2 }); PROPS.lamp(kit, { x: -15, z: z - 35, ry: Math.PI / 2, h: 8 }); }
  for (const x of [-14.5, 14.5]) for (let z = 1500; z > -2800; z -= 40) kit.box(0.3, 0.9, 40, 0xc8ccd4, { x, y: 0.7, z: z - 20, mat: undefined });
  kit.build(group);
  // the convoy (moves along -z)
  const convoy = new THREE.Group(); group.add(convoy);
  const vehicles = [];
  const place = (v, x, z) => { v.position.set(x, 0, z); convoy.add(v); vehicles.push(v); return v; };
  if (o.convoy !== false) {
    place(houseTruck({ wall: "#eaf3ff", roof: 0x2f6f6a, cabColor: 0x2bb4d9 }), -5.4, 0);
    place(houseTruck({ wall: "#fff0d6", roof: 0x8a3b2f, shutter: "#3b6fd1", cabColor: 0x9ad23b }), 5.4, -26);
    place(schoolBus(), 5.4, 30);
    place(hospitalTrailer(), -5.4, -62);
    place(poolTrailer(), -5.4, 58);
    place(houseTruck({ wall: "#e9f7ef", roof: 0x3a4b8a, shutter: "#e0485a", cabColor: 0xf08a2b }), 5.4, -70);
    place(houseTruck({ wall: "#fdeaf2", roof: 0x6a3b8a, cabColor: 0x2b6cd9 }), -5.4, -104);
    place(schoolBus(), 5.4, 76);
    place(policeCar(), 5.4, 104);
    place(houseTruck({ wall: "#fff7c8", roof: 0xb8433a, cabColor: 0xe94b8a }), -5.4, 100);
  }
  const chimneys = vehicles.filter((v) => v.userData.chimney).map((v) => v.userData.chimney.clone().add(v.position));
  const sm = smoke({ points: chimneys, perChimney: 5, drift: [0, 0, 9], rise: 8 }); convoy.add(sm.object);
  return {
    group, heightAt, convoy, haze: 0.0007,
    follow: () => convoy.position.clone(),
    update(t, state = {}, c = {}) {
      const tt = state.convoyStopped ? 0 : t;
      convoy.position.z = -speed * tt;
      for (const v of vehicles) v.userData.update(tt, { speed: state.convoyStopped ? 0 : speed });
      sm.update(t);
      for (const l of land.life) l.update(t, c.camera);
    },
  };
}
