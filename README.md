# Leyra · Beyond your build.

Leyra is a non-commercial, English-language Genshin Impact showcase for profiles worldwide. [GitHub Pages](https://leyraindex.github.io/) publishes from `main` at the repository root. Jekyll excludes the Edge Function, migration, and test files from the website.

## Develop and verify

- Serve the checkout with `python3 -m http.server 3000` and open `http://localhost:3000/`. Navigation uses fragments and assets use relative paths.
- Run `node --test tests/*.test.mjs` to test Enka normalization, UID masking, asset fallbacks, CV ratings, card rendering, ranking ties, and incomplete builds.
- The production Edge Function accepts the published site origin. Use a locally deployed function and set `LEYRA_ORIGIN=http://localhost:3000` for end-to-end development. Point `js/api.mjs` at the local function in your working copy.
- The catalogue follows Enka's documented static metadata. No exact game patch is advertised. Icons are fetched from Enka on demand. Personal build cards use the stored showcase and official Enka-hosted artwork. The 2400-pixel-wide PNG renders locally and includes artwork when cross-origin export is available.

## Supabase deployment

The production project is `rtofktdkjdblvwozdwil`. From the project root, use `supabase link --project-ref rtofktdkjdblvwozdwil`, review and apply pending migrations with `supabase db push`, then use `supabase functions deploy leyra --use-api`. Run these commands with an authorized Supabase CLI session. The function uses a guest HTTP endpoint with server-side validation, throttling, and service-only database privileges. Keep all secrets in Supabase. `LEYRA_ID_SECRET` may be configured as a stable private HMAC key before indexing starts. If omitted, the current server-side service-role key supplies the HMAC key. Changing the effective HMAC key invalidates existing opaque links and opt-out mappings.

## Showcase lifecycle

1. A visitor submits a supported UID on first import. The server derives an opaque profile ID and encrypts the full UID for future manual lookups. The encrypted value is stored in a service-role-only private schema. Public responses include only the last four digits.
2. **Refresh Profile** uses the stored UID and updates the profile and upserts newly received complete builds through a single transaction after a successful Enka response. The last successful snapshot stays available while waiting or after an error. For an older profile missing its UID, the server verifies the re-entered UID against the existing opaque ID before saving it.
3. Enka’s TTL and existing rate limits control repeat requests. Leyra retains snapshots until removal. No automated refresh or UID discovery runs. The scheduled job only deletes expired rate-limit rows.
4. Use **Request removal** on a profile to submit it for review. In the Supabase SQL editor, review `public.leyra_removal_requests`. After verifying ownership or eligibility, run `select public.leyra_approve_removal('<opaque-profile-id>');` to remove the snapshot, delete its encrypted UID and block re-import.

`LEYRA_UID_SECRET` may be configured as a dedicated encryption secret before storing UIDs. Otherwise the server derives a separate encryption key from the existing Leyra ID secret or service-role key using HKDF. Keep the effective secret stable or re-encrypt stored UIDs before rotation. Discord sign-in uses Supabase PKCE, and showcase shortcuts do not grant ownership privileges.

Public leaderboards are temporarily disabled by `js/features.mjs`. The ranking views, route code, and database functions remain available for a future release. Restoring them requires redeploying both the frontend and Edge Function and restoring the navigation link.

[Enka API documentation](https://github.com/EnkaNetwork/API-docs) · [Supabase Edge Function settings](https://supabase.com/docs/guides/functions/function-configuration)

The browser loads the pinned Supabase SDK from `js/vendor/supabase.mjs`. To update it, install the exact new version, copy the package's UMD build and LICENSE, and append `export default supabase;` to the JavaScript file.

Enka Tooltips v2 and Project Amber run in an opaque sandboxed frame with a restricted Content Security Policy. The frame receives only game item IDs and levels. The published embed instructions do not identify an exact supported game patch.

UID region mapping follows verified Genshin prefixes. Nine-digit prefixes 1–3 are mainland official, 5 is Bilibili, 6 is America, 7 is Europe, 8 is Asia, and 9 is TW/HK/MO. Ten-digit prefix 18 is Asia. Enka determines whether a specific account or showcase can be retrieved.

Profile statistics and character friendship are optional Enka fields. The Theater card uses the reported numeric mode when a named difficulty mapping cannot be verified. Enka's API guidance allows clients to prevent repeat requests until the TTL runs out. Leyra applies this cooldown to manually requested refreshes.

[Enka cache guidance](https://github.com/EnkaNetwork/API-docs/blob/master/api.md#before-you-request) · [Enka privacy policy](https://enka.network/privacy-policy)

The signed-in account menu keeps the optional header-name preference in Supabase Auth. Legacy shortcut IDs remain in existing account metadata for migration and grant no privileges. My Profile and Refresh Showcase use the verified primary account.

## Saved builds

Successful refreshes retain each character’s latest imported build and mark builds outside the current showcase as retained. Current Builds is a browser-local display preference. Named snapshots start private and copy stored gear and stats at save time. Only the currently verified creator can manage a snapshot. Unlinking hides the snapshots until that creator re-verifies ownership. Approved showcase removal and account deletion delete affected snapshots.

Run `tests/saved-builds.sql` as a database admin against the migrated database to exercise persistence, ownership, visibility and deletion with rollback-only fixtures.

## Ownership and privacy

Each Leyra account can verify up to five Genshin accounts and choose one primary account. Leyra checks a one-time in-game signature code through Enka and stores verification privately. Unlinking drops ownership and its public badge. Removing a showcase also deletes public snapshot records and its encrypted UID. The opt-out keeps only the opaque profile ID and can be lifted by a verified owner through a fresh, intentional import.

Account deletion requires a Discord session created in the last ten minutes and a typed confirmation. Auth deletion removes the account, sessions, preferences, verification challenges, and ownership links. A pending deletion preserves the user's original showcase choice for retries. Public showcase opt-outs survive account deletion.
