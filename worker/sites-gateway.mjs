// Sites is the HTTPS entry point. Node-only API and media processing stay on
// the existing Vercel service, together with its private Supabase storage.
const UPSTREAM = "https://bridgingminds-tau.vercel.app";

export function createSiteGateway(fetchImpl = fetch) {
  return {
    async fetch(request) {
      const incoming = new URL(request.url);
      const origin = request.headers.get("origin");
      if (origin && origin !== incoming.origin) {
        return Response.json({ error: "This origin is not permitted." }, { status: 403 });
      }
      const target = new URL(incoming.pathname + incoming.search, UPSTREAM);
      const headers = new Headers(request.headers);
      // ChatGPT/Sites credentials and visitor identity belong only to Sites.
      for (const name of [...headers.keys()]) {
        if (/^(oai-|x-openai-|cf-|x-forwarded-)/i.test(name) || name === "host") headers.delete(name);
      }
      headers.set("origin", UPSTREAM);
      if (headers.has("referer")) headers.set("referer", UPSTREAM + "/");
      try {
        const response = await fetchImpl(target.href, {
          method: request.method,
          headers,
          body: ["GET", "HEAD"].includes(request.method) ? undefined : request.body,
          redirect: "manual",
          duplex: "half",
        });
        const outgoing = new Headers(response.headers);
        const location = outgoing.get("location");
        if (location) {
          const redirect = new URL(location, target);
          if (redirect.origin === UPSTREAM) outgoing.set("location", incoming.origin + redirect.pathname + redirect.search + redirect.hash);
        }
        outgoing.set("x-content-type-options", "nosniff");
        outgoing.set("referrer-policy", "same-origin");
        // API responses and authenticated pages must never become shared cache entries.
        if (incoming.pathname.startsWith("/api/") || outgoing.has("set-cookie") || outgoing.get("content-type")?.includes("text/html")) outgoing.set("cache-control", "private, no-store");
        return new Response(response.body, { status: response.status, statusText: response.statusText, headers: outgoing });
      } catch {
        return Response.json({ error: "BridgingMinds is temporarily unavailable. Please try again." }, { status: 502, headers: { "cache-control": "no-store" } });
      }
    },
  };
}
export default createSiteGateway();
