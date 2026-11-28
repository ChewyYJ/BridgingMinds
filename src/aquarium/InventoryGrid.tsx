import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  aquariumItem,
  type AquariumFish,
  type AquariumPlacement,
  type AquariumSummary,
} from "../../shared/aquarium.mjs";
import { Icon } from "../components/ui";
import { PixelArt } from "./PixelArt";
import { AquaButton } from "./Controls";
import { A, S } from "./styles";

/** Owned decorations are grouped; fish keep their individual names and identities. */
export function InventoryGrid({
  data,
  kind,
  placements,
  busy,
  onKind,
  onPlace,
  onFish,
  onShop,
}: {
  data: AquariumSummary;
  kind: "fish" | "decor";
  placements: AquariumPlacement[];
  busy: boolean;
  onKind: (kind: "fish" | "decor") => void;
  onPlace: (id: string) => void;
  onFish: (fish: AquariumFish) => void;
  onShop: () => void;
}) {
  const [selection, setSelection] = useState<string | null>(null);
  const [width, setWidth] = useState(300);
  const groups = new Map<string, string[]>();
  for (const d of data.decorations)
    groups.set(d.itemId, [...(groups.get(d.itemId) || []), d.id]);
  const entries =
    kind === "decor"
      ? [...groups].map(([itemId, ids]) => ({
          key: itemId,
          item: aquariumItem(itemId)!,
          title: aquariumItem(itemId)!.name,
          ids,
          fish: undefined as AquariumFish | undefined,
        }))
      : data.fish.map((fish) => ({
          key: fish.id,
          item: aquariumItem(fish.itemId)!,
          title: fish.name,
          ids: [fish.id],
          fish,
        }));
  const chosen = entries.find((e) => e.key === selection) || entries[0];
  const available = chosen?.ids.find(
    (id) => !placements.some((p) => p.id === id),
  );
  const cellWidth = Math.floor((width - 20) / 3);
  return (
    <View style={{ gap: 18 }} testID="aquarium-inventory">
      <View style={I.tabs}>
        {(["fish", "decor"] as const).map((k) => (
          <View key={k} style={{ flex: 1 }}>
            <AquaButton
              label={k === "fish" ? "Fish" : "Decor"}
              selected={kind === k}
              disabled={busy}
              onPress={() => {
                setSelection(null);
                onKind(k);
              }}
            />
          </View>
        ))}
      </View>
      <View
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={I.grid}
      >
        {entries.map((e) => {
          const selected = chosen?.key === e.key;
          return (
            <Pressable
              key={e.key}
              accessibilityRole="button"
              accessibilityLabel={`Select ${e.title}`}
              accessibilityState={{ selected, disabled: busy }}
              disabled={busy}
              onPress={() => setSelection(e.key)}
              style={({ pressed }) => [
                I.slot,
                {
                  width: cellWidth,
                  borderColor: selected ? A.accent : "#507893",
                  backgroundColor: selected ? "#123a48" : "#0b2135",
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <View style={I.top}>
                <View>
                  {selected && <Icon name="check" size={16} color={A.accent} />}
                </View>
                <Text style={I.count}>×{e.ids.length}</Text>
              </View>
              <PixelArt
                item={e.item}
                width={Math.max(44, cellWidth - 12)}
                height={82}
              />
              <Text numberOfLines={2} style={I.name}>
                {e.title}
              </Text>
              <View
                pointerEvents="none"
                style={[
                  I.corner,
                  { borderColor: selected ? A.accent : "#507893" },
                ]}
              />
            </Pressable>
          );
        })}
        {Array.from(
          {
            length: Math.max(
              0,
              Math.ceil(Math.max(9, entries.length) / 3) * 3 - entries.length,
            ),
          },
          (_, i) => (
            <View
              key={`empty-${i}`}
              style={[I.slot, I.empty, { width: cellWidth }]}
            />
          ),
        )}
      </View>
      {chosen ? (
        <View style={I.detail}>
          <View style={I.summary}>
            <PixelArt item={chosen.item} width={72} height={72} />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={S.h2}>{chosen.title}</Text>
              <Text style={S.small}>
                {kind === "decor"
                  ? `Owned · ${chosen.ids.length}`
                  : `Stage ${chosen.fish!.stage} · ${chosen.fish!.visible ? "In tank" : "In collection"}`}
              </Text>
            </View>
          </View>
          <AquaButton
            primary
            label={
              kind === "fish"
                ? "View fish"
                : available
                  ? "Place in tank"
                  : "Already in tank"
            }
            disabled={busy || (kind === "decor" && !available)}
            onPress={() => {
              if (chosen.fish) onFish(chosen.fish);
              else if (available) onPlace(available);
            }}
          />
        </View>
      ) : (
        <Text style={[S.text, { textAlign: "center" }]}>
          Your collection starts here.
        </Text>
      )}
      <AquaButton
        label="Shop"
        icon="shopping-bag"
        disabled={busy}
        onPress={onShop}
      />
    </View>
  );
}
const I = StyleSheet.create({
  tabs: { flexDirection: "row", gap: 10 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  slot: {
    minHeight: 145,
    borderWidth: 2,
    padding: 4,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  empty: {
    borderStyle: "dashed",
    borderColor: "#29495e",
    backgroundColor: "#091d30",
  },
  top: {
    flexDirection: "row",
    justifyContent: "space-between",
    width: "100%",
    alignItems: "center",
    minHeight: 20,
  },
  count: {
    color: "#fff0d6",
    fontFamily: "DMBold",
    fontSize: 12,
    borderWidth: 1,
    borderColor: "#507893",
    paddingHorizontal: 4,
  },
  name: {
    color: "#fff0d6",
    fontFamily: "DMMedium",
    fontSize: 12,
    lineHeight: 15,
    textAlign: "center",
    minHeight: 30,
  },
  corner: {
    position: "absolute",
    left: -2,
    bottom: -2,
    width: 7,
    height: 7,
    backgroundColor: A.water,
    borderTopWidth: 2,
    borderRightWidth: 2,
  },
  detail: {
    padding: 12,
    borderWidth: 2,
    borderColor: "#507893",
    gap: 12,
    backgroundColor: "#0b2135",
  },
  summary: { flexDirection: "row", alignItems: "center", gap: 12 },
});
