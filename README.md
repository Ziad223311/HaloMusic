# Halo
Halo is a nicer face for Spotify and YouTube Music. You sign in with your own account; Halo only talks to those services.

## Just using Halo
Choose Spotify or YouTube Music at the top left and press **Sign in**. That is all. (Spotify controls need Premium and Spotify open on a device.)

## Publishing Halo (do this once, then give people the app)
Halo needs to be registered once with each service, like any app. Put the public IDs in `config.json` (copy `config.example.json`), then run `npm run dist`. Users never see these IDs.
- **Spotify:** developer.spotify.com/dashboard > create app > redirect URI `http://127.0.0.1:8888/callback` > copy the Client ID into `spotifyClientId`. Apps start in development mode, which only allows people you add under User Management; wider release needs Spotify's approval.
- **Google / YouTube:** follow the steps below, then copy the client ID and secret into `googleClientId` and `googleClientSecret`. For a desktop app this secret is not confidential. Anyone outside your test users needs Google's verification of the YouTube permission.

A desktop remote for Spotify. Music plays in your Spotify app; Halo shows and controls it.

Needs: Node.js (LTS) and Spotify Premium.

1. At developer.spotify.com/dashboard create an app (Web API). Redirect URI: http://127.0.0.1:8888/callback
2. In this folder: npm install, then npm start
3. Paste the Client ID, press Connect, then play a song in Spotify.

Installer for your OS: npm run dist (output in dist/).
Friends: add their emails under User Management in the dashboard (5 users max).

## YouTube Music sign-in
Press **Sign in with Google**. Halo opens a private window of a browser you already have installed (Chrome, Edge, Brave, Vivaldi or Opera), because Google refuses to sign in inside embedded apps. Sign in there as usual (passkeys and 2-step verification work); Halo then copies the session across, closes that window and deletes its temporary profile. Your playlists and search appear. No keys, no setup.
While you sign in, the browser's debugging port is open on your own computer only (127.0.0.1, random port), and only for that window.
If you are signed out again after a few minutes or days, press Sign in once more. If it keeps happening, or you have none of those browsers, use the official route below.
This uses YouTube Music the same way its website does, with your own signed-in session. It is unofficial, so YouTube can change things and break it, and it is outside YouTube's terms for apps. Because your session is used, YouTube Premium (no ads, full catalog) can apply to playback.

### Optional: the official route (needs a Google Cloud project)
Put `googleClientId` and `googleClientSecret` in `config.json` and Halo uses Google's official YouTube API instead. Steps: enable YouTube Data API v3 in Google Cloud, create an OAuth client of type Desktop app, add your friends as Test users, and Publish the app to avoid 7-day sign-outs. Limits: about 100 searches a day, and ads in the embedded player.

## Music rooms (YouTube Music only)
1. Free project at supabase.com. Authentication > Providers: turn on Anonymous sign-ins.
2. SQL Editor: paste and run `supabase.sql`.
3. Project Settings > API: copy the project URL and the anon public key into Halo's Room tab, pick a username.
4. Add friends by username (they must accept). A friend's room then shows up under Rooms. Everyone hears the same song at the same moment.
Search from any song row with the ♪+ button, or "Add all" from a playlist. Members can add, reorder, and remove their own songs; the host removes anything and skips.
Every friend needs their own Halo with the same URL and key.

## Widgets panel (left)
Notes & Tasks, Next Up, and live Claude, ChatGPT, WhatsApp Web and Gmail. Click the small handle on the panel's right edge to expand it (click again to shrink), or drag the handle to any width; Left/Right arrow keys resize it too. Halo remembers the size. Each web app opens the first time you visit it, then stays loaded. They share one saved session in a separate store, so you stay signed in. They cannot reach Halo's Spotify/YouTube tokens.
Some sites block sign-in inside embedded apps (Google often shows "this browser may not be secure"). The ↗ button opens the site in your normal browser.

## Build the .exe (Windows)
1. Install Node.js LTS from nodejs.org.
2. Open a terminal in this folder: `npm install`
3. Fill in `config.json` first if you want people to just press Sign in (see "Publishing Halo").
4. `npm run dist:win`
The installer and a no-install portable .exe appear in the `dist` folder. Build on Windows for a Windows .exe.

## Get the .exe from GitHub (no building on your PC)
1. Copy `config.example.json` to `config.json` and fill in your IDs. For a private friends-only project it is fine to commit this file.
2. Create a GitHub repo and upload this folder (GitHub Desktop is easiest; include the hidden `.github` folder).
3. Repo > Actions > "Build Windows app" > Run workflow. After about 5 minutes, open the finished run and download **Halo-windows** at the bottom.
4. For a download page for your friends: create a tag (`git tag v1.0.0`, `git push origin v1.0.0`) or draft a Release. The .exe attaches itself.
Optional: if you would rather keep IDs out of the repo, add them as Actions secrets named `SPOTIFY_CLIENT_ID`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` instead and skip step 1.
Friends: add each friend's email under Test users (Google) and User Management (Spotify), or they cannot sign in.
