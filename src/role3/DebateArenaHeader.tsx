import React from "react";
import Svg, { Rect, Path } from "react-native-svg";
import { Text, View, useWindowDimensions } from "react-native";
import type { DebateSession } from "../../shared/debate.mjs";
import type { AvatarSelection } from "../avatar/pack";
import { LayeredAvatar } from "../avatar/LayeredAvatar";
import { C, T } from "../components/ui";
import { opponentLook } from "./DebateStreet";

export function DebateArenaHeader({
  session,
  selection,
  revealed = true,
  speaking = false,
  conversation = false,
  opponentSpeaking = false,
}: {
  session: DebateSession;
  selection: AvatarSelection;
  revealed?: boolean;
  speaking?: boolean;
  conversation?: boolean;
  opponentSpeaking?: boolean;
}) {
  const { height } = useWindowDimensions();
  const portraitHeight = Math.min(620, Math.max(340, height * 0.62));
  const portraitScale = portraitHeight / 232;
  if (conversation)
    return (
      <View style={{ gap: 12 }} testID="debate-conversation-portrait">
        <Text
          accessibilityRole="header"
          style={[T.h3, { textAlign: "center" }]}
        >
          {session.topic.title}
        </Text>
        <View
          style={{
            height: portraitHeight,
            width: "100%",
            borderRadius: 22,
            overflow: "hidden",
            backgroundColor: "#E9E2D5",
            borderWidth: 1,
            borderColor: C.border,
          }}
          testID="debate-room-scene"
        >
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
            }}
            accessible={false}
          >
            <Svg
              width="100%"
              height="100%"
              viewBox="0 0 800 600"
              preserveAspectRatio="xMidYMid slice"
            >
              <Rect width={800} height={600} fill="#E9E2D5" />
              <Rect x={0} y={0} width={800} height={22} fill="#D4C9B8" />
              <Rect x={0} y={405} width={800} height={195} fill="#C6CDBD" />
              <Rect x={0} y={400} width={800} height={9} fill="#AFB8A4" />
              <Rect
                x={510}
                y={65}
                width={200}
                height={270}
                rx={8}
                fill="#B8A58B"
              />
              <Rect x={520} y={75} width={180} height={250} fill="#D6E6DE" />
              <Path
                d="M520 265L590 190L645 245L700 195V325H520Z"
                fill="#BBCDB2"
              />
              <Path
                d="M610 75V325M520 190H700"
                stroke="#F7F0E4"
                strokeWidth={10}
              />
              <Rect
                x={72}
                y={140}
                width={170}
                height={225}
                rx={4}
                fill="#B49B7E"
              />
              <Rect x={82} y={150} width={150} height={205} fill="#CBB99F" />
              <Path
                d="M82 215H232M82 285H232"
                stroke="#9A8268"
                strokeWidth={8}
              />
              <Path
                d="M98 160V208M116 170V208M139 158V208M160 177V208M188 162V208M211 169V208"
                stroke="#788975"
                strokeWidth={13}
              />
              <Rect
                x={105}
                y={242}
                width={90}
                height={32}
                rx={3}
                fill="#F4EBD9"
              />
              <Path
                d="M688 470V355M688 401Q631 385 643 354Q685 356 688 401M688 378Q737 359 731 333Q690 340 688 378"
                stroke="#6E8868"
                strokeWidth={8}
                fill="#91A384"
              />
              <Path d="M656 456H720L710 510H666Z" fill="#B98D72" />
            </Svg>
          </View>
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              alignItems: "center",
            }}
          >
            <LayeredAvatar
              selection={opponentLook(session.opponent)}
              variant="big"
              animation={opponentSpeaking ? "speak" : "idle"}
              scale={portraitScale}
              accessibilityLabel={`${session.opponent.name}, half-body portrait, ${opponentSpeaking ? "speaking" : "listening"}`}
            />
          </View>
          <View
            style={{
              position: "absolute",
              top: 14,
              left: 14,
              right: 14,
              flexDirection: "row",
              justifyContent: "space-between",
              gap: 10,
            }}
          >
            <View
              style={{
                backgroundColor: C.paper,
                borderRadius: 12,
                padding: 10,
                gap: 3,
                flexShrink: 1,
              }}
            >
              <Text style={T.h3}>{session.opponent.name}</Text>
              <Text style={T.small}>
                {opponentSpeaking ? "Speaking to you" : "Ready to listen"} ·{" "}
                {session.position === "for" ? "Against" : "For"}
              </Text>
            </View>
          </View>
          <View
            style={{
              position: "absolute",
              right: 12,
              bottom: 12,
              backgroundColor: C.paper,
              borderRadius: 14,
              padding: 8,
              alignItems: "center",
            }}
          >
            <LayeredAvatar
              selection={selection}
              variant="chibi"
              animation={speaking ? "speak" : "idle"}
              scale={0.18}
            />
            <Text style={[T.small, { fontSize: 11 }]}>
              You · {session.position === "for" ? "For" : "Against"}
            </Text>
          </View>
        </View>
      </View>
    );
  return (
    <View
      style={{
        backgroundColor: C.paper,
        borderWidth: 1,
        borderColor: C.border,
        borderRadius: 14,
        padding: 16,
        gap: 12,
      }}
    >
      <Text
        accessibilityRole="header"
        style={[T.h3, { textAlign: "center", lineHeight: 25 }]}
      >
        {session.topic.title}
      </Text>
      <View
        style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
        testID="debate-arena"
      >
        <View style={{ flex: 1, alignItems: "center", gap: 3 }}>
          <LayeredAvatar
            selection={selection}
            variant="chibi"
            animation={speaking ? "speak" : "idle"}
            scale={0.27}
          />
          <Text style={[T.h3, { fontSize: 15 }]}>You</Text>
          <Text style={T.small}>
            {revealed
              ? session.position === "for"
                ? "For"
                : "Against"
              : "Side to be drawn"}
          </Text>
        </View>
        <Text style={[T.small, { fontFamily: "DMBold" }]}>VS</Text>
        <View style={{ flex: 1, alignItems: "center", gap: 3 }}>
          <LayeredAvatar
            selection={opponentLook(session.opponent)}
            variant="chibi"
            facing="left"
            scale={0.27}
          />
          <Text style={[T.h3, { fontSize: 15, textAlign: "center" }]}>
            {session.opponent.name}
          </Text>
          <Text style={T.small}>
            {revealed
              ? session.position === "for"
                ? "Against"
                : "For"
              : "AI opponent"}
          </Text>
        </View>
      </View>
    </View>
  );
}
