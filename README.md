# Leyra · Beyond your build.

Leyra is a non-commercial, English-language Genshin Impact showcase for profiles worldwide. [GitHub Pages](https://leyraindex.github.io/) publishes from `main` at the repository root. Jekyll excludes the Edge Function, migration, and test files from the website.

## Develop and verify

- Serve the checkout with `python3 -m http.server 3000` and open `http://localhost:3000/`. Navigation uses fragments and assets use relative paths.
- Run `node --test tests/*.test.mjs` to test Enka normalization, UID masking, asset fallbacks, CV ratings, ranking ties, and incomplete builds.
- The production Edge Function accepts the published site origin. Use a locally deployed function and set `LEYRA_ORIGIN=http://localhost:3000` for end-to-end development. Point `js/api.mjs` at the local function in your working copy.
- The catalogue follows Enka's documented static metadata. No exact game patch is advertised. Icons are fetched from Enka on demand. The branded PNG card includes build information using local canvas drawing and omits third-party artwork.

## Supabase deployment

The production project is `rtofktdkjdblvwozdwil`. From the project root, use `supabase link --project-ref rtofktdkjdblvwozdwil`, review and apply pending migrations with `supabase db push`, then use `supabase functions deploy leyra --use-api`. Run these commands with an authorized Supabase CLI session. The function uses a guest HTTP endpoint with server-side validation, throttling, and service-only database privileges. Keep all secrets in Supabase. `LEYRA_ID_SECRET` may be configured as a stable private HMAC key before indexing starts. If omitted, the current server-side service-role key supplies the HMAC key. Changing the effective HMAC key invalidates existing opaque links and opt-out mappings.

## Showcase lifecycle

1. A visitor explicitly submits a supported nine- or ten-digit Genshin UID. The UID is used only in the request body and in the server-to-Enka lookup. The server derives opaque IDs using a keyed HMAC and keeps only the last four digits alongside sanitized snapshot data.
2. Enka's TTL controls when another upstream request is permitted and how long a snapshot is visible. Database cleanup deletes expired snapshots and associated builds. No player polling, bulk discovery, or long-term archive runs. Refreshing requires re-entering the UID.
3. Rankings only include valid five-artifact builds from active snapshots. Ties use SQL competition ranking. Top percentage is rank divided by the full eligible population, rounded up to one decimal place. Search does not change the population within the selected server. Global is the default.
4. Use **Request removal** on a profile to submit it for review. In the Supabase SQL editor, review `public.leyra_removal_requests`. After verifying ownership or eligibility outside the guest endpoint, run `select public.leyra_approve_removal('<opaque-profile-id>');` to remove the snapshot and prevent re-import.

Enka documents caching by TTL. Verify retention and redistribution permission with Enka before enabling a long-term archive. Discord sign-in uses Supabase PKCE. The Leyra root URL must be in Supabase’s redirect allowlist. Genshin UID linking requires a future ownership verification flow.

[Enka API documentation](https://github.com/EnkaNetwork/API-docs) · [Supabase Edge Function settings](https://supabase.com/docs/guides/functions/function-configuration)

The browser loads the pinned Supabase SDK from `js/vendor/supabase.mjs`. To update it, install the exact new version, copy the package's UMD build and LICENSE, and append `export default supabase;` to the JavaScript file.

Enka Tooltips v2 and Project Amber run in an opaque sandboxed frame with a restricted Content Security Policy. The frame receives only game item IDs and levels. The published embed instructions do not identify an exact supported game patch.

UID region mapping follows verified Genshin prefixes. Nine-digit prefixes 1–3 are mainland official, 5 is Bilibili, 6 is America, 7 is Europe, 8 is Asia, and 9 is TW/HK/MO. Ten-digit prefix 18 is Asia. Enka determines whether a specific account or showcase can be retrieved.

Profile statistics and character friendship are optional Enka fields. The Theater card shows Enka's numeric mode when a named difficulty mapping cannot be verified. Enka's public API guide covers TTL caching and rate limits. Its published privacy policy describes Enka's own practices. Neither source confirms permission for Leyra to retain and publicly redistribute identifiable showcases indefinitely, so this release keeps TTL-bound retention.

[Enka cache guidance](https://github.com/EnkaNetwork/API-docs/blob/master/api.md#before-you-request) · [Enka privacy policy](https://enka.network/privacy-policy)

The signed-in account menu stores an opaque showcase shortcut and an optional header-name preference in the current user's Supabase account. The shortcut grants no ownership privileges. Refresh Showcase requests the UID again and uses the existing manual import cooldown.
