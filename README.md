# Leyra

Leyra is a static, English-language Genshin Impact profile and build browser for Europe. Version 0.1.0 Alpha ships the interface with an empty data provider.

## Preview and hosting

Serve the parent directory of the checkout with `python3 -m http.server 3000` and visit `http://localhost:3000/Leyra/` when the checkout is named `Leyra`. GitHub Pages can serve the repository root from `main`. All assets are relative. Fragment routes work under the project subpath and can be reloaded without server rewrites.

## Frontend boundaries

- `js/app.mjs` handles navigation and browser interactions. List routes use `#players` and `#characters`. Detail routes use `#players/<public-id>`, `#characters/<catalogue-id>` and `#builds/<public-id>`.
- `js/views.mjs` renders public records and handles empty states. `js/data.mjs` provides the empty alpha implementation and directory filtering.
- Public player records use an opaque, letter-prefixed `id`, a visible `name`, and a four-digit string in `uidLastFour`. Profile records can supply showcase cards keyed by opaque build IDs. Build records supply character artwork, level, constellations, weapon, stat and talent pairs, and per-slot artifacts with main stat, substats, Crit Value, and set bonuses.
- The alpha uses a UID suffix for local search and can return multiple matches. Queries stay in memory and out of URLs. For future exact UID lookup, accept user-entered full UIDs at a server-side lookup boundary and return only public records and opaque IDs.

## Future backend work

Introduce an asynchronous provider for public catalogue, player, and build reads. Keep Enka Network access, Supabase database access with privileged credentials, full UID mappings, indexing and caching on the server. Restrict indexing to publicly shared European showcases and support refresh, removal and opt-out without mass UID enumeration.

Add Supabase Auth and Discord OAuth separately from guest browsing. Enable account controls and UID linking once identity verification is configured. Build history, comparisons, leaderboards and damage calculations can use separate read models when those features are ready.
