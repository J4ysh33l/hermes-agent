// Act grades: sky, sun, fill, haze, cloud tint, lit windows, and the final-pass colour grade.
// A shot picks one by name ("grade": "sunset"); "gradeOverride" can tweak any field for one shot.
// Optional per grade: bloom [strength, threshold] (default 0.32, 0.92), fogRange [near, far] (linear haze, far away
// only, instead of the world's exponential haze), painted (0..1, default 1: the painted cumulus layer in the sky dome).
// "day" carries the style kit's values (roblox-style-demo demo/scene.js): bright midday sun, saturated colour from
// the sun and sky (not from exposure), light far haze, light bloom.
export const GRADES = {
  day: {
    sky: [0x1a64d0, 0x3f97f0, 0xd2ecff], sun: 0xfff1d6, sunI: 2.7, sunDir: [-0.42, 0.78, 0.46], hemi: [0xcfe8ff, 0x4f9f45, 0.85],
    fog: 0xcde8ff, haze: 1, fogRange: [700, 2600], exp: 1.0, bloom: [0.18, 1.6], painted: 1, cloud: 0xffffff, cloudGlow: 0xd8e6ff, cloudGlowI: 0.32,
    sunDisc: 1, stars: 0, cirrus: 0.35, cloudShadow: 0.38, windows: 0.15,
    post: { saturation: 1.1, contrast: 1.04, vignette: 0.08, sepia: 0, grain: 0, tint: [1, 1, 1], lift: [0, 0, 0] },
  },
  morning: { // pink-lilac resolution morning
    sky: [0x7d86de, 0xd5b0e6, 0xffd9d6], sun: 0xffd6c8, sunI: 2.4, sunDir: [0.6, 0.35, -0.45], hemi: [0xd8c4ff, 0x9a8aa8, 1.15],
    fog: 0xf0cfe0, haze: 1.2, exp: 1.05, cloud: 0xfff0f6, cloudGlow: 0xffd0e0, cloudGlowI: 0.35, sunDisc: 0.8, stars: 0, cirrus: 0.8,
    cloudShadow: 0.25, windows: 0.4, post: { saturation: 1.1, contrast: 1.04, vignette: 0.1, sepia: 0, grain: 0, tint: [1.02, 0.99, 1.02], lift: [0.01, 0, 0.015] },
  },
  dusk: {
    sky: [0x5a56b8, 0xa985d4, 0xf4a8b6], sun: 0xffc0b0, sunI: 1.7, sunDir: [-0.55, 0.3, -0.6], hemi: [0xb8a8ff, 0x6a5a80, 1.0],
    fog: 0xd8a8c4, haze: 1.3, exp: 1.02, cloud: 0xe8d0f0, cloudGlow: 0xff9ab8, cloudGlowI: 0.3, sunDisc: 0.7, stars: 0.15, cirrus: 0.9,
    cloudShadow: 0.15, windows: 1.4, post: { saturation: 1.08, contrast: 1.06, vignette: 0.18, sepia: 0, grain: 0, tint: [1, 0.98, 1.03], lift: [0.01, 0, 0.02] },
  },
  sunset: {
    sky: [0x3a2a6e, 0xe0583e, 0xf7a64a], sun: 0xff9a4d, sunI: 3.0, sunDir: [-0.55, 0.2, -0.8], hemi: [0x9a7ad8, 0x7a4a3a, 0.85],
    fog: 0xe98a5a, haze: 1.2, exp: 1.05, cloud: 0xffd2b0, cloudGlow: 0xff6a3a, cloudGlowI: 0.38, sunDisc: 1.2, stars: 0, cirrus: 1,
    cloudShadow: 0.2, windows: 1.0, post: { saturation: 1.12, contrast: 1.08, vignette: 0.16, sepia: 0, grain: 0, tint: [1.03, 0.98, 0.96], lift: [0.015, 0, 0.01] },
  },
  night: {
    sky: [0x040b24, 0x0b1b4a, 0x23386e], sun: 0x9ab4ff, sunI: 0.9, sunDir: [0.4, 0.55, -0.6], hemi: [0x31447a, 0x141c30, 0.6],
    fog: 0x1a2648, haze: 1.1, exp: 1.15, cloud: 0x48587e, cloudGlow: 0x223060, cloudGlowI: 0.3, sunDisc: 0, stars: 1, cirrus: 0.3, moon: true,
    cloudShadow: 0, windows: 2.6, post: { saturation: 1.05, contrast: 1.1, vignette: 0.3, sepia: 0, grain: 0.015, tint: [0.95, 0.98, 1.08], lift: [0, 0.005, 0.02] },
  },
  storm: {
    sky: [0x2a3048, 0x4a5270, 0x8a90a8], sun: 0xd8dcff, sunI: 1.4, sunDir: [-0.3, 0.7, 0.4], hemi: [0x8a94b8, 0x4a5a48, 1.0],
    fog: 0x7a8298, haze: 1.6, exp: 1.0, cloud: 0x8088a0, cloudGlow: 0x30364a, cloudGlowI: 0.25, sunDisc: 0, stars: 0, cirrus: 0.2,
    cloudShadow: 0, windows: 1.2, post: { saturation: 0.9, contrast: 1.1, vignette: 0.3, sepia: 0, grain: 0.01, tint: [0.97, 0.99, 1.04], lift: [0, 0, 0.01] },
  },
  snow: {
    sky: [0x6a9ad8, 0xb8d4f0, 0xeef6ff], sun: 0xfff6ee, sunI: 2.4, sunDir: [-0.4, 0.6, 0.5], hemi: [0xe0f0ff, 0xc8d8e8, 1.3],
    fog: 0xe8f2ff, haze: 1.3, exp: 1.0, cloud: 0xffffff, cloudGlow: 0xe8f0ff, cloudGlowI: 0.35, sunDisc: 0.5, stars: 0, cirrus: 0.5,
    cloudShadow: 0.1, windows: 0.5, post: { saturation: 1.02, contrast: 1.04, vignette: 0.12, sepia: 0, grain: 0, tint: [0.98, 1, 1.03], lift: [0.01, 0.01, 0.02] },
  },
  interior: {
    sky: [0x2e86f0, 0x86c0f4, 0xd4f0ff], sun: 0xffe2b8, sunI: 0.8, sunDir: [-0.3, 0.8, 0.5], hemi: [0xfff0d8, 0x6a4a3a, 0.7],
    fog: 0x3a2a20, haze: 0, exp: 0.9, cloud: 0xffffff, cloudGlow: 0xd8e6ff, cloudGlowI: 0.3, sunDisc: 1, stars: 0, cirrus: 0.5,
    cloudShadow: 0, windows: 1, post: { saturation: 1.1, contrast: 1.08, vignette: 0.32, sepia: 0, grain: 0.008, tint: [1.03, 1, 0.96], lift: [0.01, 0.005, 0] },
  },
};
// sepia flashback: any lighting, then desaturate → tint #C9B48A, grain, soft vignette (see STYLE_PROMPT 3.4)
GRADES.sepia = { ...GRADES.day, haze: 1.6, post: { saturation: 0.55, contrast: 0.94, vignette: 0.55, sepia: 0.92, grain: 0.06, tint: [1.02, 1, 0.96], lift: [0.04, 0.035, 0.02] } };
GRADES.sepia_interior = { ...GRADES.interior, post: { ...GRADES.sepia.post } };

export function gradeOf(name, override) {
  const g = GRADES[name] || GRADES.day;
  return override ? { ...g, ...override, post: { ...g.post, ...(override.post || {}) } } : g;
}
