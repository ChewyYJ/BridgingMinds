import React, { useState } from "react";
import { Text, View } from "react-native";
import { Link } from "expo-router";
import type {
  DebateProficiency,
  DebateTopic,
  DebateTournament,
} from "../../shared/debate.mjs";
import { C, T } from "../components/ui";
import { LayeredAvatar } from "../avatar/LayeredAvatar";
import { Action, R } from "./common";
import { opponentLook } from "./DebateStreet";

import type { DebateCatalog } from "./debate-api";

const confidence = {
  beginner: "Getting started",
  developing: "Building confidence",
  confident: "Feeling confident",
};

export function TopicContext({ topic }: { topic: DebateTopic }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={T.small}>{topic.context}</Text>
      {topic.sources?.map((source) => (
        <Link
          key={source.url}
          href={source.url as `https://${string}`}
          target="_blank"
          rel="noopener noreferrer"
          style={[
            T.small,
            {
              color: C.forest,
              textDecorationLine: "underline",
              paddingVertical: 7,
            },
          ]}
        >
          {source.title} ↗
        </Link>
      ))}
      {topic.contextReviewedAt && (
        <Text style={[T.small, { fontSize: 12 }]}>
          Background reviewed {topic.contextReviewedAt}. Original practice
          motion, not an official position.
        </Text>
      )}
    </View>
  );
}

export function DebateSetup({
  topics,
  topic,
  fixedTopic = false,
  proficiency,
  busy,
  onTopic,
  onProficiency,
}: {
  topics: DebateTopic[];
  topic: DebateTopic;
  fixedTopic?: boolean;
  proficiency: DebateProficiency;
  busy: boolean;
  onTopic: (id: string) => void;
  onProficiency: (value: DebateProficiency) => void;
}) {
  const [choosing, setChoosing] = useState(false),
    [background, setBackground] = useState(false);
  return (
    <View style={{ gap: 14 }}>
      <View style={[R.smallCard, { gap: 10 }]}>
        <Text style={T.label}>YOUR MOTION</Text>
        <Text accessibilityRole="header" style={T.h3}>
          {topic.title}
        </Text>
        <View style={R.row}>
          {!fixedTopic && (
            <Action
              label={choosing ? "Close topics" : "Change topic"}
              selected={choosing}
              disabled={busy}
              onPress={() => setChoosing(!choosing)}
            />
          )}
          <Action
            label={background ? "Hide background" : "Read background"}
            selected={background}
            onPress={() => setBackground(!background)}
          />
        </View>
        {background && <TopicContext topic={topic} />}
        {!fixedTopic && choosing && (
          <View style={{ gap: 8 }}>
            {topics.map((entry) => (
              <Action
                key={entry.id}
                label={entry.title}
                selected={topic.id === entry.id}
                disabled={busy}
                onPress={() => {
                  onTopic(entry.id);
                  setChoosing(false);
                }}
              />
            ))}
          </View>
        )}
      </View>
      <Text style={T.h3}>Speaking confidence</Text>
      <View style={R.row}>
        {(Object.entries(confidence) as [DebateProficiency, string][]).map(
          ([value, label]) => (
            <Action
              key={value}
              label={label}
              selected={proficiency === value}
              disabled={busy}
              onPress={() => onProficiency(value)}
            />
          ),
        )}
      </View>
    </View>
  );
}

export function TournamentLobby({
  catalog,
  currentRun,
  busy,
  onStart,
  onBossPractice,
  onResume,
}: {
  catalog: DebateCatalog;
  currentRun: DebateTournament | null;
  busy: boolean;
  onStart: () => void;
  onBossPractice: () => void;
  onResume: () => void;
}) {
  const opponent = currentRun?.bracket[currentRun.round - 1] || catalog.boss;
  return (
    <View style={{ gap: 16 }} testID="tournament-lobby">
      <View style={[R.smallCard, { gap: 14 }]}>
        <View
          style={{ flexDirection: "row", alignItems: "center", gap: 12 }}
          testID="tournament-current-boss"
        >
          <LayeredAvatar
            selection={opponentLook(opponent)}
            variant="chibi"
            scale={0.22}
            playing={false}
          />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={T.label}>{catalog.rules.title}</Text>
            <Text style={T.h3}>{opponent.name} · Boss challenge</Text>
          </View>
        </View>
        <Text style={[T.h3, { fontSize: 20, lineHeight: 28 }]}>
          A fresh challenge awaits
        </Text>
        <Text style={T.small}>
          Draw your side, then reveal your question and prepare for 5 minutes.
        </Text>
        <Action
          label={currentRun ? "Continue Debate" : "Start Debate"}
          primary
          busy={busy}
          onPress={
            currentRun
              ? onResume
              : catalog.tournamentAvailable
                ? onStart
                : onBossPractice
          }
          testID={
            currentRun || catalog.tournamentAvailable
              ? "start-debate-tournament"
              : "start-debate-practice"
          }
        />
        {!catalog.tournamentAvailable && (
          <Text style={T.small}>
            Unscored practice · AI judging is unavailable.
          </Text>
        )}
      </View>
    </View>
  );
}
