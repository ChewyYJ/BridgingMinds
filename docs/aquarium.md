# Aquarium

My Space keeps Avatar and replaces the Room destination with Aquarium. `/aquarium` is the new route; saved `/room` links render the aquarium. Existing room APIs, furniture ownership and layouts are retained and included in account exports.

## Experience

- One starter Sunrise guppy and one set of river stones, provisioned once.
- Nine fish species and eight decoration types, each rendered from an individual transparent pixel-art PNG in `assets/aquarium/generated-v1`. Jellyfish (450 Coins) and pufferfish (350 Coins) are the premium glowing collectibles. The asset manifests record the built-in image-generation prompts. No flattened mockup, asset service or new dependency.
- Independently swimming fish, gentle fin/body movement, pauses and direction changes. Feeding draws fish to food. Animations stop when the page/app is hidden, a sheet is open, or reduced motion is enabled.
- Names, collection/display selection, a 12-visible-fish limit, and a 100-owned-instance limit per category. Extra purchased fish go safely to the collection when the tank is full.
- Fish and decoration shops share the existing Home CoinBalance component, economy account and ledger. Purchases are server-priced, account-locked, atomic and replay-safe. Pending purchase request IDs survive refresh; definitive rejected requests remain cancellable.
- Decoration editing supports pointer/touch dragging, arrow buttons for keyboard and assistive access, flipping, front/back layers, putting away, Save and Cancel. Normalized coordinates retain arrangements across sizes. Drafts are account-scoped and persist locally; stale saves preserve the draft and offer an explicit refresh.

## Care and growth rules

Basic feeding costs no Coins and is accepted at most once every six hours. Repeating it grants no growth or currency. Wellbeing becomes “Ready for some care” after three days without a practice receipt or feeding; fish never die or disappear. Feeding or an eligible practice restores wellbeing.

Each fish records the count of eligible practice receipts at acquisition. Growth is the difference between that baseline and the current count of existing positive-Coin receipts for daily_practice, read_aloud, read_reflect and ai_debate. These receipts already enforce completion identity, source deduplication and daily caps. Five additional eligible completions advance one stage, up to four stages. There is no client-accessible growth/reward endpoint. Older completions do not grow newly acquired fish; visits, feeding and duplicate completion retries do not count.

## Storage and deployment

SQLite applies `AQUARIUM_SCHEMA` automatically at startup. Before deploying this branch with PostgreSQL, apply `supabase/migrations/202611280001_aquarium.sql` using the established migration workflow. It adds a private, RLS-enabled `mindgarden.aquarium_profiles` table; it does not change legacy room tables or convert any purchases. Aquarium purchase receipts live in the existing Coin ledger with activity type `aquarium_purchase`. Account export includes aquarium state/receipts; account deletion cascades.

No new environment variables, native modules or dependencies are needed. Music, algae and full 3D rendering are deferred.

## Checks

```sh
npm run lint
npm run typecheck
node --test tests/aquarium.test.mjs tests/aquarium-api.test.mjs
EXPO_NO_DOTENV=1 EXPO_PUBLIC_API_URL='' npm run build:web
node --test tests/aquarium.browser.mjs
```

The browser journey uses an isolated temporary database and synthetic guest account; it never funds a real account. It verifies movement, names, purchase recovery after a failed network request, shared balances, feeding, dragging, saved layout after refresh, responsive widths and reduced motion. Screenshots are generated into `artifacts/aquarium/`. Native iOS/Android device behaviour and hosted PostgreSQL concurrency require their own deployment/device checks.
