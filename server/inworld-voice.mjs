const failure = (status, message) =>
  Object.assign(new Error(message), { status, code: "debate_voice" });
const MAX_BYTES = 2 * 1024 * 1024;
export function createInworldVoice({
  key = process.env.INWORLD_API_KEY,
  voiceId = process.env.INWORLD_VOICE_ID || "Ashley",
  model = process.env.INWORLD_TTS_MODEL || "inworld-tts-2",
  voices = process.env.INWORLD_DEBATE_VOICES || "{}",
  fetchImpl = fetch,
  timeoutMs = 30000,
} = {}) {
  let mapping;
  try {
    mapping = typeof voices === "string" ? JSON.parse(voices) : voices;
  } catch {
    mapping = null;
  }
  const valid = (value) =>
    typeof value === "string" && /^[a-zA-Z0-9_-]{1,120}$/.test(value);
  const configured = Boolean(
    key &&
    valid(voiceId) &&
    valid(model) &&
    mapping &&
    typeof mapping === "object" &&
    !Array.isArray(mapping) &&
    Object.values(mapping).every(valid),
  );
  return {
    configured,
    async synthesize(text, opponentId) {
      if (!configured)
        throw failure(
          503,
          "Opponent voice is not configured yet. You can continue with the text reply.",
        );
      if (typeof text !== "string" || !text.trim() || text.length > 2000)
        throw failure(400, "This reply is not available as audio.");
      const abort = new AbortController(),
        timer = setTimeout(() => abort.abort(), timeoutMs);
      try {
        const response = await fetchImpl(
          "https://api.inworld.ai/tts/v1/voice",
          {
            method: "POST",
            signal: abort.signal,
            headers: {
              Authorization: `Basic ${key}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              text,
              voiceId: mapping[opponentId] || voiceId,
              modelId: model,
              audioConfig: { audioEncoding: "MP3" },
            }),
          },
        );
        if (!response.ok || !response.body)
          throw failure(
            502,
            "Voice could not load. Try again, or read the reply.",
          );
        const chunks = [];
        let size = 0;
        for await (const chunk of response.body) {
          size += chunk.length;
          if (size > MAX_BYTES * 1.5)
            throw failure(502, "Voice response was too large. Please retry.");
          chunks.push(Buffer.from(chunk));
        }
        const result = JSON.parse(Buffer.concat(chunks).toString());
        if (
          typeof result.audioContent !== "string" ||
          !/^[A-Za-z0-9+/]+={0,2}$/.test(result.audioContent)
        )
          throw failure(502, "Voice could not load. Please retry.");
        const bytes = Buffer.from(result.audioContent, "base64");
        if (
          bytes.length < 16 ||
          bytes.length > MAX_BYTES ||
          !(
            bytes.subarray(0, 3).toString() === "ID3" ||
            (bytes[0] === 255 && (bytes[1] & 224) === 224)
          )
        )
          throw failure(502, "Voice could not load. Please retry.");
        return bytes.toString("base64");
      } catch (error) {
        abort.abort();
        if (error.code === "debate_voice") throw error;
        throw failure(
          502,
          "Voice could not load. Try again, or read the reply.",
        );
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

export function installDebateVoice({
  app,
  wrap,
  service,
  db,
  limit,
  plans,
  voice = createInworldVoice(),
}) {
  // Small, temporary, owner-scoped cache. No voice recording is written to disk.
  const cache = new Map();
  app.get(
    "/api/debate/voice",
    wrap(async (_req, res) =>
      res.json({ provider: "inworld", available: voice.configured }),
    ),
  );
  app.post(
    "/api/debate/sessions/:id/turns/:turnId/voice",
    wrap(async (req, res) => {
      if (Object.keys(req.body || {}).length)
        throw failure(400, "Only saved opponent replies can be voiced.");
      const session = await service.get(req.userId, req.params.id);
      const turn = session.turns.find(
        (t) => t.id === req.params.turnId && t.speaker === "ai",
      );
      if (!turn) throw failure(404, "Opponent reply not found.");
      const key = `${req.userId}:${session.id}:${turn.id}`;
      for (const [id, entry] of cache)
        if (entry.expires < Date.now()) cache.delete(id);
      const send = (audio) =>
        res
          .set("Cache-Control", "no-store")
          .json({ provider: "inworld", mime: "audio/mpeg", audio });
      if (cache.has(key)) return send(cache.get(key).audio);
      if (!voice.configured)
        throw failure(
          503,
          "Opponent voice is not configured yet. You can continue with the text reply.",
        );
      const leaseName = `debate-voice:${req.userId}`;
      const lease = await db.acquireLease(leaseName, key, 45000);
      if (!lease)
        throw failure(
          409,
          "Voice is being prepared. Please try again in a moment.",
        );
      try {
        await limit(`debate-voice:${req.userId}`, 40, 86400000);
        await plans?.admitTts(req.userId, { resourceKey: turn.id, characters: turn.text.length });
        const audio = await voice.synthesize(turn.text, session.opponent.id);
        await service.get(req.userId, session.id); // Account/match may have been removed while generating.
        while (cache.size >= 24) cache.delete(cache.keys().next().value);
        cache.set(key, { audio, expires: Date.now() + 10 * 60000 });
        return send(audio);
      } finally {
        await db.releaseLease(leaseName, lease.token);
      }
    }),
  );
}
