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

## YouTube Music: Google sign-in setup (once, about 5 minutes)
Halo signs in through your normal browser, so Google's own login page, passkeys and 2-step verification all work. Nothing is sent anywhere except Google.
1. console.cloud.google.com: create a project, then APIs & Services > Library > enable **YouTube Data API v3**.
2. OAuth consent screen: User type **External**. Add your Google account under **Test users**.
3. Credentials > Create credentials > OAuth client ID > Application type **Desktop app**. Download the JSON.
4. In Halo choose YouTube Music, paste the JSON (or the ID and secret), and press **Sign in with Google**. Google shows "unverified app": choose Advanced, then continue. This is normal for your own project.
5. **Important:** while the consent screen is in *Testing*, Google ends the sign-in every 7 days. To stop that, open OAuth consent screen > **Publish app** (it stays private to you; you can keep the unverified warning). If a session does expire, Halo asks you to sign in again with one click and remembers your credentials.
Limits: Google allows about 100 searches a day on the free quota. Songs that YouTube does not allow to be embedded are hidden automatically. The embedded player is not signed in to Google, so YouTube Premium's ad-free playback does not apply and ads may play.

## Music rooms (YouTube Music only)
1. Free project at supabase.com. Authentication > Providers: turn on Anonymous sign-ins.
2. SQL Editor: paste and run `supabase.sql`.
3. Project Settings > API: copy the project URL and the anon public key into Halo's Room tab, pick a username.
4. Add friends by username (they must accept). A friend's room then shows up under Rooms. Everyone hears the same song at the same moment.
Search from any song row with the ♪+ button, or "Add all" from a playlist. Members can add, reorder, and remove their own songs; the host removes anything and skips.
Every friend needs their own Halo with the same URL and key.

## Widgets panel (left)
Notes & Tasks, Next Up, and live Claude, ChatGPT, WhatsApp Web and Gmail. Each web app opens the first time you visit it, then stays loaded. They share one saved session in a separate store, so you stay signed in. They cannot reach Halo's Spotify/YouTube tokens.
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
