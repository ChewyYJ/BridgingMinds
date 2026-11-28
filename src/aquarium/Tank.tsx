import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  View,
  StyleSheet,
  PanResponder,
} from "react-native";
import Svg, {
  Defs,
  LinearGradient,
  Stop,
  Rect,
  Path,
  Circle,
} from "react-native-svg";
import {
  aquariumItem,
  type AquariumFish,
  type AquariumSummary,
  type AquariumPlacement,
} from "../../shared/aquarium.mjs";
import { PixelArt } from "./PixelArt";

function SwimmingFish({
  fish,
  index,
  width,
  height,
  active,
  feeding,
  onPress,
}: {
  fish: AquariumFish;
  index: number;
  width: number;
  height: number;
  active: boolean;
  feeding: boolean;
  onPress: () => void;
}) {
  const seed = [...fish.id].reduce((n, c) => n + c.charCodeAt(0), 0);
  const [position] = useState(
    () =>
      new Animated.ValueXY({
        x: 0.04 + (index % 3) * 0.44,
        y: 0.1 + Math.floor(index / 3) * 0.17,
      }),
  );
  const [facing, setFacing] = useState(1);
  const [flutter] = useState(() => new Animated.Value(0));
  const last = useRef({
    x: 0.04 + (index % 3) * 0.44,
    y: 0.1 + Math.floor(index / 3) * 0.17,
  });
  const item = aquariumItem(fish.itemId)!;
  const size = (item.art === "tetra" ? 76 : 108) * (0.85 + fish.stage * 0.07);
  useEffect(() => {
    let alive = true,
      timer: ReturnType<typeof setTimeout> | undefined;
    const move = () => {
      if (!alive || !active) return;
      const next = feeding
        ? { x: 0.35 + (index % 4) * 0.055, y: 0.13 + (index % 3) * 0.07 }
        : { x: 0.04 + Math.random() * 0.86, y: 0.12 + Math.random() * 0.61 };
      setFacing(next.x >= last.current.x ? 1 : -1);
      const distance = Math.hypot(
        next.x - last.current.x,
        next.y - last.current.y,
      );
      last.current = next;
      Animated.timing(position, {
        toValue: next,
        duration: feeding ? 1800 : 2500 + distance * 9500 + (seed % 1200),
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
        isInteraction: false,
      }).start(({ finished }) => {
        if (alive && finished)
          timer = setTimeout(move, feeding ? 450 : 600 + (seed % 900));
      });
    };
    if (active) move();
    return () => {
      alive = false;
      clearTimeout(timer);
      position.stopAnimation();
    };
  }, [active, feeding, index, position, seed]);
  useEffect(() => {
    if (!active) {
      flutter.setValue(0);
      return;
    }
    const a = Animated.loop(
      Animated.sequence([
        Animated.timing(flutter, {
          toValue: 1,
          duration: 460 + (seed % 200),
          useNativeDriver: true,
          isInteraction: false,
        }),
        Animated.timing(flutter, {
          toValue: 0,
          duration: 460 + (seed % 200),
          useNativeDriver: true,
          isInteraction: false,
        }),
      ]),
    );
    a.start();
    return () => a.stop();
  }, [active, flutter, seed]);
  return (
    <Animated.View
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width: size,
        height:
          size * (["angel", "jelly", "puffer"].includes(item.art) ? 1 : 0.67),
        transform: [
          {
            translateX: Animated.multiply(
              position.x,
              Math.max(0, width - size),
            ),
          },
          {
            translateY: Animated.multiply(
              position.y,
              Math.max(0, height - size),
            ),
          },
        ],
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Meet ${fish.name}`}
        testID={`fish-${fish.id}`}
        onPress={onPress}
        style={{
          width: "100%",
          height: "100%",
          minHeight: 44,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {item.rarity === "Rare" && (
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              width: size * 0.7,
              height: size * 0.5,
              borderRadius: 100,
              backgroundColor:
                item.art === "puffer"
                  ? "#ffcc66"
                  : item.art === "jelly"
                    ? "#7fefff"
                    : "#a577ee",
              opacity: 0.16,
            }}
          />
        )}
        <Animated.View
          pointerEvents="none"
          style={{
            transform: [
              { scaleX: facing },
              {
                scaleY: flutter.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.97, 1.035],
                }),
              },
            ],
          }}
        >
          <PixelArt
            item={item}
            width={size}
            height={
              size *
              (["angel", "jelly", "puffer"].includes(item.art) ? 1 : 0.67)
            }
          />
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}
function Decoration({
  placement,
  itemId,
  width,
  height,
  editing,
  selected,
  onSelect,
  onChange,
}: {
  placement: AquariumPlacement;
  itemId: string;
  width: number;
  height: number;
  editing: boolean;
  selected: boolean;
  onSelect: () => void;
  onChange: (p: AquariumPlacement) => void;
}) {
  const latest = useRef({
    placement,
    onSelect,
    onChange,
    editing,
    width,
    height,
  });
  useEffect(() => {
    latest.current = { placement, onSelect, onChange, editing, width, height };
  });
  const start = useRef(placement);
  // PanResponder stores callbacks; refs are read only when a gesture occurs.
  // eslint-disable-next-line react-hooks/refs
  const [responder] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => latest.current.editing,
      onMoveShouldSetPanResponder: () => latest.current.editing,
      onPanResponderGrant: () => {
        start.current = latest.current.placement;
        latest.current.onSelect();
      },
      onPanResponderMove: (_, g) => {
        const l = latest.current;
        l.onChange({
          ...start.current,
          x: Math.max(
            0,
            Math.min(1, start.current.x + g.dx / Math.max(1, l.width - 100)),
          ),
          y: Math.max(
            0,
            Math.min(1, start.current.y + g.dy / Math.max(1, l.height - 100)),
          ),
        });
      },
      onPanResponderTerminationRequest: () => false,
    }),
  );
  const item = aquariumItem(itemId)!;
  return (
    <View
      {...(editing ? responder.panHandlers : {})}
      style={[
        {
          position: "absolute",
          width: 100,
          height: 100,
          left: placement.x * Math.max(0, width - 100),
          top: placement.y * Math.max(0, height - 100),
          zIndex: placement.layer,
          borderWidth: selected ? 1 : 0,
          borderColor: "#79e3d0",
          borderRadius: 8,
          backgroundColor: selected ? "#70ddcf16" : "transparent",
          alignItems: "center",
          justifyContent: "center",
        },
        Platform.OS === "web" && editing
          ? ({ touchAction: "none" } as never)
          : null,
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Select ${item.name}`}
        disabled={!editing}
        onPress={onSelect}
        style={{
          width: 100,
          height: 100,
          alignItems: "center",
          justifyContent: "center",
          transform: [{ scaleX: placement.flipped ? -1 : 1 }],
        }}
      >
        <PixelArt item={item} width={100} height={100} />
      </Pressable>
    </View>
  );
}
export function Tank({
  data,
  placements,
  active,
  feeding,
  editing,
  selected,
  onFish,
  onSelect,
  onPlacement,
}: {
  data: AquariumSummary;
  placements: AquariumPlacement[];
  active: boolean;
  feeding: boolean;
  editing: boolean;
  selected: string | null;
  onFish: (f: AquariumFish) => void;
  onSelect: (id: string) => void;
  onPlacement: (p: AquariumPlacement) => void;
}) {
  const [size, setSize] = useState({ width: 350, height: 470 });
  const [bubbles] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!active) return;
    const a = Animated.loop(
      Animated.timing(bubbles, {
        toValue: 1,
        duration: 14000,
        easing: Easing.linear,
        useNativeDriver: true,
        isInteraction: false,
      }),
    );
    a.start();
    return () => {
      a.stop();
      bubbles.setValue(0);
    };
  }, [active, bubbles]);
  return (
    <View
      testID="aquarium-tank"
      onLayout={(e) => setSize(e.nativeEvent.layout)}
      style={s.tank}
    >
      <Svg
        style={StyleSheet.absoluteFill}
        width="100%"
        height="100%"
        preserveAspectRatio="none"
        viewBox="0 0 400 600"
        aria-hidden
        pointerEvents="none"
      >
        <Defs>
          <LinearGradient id="water" x1="0" y1="1" x2="1" y2="0">
            <Stop offset="0" stopColor="#071020" />
            <Stop offset=".55" stopColor="#0a2338" />
            <Stop offset="1" stopColor="#124859" />
          </LinearGradient>
          <LinearGradient id="light" x1="1" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#80dfd9" stopOpacity=".055" />
            <Stop offset="1" stopColor="#80dfd9" stopOpacity="0" />
          </LinearGradient>
        </Defs>
        <Rect width="400" height="600" fill="url(#water)" />
        <Path
          d="M300 0H330L170 550H20Z M345 0H360L270 600H205Z M378 0H390L370 530H313Z"
          fill="url(#light)"
        />
        <Path
          d="M0 580h35v-3h27v5h42v-6h37v4h35v-5h41v5h44v-3h39v5h39v-7h32v5h29v20H0Z"
          fill="#6e7a7a"
        />
        {Array.from({ length: 55 }, (_, i) => (
          <Rect
            key={i}
            x={(i * 37) % 400}
            y={584 + ((i * 13) % 15)}
            width={2 + (i % 4)}
            height={2}
            fill={i % 2 ? "#b4b39b" : "#324756"}
          />
        ))}
        {feeding &&
          Array.from({ length: 12 }, (_, i) => (
            <Circle
              key={i}
              cx={170 + ((i * 19) % 55)}
              cy={65 + ((i * 23) % 80)}
              r="2"
              fill="#e7bc78"
            />
          ))}
      </Svg>
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            transform: [
              {
                translateY: bubbles.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, -80],
                }),
              },
            ],
            opacity: 0.35,
          },
        ]}
      >
        {Array.from({ length: 9 }, (_, i) => (
          <View
            key={i}
            style={{
              position: "absolute",
              left: `${(i * 29 + 8) % 100}%`,
              top: `${(i * 17 + 20) % 90}%`,
              width: 3 + (i % 3),
              height: 3 + (i % 3),
              borderWidth: 1,
              borderColor: "#a9dcdf",
              borderRadius: 10,
            }}
          />
        ))}
      </Animated.View>
      {placements
        .slice()
        .sort((a, b) => a.layer - b.layer)
        .map((p) => {
          const d = data.decorations.find((d) => d.id === p.id);
          return d ? (
            <Decoration
              key={p.id}
              placement={p}
              itemId={d.itemId}
              width={size.width}
              height={size.height}
              editing={editing}
              selected={selected === p.id}
              onSelect={() => onSelect(p.id)}
              onChange={onPlacement}
            />
          ) : null;
        })}
      <View
        pointerEvents={editing ? "none" : "box-none"}
        style={[StyleSheet.absoluteFill, { zIndex: 21 }]}
      >
        {data.fish
          .filter((f) => f.visible)
          .map((f, i) => (
            <SwimmingFish
              key={f.id}
              fish={f}
              index={i}
              width={size.width}
              height={size.height}
              active={active && !editing}
              feeding={feeding}
              onPress={() => onFish(f)}
            />
          ))}
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  tank: {
    flex: 1,
    minHeight: 180,
    overflow: "hidden",
    backgroundColor: "#081c2e",
  },
});
