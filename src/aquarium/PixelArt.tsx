import React, { memo } from "react";
import { Image, Platform } from "react-native";
import { Asset } from "expo-asset";
import type { AquariumItem } from "../../shared/aquarium.mjs";

// Explicit imports keep every collectible available offline after bundling.
const sprites: Record<string, number> = {
  aurora: require("../../assets/aquarium/generated-v1/aurora.png"),
  cave: require("../../assets/aquarium/generated-v1/cave.png"),
  clownfish: require("../../assets/aquarium/generated-v1/clownfish.png"),
  coral: require("../../assets/aquarium/generated-v1/coral.png"),
  crystal: require("../../assets/aquarium/generated-v1/crystal.png"),
  driftwood: require("../../assets/aquarium/generated-v1/driftwood.png"),
  "moon-jelly": require("../../assets/aquarium/generated-v1/moon-jelly.png"),
  "neon-tetra": require("../../assets/aquarium/generated-v1/neon-tetra.png"),
  "pearl-angel": require("../../assets/aquarium/generated-v1/pearl-angel.png"),
  "pearl-shell": require("../../assets/aquarium/generated-v1/pearl-shell.png"),
  "pink-shell": require("../../assets/aquarium/generated-v1/pink-shell.png"),
  "river-stone": require("../../assets/aquarium/generated-v1/river-stone.png"),
  "rose-betta": require("../../assets/aquarium/generated-v1/rose-betta.png"),
  "sea-grass": require("../../assets/aquarium/generated-v1/sea-grass.png"),
  "spotted-danio": require("../../assets/aquarium/generated-v1/spotted-danio.png"),
  "star-puffer": require("../../assets/aquarium/generated-v1/star-puffer.png"),
  "sunrise-guppy": require("../../assets/aquarium/generated-v1/sunrise-guppy.png"),
};

export const PixelArt = memo(function PixelArt({
  item,
  width = 120,
  height = 80,
}: {
  item: AquariumItem;
  width?: number;
  height?: number;
}) {
  const source = sprites[item.id];
  if (!source) return null;
  if (Platform.OS === "web") {
    return React.createElement("img", {
      src: Asset.fromModule(source).uri,
      alt: "",
      draggable: false,
      style: {
        width,
        height,
        objectFit: "contain",
        imageRendering: "pixelated",
        pointerEvents: "none",
        userSelect: "none",
      },
    });
  }
  return (
    <Image
      source={source}
      resizeMode="contain"
      resizeMethod="resize"
      accessible={false}
      style={{ width, height }}
    />
  );
});
