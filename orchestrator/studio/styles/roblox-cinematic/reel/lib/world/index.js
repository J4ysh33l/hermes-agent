// World registry: shots.json names a world by type ("world": "stiltTown" or {"type": "highway", ...options}).
import { stiltTown } from "./stiltTown.js";
import { highway } from "./highway.js";
import { skyTowers } from "./skyTowers.js";
import { interior } from "./interiors.js";
import { plaza } from "./plaza.js";
import { NEWS } from "./news.js";
export const WORLDS = { stiltTown, highway, skyTowers, interior, plaza, ...NEWS };
