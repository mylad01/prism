# Prism

Liquid-glass music player for the web. Free music from Audius — no account, no ads, no skip limits. Optional Spotify import brings your likes and playlists in and matches them to playable tracks.

## Features

- Trending + search (Audius, free and legal)
- Full-screen player: visualizers (5 styles), seek, shuffle, repeat, speed, sleep timer
- Art-color theming + 8 theme presets (theme engine in `app/lib/theme.ts`)
- Favorites, recently played, queue, playlists, "Enhance" suggestions
- Offline playback: played tracks are cached; "⤓ Save offline" pre-caches the current track
- Crossfade + 3-band equalizer
- Share card, PWA install
- Spotify likes/playlists import with fuzzy matching to playable tracks
- Desktop layout (two-column shell, floating player card)

## Run locally

```bash
cd app
npm install
npm run dev
```

Open http://localhost:3000.

## Environment variables (optional)

| Variable | Required | Purpose |
|---|---|---|
| `SPOTIFY_CLIENT_ID` | no | Enables Spotify import |
| `SPOTIFY_CLIENT_SECRET` | no | Token exchange for Spotify import |

Get them at [developer.spotify.com](https://developer.spotify.com/dashboard). Notes: Development Mode apps are capped at 5 users, and since February 2026 the app owner must hold Spotify Premium. Without these vars everything else works; the import page shows a "Connect" state.

## Deploy to Vercel

1. Push this repo to GitHub.
2. Import it at vercel.com — set **Root Directory** to `app`.
3. Add the two env vars above (optional).
4. Deploy.

Audio is proxied server-side through `/api/stream` (range-request aware). On the free Hobby tier, serverless function timeouts apply; if long streams are cut off, raise `maxDuration` on that route.
