// Shared post for the reel styles, on pmndrs/postprocessing: one scene render into a half-float target, then ONE
// EffectPass that does bloom (mip-map blur), optional depth of field, grading, vignette and ACES tone mapping in a
// single full-screen shader (three's EffectComposer ran a separate full-size pass for each).
// DOF is off unless a shot asks (setDof): its pass is a second EffectPass built once, swapped in per frame.
import * as THREE from "three";
import {
  EffectComposer, RenderPass, EffectPass, BloomEffect, DepthOfFieldEffect, VignetteEffect, ToneMappingEffect,
  ToneMappingMode, BrightnessContrastEffect, HueSaturationEffect,
} from "postprocessing";
import { OutlineEffect } from "three/addons/effects/OutlineEffect.js";
import { OUTLINE_MODE } from "./toon.js";

export function makePost(renderer, scene, camera, o = {}) {
  const over = (typeof window !== "undefined" && window.__POST) || {}; // tuning from outside (bench --init)
  o = { ...o, ...over, bloom: { ...o.bloom, ...over.bloom }, dof: { ...o.dof, ...over.dof } };
  renderer.toneMapping = THREE.NoToneMapping; // tone mapping happens in the EffectPass
  const composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: o.msaa ?? 0 });
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);
  if (OUTLINE_MODE === "effect") { // OutlineEffect draws the scene, then every toon mesh again as an outline
    const outline = new OutlineEffect(renderer, { defaultThickness: 0.004 });
    const plainRender = renderer.render; // WebGLRenderer sets render() on the instance
    const inner = renderPass.render.bind(renderPass);
    let hidden = false;
    renderPass.render = (r, input, output, dt, mask) => {
      if (!hidden) { // only toon materials carry outlineParameters (toon.js); the rest stay un-outlined
        scene.traverse((o) => { for (const m of [o.material].flat()) if (m && !m.userData.outlineParameters) m.userData.outlineParameters = { visible: false }; });
        hidden = true;
      }
      r.render = function (s, c) { r.render = plainRender; try { outline.render(s, c); } finally { r.render = plainRender; } };
      try { inner(r, input, output, dt, mask); } finally { r.render = plainRender; }
    };
  }

  const b = o.bloom || {};
  const bloom = new BloomEffect({ mipmapBlur: true, intensity: b.intensity ?? 0.5, radius: b.radius ?? 0.6,
    luminanceThreshold: b.threshold ?? 1.0, luminanceSmoothing: b.smoothing ?? 0.1, levels: b.levels ?? 6,
    resolutionScale: b.resolution ?? 0.5 });
  const g = o.grade || {};
  const grade = [new BrightnessContrastEffect({ brightness: g.brightness ?? 0, contrast: g.contrast ?? 0 }),
    new HueSaturationEffect({ saturation: g.saturation ?? 0, hue: g.hue ?? 0 })];
  const v = o.vignette;
  const vignette = v ? [new VignetteEffect({ offset: v.offset ?? 0.35, darkness: v.darkness ?? 0.4 })] : [];
  // exposure × then ACES, like renderer.toneMappingExposure did
  const tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
  const exposure = o.exposure ?? 1;
  const d = o.dof || {};
  const dof = new DepthOfFieldEffect(camera, { focusDistance: d.focus ?? 2, focusRange: d.range ?? 1.5,
    bokehScale: d.bokeh ?? 2, resolutionScale: d.resolution ?? 0.25 }); // 0.25: 782 → 684 ms/frame at 1080×1920 (bench)
  // window.__POST_OFF (stills --post off, review stills): grade, vignette and tone only; no bloom, no DOF
  const OFF = typeof window !== "undefined" && !!window.__POST_OFF;
  const chain = (withDof) => new EffectPass(camera, ...(withDof ? [dof] : []), ...(OFF ? [] : [bloom]), ...grade, ...vignette, tone);
  const plain = chain(false), deep = chain(true);
  deep.enabled = false;
  composer.addPass(plain);
  composer.addPass(deep);
  plain.renderToScreen = deep.renderToScreen = true; // only one is enabled at a time; the composer marks only the last
  const prev = renderer.toneMappingExposure;
  return {
    composer, bloom, dof, grade, vignette: vignette[0], tone,
    setDof(on, { focus, range, bokeh } = {}) {
      on = on && !OFF;
      deep.enabled = !!on; plain.enabled = !on;
      if (on) {
        if (focus != null) dof.cocMaterial.focusDistance = focus;
        if (range != null) dof.cocMaterial.focusRange = range;
        if (bokeh != null) dof.bokehScale = bokeh;
      }
    },
    render() { renderer.toneMappingExposure = exposure; composer.render(0); renderer.toneMappingExposure = prev; },
  };
}
