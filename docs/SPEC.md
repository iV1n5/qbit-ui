# qbit-ui — functional spec (v0.1)

Scope: three things only — watch downloads (and start, stop or delete them),
search, add a search result with a category. Everything else stays in the
official WebUI.

## 0. Login

- Shown when any API call returns 403.
- Fields: username, password. `POST /api/v2/auth/login`.
- On success go back to the previous view. Logout in a menu (`auth/logout`).

## 1. Downloads (home view)

Purpose: keep an eye on the status of downloads at a glance.

### Data

- `GET /api/v2/sync/maindata?rid=N`, polled every ~2 s while the page is
  visible (stop polling when `document.hidden`). It returns diffs: keep a local
  store and merge `torrents`, remove `torrents_removed`, honour `full_update`.
- Fields used: `name`, `size`, `progress`, `dlspeed`, `upspeed`, `eta`,
  `state`, `category`, `save_path`, `added_on`, `num_seeds`, `num_complete`,
  `num_leechs`, `num_incomplete`, `ratio`, `popularity`.
- Global: `server_state.dl_info_speed`, `server_state.up_info_speed`, shown in
  the header on both layouts.

### Colors

Each state has a color, used for progress bars, the mobile ETA and the
desktop state dot: green downloading, orange waiting (stalled, queued,
metadata, checking, moving), blue finished, gray paused, red error.

### Clean titles

Torrents in the categories "Movies" and "TV Shows", and their subcategories
("Movies/4K"), show a clean title instead of the release name, in the list
and in the table (the table sorts by it; its tooltip has the full name). The
details, the delete confirmations and Remove completed keep the full name.
Case, spaces, hyphens and underscores in the category don't count, so
"movies" and "tvshows" qualify too.

- Movies: "Title (Year)", e.g. "Blade Runner 2049 (2017)".
- TV: "Show s02e01", "Show s02e01–e03", "Show s02" (a season),
  "Show s01–s05", "Show 2024-03-15" (a daily show). A year after the show's
  name stays: "Doctor Who (2005) s01e01". Gemini writes the code in
  capitals, as release names do; the UI lowers it.
- Anything else (not a movie or a show, or unclear): the name unchanged.

Release names vary too much for fixed rules, so Gemini writes the titles
(`gemini-flash-lite-latest` by default; structured JSON output, temperature
0). The names missing a title go in one request, 50 at most, one request at
a time; the answers are kept in localStorage (release name → title, only for
the torrents still in the list), so each name is asked for once. Until the
title arrives, and whenever Gemini fails, the release name shows. On a
failure it tries again after a minute; on 400 or 404 (no key) not until a
reload.

The browser never sees the API key: it posts to `/ai/titles`, and the proxy
forwards that to Gemini's `generateContent` with the key and the model.
Caddy does it only for a browser logged in to qBittorrent (`forward_auth` on
`app/version`), and sends Google neither the session cookie nor our
addresses. Without `GEMINI_API_KEY` the route answers 404.

### Actions

Start or Pause (whichever applies; Pause calls `torrents/stop`, named Pause
with a pause icon because a stop square reads as a checkbox) and Delete.
Delete asks for confirmation,
with "Also delete the downloaded files" (off by default).

### Mobile list

- Each row: **name** (max 2 lines, ellipsis) and **ETA**.
- A thin progress bar under the row (cheap, very informative).
- ETA rendering: error/missingFiles → "Error"; completed → "Done"; stopped
  (`stoppedDL`) → "Paused", like the Pause button; queued → "Queued";
  `eta >= 8640000` → "∞". Otherwise human
  format: "45 s", "12 min", "3 h 20 min", "2 d".
- Sort (default): downloading first by ETA ascending, then everything else by
  `added_on` descending. "Downloading" is any `*DL` state, as in the official
  WebUI's filter, so stopped and queued downloads follow the active ones.
- Tap a row → detail.
- Swipe a row left past ~100 px → the Delete confirmation (red "Delete"
  shows underneath while dragging). Vertical drags still scroll.

### Mobile detail (bottom sheet)

Name (full), size, progress %, availability, download speed, upload speed,
ETA, state, category, destination folder, seeds/peers, ratio, added on; the
files; the actions.

**Pieces bars**, beside progress and availability, as in the official
WebUI's General tab: `GET torrents/pieceStates` (per piece: 0 missing,
1 downloading, 2 downloaded) and `GET torrents/pieceAvailability` (per piece:
how many peers have it), refreshed every 5 s while open. Each pixel shows the
pieces falling in it: downloaded in blue, downloading in green. Availability
in blue, from faint (the least shared piece) to full (the most shared), empty
where no peer has the pieces. The scale is relative to the torrent's own range
because peers usually hold most pieces, and against zero the differences
don't show (the official WebUI's bar looks uniform for that reason). Under it,
the real range: "23–31 peers per piece". The number after availability is the
torrent's `availability` (full copies among peers, 3 decimals).

**Files** (`GET torrents/files?hash=`, refreshed every 5 s while open, as the
official WebUI): one row per file, sorted by path, without the folder they all
share. Each row: a checkbox (download it or not), the file name, its folder,
size and progress, and a priority picker: Do not download (0), Normal (1),
High (6), Maximum (7). Changes go to `POST torrents/filePrio` (`hash`, `id` =
file index, `priority`) and show at once; on failure a toast, and the list is
reloaded. A torrent can't drop files: "Do not download" is how a file is
removed. Before the metadata arrives the list is empty, and says so.

### Desktop

- Table: name, size, progress (bar + %), down speed, up speed, ETA, seeds,
  peers, ratio, popularity, category, state, and the actions. Sortable
  columns.
- Click a row → side panel (from the right) with the same detail as mobile.
- **Remove completed**: a broom button in the header, after the magnet one,
  in the Downloads view only. It removes from the list every finished
  torrent (the blue ones: a `*UP` state other than `checkingUP`):
  `torrents/delete` with all their hashes. Torrents being checked or moved
  and errored ones stay. It asks first, listing them with their full names,
  with "Also delete the downloaded files" (off at every opening, like the
  single Delete); what is listed is what goes, even if another one finishes
  meanwhile. Disabled when there are none. Not on phones, to keep the
  header light.
- No category filter for now.

## 2. Search

- One text field + "Search". No filters: always `plugins=enabled`,
  `category=all`.
- `POST /api/v2/search/start` (`pattern`, `plugins=enabled`, `category=all`)
  → `{id}`.
- Poll `GET /api/v2/search/results?id=..&offset=..` every ~1 s, appending new
  results, until its `status` says `Stopped`. Show a spinner while running
  and a "Stop" button (`search/stop`).
- **Seasons and partial episodes**: sites match whole words, so "s01" or
  "s01e0" would not find "s01e01". Such a word (two-digit season, anywhere in
  the text) becomes several searches: "s01" itself, for the season packs, and
  "s01e01" to "s01e29"; "s01e0" → e01 to e09; "s01e1" → e10 to e19, and so
  on. Longer seasons are ignored on purpose. Three run at a time
  (qBittorrent refuses a sixth with a 409, and the official WebUI's count
  too; on a 409 the rest wait for ours to end), the plain season first. The
  results go in one list, without duplicates (same `fileUrl`), with "3 of 30"
  while searching. Stop drops the waiting ones too.
- Each search is deleted from qBittorrent as soon as its results are here.
- Leaving the view keeps the search (query and results) for when you come
  back, also after an Add. When starting a new search: `search/delete`
  for the old ids, which stops them too (qBittorrent keeps searches, even
  across restarts). When the page itself goes away: `search/delete` by beacon.
- Results list: name, size, seeders (sorted by seeders, descending).
  Desktop: also leechers and source site.
- Tap a result → confirmation (section 3).
- **Several at once**: a "Select" button, left of the result count, shows a
  checkbox on every result; tapping a row then ticks it instead of opening
  it. The same button becomes "Add N" (with Cancel beside it) and opens the
  confirmation for all of them. A new search drops the selection.
- If no plugin is enabled, say so and point to the official WebUI
  (Search → Search plugins).

### Magnet links

- A magnet button in the header, after the views, so it is there from both.
- It reads the clipboard: with a magnet link in it, the dialog opens straight
  on the confirmation (section 3).
- Otherwise, the same dialog shows a focused field. Pasting a magnet link
  moves on to the confirmation by itself; anything else gets "That is not a
  magnet link."
- The browser only has a clipboard API on https and localhost, so over plain
  http (the default deployment) it is always the field. Registering a handler
  for `magnet:` links, so the browser opens them in this UI, needs https too;
  not done yet.

## 3. Add confirmation

- Shows: name, size, seeders, source site. A magnet link has only a name: its
  `dn`, or else the metadata's once it arrives, or else "Magnet link".
- **Category picker** from `GET /api/v2/torrents/categories`
  (`{name: {name, savePath}}`), plus "No category". Under the picker show the
  resolved destination folder, as the official WebUI computes it: the
  default save path (`app/preferences` → `save_path`) without a category;
  the category's `savePath`; or, when that is empty, the default save path
  plus `/<category name>`.
- **Subfolder** (optional), beside the category: a folder inside the
  category's one, which qBittorrent creates ("Saved to" shows the result).
  Folder names "." and ".." are refused. With a subfolder the add is sent as
  the official WebUI's manual mode: `autoTMM=false` and `savepath=<the full
  folder>`, still with the category. Such a torrent doesn't move if the
  category's folder changes later. The category folder is computed as
  qBittorrent 5.3 does: a relative `savePath` is inside the default save
  path, and a subcategory without one ("Films/HD") is a subfolder of its
  parent's folder.
- **Existing folders**: the subfolder field suggests the folders already in
  the category's one (`app/getDirectoryContent`, `mode=dirs`), on a tap or
  with its arrow button, narrowed while typing (any part of the name, case
  ignored). Once the text is the name of a folder, or ends with "/", it
  suggests the folders inside that one. The text stays free: when the folder
  doesn't exist, "Saved to" adds "(new folder)", so that a typo shows. The
  list is what is on the disk, so it includes the folders of the torrents
  themselves. If it can't be read there are no suggestions, and no error.
- Remember the last category used (localStorage is fine for this; it is a
  convenience, not a credential). Not the subfolder.
- "Add" → `POST /api/v2/torrents/add` with `urls=<fileUrl>`,
  `downloader=<engineName>`, `category=<name>`, `autoTMM=true`, as the 5.3
  WebUI does. `downloader` makes qBittorrent fetch .torrent URLs through the
  plugin that found them (some sites need it); magnet links are added
  directly, and a pasted one has no `downloader` at all. `autoTMM=true` is
  what makes the category's folder apply; without
  it the torrent goes to the default save path. 409 means nothing was added
  (e.g. already in the list).
- **Files**: on opening, `POST torrents/fetchMetadata` (`source=<fileUrl>`,
  `downloader=<engineName>`), asked again every second while it answers 202,
  as the official WebUI. Then the same file list as in the detail
  (checkboxes and priorities), with "N of M files, size". If changed, the
  priorities go to `torrents/add` as `filePriorities` (comma-separated, in
  file index order); left alone they are not sent, because for a torrent
  already in the list qBittorrent would answer them with a 400 instead of the
  409. For a magnet the list comes from peers and may never arrive: Add works
  without it (all files); with every file unticked it is disabled.
- After adding: toast "Added", go to Downloads.

### Several torrents

- Title "Add N torrents", then the same category and subfolder for all.
- **Files by type**: the files of every torrent together, grouped by
  extension (".mkv", ".srt", ".nfo"…, "No extension"), the biggest group
  first. Each group has a checkbox (all / none / some, shown as a dash) and
  "N files · size"; opening it lists its files, each with its folder and
  size and its own checkbox. No priorities here: a file is downloaded
  (Normal, or what qBittorrent proposed) or not.
- A choice made for a type also applies to file lists that arrive later, so
  unticking ".nfo" before a slow list arrives still skips its .nfo files.
  Changing a type's checkbox resets the choices made file by file in it.
- File lists are fetched all at once, as for one torrent. Until a torrent's
  list arrives it is added with all its files (said under the list).
- **Torrents**: each one with "N of M files · size", "Fetching the file
  list…", or "No file chosen: it won't be added" when all its files are
  unticked. "Add N" counts only the torrents that will be added.
- One `torrents/add` per torrent (each has its own `downloader` and
  `filePriorities`, which qBittorrent accepts only for a single URL), all at
  once. All added: toast "Added N torrents". Some failed: an error toast
  "Added K of N torrents" naming the others and why. If at least one was
  added, go to Downloads; otherwise stay in the dialog.

## Non-goals

Settings, RSS, trackers/peers management, renaming or moving files, creating
categories, torrent file upload, multiple servers. (Can be revisited later.)

## Open questions

1. ~~Downloads list: show everything, or hide completed torrents by default
   (with a toggle)?~~ Decided: show everything, no toggle (the default sort
   already puts downloads first).
2. ~~Desktop extras~~ Decided: start/stop and delete, on desktop and mobile;
   no category filter for now.
3. ~~Search: publication date?~~ Decided: no.
4. ~~Hostname for the deployed UI~~ Decided: no virtual host, the UI is
   reached by IP or a local DNS name plus its port (default 8457).
