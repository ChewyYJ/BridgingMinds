import React from "react";
import { Text, View } from "react-native";
import type { DebateEvaluation } from "../../shared/debate.mjs";
import { getBridgeRubric } from "../../shared/bridge-rubric.mjs";
import { C, T } from "../components/ui";
import { R } from "./common";

const rubric = getBridgeRubric();
const criterionKeys = {
  B: "claim_clarity",
  R: "reasoning",
  I: "evidence",
  D: "rebuttal",
  G: "coherence",
  E: "expression",
} as const;

export function DebateBridgeFeedback({
  evaluation,
}: {
  evaluation: DebateEvaluation | null;
}) {
  return (
    <View style={[R.smallCard, { gap: 16 }]} testID="debate-bridge-feedback">
      <Text accessibilityRole="header" style={T.h3}>
        BRIDGE feedback
      </Text>
      <Text style={T.small}>How you built and expressed your argument.</Text>
      {rubric.criteria.map((criterion) => {
        const assessment =
          criterion.key === "E"
            ? evaluation?.expression
            : evaluation?.criteria.find(
                (item) => item.key === criterionKeys[criterion.key],
              )?.user;
        return (
          <View
            key={criterion.key}
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              gap: 12,
              paddingTop: 12,
              borderTopWidth: 1,
              borderTopColor: C.border,
            }}
            testID={`debate-bridge-${criterion.key}`}
          >
            <View style={{ width: 156, gap: 7 }}>
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
              >
                <View
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 8,
                    backgroundColor: C.sage,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text style={T.h3}>{criterion.key}</Text>
                </View>
                <Text style={[T.h3, { flex: 1, fontSize: 14 }]}>
                  {criterion.label}
                </Text>
              </View>
              <Text style={T.small}>
                {assessment?.score != null
                  ? `${assessment.score}/4`
                  : "Not rated in this report"}
              </Text>
            </View>
            <View style={{ flex: 1, minWidth: 170, gap: 8 }}>
              {assessment ? (
                <>
                  <Text style={T.small}>
                    <Text style={{ fontFamily: "DMBold" }}>What worked: </Text>
                    {assessment.strength}
                  </Text>
                  <Text style={T.small}>
                    <Text style={{ fontFamily: "DMBold" }}>Try next: </Text>
                    {assessment.improvement}
                  </Text>
                  {assessment.evidence.map((item, index) => (
                    <Text
                      selectable
                      key={`${item.turnId}-${index}`}
                      style={[T.small, { fontStyle: "italic" }]}
                    >
                      “{item.quote}”
                    </Text>
                  ))}
                </>
              ) : (
                <Text style={T.small}>
                  {criterion.key === "E"
                    ? "This saved report has no separate Expression assessment. In your next debate, use clear, precise wording and explain unfamiliar terms."
                    : criterion.description}
                </Text>
              )}
            </View>
          </View>
        );
      })}
      <Text style={[T.small, { fontSize: 11 }]}>
        Expression covers wording. Pronunciation, accent and vocal tone are
        separate from this transcript-based feedback.
      </Text>
    </View>
  );
}
