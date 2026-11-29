import React, { useState } from "react";
import { Text, View } from "react-native";
import { api } from "../lib/api";
import { useApp } from "../lib/state";
import { Card, T, Button, ErrorNote } from "./ui";
import type { PlanAllowance as Allowance } from "../types";

export function PlanAllowance({
  plan,
  compact = false,
}: {
  plan?: Allowance;
  compact?: boolean;
}) {
  const { state } = useApp();
  const [expanded, setExpanded] = useState(!compact);
  if (!plan?.enabled) return null;
  return (
    <View style={{ gap: 12 }}>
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
              {plan.remaining.debates} of {plan.limits.debates} debates left ·
              up to {plan.limits.voicePerCall / 60} minutes each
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
        {compact && plan.tier === "free" && (
          <Button
            label={expanded ? "Hide Pro details" : "Explore Pro"}
            variant="secondary"
            onPress={() => setExpanded(!expanded)}
          />
        )}
      </Card>
      {expanded && plan.tier === "free" && (
        <ProWaitlist
          key={`${state?.profile.id}:${plan.waitlistJoinedAt || "not-joined"}`}
          plan={plan}
        />
      )}
    </View>
  );
}

function ProWaitlist({ plan }: { plan: Allowance }) {
  const { refresh } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [joined, setJoined] = useState(Boolean(plan.waitlistJoinedAt));
  const [notice, setNotice] = useState("");
  async function update(join: boolean) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await api<{ joined: boolean }>("/pro/waitlist", {
        method: join ? "POST" : "DELETE",
        body: {},
      });
      setJoined(result.joined);
      setNotice(
        result.joined
          ? "You’re on the Pro waitlist. Thanks for sharing your interest!"
          : "You’ve left the Pro waitlist.",
      );
      await refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Couldn’t save your interest. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card style={{ padding: 18, gap: 12 }} testID="pro-waitlist">
      <Text style={T.label}>BRIDGINGMINDS PRO</Text>
      <Text accessibilityRole="header" style={T.h2}>
        More room to practise.
      </Text>
      <Text style={T.body}>10 AI practices every day</Text>
      <Text style={T.body}>3 daily voice debates, up to 3 minutes each</Text>
      <Text style={T.body}>
        More coaching, transcripts and example readings
      </Text>
      <Text style={T.small}>
        Subscriptions are coming soon. Join the waitlist to let us know you’re
        interested. No payment is needed.
      </Text>
      <ErrorNote message={error} />
      {notice ? (
        <Text style={T.body} accessibilityLiveRegion="polite">
          {notice}
        </Text>
      ) : null}
      {plan.accountRequired ? (
        <Text style={T.small}>
          Create a free account or sign in to join the waitlist.
        </Text>
      ) : (
        <>
          <Button
            label={joined ? "You’re on the waitlist" : "Join Pro waitlist"}
            icon={joined ? "check" : "arrow-right"}
            onPress={() => void update(true)}
            disabled={busy || joined}
            loading={busy}
          />
          {joined && (
            <Button
              label="Leave waitlist"
              variant="ghost"
              disabled={busy}
              onPress={() => void update(false)}
            />
          )}
        </>
      )}
    </Card>
  );
}
