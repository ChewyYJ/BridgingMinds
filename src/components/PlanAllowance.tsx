import React from "react";
import { Text, View } from "react-native";
import { Card, T } from "./ui";
import type { PlanAllowance as Allowance } from "../types";

export function PlanAllowance({
  plan,
  compact = false,
}: {
  plan?: Allowance;
  compact?: boolean;
}) {
  if (!plan?.enabled) return null;
  return (
    <Card style={{ padding: 16, gap: 8 }} testID="plan-allowance">
      <Text accessibilityRole="header" style={T.h3}>
        {plan.tier === "pro" ? "Pro" : "Free"} · daily AI allowance
      </Text>
      {plan.accountRequired ? (
        <Text style={T.body}>
          Create a free account or sign in for {plan.limits.feedback} AI
          practices and {plan.limits.debates} voice debate daily.
        </Text>
      ) : (
        <View style={{ gap: 5 }} accessibilityLiveRegion="polite">
          <Text style={T.body}>
            {plan.remaining.feedback} of {plan.limits.feedback} AI practices
            left
          </Text>
          <Text style={T.body}>
            {plan.remaining.debates} of {plan.limits.debates} debates left · up
            to {plan.limits.voicePerCall / 60} minutes each
          </Text>
        </View>
      )}
      <Text style={T.small}>
        Resets at midnight Singapore time.{" "}
        {compact
          ? ""
          : "Voice samples and coaching also have fair-use limits. "}
        Self-review and saved work remain available.
      </Text>
    </Card>
  );
}
