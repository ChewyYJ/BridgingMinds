# BridgingMinds on ChatGPT Sites

GitHub source: https://github.com/ChewyYJ/BridgingMinds

Site: https://bridgingminds.chewyj-24.chatgpt.site

The Sites deployment is a private HTTPS gateway for the complete application. It forwards the web export and API to the existing Node/Express service at https://bridgingminds-tau.vercel.app. Node-only media processing, PostgreSQL, private audio storage and Inworld sideband connections stay on that service; they are not ported to Workers.

`worker/sites-gateway.mjs` keeps the browser on one origin, retains app session cookies, checks incoming origins, and removes Sites identity and service credentials before calling the Node service. Dynamic pages and API responses are not shared-cacheable. Sites access is owner-private by default.

`npm run build` creates the Sites Worker artifact. `npm run build:web` remains the Expo web build used by Vercel. Rebuild and deploy the Vercel service when changing the application, then package and publish Sites when changing the gateway. Runtime credentials remain in protected environment settings, never in Git.
