import {
  AQUARIUM_CATALOG,
  type AquariumSummary,
} from "../../shared/aquarium.mjs";

/** Visual demo only: never sent to the inventory, layout or economy APIs. */
export function aquariumPreview(data: AquariumSummary): AquariumSummary {
  const fish = [...data.fish];
  for (const item of AQUARIUM_CATALOG.filter((item) => item.kind === "fish")) {
    if (fish.filter((f) => f.visible).length >= data.fishLimit) break;
    if (fish.some((f) => f.visible && f.itemId === item.id)) continue;
    fish.push({
      id: `preview:${item.id}`,
      itemId: item.id,
      name: item.name,
      visible: true,
      acquiredAt: "",
      baseline: 0,
      completions: 0,
      stage: 1,
    });
  }
  const decorations = [...data.decorations];
  const placements = [...data.placements];
  const scenery = [
    { itemId: "cave", x: 0.02, y: 0.98 },
    { itemId: "river-stone", x: 0.25, y: 1 },
    { itemId: "sea-grass", x: 0.5, y: 0.98 },
    { itemId: "coral", x: 0.75, y: 1 },
    { itemId: "pink-shell", x: 0.95, y: 1 },
  ];
  for (const [index, item] of scenery.entries()) {
    if (
      placements.some(
        (p) => decorations.find((d) => d.id === p.id)?.itemId === item.itemId,
      )
    )
      continue;
    const id = `preview:${item.itemId}`;
    decorations.push({ id, itemId: item.itemId });
    placements.push({ id, x: item.x, y: item.y, flipped: false, layer: index });
  }
  return { ...data, fish, decorations, placements };
}
