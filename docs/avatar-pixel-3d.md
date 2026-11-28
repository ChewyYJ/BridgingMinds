# Pixelated 3D avatars

The current app pack uses ImageGen-rendered 3D source parts with a deliberate pixel finish: a shared 2 px canvas grid for every adult layer and 3 px for every chibi layer. Browser rendering uses nearest-neighbour scaling. These are transparent raster sprites, not real-time 3D meshes.

Source sheets and exact built-in ImageGen prompts are in `assets/avatar/soft-3d-v1/source/`. The approved visual reference is `artifacts/avatar-concepts-2026-11-28/soft-3d.png`. The earlier illustrated source sheets remain available in `assets/avatar/illustrated-v2/source/`.

`node scripts/avatar/build-illustrated.mjs` deterministically compiles the new sources into the existing `assets/avatar/illustrated-v2/` output directory and updates `src/avatar/generated-pack.ts`. The stable output location preserves existing asset consumers. The manifest version is `bridgingminds-pixel-3d-v3`.

All 42 wearable IDs, palette choices and saved outfit data are retained. Adults retain idle/blink and walking; chibi busts retain idle/blink, greeting, speaking, celebration and all three meal actions. Hair, hats and glasses share the existing posed head registration. Trousers are separated along their painted leg gap to keep opposite-leg fragments out of walking frames.

The girl blazer keeps its original source's transparent central opening as a registration mask, so the generated back lining cannot cover the selected shirt. The boy glasses are fitted vertically before measuring their lens centres, keeping the thicker dimensional rims away from the cheeks.

The v2 fit revision uses `faces-v2.png`, generated with smaller, higher ears. Chibi heads extend upward while keeping the neck joint fixed. Ear anchors move with the painted ears, and only the rear mass of the girl's hair is placed behind the ear; the side lock stays in front to avoid exposing the entire ear beside the jaw. Adult shoulder and trouser targets are wider so the source garments are no longer compressed into a thin silhouette. A regression test compares the rendered shoulder targets with the actual source garment aspect ratios.

`node scripts/avatar/qa-fit.mjs` renders a focused six-pose contact sheet for each collection and representation, plus enlarged heads. Before/after figures and head close-ups for v2 are saved in `artifacts/avatar-fit-v2/`.

The v3 ear-fit correction removes the straight front/back hair split, which cut through the ear and left a pointed skin wedge. The existing face source is retained. The female head's side plane is fitted horizontally into the hair's ear opening: the ear translates intact toward the temple while the eyes and mouth stay fixed. Rear hair remains behind the head, and front hair uses a rounded ear opening. Headphones follow the fitted ear anchor. A pixel-based regression check verifies that hair does not obscure the painted inner ear in any supported pose or hairstyle. Enlarged open-eye and blink crops are in `artifacts/avatar-ear-v3/after/ear-closeups.png`.

Preview the generated pack in `artifacts/avatar-modular/index.html`; the build also produces character, wardrobe and motion contact sheets. Earlier audit approval records apply only to their recorded hashes and do not approve this new artwork.

Validation for this revision: lint, TypeScript and web export passed; all 27 avatar pack, attachment and food tests passed. The standalone browser preview reported no errors or overflow. Three app browser tests passed for normal-motion street walking, the 320 px Home companion card, and purchasing/equipping a wardrobe item. The mobile wardrobe screenshot and Home companion crop were visually reviewed. Native-device testing and exhaustive outfit-combination review were not performed.
