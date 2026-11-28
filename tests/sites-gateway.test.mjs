import test from "node:test";
import assert from "node:assert/strict";
import { createSiteGateway } from "../worker/sites-gateway.mjs";

test("Sites gateway keeps app cookies and strips Sites identity before forwarding", async () => {
  let received;
  const gateway = createSiteGateway(async (url, init) => {
    received = { url, ...init };
    return Response.json({ ok: true }, { headers: { "set-cookie": "session=app-only; Secure; HttpOnly; Path=/" } });
  });
  const result = await gateway.fetch(new Request("https://example.chatgpt.site/api/me", {
    headers: { cookie: "session=app-only", "oai-authenticated-user-email": "private@example.test", "oai-sites-authorization": "Bearer private-sites-token", "cf-connecting-ip": "192.0.2.10" },
  }));
  assert.equal(received.url, "https://bridgingminds-tau.vercel.app/api/me");
  assert.equal(received.headers.get("origin"), "https://bridgingminds-tau.vercel.app");
  assert.equal(received.headers.get("cookie"), "session=app-only");
  assert.equal(received.headers.has("oai-authenticated-user-email"), false);
  assert.equal(received.headers.has("oai-sites-authorization"), false);
  assert.equal(received.headers.has("cf-connecting-ip"), false);
  assert.match(result.headers.get("set-cookie"), /HttpOnly/);
  assert.equal(result.headers.get("cache-control"), "private, no-store");
});
test("Sites gateway blocks foreign origins, keeps redirects on Sites and handles backend outages", async () => {
  const gateway = createSiteGateway(async () => new Response(null, { status: 302, headers: { location: "https://bridgingminds-tau.vercel.app/practice?mode=spin_speak" } }));
  assert.equal((await gateway.fetch(new Request("https://example.chatgpt.site/api/auth/guest", { method: "POST", headers: { origin: "https://foreign.example" } }))).status, 403);
  assert.equal((await gateway.fetch(new Request("https://example.chatgpt.site/"))).headers.get("location"), "https://example.chatgpt.site/practice?mode=spin_speak");
  const offline = createSiteGateway(async () => { throw new Error("private backend details"); });
  const response = await offline.fetch(new Request("https://example.chatgpt.site/api/me"));
  assert.equal(response.status, 502);
  assert.ok(!(await response.text()).includes("private backend details"));
});
