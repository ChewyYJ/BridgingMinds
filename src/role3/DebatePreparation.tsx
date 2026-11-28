import React, { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import type { DebateSession } from "../../shared/debate.mjs";
import {
  createPlanningBoard,
  type PlanningBoard,
} from "../../shared/planning-board.mjs";
import { IdeasBoard } from "../components/IdeasBoard";
import { C, ErrorNote, Icon, T } from "../components/ui";
import { StanceWheel } from "./StanceWheel";
import { deleteDraft, isDraftOwner, loadDraft, saveDraft } from "../lib/api";
import { Action, errorMessage, R } from "./common";
import { debateApi } from "./debate-api";
import { TopicContext } from "./TournamentLobby";

const PreparationBoard = React.memo(IdeasBoard);

export function DebatePreparation({
  session,
  owner,
  onSession,
  onLeave,
}: {
  session: DebateSession;
  owner: string;
  onSession: (session: DebateSession) => void;
  onLeave: () => void;
}) {
  const plan = session.preparation!;
  const [board, setBoard] = useState(
    () => plan.planningBoard || createPlanningBoard(),
  );
  const [hydrated, setHydrated] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sideDrawn, setSideDrawn] = useState(false);
  const [background, setBackground] = useState(true);
  const [now, setNow] = useState(Date.now);
  const latestBoard = useRef(board);
  const mounted = useRef(true);
  const lock = useRef(false);
  const expired = useRef(false);
  const writes = useRef(Promise.resolve());
  const callbacks = useRef({ onSession, onLeave });
  useEffect(() => {
    callbacks.current = { onSession, onLeave };
  }, [onSession, onLeave]);
  const draftKey = `debate-plan-${session.id}`;

  useEffect(() => {
    mounted.current = true;
    void loadDraft(draftKey)
      .then((raw) => {
        if (!mounted.current || !isDraftOwner(owner)) return;
        if (raw) {
          try {
            const saved = JSON.parse(raw) as PlanningBoard;
            if (
              saved.version === 1 &&
              typeof saved.notepad === "string" &&
              Array.isArray(saved.nodes) &&
              Array.isArray(saved.links) &&
              Array.isArray(saved.strokes)
            ) {
              latestBoard.current = saved;
              setBoard(saved);
            }
          } catch {
            /* The server copy remains available if a local draft is damaged. */
          }
        }
      })
      .catch(() => {
        if (mounted.current)
          setError(
            "Local notes could not be restored. Your account copy is shown.",
          );
      })
      .finally(() => {
        if (mounted.current) setHydrated(true);
      });
    return () => {
      mounted.current = false;
    };
  }, [draftKey, owner]);

  const changeBoard = useCallback(
    (next: PlanningBoard) => {
      if (lock.current || !isDraftOwner(owner)) return;
      latestBoard.current = next;
      setBoard(next);
      const snapshot = JSON.stringify(next);
      writes.current = writes.current
        .catch(() => undefined)
        .then(async () => {
          if (isDraftOwner(owner)) await saveDraft(draftKey, snapshot);
        });
      void writes.current.catch(() => {
        if (mounted.current && isDraftOwner(owner))
          setError(
            "Notes are still here, but could not save on this device. Use Save & leave to save them to your account.",
          );
      });
    },
    [draftKey, owner],
  );

  const act = useCallback(
    async (action: "reveal" | "save" | "begin") => {
      if (lock.current || !isDraftOwner(owner)) return;
      lock.current = true;
      setBusy(true);
      setError("");
      try {
        const next = await debateApi.preparation(
          session.id,
          action,
          action === "reveal" ? undefined : latestBoard.current,
        );
        if (!mounted.current || !isDraftOwner(owner)) return;
        setNow(Date.now());
        if (action === "save") {
          // A failed local write may have left an older draft behind. The
          // account copy is now current, so drain writes and remove that draft
          // before a later resume can load it over the saved notes.
          await writes.current.catch(() => undefined);
          if (!mounted.current || !isDraftOwner(owner)) return;
          try {
            await deleteDraft(draftKey);
          } catch {
            throw new Error(
              "Your notes are saved to your account, but this device could not clear its older draft. Try Save & leave again.",
            );
          }
          if (!mounted.current || !isDraftOwner(owner)) return;
          callbacks.current.onLeave();
        } else callbacks.current.onSession(next);
        if (action === "begin") {
          await writes.current.catch(() => undefined);
          if (isDraftOwner(owner))
            await deleteDraft(draftKey).catch(() => undefined);
        }
      } catch (cause) {
        if (mounted.current && isDraftOwner(owner))
          setError(errorMessage(cause));
      } finally {
        lock.current = false;
        if (mounted.current && isDraftOwner(owner)) setBusy(false);
      }
    },
    [draftKey, owner, session.id],
  );
  const begin = useCallback(() => {
    void act("begin");
  }, [act]);

  useEffect(() => {
    if (!plan.endsAt) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [plan.endsAt]);
  const seconds = plan.endsAt
    ? Math.max(0, Math.ceil((Date.parse(plan.endsAt) - now) / 1000))
    : plan.durationSeconds;
  useEffect(() => {
    if (plan.endsAt && seconds === 0 && hydrated && !busy && !expired.current) {
      expired.current = true;
      void act("begin");
    }
  }, [act, busy, hydrated, plan.endsAt, seconds]);

  if (!plan.startedAt)
    return (
      <View style={{ gap: 16 }} testID="debate-roll-screen">
        <Action
          label="Back to arena"
          icon="arrow-left"
          disabled={busy}
          onPress={onLeave}
        />
        <Text accessibilityRole="header" style={[T.h2, s.center]}>
          Your next debate
        </Text>
        <Text style={[T.small, s.center]}>
          1 · Draw a side 2 · Prepare 3 · Debate
        </Text>
        {sideDrawn ? (
          <View style={[R.card, { alignItems: "center", gap: 12 }]}>
            <Text style={T.label}>YOUR ASSIGNED SIDE</Text>
            <Text style={s.stance}>Argue {session.position}</Text>
            <Text style={[T.small, s.center]}>
              {session.opponent.name} takes the opposing side.
            </Text>
            <Action
              label="Begin debate"
              primary
              busy={busy}
              onPress={() => void act("reveal")}
              testID="reveal-debate-question"
            />
          </View>
        ) : (
          <StanceWheel
            position={session.position}
            busy={busy}
            onReveal={() => setSideDrawn(true)}
          />
        )}
        <Text style={[T.small, s.center]}>
          Your question stays hidden until you begin. Then your five-minute
          preparation timer starts.
        </Text>
        <ErrorNote message={error} />
      </View>
    );

  return (
    <View style={{ gap: 16 }} testID="debate-preparation">
      <View style={[R.row, { justifyContent: "space-between" }]}>
        <Action
          label="Save & leave"
          icon="arrow-left"
          disabled={busy || !hydrated}
          onPress={() => void act("save")}
          testID="save-leave-preparation"
        />
        <Text style={T.small}>
          {session.mode === "tournament" ? "Boss challenge" : "Practice"} with{" "}
          {session.opponent.name}
        </Text>
      </View>
      <View
        style={[
          R.smallCard,
          { gap: 10, backgroundColor: seconds <= 30 ? C.peach : C.sage },
        ]}
        testID="preparation-countdown-card"
      >
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
          }}
        >
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={T.label}>PREPARATION TIME</Text>
            <Text style={T.small}>
              {seconds <= 30
                ? "Get ready — your debate starts soon"
                : "Plan your claim, reasons and examples"}
            </Text>
          </View>
          <View style={s.clock}>
            <Icon name="clock" size={22} />
            <Text
              style={s.time}
              testID="debate-preparation-timer"
              accessibilityLabel={`Preparation time remaining: ${Math.floor(seconds / 60)} minutes ${seconds % 60} seconds`}
            >
              {Math.floor(seconds / 60)
                .toString()
                .padStart(2, "0")}
              :{(seconds % 60).toString().padStart(2, "0")}
            </Text>
          </View>
        </View>
        <View
          style={{
            height: 6,
            backgroundColor: C.paper,
            borderRadius: 3,
            overflow: "hidden",
          }}
        >
          <View
            style={{
              height: 6,
              width: `${Math.min(100, (seconds / Math.max(1, plan.durationSeconds)) * 100)}%`,
              backgroundColor: C.forest,
              borderRadius: 3,
            }}
          />
        </View>
      </View>
      <Text accessibilityRole="header" style={T.h2}>
        {session.topic.title}
      </Text>
      <Text style={[T.small, s.center]}>
        Draw complete · Prepare your argument
      </Text>
      <View style={[R.card, { gap: 16 }]}>
        <View
          style={[
            R.row,
            { justifyContent: "space-between", alignItems: "center" },
          ]}
        >
          <View style={{ gap: 5 }}>
            <Text style={T.label}>YOUR ASSIGNED SIDE</Text>
            <Text
              style={s.stance}
              testID="assigned-debate-position"
              accessibilityLiveRegion="polite"
            >
              Argue {session.position}
            </Text>
          </View>
        </View>
        <Action
          label={background ? "Hide reading" : "Read topic brief"}
          selected={background}
          onPress={() => setBackground(!background)}
        />
        {background && <TopicContext topic={session.topic} />}
      </View>
      <View style={{ gap: 5 }}>
        <Text accessibilityRole="header" style={T.h2}>
          My notes
        </Text>
        <Text style={T.small}>
          One claim, a reason, an example. Anticipate the other side.
        </Text>
      </View>
      <ErrorNote message={error} />
      {hydrated && (
        <View pointerEvents={busy ? "none" : "auto"}>
          <PreparationBoard
            board={board}
            onChange={changeBoard}
            onDone={begin}
            doneLabel={busy ? "Saving…" : "Ready — start debate"}
            doneDisabled={busy}
            hint={
              seconds === 0
                ? "Preparation is complete. Start debate to continue."
                : `${Math.floor(seconds / 60)
                    .toString()
                    .padStart(
                      2,
                      "0",
                    )}:${(seconds % 60).toString().padStart(2, "0")} left to prepare. Ready sooner? Start anytime.`
            }
          />
        </View>
      )}
      <Text style={[T.small, s.center]}>
        Your notes stay with you during the debate.
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  center: { textAlign: "center" },
  stance: { fontFamily: "DMBold", fontSize: 27, color: C.ink },
  clock: {
    flexDirection: "row",
    gap: 7,
    alignItems: "center",
    backgroundColor: C.sage,
    padding: 12,
    borderRadius: 12,
  },
  time: {
    fontFamily: "DMBold",
    fontSize: 34,
    fontVariant: ["tabular-nums"],
    color: C.ink,
  },
});
