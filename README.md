# Bios

Phone app for Kodi on the Raspberry Pi: browse (TMDb Helper + Trakt rows), search, seasons and
episodes, play on Kodi, remote control with touchpad, subtitle/audio picker, and a Marantz
receiver tab with sleep timer.

## How it fits together

- `kodi-addon/webinterface.bios/` is a tiny Kodi web interface add-on. Kodi serves it at
  `http://<kodi-ip>:8080/addons/webinterface.bios/`. It loads `app.js` and `style.css` from
  `https://bios.joranit.com/` (this repo, deployed by Dokploy) and falls back to its own
  bundled copy when that server is unreachable.
- `public/` is what Dokploy serves (nginx, see `Dockerfile` and `nginx.conf`).
- The page stays on Kodi's origin, so the app talks to Kodi's JSON-RPC same-origin.

## Updating

Edit `public/app.js` / `public/style.css`, push to `main`. Dokploy rebuilds (auto deploy),
then reload the app on the phone. The add-on never needs reinstalling for app changes.

Keep `kodi-addon/webinterface.bios/app.js` and `style.css` in sync with `public/` if you want
the offline fallback to be current too.
