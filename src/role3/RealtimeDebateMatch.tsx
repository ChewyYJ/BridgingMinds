import React, { useEffect, useRef, useState } from "react";
import { Platform, Text, View } from "react-native";
import type { DebateSession } from "../../shared/debate.mjs";
import type { AvatarSelection } from "../avatar/pack";
import { C, ErrorNote, T } from "../components/ui";
import { useApp } from "../lib/state";
import { api, isDraftOwner } from "../lib/api";
import { Action, R, errorMessage } from "./common";
import { debateApi } from "./debate-api";
import { DebateArenaHeader } from "./DebateArenaHeader";

export function RealtimeDebateMatch({
  session,
  selection,
  onSession,
  onLeave,
}: {
  session: DebateSession;
  selection: AvatarSelection;
  onSession: (s: DebateSession) => void;
  onLeave: () => void;
}) {
  const { state, refresh } = useApp(),
    owner = state?.profile.id || "";
  const [available, setAvailable] = useState<boolean | null>(null),
    [seconds, setSeconds] = useState(300),
    [endsAt, setEndsAt] = useState(session.realtime?.endsAt || "");
  const [phase, setPhase] = useState<
    "idle" | "connecting" | "live" | "ending" | "ended"
  >(session.realtime ? "ended" : "idle");
  const [speaker, setSpeaker] = useState<"user" | "ai" | "thinking" | "ready">(
      "ready",
    ),
    [caption, setCaption] = useState(""),
    [error, setError] = useState(""),
    [muted, setMuted] = useState(false),
    [audioBlocked, setAudioBlocked] = useState(false);
  const [allowed, setAllowed] = useState(!!state?.profile.consent?.recording),
    [consent, setConsent] = useState(false);
  const pc = useRef<RTCPeerConnection | null>(null),
    stream = useRef<MediaStream | null>(null),
    audio = useRef<HTMLAudioElement | null>(null),
    channel = useRef<RTCDataChannel | null>(null);
  const playback = useRef({
    energy: 0,
    lastSound: 0,
    generating: false,
    userSpeaking: false,
  });
  const playbackTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const primeUrl = useRef<string | null>(null);
  const mounted = useRef(true),
    lock = useRef(false),
    callStarted = useRef(!!session.realtime),
    autoEnded = useRef(false),
    abort = useRef<AbortController | null>(null);
  const path = `/debate/sessions/${encodeURIComponent(session.id)}/realtime`;
  function prepareAudio() {
    if (audio.current || Platform.OS !== "web") return;
    // Unlock this same media element in the Start/Allow click, before any awaits.
    const wav = new ArrayBuffer(46),
      view = new DataView(wav);
    const text = (offset: number, value: string) =>
      [...value].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
    text(0, "RIFF");
    view.setUint32(4, 38, true);
    text(8, "WAVEfmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, 24000, true);
    view.setUint32(28, 48000, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    text(36, "data");
    view.setUint32(40, 2, true);
    primeUrl.current = URL.createObjectURL(
      new Blob([wav], { type: "audio/wav" }),
    );
    const player = new Audio(primeUrl.current);
    player.autoplay = true;
    player.setAttribute("playsinline", "");
    player.setAttribute("aria-hidden", "true");
    player.dataset.debateAudio = "true";
    player.style.display = "none";
    document.body.appendChild(player);
    audio.current = player;
    setAudioBlocked(false);
    void player.play().catch(() => {
      if (mounted.current && audio.current === player) setAudioBlocked(true);
    });
  }
  function cleanup() {
    if (playbackTimer.current) clearInterval(playbackTimer.current);
    playbackTimer.current = null;
    playback.current = {
      energy: 0,
      lastSound: 0,
      generating: false,
      userSpeaking: false,
    };
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    channel.current?.close();
    channel.current = null;
    if (pc.current) {
      pc.current.onconnectionstatechange = null;
      pc.current.close();
      pc.current = null;
    }
    if (audio.current) {
      audio.current.pause();
      audio.current.srcObject = null;
      audio.current.removeAttribute("src");
      audio.current.remove();
      audio.current = null;
    }
    if (primeUrl.current) URL.revokeObjectURL(primeUrl.current);
    primeUrl.current = null;
  }
  useEffect(() => {
    mounted.current = true;
    const controller = new AbortController();
    void api<{ available: boolean; durationSeconds: number }>(
      "/debate/realtime",
      { signal: controller.signal },
    )
      .then((r) => {
        if (!mounted.current) return;
        setAvailable(r.available);
        if (!session.realtime) setSeconds(r.durationSeconds);
      })
      .catch(() => {
        if (mounted.current)
          setError(
            "Live voice availability could not be checked. Refresh to retry.",
          );
      });
    return () => {
      mounted.current = false;
      controller.abort();
      abort.current?.abort();
      cleanup();
      if (callStarted.current && !autoEnded.current)
        void api(`${path}/end`, { method: "POST", body: {} }).catch(
          () => undefined,
        );
    };
    // A live connection belongs to one account and saved match.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, owner]);
  async function finish() {
    if (lock.current) return;
    lock.current = true;
    autoEnded.current = true;
    cleanup();
    setPhase("ending");
    setError("");
    try {
      await api<DebateSession>(`${path}/end`, { method: "POST", body: {} });
      const result = await debateApi.finish(session.id);
      if (mounted.current && isDraftOwner(owner)) onSession(result);
    } catch (e) {
      if (mounted.current) {
        setError(errorMessage(e));
        setPhase("ended");
      }
    } finally {
      lock.current = false;
    }
  }
  const finishRef = useRef(finish);
  useEffect(() => {
    finishRef.current = finish;
  });
  useEffect(() => {
    if (!endsAt || phase !== "live") return;
    const update = () => {
      const remaining = Math.max(
        0,
        Math.ceil((Date.parse(endsAt) - Date.now()) / 1000),
      );
      setSeconds(remaining);
      if (!remaining && !autoEnded.current) void finishRef.current();
    };
    update();
    const timer = setInterval(update, 250);
    return () => clearInterval(timer);
  }, [endsAt, phase]);
  async function start(consented = false) {
    if (lock.current || !available || Platform.OS !== "web") return;
    if (!allowed && !consented) {
      setConsent(true);
      return;
    }
    prepareAudio();
    lock.current = true;
    setPhase("connecting");
    setError("");
    autoEnded.current = false;
    const controller = new AbortController();
    abort.current = controller;
    try {
      const cfg = await api<{ iceServers: RTCIceServer[] }>(`${path}/config`, {
        signal: controller.signal,
      });
      const mic = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          // Avoid raising the room noise level during pauses in speech.
          autoGainControl: false,
          channelCount: 1,
        },
      });
      if (controller.signal.aborted) {
        mic.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = mic;
      const peer = new RTCPeerConnection({ iceServers: cfg.iceServers });
      pc.current = peer;
      const player = audio.current!;
      peer.ontrack = (e) => {
        if (e.track.kind !== "audio") return;
        player.srcObject = e.streams[0] || new MediaStream([e.track]);
        void player
          .play()
          .then(() => {
            if (mounted.current && audio.current === player)
              setAudioBlocked(false);
          })
          .catch(() => {
            if (mounted.current && audio.current === player)
              setAudioBlocked(true);
          });
      };
      const events = peer.createDataChannel("oai-events", { ordered: true });
      channel.current = events;
      events.onmessage = (e) => {
        try {
          const event = JSON.parse(e.data);
          if (event.type === "input_audio_buffer.speech_started") {
            playback.current.userSpeaking = true;
            setSpeaker("user");
          }
          if (event.type === "input_audio_buffer.speech_stopped") {
            playback.current.userSpeaking = false;
            setSpeaker("thinking");
          }
          if (event.type === "response.created") {
            playback.current.generating = true;
            setSpeaker("thinking");
            setCaption("");
          }
          if (event.type === "response.output_audio_transcript.delta")
            setCaption((s) => (s + event.delta).slice(-2000));
          if (event.type === "response.done")
            playback.current.generating = false;
          if (event.type === "error") {
            setError(
              "The live connection was interrupted. End the debate to save the available transcript.",
            );
          }
        } catch {
          /* Ignore unrelated transport events. */
        }
      };
      peer.onconnectionstatechange = () => {
        if (
          ["failed", "disconnected"].includes(peer.connectionState) &&
          !autoEnded.current
        ) {
          cleanup();
          setError(
            "The connection was interrupted. Your saved speech is kept.",
          );
          setPhase("ended");
        }
      };
      mic.getTracks().forEach((t) => peer.addTrack(t, mic));
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      await new Promise<void>((resolve) => {
        if (peer.iceGatheringState === "complete") {
          resolve();
          return;
        }
        const timeout = setTimeout(resolve, 2500);
        peer.onicegatheringstatechange = () => {
          if (peer.iceGatheringState === "complete") {
            clearTimeout(timeout);
            resolve();
          }
        };
      });
      if (controller.signal.aborted) return;
      const call = await api<{
        sdp: string;
        endsAt: string;
        durationSeconds: number;
      }>(path, {
        method: "POST",
        body: { sdp: peer.localDescription?.sdp },
        signal: controller.signal,
      });
      callStarted.current = true;
      setEndsAt(call.endsAt);
      setSeconds(call.durationSeconds);
      await peer.setRemoteDescription({ type: "answer", sdp: call.sdp });
      await new Promise<void>((resolve, reject) => {
        if (events.readyState === "open") {
          resolve();
          return;
        }
        const timeout = setTimeout(
          () =>
            reject(new Error("The voice connection timed out. Please retry.")),
          15000,
        );
        events.onopen = () => {
          clearTimeout(timeout);
          resolve();
        };
        events.onclose = () => {
          clearTimeout(timeout);
          reject(new Error("The voice connection closed."));
        };
      });
      if (!mounted.current) return;
      // Generation can finish well before the RTP audio finishes playing.
      // Observe incoming audio without creating a second playback path (which causes echo).
      let readingStats = false;
      playbackTimer.current = setInterval(() => {
        if (readingStats || pc.current !== peer) return;
        readingStats = true;
        void peer
          .getStats()
          .then((stats) => {
            if (pc.current !== peer) return;
            let energy = 0;
            stats.forEach((r) => {
              if (r.type === "inbound-rtp" && r.kind === "audio")
                energy += r.totalAudioEnergy || 0;
            });
            const p = playback.current;
            if (energy > p.energy + 0.000001) {
              p.lastSound = Date.now();
              if (!p.userSpeaking) setSpeaker("ai");
            } else if (
              p.lastSound &&
              Date.now() - p.lastSound > 800 &&
              !p.generating &&
              !p.userSpeaking
            ) {
              setSpeaker("ready");
            }
            p.energy = energy;
          })
          .catch(() => undefined)
          .finally(() => {
            readingStats = false;
          });
      }, 200);
      setPhase("live");
      setMuted(false);
    } catch (e) {
      cleanup();
      if (mounted.current) {
        setError(
          e instanceof DOMException && e.name === "NotAllowedError"
            ? "Allow microphone access in your browser settings to start the debate."
            : errorMessage(e),
        );
        setPhase(callStarted.current ? "ended" : "idle");
      }
    } finally {
      lock.current = false;
    }
  }
  async function allow() {
    prepareAudio();
    try {
      await api("/me", {
        method: "PATCH",
        body: { consent: { recording: true } },
      });
      if (!isDraftOwner(owner)) return;
      setAllowed(true);
      setConsent(false);
      await refresh();
      void start(true);
    } catch (e) {
      setError(errorMessage(e));
    }
  }
  const live = phase === "live";
  return (
    <View style={{ gap: 18 }} testID="realtime-debate-match">
      <DebateArenaHeader
        session={session}
        selection={selection}
        speaking={live && speaker === "user"}
        conversation
        opponentSpeaking={live && speaker === "ai"}
      />
      <View
        style={[R.smallCard, { alignItems: "center", gap: 14, padding: 24 }]}
      >
        <Text style={T.label}>LIVE DEBATE</Text>
        <Text
          accessibilityLabel={`${Math.floor(seconds / 60)} minutes ${seconds % 60} seconds remaining`}
          style={[T.h2, { fontSize: 42, fontVariant: ["tabular-nums"] }]}
          testID="debate-countdown"
        >
          {String(Math.floor(seconds / 60)).padStart(2, "0")}:
          {String(seconds % 60).padStart(2, "0")}
        </Text>
        <Text accessibilityLiveRegion="polite" style={T.h3}>
          {phase === "connecting"
            ? "Connecting…"
            : phase === "ending"
              ? "Judge and reviewer are assessing your debate…"
              : live
                ? muted
                  ? "Microphone muted"
                  : speaker === "ai"
                    ? `${session.opponent.name} is speaking`
                    : speaker === "thinking"
                      ? `${session.opponent.name} is responding…`
                      : speaker === "user"
                        ? "Listening to you…"
                        : "Your turn—speak naturally"
                : "Speak. Listen. Respond."}
        </Text>
        {!live && (
          <Text style={[T.small, { textAlign: "center" }]}>
            Inworld detects when you finish speaking. Feedback appears only when
            the debate ends.
          </Text>
        )}
        {live && (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            <Action
              label={muted ? "Unmute" : "Mute"}
              icon={muted ? "mic-off" : "mic"}
              onPress={() => {
                stream.current?.getAudioTracks().forEach((t) => {
                  t.enabled = muted;
                });
                setMuted(!muted);
              }}
            />
            <Action label="End debate" primary onPress={() => void finish()} />
          </View>
        )}
        {phase === "idle" &&
          session.status !== "awaiting_reply" &&
          !consent && (
            <Action
              label="Start live debate"
              icon="mic"
              primary
              disabled={!available || Platform.OS !== "web"}
              onPress={() => void start()}
            />
          )}
        {consent && (
          <View style={{ gap: 10 }}>
            <Text style={T.small}>
              Your microphone audio goes to Inworld for live replies. The debate
              transcript is saved for your feedback.
            </Text>
            <Action
              label="Allow microphone & start"
              primary
              onPress={() => void allow()}
            />
          </View>
        )}
        {session.status === "awaiting_reply" && (
          <Action
            label="Recover saved reply"
            onPress={() => {
              void debateApi
                .recover(session.id)
                .then(onSession)
                .catch((e) => setError(errorMessage(e)));
            }}
          />
        )}
        {phase === "ended" && (
          <View style={{ gap: 10 }}>
            <Action label="End debate & see feedback" primary onPress={() => void finish()} />
            <Action label="Back to Arena" onPress={onLeave} />
          </View>
        )}
        {audioBlocked && live && (
          <Action
            label="Enable opponent audio"
            onPress={() => {
              void audio.current
                ?.play()
                .then(() => setAudioBlocked(false))
                .catch(() =>
                  setError(
                    "Audio playback is blocked. Check your browser sound settings.",
                  ),
                );
            }}
          />
        )}
        {available === false && (
          <Text style={T.small}>
            Live voice needs Inworld configuration before it can start.
          </Text>
        )}
        {Platform.OS !== "web" && (
          <Text style={T.small}>
            Open BridgingMinds in a browser to use live voice debate.
          </Text>
        )}
      </View>
      <ErrorNote message={error} />
      {live && !!caption && (
        <View style={R.smallCard}>
          <Text style={T.label}>{session.opponent.name}</Text>
          <Text style={T.body}>{caption}</Text>
        </View>
      )}
      {phase === "idle" && <Action label="Back to Arena" onPress={onLeave} />}
      <Text
        style={[T.small, { fontSize: 11, textAlign: "center", color: C.muted }]}
      >
        Powered by Inworld · The microphone stops when the debate ends.
      </Text>
    </View>
  );
}
