import { expect, test } from "@playwright/test";

test.use({
  channel: "chrome",
  viewport: { width: 390, height: 900 },
  reducedMotion: "reduce",
});
const base = process.env.E2E_WEB_URL || "http://localhost:3002";
const api = base.includes(":8081")
  ? "http://localhost:3001/api"
  : `${base}/api`;

test("live debate unlocks audio on click, recovers blocked playback, and follows audible turns", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const headers = { Origin: base };
  await page.request.post(`${api}/auth/guest`, { headers, data: {} });
  await page.request.patch(`${api}/me`, {
    headers,
    data: {
      displayName: "Audio regression",
      onboardingComplete: true,
      timezone: "Asia/Singapore",
      reducedMotion: true,
      consent: { recording: true },
    },
  });
  await page.route("**/api/debate/realtime", (route) =>
    route.fulfill({ json: { available: true, durationSeconds: 60 } }),
  );
  await page.route("**/api/debate/sessions/*/realtime/config", (route) =>
    route.fulfill({ json: { iceServers: [] } }),
  );
  await page.route("**/api/debate/sessions/*/realtime", (route) =>
    route.fulfill({
      json: {
        sdp: "v=0\r\n",
        endsAt: new Date(Date.now() + 60000).toISOString(),
        durationSeconds: 60,
      },
    }),
  );
  await page.route("**/api/debate/sessions/*/realtime/end", (route) =>
    route.fulfill({ json: {} }),
  );
  await page.addInitScript(() => {
    const state = {
      blocked: true,
      playing: false,
      energy: 0,
      primes: [] as boolean[],
      stopped: false,
      captureConstraints: null as MediaStreamConstraints | null,
      peer: null as any,
    };
    (window as any).__audioTest = state;
    HTMLMediaElement.prototype.play = function () {
      if (!this.srcObject) state.primes.push(navigator.userActivation.isActive);
      if (this.srcObject && state.blocked)
        return Promise.reject(
          new DOMException("Playback blocked", "NotAllowedError"),
        );
      return Promise.resolve();
    };
    class Peer {
      iceGatheringState = "complete";
      connectionState = "connected";
      localDescription: RTCSessionDescriptionInit | null = null;
      data = { readyState: "open", close() {}, onmessage: null as any };
      ontrack: any;
      constructor() {
        state.peer = this;
      }
      createDataChannel() {
        return this.data;
      }
      addTrack() {}
      close() {
        state.stopped = true;
      }
      async createOffer() {
        return { type: "offer", sdp: "v=0\r\n" };
      }
      async setLocalDescription(v: RTCSessionDescriptionInit) {
        this.localDescription = v;
      }
      async setRemoteDescription() {
        this.ontrack({
          track: { kind: "audio" },
          streams: [new MediaStream()],
        });
      }
      async getStats() {
        if (state.playing) state.energy += 0.1;
        return new Map([
          [
            "audio",
            {
              type: "inbound-rtp",
              kind: "audio",
              totalAudioEnergy: state.energy,
            },
          ],
        ]);
      }
    }
    Object.defineProperty(window, "RTCPeerConnection", { value: Peer });
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: async (constraints: MediaStreamConstraints) => {
        state.captureConstraints = constraints;
        return new MediaStream();
      },
    });
  });
  await page.goto(`${base}/tournament`);
  await page.getByTestId("start-debate-tournament").click();
  await page.getByTestId("spin-debate-side").click();
  await page.getByTestId("reveal-debate-question").click();
  await page
    .getByRole("button", { name: "Ready — start debate", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Start live debate", exact: true })
    .click();
  const enable = page.getByRole("button", {
    name: "Enable opponent audio",
    exact: true,
  });
  await expect(enable).toBeVisible();
  expect(await page.evaluate(() => (window as any).__audioTest.captureConstraints)).toEqual({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false, channelCount: 1 },
  });
  expect(await page.evaluate(() => (window as any).__audioTest.primes)).toEqual(
    [true],
  );
  await expect(page.locator("audio[data-debate-audio]")).toHaveCount(1);
  await page.evaluate(() => {
    (window as any).__audioTest.blocked = false;
  });
  await enable.click();
  await expect(enable).toHaveCount(0);
  await page.evaluate(() => {
    const s = (window as any).__audioTest;
    s.peer.data.onmessage({
      data: JSON.stringify({ type: "response.created" }),
    });
  });
  await expect(page.getByText(/is responding…/)).toBeVisible();
  await page.evaluate(() => {
    (window as any).__audioTest.playing = true;
  });
  await expect(page.getByText(/is speaking$/)).toBeVisible();
  await page.evaluate(() => {
    (window as any).__audioTest.peer.data.onmessage({
      data: JSON.stringify({ type: "response.done" }),
    });
  });
  await expect(page.getByText(/is speaking$/)).toBeVisible();
  await page.evaluate(() => {
    (window as any).__audioTest.playing = false;
  });
  await expect(
    page.getByText("Your turn—speak naturally", { exact: true }),
  ).toBeVisible();
  await page.evaluate(() => {
    (window as any).__audioTest.peer.data.onmessage({
      data: JSON.stringify({ type: "input_audio_buffer.speech_started" }),
    });
  });
  await expect(
    page.getByText("Listening to you…", { exact: true }),
  ).toBeVisible();
  await page.goto(base);
  await expect(page.locator("audio[data-debate-audio]")).toHaveCount(0);
  expect(errors).toEqual([]);
});
