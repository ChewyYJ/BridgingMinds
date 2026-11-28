import { EXAMPLE_MATCH_ID } from "./debate-example";
import React from "react";
import { Pressable, Text, View } from "react-native";
import Svg, { Line, Polyline, Circle } from "react-native-svg";
import type { DebateSession } from "../../shared/debate.mjs";
import {
  debateScore,
  type DebatePerformance as Performance,
} from "../../shared/debate-performance.mjs";
import { C, T, Icon } from "../components/ui";
import { Action, R } from "./common";

export function PerformanceOverview({ data }: { data: Performance }) {
  const points = data.trend.map((p, i) => ({
    x: data.trend.length === 1 ? 150 : 8 + (i * 284) / (data.trend.length - 1),
    y: 72 - p.score * 0.64,
  }));
  return (
    <View style={[R.smallCard, { gap: 14 }]} testID="performance-overview">
      <Text style={T.h3}>Performance Overview</Text>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {[
          [data.total, "Total debates"],
          [data.winRate === null ? "—" : `${data.winRate}%`, "Win rate"],
          [
            data.average === null ? "—" : `${data.average}/100`,
            "Average score",
          ],
        ].map(([value, label]) => (
          <View key={label} style={{ flex: 1, gap: 4 }}>
            <Text style={[T.h2, { fontSize: 22 }]}>{value}</Text>
            <Text style={[T.small, { fontSize: 12 }]}>{label}</Text>
          </View>
        ))}
      </View>
      {points.length ? (
        <View
          accessibilityRole="image"
          accessibilityLabel={`Recent scores out of 100, oldest to newest: ${data.trend.map((p) => p.score).join(", ")}`}
        >
          <Svg width="100%" height={80} viewBox="0 0 300 80" aria-hidden>
            <Line x1={8} x2={292} y1={72} y2={72} stroke={C.border} />
            {points.length > 1 && (
              <Polyline
                points={points.map((p) => `${p.x},${p.y}`).join(" ")}
                fill="none"
                stroke={C.forest}
                strokeWidth={2}
              />
            )}
            {points.map((p, i) => (
              <Circle
                key={data.trend[i].id}
                cx={p.x}
                cy={p.y}
                r={3}
                fill={C.forest}
              />
            ))}
          </Svg>
          <Text style={[T.small, { fontSize: 11 }]}>
            Last {points.length} scored{" "}
            {points.length === 1 ? "debate" : "debates"} · oldest to newest
          </Text>
        </View>
      ) : (
        <Text style={T.small}>Complete a scored debate to see your trend.</Text>
      )}
      <Text style={[T.small, { fontSize: 11 }]}>
        Win rate and average exclude unscored or uncertain results.
      </Text>
    </View>
  );
}
export function matchStatus(s: DebateSession) {
  if (s.status !== "completed") return "In progress";
  if (!s.evaluation || s.evaluation.provider === "local") return "Unscored";
  if (s.evaluation.uncertain) return "Uncertain";
  return { win: "Win", loss: "Loss", draw: "Draw" }[s.evaluation.outcome];
}
export function MatchList({
  sessions,
  busy,
  onOpen,
  onAll,
  onDelete,
}: {
  sessions: DebateSession[];
  busy: boolean;
  onOpen: (id: string) => void;
  onAll?: () => void;
  onDelete?: (session: DebateSession) => void;
}) {
  return (
    <View style={{ gap: 4 }} testID="compact-match-history">
      <View style={[R.row, { justifyContent: "space-between" }]}>
        <Text style={T.h3}>Match History</Text>
        {onAll && <Action label="View All" onPress={onAll} />}
      </View>
      {!sessions.length && (
        <Text style={[T.small, { paddingVertical: 16 }]}>
          No matches yet. Start a debate to build your record.
        </Text>
      )}
      {sessions.map((s) => {
        const score = debateScore(s);
        return (
          <View
            key={s.id}
            style={{
              borderBottomWidth: 1,
              borderBottomColor: C.border,
              flexDirection: "row",
              alignItems: "center",
            }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${s.status === "completed" ? "View report" : "Resume match"}: ${s.id === EXAMPLE_MATCH_ID ? "Example · " : ""}${s.topic.title}`}
              disabled={busy}
              onPress={() => onOpen(s.id)}
              style={({ pressed }) => ({
                flex: 1,
                minHeight: 76,
                paddingVertical: 13,
                gap: 6,
                opacity: pressed || busy ? 0.6 : 1,
              })}
              testID="match-history-row"
            >
              <Text
                numberOfLines={2}
                style={[T.h3, { fontSize: 14, lineHeight: 20 }]}
              >
                {s.id === EXAMPLE_MATCH_ID ? "Example · " : ""}
                {s.topic.title}
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>
                <Text style={[T.small, { fontSize: 12 }]}>
                  {new Date(s.completedAt || s.createdAt).toLocaleDateString(
                    undefined,
                    { day: "numeric", month: "short", year: "numeric" },
                  )}{" "}
                  · {s.position === "for" ? "For" : "Against"}
                </Text>
                <Text
                  style={[
                    T.small,
                    { fontSize: 12, fontFamily: "DMBold", color: C.ink },
                  ]}
                >
                  {matchStatus(s)} · {score === null ? "—" : `${score}/100`}
                </Text>
              </View>
            </Pressable>
            {onDelete && s.id !== EXAMPLE_MATCH_ID ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  s.tournamentId
                    ? "Delete tournament record"
                    : "Delete match record"
                }
                disabled={busy}
                onPress={() => onDelete(s)}
                style={{
                  width: 44,
                  height: 44,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Icon name="trash-2" size={16} />
              </Pressable>
            ) : (
              <Icon name="chevron-right" size={16} />
            )}
          </View>
        );
      })}
    </View>
  );
}
