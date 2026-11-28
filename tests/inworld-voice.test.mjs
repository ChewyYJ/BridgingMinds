import test from "node:test";
import assert from "node:assert/strict";
import { createInworldVoice } from "../server/inworld-voice.mjs";
const audio = Buffer.concat([Buffer.from("ID3"), Buffer.alloc(32)]).toString(
  "base64",
);
test("Inworld uses configured model, opponent voice and unchanged Base64 credential", async () => {
  let sent;
  const voice = createInworldVoice({
    key: "test-base64-credential",
    voiceId: "Ashley",
    model: "inworld-tts-2",
    voices: { ari: "TestVoice" },
    fetchImpl: async (url, init) => {
      sent = { url, ...init };
      return Response.json({ audioContent: audio });
    },
  });
  assert.equal(
    await voice.synthesize("A saved opponent argument.", "ari"),
    audio,
  );
  assert.equal(sent.url, "https://api.inworld.ai/tts/v1/voice");
  assert.equal(sent.headers.Authorization, "Basic test-base64-credential");
  assert.deepEqual(JSON.parse(sent.body), {
    text: "A saved opponent argument.",
    voiceId: "TestVoice",
    modelId: "inworld-tts-2",
    audioConfig: { audioEncoding: "MP3" },
  });
});
test("missing config, invalid audio and provider errors fail without leaking secrets", async () => {
  await assert.rejects(
    createInworldVoice({ key: "" }).synthesize("hello", "ari"),
    { status: 503 },
  );
  assert.equal(
    createInworldVoice({ key: "x", voices: "invalid" }).configured,
    false,
  );
  for (const response of [
    new Response("private-provider-secret", { status: 401 }),
    Response.json({ audioContent: "not-mp3" }),
  ]) {
    const voice = createInworldVoice({
      key: "x",
      fetchImpl: async () => response,
    });
    await assert.rejects(
      voice.synthesize("hello", "ari"),
      (error) =>
        error.status === 502 &&
        !error.message.includes("private-provider-secret"),
    );
  }
  await assert.rejects(
    createInworldVoice({ key: "x" }).synthesize("x".repeat(2001), "ari"),
    { status: 400 },
  );
});
