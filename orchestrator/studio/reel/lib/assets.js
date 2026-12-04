// The shared asset library at run time (pages import ../../../reel/lib/assets.js). catalog.json lists every
// asset (tools/assets.mjs builds it from packs.json); ids are "<pack>/<name>", e.g. "kaykit-adventurers/knight".
//   const lib = await Library.open();                   // reads catalog.json
//   const knight = await lib.add("kaykit-adventurers/knight", { look: "toon", outline: 0.02 });
//   knight.pose("Cheer", seconds)                        // AnimationMixer.setTime: frame i → same pose, every time
// Loading is async, so pages load everything their shots name in window.ready, never inside grabFrame.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";
import { toon, outlineMat } from "../look/toon.js";

const HERE = new URL(".", import.meta.url);

export class Library {
  constructor(catalog) { this.catalog = catalog; this.cache = new Map(); this.loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); }
  // catalog.json: the committed packs; catalog.local.json: packs built locally by tools/assets.mjs (absent in a fresh clone)
  static async open() {
    const read = async (f) => (await fetch(new URL(f, HERE))).json();
    const local = await read("catalog.local.json").catch(() => ({}));
    return new Library({ ...(await read("catalog.json")), ...local });
  }
  ids(kind) { return Object.keys(this.catalog).filter((k) => !kind || this.catalog[k].kind === kind); }

  async gltf(id) {
    const entry = this.catalog[id];
    if (!entry) throw new Error(`no asset "${id}" in the library (catalog.json); e.g. ${this.ids().slice(0, 5).join(", ")}`);
    if (!this.cache.has(id)) this.cache.set(id, this.loader.loadAsync(new URL(entry.file, HERE).href));
    return this.cache.get(id);
  }

  rig(file) {
    if (!this.cache.has(file)) this.cache.set(file, this.loader.loadAsync(new URL(file, HERE).href));
    return this.cache.get(file);
  }

  // A fresh copy of the asset (skinned characters get their own skeleton). look: "toon" swaps every material for a
  // banded toon one in the same colour/texture; outline: hull thickness in metres (0 = none).
  async add(id, { look = "", outline = 0 } = {}) {
    const g = await this.gltf(id), root = cloneSkinned(g.scene);
    const meshes = [];
    root.traverse((o) => { if (o.isMesh) meshes.push(o); }); // first: the hulls added below are meshes too
    for (const o of meshes) {
      o.castShadow = o.receiveShadow = true;
      if (look === "toon") {
        const src = o.material;
        o.material = toon(src.color?.getHex?.() ?? 0xffffff, src.map ? { map: src.map } : {});
      }
      if (outline > 0) {
        const hull = o.isSkinnedMesh ? new THREE.SkinnedMesh(o.geometry, outlineMat(outline, 0x141210, true)) : new THREE.Mesh(o.geometry, outlineMat(outline));
        if (o.isSkinnedMesh) hull.bind(o.skeleton, o.bindMatrix);
        o.add(hull);
      }
    }
    // a rigged character's clips come from its rig file (shared by every character on that skeleton)
    const entry = this.catalog[id];
    const anims = entry.rigFile ? (await this.rig(entry.rigFile)).animations : g.animations;
    const mixer = anims.length ? new THREE.AnimationMixer(root) : null;
    const clips = Object.fromEntries(anims.map((c) => [c.name, c]));
    let current = null;
    root.userData.asset = id;
    root.userData.animations = Object.keys(clips);
    root.pose = (name, t, { loop = true } = {}) => { // deterministic: the pose is a function of (clip, t) only
      if (!mixer) return root;
      const clip = clips[name];
      if (!clip) throw new Error(`"${id}" has no animation "${name}" (has ${Object.keys(clips).join(", ")})`);
      if (current?.getClip() !== clip) { mixer.stopAllAction(); current = mixer.clipAction(clip); current.play(); }
      current.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); current.clampWhenFinished = !loop;
      mixer.setTime(loop ? t % clip.duration : Math.min(t, clip.duration - 1e-4));
      return root;
    };
    return root;
  }
}
