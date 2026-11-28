import React, { useState } from "react";
import { Text, View } from "react-native";
import type { DebateReview } from "../../shared/debate.mjs";
import { DEBATE_CRITERIA } from "../../shared/debate.mjs";
import { T } from "../components/ui";
import { Action, R } from "./common";

export function DebateJudgingReview({ review }: { review?: DebateReview }) {
  const [expanded, setExpanded] = useState(false);
  if (!review) return null;
  return (
    <View style={[R.smallCard, { gap: 10 }]} testID="debate-judging-review">
      <Text style={T.h3}>Judge + Devil’s advocate</Text>
      <Text style={T.small}>
        {review.status === "uncertain"
          ? "The review could not establish a reliable result."
          : review.passes === 3
            ? "Assessment checked and final review completed."
            : "The reviewer found no material issues with the assessment."}
      </Text>
      <Action
        label={expanded ? "Hide judging review" : "How this was judged"}
        icon={expanded ? "chevron-up" : "chevron-down"}
        onPress={() => setExpanded(!expanded)}
      />
      {expanded && (
        <View style={{ gap: 12 }}>
          <Text style={T.small}>{review.summary}</Text>
          {review.challenges.map((challenge, index) => {
            const resolution = review.resolutions.find(
              (item) => item.challenge === index,
            );
            return (
              <View key={index} style={{ gap: 6 }}>
                <Text style={T.label}>
                  {DEBATE_CRITERIA.find(
                    (item) => item.key === challenge.criterion,
                  )?.label || challenge.criterion}
                </Text>
                <Text style={T.small}>Reviewer: {challenge.reason}</Text>
                {resolution && (
                  <Text style={T.small}>Final judge: {resolution.reason}</Text>
                )}
              </View>
            );
          })}
          <Text style={T.small}>
            Separate AI reviews using the same model. Scores are provisional and
            based on the saved transcript.
          </Text>
        </View>
      )}
    </View>
  );
}
