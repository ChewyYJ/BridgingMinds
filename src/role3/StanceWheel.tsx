import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, Platform, Text, View } from "react-native";
import { useStanceSound } from "./useStanceSound";
import Svg, { Circle, Path, Text as SvgText } from "react-native-svg";
import { C, T } from "../components/ui";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { Action } from "./common";

export function StanceWheel({
  position,
  busy,
  onReveal,
}: {
  position: "for" | "against";
  busy: boolean;
  onReveal: () => void;
}) {
  const [spinning, setSpinning] = useState(false);
  const [finished, setFinished] = useState(false);
  const [rotation] = useState(() => new Animated.Value(0));
  const reduced = useReducedMotion();
  const { play: playSpinSound, stop: stopSpinSound } = useStanceSound();
  const reveal = useRef(onReveal);
  useEffect(() => {
    reveal.current = onReveal;
  }, [onReveal]);
  useEffect(() => {
    if (!spinning) return;
    const complete = () => {
      stopSpinSound();
      setSpinning(false);
      setFinished(true);
      reveal.current();
    };
    if (reduced) {
      complete();
      return;
    }
    const animation = Animated.timing(rotation, {
      toValue: 1,
      duration: 1900,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
    });
    animation.start(({ finished }) => {
      if (finished) complete();
    });
    return () => {
      animation.stop();
      stopSpinSound();
    };
  }, [spinning, reduced, rotation, stopSpinSound]);
  return (
    <View
      style={{ alignItems: "center", gap: 16 }}
      testID="debate-position-roll"
    >
      <Text style={[T.small, { textAlign: "center" }]}>
        One spin. Two sides. Make your case.
      </Text>
      <View style={{ width: 220, height: 230, alignItems: "center" }}>
        <View
          style={{
            zIndex: 1,
            width: 0,
            height: 0,
            borderLeftWidth: 9,
            borderRightWidth: 9,
            borderTopWidth: 15,
            borderLeftColor: "transparent",
            borderRightColor: "transparent",
            borderTopColor: C.ink,
            marginBottom: -5,
          }}
        />
        <Animated.View
          style={{
            transform: [
              {
                rotate: rotation.interpolate({
                  inputRange: [0, 1],
                  outputRange: [
                    "0deg",
                    `${1440 + (position === "for" ? 270 : 90)}deg`,
                  ],
                }),
              },
            ],
          }}
        >
          <Svg width={220} height={220} viewBox="0 0 220 220" aria-hidden>
            <Circle
              cx={110}
              cy={110}
              r={108}
              fill={C.cream}
              stroke={C.border}
              strokeWidth={3}
            />
            <Path d="M110 2 A108 108 0 0 1 110 218 L110 110Z" fill={C.sage} />
            <SvgText
              x={165}
              y={115}
              textAnchor="middle"
              fontSize={16}
              fontWeight="bold"
              fill={C.ink}
            >
              FOR
            </SvgText>
            <SvgText
              x={55}
              y={115}
              textAnchor="middle"
              fontSize={14}
              fontWeight="bold"
              fill={C.ink}
            >
              AGAINST
            </SvgText>
            <Circle
              cx={110}
              cy={110}
              r={12}
              fill={C.paper}
              stroke={C.border}
              strokeWidth={2}
            />
          </Svg>
        </Animated.View>
      </View>
      <Action
        label={finished ? "Continue to preparation" : "Spin for my side"}
        primary
        busy={busy || spinning}
        onPress={() => {
          if (finished) return onReveal();
          if (busy || spinning) return;
          if (!reduced) {
            playSpinSound();
          }
          setSpinning(true);
        }}
        testID="spin-debate-side"
      />
    </View>
  );
}
