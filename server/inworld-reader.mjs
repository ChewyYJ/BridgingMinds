const fail = (status, message) => Object.assign(new Error(message), { status });
const MAX_BYTES = 5 * 1024 * 1024;

export function createInworldReader({
  key = process.env.INWORLD_READING_API_KEY || process.env.INWORLD_API_KEY,
  voiceId = process.env.INWORLD_READING_VOICE_ID ||
    process.env.INWORLD_VOICE_ID ||
    "Ashley",
  model = process.env.INWORLD_TTS_MODEL || "inworld-tts-2",
  fetchImpl = fetch,
  timeoutMs = 45000,
} = {}) {
  const configured = Boolean(
    key &&
    /^[a-zA-Z0-9_-]{1,100}$/.test(voiceId || "") &&
    /^[a-zA-Z0-9_-]{1,100}$/.test(model),
  );
  const spokenText = (text) => model === "inworld-tts-2"
    ? `[Read aloud with a warm, confident tone, clear articulation, natural pauses at punctuation and expressive emphasis that suits the meaning.] ${text}`
    : text;
  return {
    configured,
    billedCharacters: (text) => spokenText(text).length,
    identity: `inworld:${voiceId}:${model}:expressive-reading-v1`,
    async synthesize(text) {
      if (!configured) throw fail(503, "Sample audio isn’t available yet.");
      if (typeof text !== "string" || !text.trim() || text.length > 1800)
        throw fail(400, "This passage is unavailable for sample reading.");
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetchImpl(
          "https://api.inworld.ai/tts/v1/voice",
          {
            method: "POST",
            headers: {
              Authorization: `Basic ${key}`,
              "Content-Type": "application/json",
              Accept: "application/json",
            },
            body: JSON.stringify({
              text: spokenText(text),
              voiceId,
              modelId: model,
              audioConfig: { audioEncoding: "MP3", speakingRate: 0.95 },
              ...(model === "inworld-tts-2"
                ? { deliveryMode: "BALANCED" }
                : {}),
            }),
            signal: controller.signal,
          },
        );
        if (!response.ok || !response.body)
          throw fail(502, "The sample couldn’t be prepared. Please try again.");
        if (Number(response.headers.get("content-length")) > MAX_BYTES * 1.5)
          throw fail(502, "The sample audio was too large. Please try again.");
        const chunks = [];
        let size = 0;
        for await (const chunk of response.body) {
          size += chunk.length;
          if (size > MAX_BYTES * 1.5)
            throw fail(
              502,
              "The sample audio was too large. Please try again.",
            );
          chunks.push(Buffer.from(chunk));
        }
        const result = JSON.parse(Buffer.concat(chunks).toString());
        if (
          typeof result.audioContent !== "string" ||
          !/^[A-Za-z0-9+/]+={0,2}$/.test(result.audioContent)
        )
          throw fail(502, "The sample couldn’t be prepared. Please try again.");
        const bytes = Buffer.from(result.audioContent, "base64");
        const mp3 =
          bytes.subarray(0, 3).toString() === "ID3" ||
          (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0);
        if (bytes.length < 16 || bytes.length > MAX_BYTES || !mp3)
          throw fail(
            502,
            "The sample audio could not be read. Please try again.",
          );
        return bytes;
      } catch (error) {
        controller.abort();
        // Provider bodies may contain account details; never expose or log them.
        if (error.status) throw error;
        throw fail(502, "The sample couldn’t be prepared. Please try again.");
      } finally {
        clearTimeout(timeout);
      }
    },
  };
}
