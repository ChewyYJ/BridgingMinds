import { EXAMPLE_MATCH_ID } from "./debate-example";
import React, { useState } from "react";
import { Text, View } from "react-native";
import type { DebateSession } from "../../shared/debate.mjs";
import { debateScore } from "../../shared/debate-performance.mjs";
import { T } from "../components/ui";
import { Action, R } from "./common";
import { matchStatus } from "./DebatePerformance";
import { DebateBridgeFeedback } from "./DebateBridgeFeedback";
import { DebateJudgingReview } from "./DebateJudgingReview";
export function DebateReport({
  session,
  onBack,
  onDone,
}: {
  session: DebateSession;
  onBack: () => void;
  onDone: () => void;
}) {
  const [transcript, setTranscript] = useState(false);
  const result = session.evaluation,
    score = debateScore(session);
  return (
    <View
      style={{ gap: 16, width: "100%", maxWidth: 620, alignSelf: "center" }}
      testID="debate-performance-report"
    >
      <Action label="Done" icon="check" primary onPress={onDone} />
      <Action label="Back to history" icon="arrow-left" onPress={onBack} />
      <Text style={T.h2}>Performance report</Text>
      {session.id === EXAMPLE_MATCH_ID && (
        <Text style={T.small}>
          Example match · Sample scores and feedback. Not included in your
          performance stats.
        </Text>
      )}
      <Text style={T.h3}>{session.topic.title}</Text>
      <Text style={T.small}>
        {result?.uncertain && score !== null
          ? "Debate complete"
          : matchStatus(session)}{" "}
        · {session.position === "for" ? "For" : "Against"} ·{" "}
        {new Date(
          session.completedAt || session.createdAt,
        ).toLocaleDateString()}
      </Text>
      <View style={R.smallCard}>
        <Text style={T.label}>OVERALL SCORE</Text>
        <Text style={T.h2}>
          {score === null ? "Not scored" : `${score}/100`}
        </Text>
        <Text style={T.small}>
          AI feedback is provisional. Scores reflect the saved debate rubric.
        </Text>
      </View>
      <DebateBridgeFeedback evaluation={result} />
      <View style={[R.smallCard, { gap: 12 }]}>
        <Text style={T.h3}>Individual skills</Text>
        {result?.criteria.map((c) => (
          <View key={c.key} style={{ gap: 5 }}>
            <View style={[R.row, { justifyContent: "space-between" }]}>
              <Text style={[T.h3, { fontSize: 14, flex: 1 }]}>{c.label}</Text>
              <Text style={T.small}>
                {c.user.score === null ? "—" : `${c.user.score}/4`}
              </Text>
            </View>
            {!!c.user.improvement && (
              <Text style={T.small}>{c.user.improvement}</Text>
            )}
          </View>
        ))}
      </View>
      <View style={[R.smallCard, { gap: 10 }]}>
        <Text style={T.h3}>
          {session.id === EXAMPLE_MATCH_ID
            ? "Sample feedback"
            : result?.provider === "local"
              ? "Practice feedback"
              : "AI feedback"}
        </Text>
        <Text style={T.body}>
          {result?.explanation || "Feedback is unavailable for this match."}
        </Text>
        <Text style={T.label}>STRENGTHS</Text>
        {result?.strengths.map((s, i) => (
          <Text key={i} style={T.small}>
            {s}
          </Text>
        ))}
        <Text style={T.label}>NEXT STEPS</Text>
        {result?.improvements.map((s, i) => (
          <Text key={i} style={T.small}>
            {s}
          </Text>
        ))}
        {result?.limitations.map((s, i) => (
          <Text key={`limit-${i}`} style={T.small}>
            {s}
          </Text>
        ))}
      </View>
      <Action
        label={transcript ? "Hide transcript" : "Debate transcript"}
        selected={transcript}
        onPress={() => setTranscript(!transcript)}
      />
      <DebateJudgingReview review={result?.review} />
      {transcript &&
        session.turns.map((turn) => (
          <View key={turn.id} style={R.smallCard}>
            <Text style={T.label}>
              {turn.speaker === "user" ? "You" : session.opponent.name} ·{" "}
              {turn.stage}
            </Text>
            <Text selectable style={T.body}>
              {turn.text}
            </Text>
          </View>
        ))}
    </View>
  );
}
