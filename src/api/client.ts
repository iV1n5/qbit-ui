// The only module that talks to qBittorrent. URLs are relative: the UI is
// served from the same origin as the WebAPI (Vite proxy in dev, Caddy in
// production), so the browser sends qBittorrent's session cookie by itself.

import type {
  Category,
  MainData,
  SearchPlugin,
  SearchResults,
  TorrentFile,
  TorrentMetadata,
} from "@/api/types"

const BASE = "/api/v2"

/** qBittorrent answered with a non-2xx status. */
export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = "ApiError"
    this.status = status
  }
}

async function request(path: string, init?: RequestInit): Promise<Response> {
  // Live data: never answer from the browser cache.
  const res = await fetch(`${BASE}/${path}`, { cache: "no-store", ...init })
  if (!res.ok) {
    throw new ApiError(res.status, (await res.text()) || res.statusText)
  }
  return res
}

/** A short description of a failed call, for the UI. */
export function errorMessage(err: unknown) {
  if (err instanceof ApiError) {
    if (err.status === 401) {
      return "Request rejected (HTTP 401): check how the proxy rewrites Host, Origin and Referer."
    }
    return `Request failed (HTTP ${err.status}): ${err.message}`
  }
  // What fetch() throws when the server can't be reached.
  if (err instanceof TypeError) return "Cannot reach the server."
  return String(err)
}

function post(path: string, form: Record<string, string> = {}) {
  return request(path, { method: "POST", body: new URLSearchParams(form) })
}

async function getJson<T>(path: string, init?: RequestInit) {
  return (await (await request(path, init)).json()) as T
}

/** Throws ApiError 401 on wrong credentials, 403 if this IP is banned. */
export async function login(username: string, password: string) {
  await post("auth/login", { username, password })
}

export async function logout() {
  await post("auth/logout")
}

/**
 * Changes since the response with this `rid` (0: everything). Like every
 * endpoint but login, it throws ApiError 403 when logged out.
 */
export function getMainData(rid: number, signal?: AbortSignal) {
  return getJson<MainData>(`sync/maindata?rid=${rid}`, { signal })
}

export async function startTorrent(hash: string) {
  await post("torrents/start", { hashes: hash })
}

export async function stopTorrent(hash: string) {
  await post("torrents/stop", { hashes: hash })
}

/** Empty until the torrent's metadata has been downloaded. */
export function getTorrentFiles(hash: string) {
  return getJson<TorrentFile[]>(`torrents/files?hash=${hash}`)
}

/** Per piece: 0 missing, 1 downloading, 2 downloaded. Empty without metadata. */
export function getPieceStates(hash: string) {
  return getJson<number[]>(`torrents/pieceStates?hash=${hash}`)
}

/** Per piece: how many connected peers have it. */
export function getPieceAvailability(hash: string) {
  return getJson<number[]>(`torrents/pieceAvailability?hash=${hash}`)
}

/** Priority 0 means "do not download". 409: no metadata yet. */
export async function setFilePriority(
  hash: string,
  indexes: number[],
  priority: number
) {
  await post("torrents/filePrio", {
    hash,
    id: indexes.join("|"),
    priority: String(priority),
  })
}

/** `deleteFiles`: also delete the downloaded data. */
export async function deleteTorrents(hashes: string[], deleteFiles: boolean) {
  await post("torrents/delete", {
    hashes: hashes.join("|"),
    deleteFiles: String(deleteFiles),
  })
}

export interface AddOptions {
  /** "" for none. */
  category: string
  /**
   * An absolute folder, which turns automatic torrent management off, as in
   * the official WebUI's manual mode. Without it, automatic management puts
   * the torrent in its category's folder.
   */
  savePath?: string
  /** One per file in index order, only once fetchMetadata has the files (else 400). */
  filePriorities?: number[]
}

/**
 * Adds a search result or a magnet link, as the official WebUI does: `engine`
 * lets qBittorrent download a .torrent URL through the plugin that found it.
 * 409: nothing was added (e.g. the torrent is already there).
 */
export async function addTorrent(
  url: string,
  engine: string | undefined,
  { category, savePath, filePriorities }: AddOptions
) {
  await post("torrents/add", {
    urls: url,
    category,
    ...(savePath
      ? { autoTMM: "false", savepath: savePath }
      : { autoTMM: "true" }),
    ...(engine && { downloader: engine }),
    ...(filePriorities && { filePriorities: filePriorities.join(",") }),
  })
}

/** Why addTorrent failed, for the UI. */
export function addErrorMessage(err: unknown) {
  return err instanceof ApiError && err.status === 409
    ? "qBittorrent refused it: it may already be in the list."
    : errorMessage(err)
}

/**
 * Gets a torrent's file list before adding it. For a magnet the files come
 * from peers, so it may take a while, or never come: `pending` (HTTP 202)
 * means ask again.
 */
export async function fetchMetadata(source: string, engine?: string) {
  const res = await post("torrents/fetchMetadata", {
    source,
    ...(engine && { downloader: engine }),
  })
  return {
    pending: res.status === 202,
    metadata: (await res.json()) as TorrentMetadata,
  }
}

export function getCategories() {
  return getJson<Record<string, Category>>("torrents/categories")
}

/** Where torrents without a category go. */
export async function getDefaultSavePath() {
  return (await getJson<{ save_path: string }>("app/preferences")).save_path
}

/**
 * The names of the folders directly inside `path` (absolute, on qBittorrent's
 * machine), in no order; none if it doesn't exist. A POST, though it only
 * reads: in a GET, qBittorrent 5.3 takes a "+" in the path for a space.
 */
export async function getFolders(path: string) {
  try {
    const res = await post("app/getDirectoryContent", {
      dirPath: path,
      mode: "dirs",
    })
    const paths = (await res.json()) as string[]
    return paths.map((p) => p.slice(p.lastIndexOf("/") + 1))
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return []
    throw err
  }
}

export function getSearchPlugins() {
  return getJson<SearchPlugin[]>("search/plugins")
}

/** Starts a search on every enabled plugin; returns its id. */
export async function startSearch(pattern: string) {
  const res = await post("search/start", {
    pattern,
    plugins: "enabled",
    category: "all",
  })
  return ((await res.json()) as { id: number }).id
}

/** The results found from `offset` on, and whether the search still runs. */
export function getSearchResults(id: number, offset: number) {
  return getJson<SearchResults>(`search/results?id=${id}&offset=${offset}`)
}

export async function stopSearch(id: number) {
  await post("search/stop", { id: String(id) })
}

/** qBittorrent keeps every search, even across restarts, until it is deleted. */
export async function deleteSearch(id: number) {
  await post("search/delete", { id: String(id) })
}

/**
 * deleteSearch while the page goes away (reload, closed tab): a beacon is
 * still sent then, where a fetch could be cancelled. Running searches stop too.
 */
export function deleteSearchOnUnload(id: number) {
  navigator.sendBeacon(
    `${BASE}/search/delete`,
    new URLSearchParams({ id: String(id) })
  )
}
