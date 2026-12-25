# qbit-ui

A small, mobile-first web UI for [qBittorrent](https://www.qbittorrent.org/)
5.x, made for everyday use from a phone: see how downloads are going, start,
pause or delete them, choose which of their files to download, and add new
ones to a category (or a subfolder of it), from a search with qBittorrent's
plugins (one result or several at once, choosing their files by type) or from
a magnet link. Movies and TV shows can get clean titles, written by Gemini.
Settings and everything else stay in the official WebUI.

It is a personal project, built with React, TypeScript, Vite, Tailwind CSS and
shadcn/ui. The UI talks to the qBittorrent WebAPI through a same-origin proxy:
Vite's in development, Caddy in the Docker image. Light and dark themes follow
the system.

## Screenshots

The torrents shown are example data: open movies, Linux images, public domain
films and a freely shared TV series.

On a phone: the list, colored by state (swipe a row left to delete it), a
torrent's details in a bottom sheet, and a search for a whole season.

<p>
  <img src="docs/screenshots/mobile-list.png" alt="Downloads list on a phone" width="270">
  <img src="docs/screenshots/mobile-detail.png" alt="A torrent's details on a phone" width="270">
  <img src="docs/screenshots/mobile-search.png" alt="Searching for a season on a phone" width="270">
</p>

On a desktop: the sortable table (the broom removes the completed torrents
from the list), a torrent's details with its pieces and files, and adding a
search result to a category, in one of the folders it already has.

![Downloads table on a desktop](docs/screenshots/desktop-list.png)

<p>
  <img src="docs/screenshots/desktop-details.png" alt="A torrent's details and files on a desktop" width="380">
  <img src="docs/screenshots/add-torrent.png" alt="Adding a search result" width="440">
</p>

## Search

A search asks every plugin enabled in qBittorrent. Pick a result to add it, or
use "Select" to add several at once, choosing their files by type.

Most sites match whole words, so "s01" alone would miss "s01e01". A season or
an unfinished episode number is therefore searched episode by episode:

| Typed        | Searched                                          |
| ------------ | ------------------------------------------------- |
| `show s01`   | `show s01` (season packs), `show s01e01` to `e29` |
| `show s01e0` | `show s01e01` to `e09`                            |
| `show s01e1` | `show s01e10` to `e19`, and so on                 |

The results come in one list, without duplicates. qBittorrent runs at most
five searches at once and the UI uses three of them, so a whole season takes a
while: "Stop" keeps what has been found so far.

## Folders

A torrent goes to the folder of its category, or to a subfolder of it. The
"Subfolder" field suggests the folders already on the disk, at any depth
("Show/Season 1"), and "Saved to" says when the one typed is new: qBittorrent
creates it.

## Magnet links

The magnet button in the header adds a magnet link, with the same choice of
category, subfolder and files as a search result. Paste the link in the dialog
and it moves on by itself.

On https or localhost the UI reads the link from the clipboard, so there is
nothing to paste. Over plain http, the default of the deployment below,
browsers give pages no access to the clipboard.

## Clean titles

Torrents in the categories "Movies" and "TV Shows" (and their subcategories;
case, spaces, hyphens and underscores don't count, so "movies" and "tvshows"
too) can show a clean title in the list and the table instead of the release
name: `Blade.Runner.2049.2017.2160p.UHD.BluRay.x265-GROUP` becomes
"Blade Runner 2049 (2017)", `Doctor.Who.2005.S01E01.Rose.1080p.BluRay.x264`
becomes "Doctor Who (2005) s01e01". The details keep the full name. The two
category names are in `src/hooks/use-titles.ts`.

Google's Gemini writes the titles, so it needs an API key (from Google AI
Studio) and internet access, and the names of those torrents are sent to
Google. Each name is asked for once and remembered by the browser; until its
title arrives, or if Gemini can't be reached, the release name shows.
Without a key, nothing changes.

The key stays on the server: the UI posts to `/ai/titles`, and the proxy
(Vite in development, Caddy in the image) forwards that to Gemini, adding the
key. Caddy forwards it only for a browser logged in to qBittorrent. Set
`GEMINI_API_KEY` in `.env.local` for development, in `.env` for Docker (see
below).

## Development

Needs Node (current LTS) and a qBittorrent with the WebUI enabled.

```bash
npm install
echo "QBT_URL=http://<qbittorrent-host>:<port>" > .env.local
npm run dev
```

Open http://localhost:5173 and log in with your qBittorrent WebUI credentials.
The dev server proxies `/api/` to `QBT_URL`, taken from the environment or from
`.env.local` (not committed; default `http://localhost:8080`). For
[clean titles](#clean-titles), add `GEMINI_API_KEY=<key>` there too: without
the `VITE_` prefix, so that it stays out of the code sent to the browser.

Other scripts:

- `npm run build`: type-check and build the static site into `dist/`
- `npm run preview`: serve `dist/`, with the same proxy
- `npm run lint`: Oxlint

## Deployment (Docker)

The image builds the UI and serves it with Caddy, which also proxies `/api/` to
qBittorrent (`Dockerfile`, `Caddyfile`). `compose.yaml` runs it on the host of
qBittorrent, joined to the Docker network of the compose project that runs it.
The defaults fit qBittorrent running inside a [gluetun](https://github.com/qdm12/gluetun)
VPN container.

```bash
docker compose up -d --build
```

The UI is then at `http://<host>:8457`, plain http (see [HTTPS](#https) to
change that). Run the same command again after updating the code.

Optional settings, in a `.env` file next to `compose.yaml`:

| Variable         | Default                    | Meaning                                |
| ---------------- | -------------------------- | -------------------------------------- |
| `QBIT_UI_PORT`   | `8457`                     | Port of the UI on the host             |
| `QBT_URL`        | `http://gluetun:8456`      | qBittorrent as seen from the container |
| `QBT_NETWORK`    | `qbittorrent-vpn_default`  | Docker network shared with qBittorrent |
| `QBIT_UI_SCHEME` | `http`                     | `https` to serve the UI over https     |
| `QBIT_UI_CERTS`  | `./certs`                  | Directory with the certificate and key |
| `GEMINI_API_KEY` | (none)                     | Gemini API key, for clean titles       |
| `GEMINI_MODEL`   | `gemini-flash-lite-latest` | Gemini model that writes them          |

`docker network ls` shows the network names.

If qBittorrent bypasses authentication for localhost clients, do not run this
container in qBittorrent's network namespace (such as
`network_mode: service:gluetun`): its requests would come from 127.0.0.1 and
skip the login.

### HTTPS

With a certificate from a CA your devices trust (your own CA, for a LAN), the
UI can be served over https on the same port, which also lets it read magnet
links from the clipboard. Caddy never requests a certificate itself.

1. Put two PEM files in `certs/` next to `compose.yaml` (or in the directory
   named by `QBIT_UI_CERTS`). `certs/` is in `.gitignore` and `.dockerignore`.
   - `cert.pem`: the certificate, followed by its intermediate CA
     certificates, if any.
   - `key.pem`: its private key, unencrypted (`chmod 600 certs/key.pem`).
2. Add `QBIT_UI_SCHEME=https` to `.env`, then run
   `docker compose up -d --build`.
3. Open `https://<name>:8457`, with a name the certificate covers: a
   certificate does not cover an IP address unless it lists it. Plain http
   requests on the port are redirected to https.

The certificate must meet Apple's rules, also for a private CA, or Safari
rejects it: the name in the Subject Alternative Name, Extended Key Usage with
server authentication, an RSA key of at least 2048 bits or an ECDSA key, a
SHA-2 signature, and a validity of at most 825 days (398 days only applies to
publicly trusted CAs). On an iPhone, the root CA also needs full trust in
Settings → General → About → Certificate Trust Settings.

On renewal, replace the two files and run `docker compose restart qbit-ui`.

## License

Copyright (C) 2026 iV1n5

qbit-ui is free software, licensed under the [GNU Affero General Public
License](LICENSE), version 3 or, at your option, any later version
(`AGPL-3.0-or-later`). It comes with no warranty. If you let others use a
modified version over a network, you must offer them its source code.
