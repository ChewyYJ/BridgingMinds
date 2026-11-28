import React, { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { api } from "../lib/api";
import { AudioPlayback } from "../components/AudioInput";
import { T } from "../components/ui";
import { Action, errorMessage } from "./common";

export function DebateVoice({
  sessionId,
  turnId,
}: {
  sessionId: string;
  turnId: string;
}) {
  const [available, setAvailable] = useState(false);
  const [audio, setAudio] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    void api<{ available: boolean }>("/debate/voice", {
      signal: controller.signal,
    })
      .then((result) => setAvailable(result.available))
      .catch(() => {});
    return () => {
      controller.abort();
      request.current?.abort();
    };
  }, []);
  async function load() {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError("");
    try {
      const result = await api<{ audio: string }>(
        `/debate/sessions/${encodeURIComponent(sessionId)}/turns/${encodeURIComponent(turnId)}/voice`,
        { method: "POST", body: {}, signal: controller.signal },
      );
      if (!controller.signal.aborted)
        setAudio(`data:audio/mpeg;base64,${result.audio}`);
    } catch (cause) {
      if (!controller.signal.aborted) setError(errorMessage(cause));
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  if (!available) return null;
  return (
    <View style={{ gap: 6 }}>
      {audio ? (
        <AudioPlayback uri={audio} playLabel="Play opponent voice" />
      ) : (
        <Action
          label={error ? "Retry voice" : "Load opponent voice"}
          icon="volume-2"
          busy={busy}
          onPress={() => void load()}
        />
      )}
      {!!error && (
        <Text accessibilityRole="alert" style={T.small}>
          {error}
        </Text>
      )}
      <Text style={[T.small, { fontSize: 11 }]}>Voice by Inworld</Text>
    </View>
  );
}
