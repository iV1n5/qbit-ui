import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import {
  fetchTitles,
  TitlesError,
  type MediaKind,
  type TitleRequest,
} from "@/api/titles"
import type { Torrent } from "@/api/types"

// The categories whose torrents get a clean title, and their subcategories
// ("Movies/4K"). Case, spaces, hyphens and underscores don't count: "Movies"
// and "movies", "TV Shows" and "tvshows" are the same.
const MEDIA_CATEGORIES: Partial<Record<string, MediaKind>> = {
  movies: "movie",
  tvshows: "tv",
}

function mediaKind(category: string) {
  const top = category.split("/")[0].toLowerCase().replace(/[\s_-]/g, "")
  return MEDIA_CATEGORIES[top]
}

// The season and episode code that ends a TV title: "S02E01", "S05E14–E15",
// "S01–S05". Gemini writes it in capitals, as release names do; the list
// shows it in lowercase ("Show s02e01").
const EPISODE_CODE = /(?<=\s)S\d{2,}[SE\d–-]*$/

function lowerEpisodeCode(title: string) {
  return title.replace(EPISODE_CODE, (code) => code.toLowerCase())
}

// Release name → title, so that each name is asked for once. A convenience,
// not a credential: localStorage is fine. Change the version when the prompt
// changes, to ask again.
const STORAGE_KEY = "qbit-ui:titles:v1"
// Names per request: the answer stays small and quick.
const BATCH_SIZE = 50
// After a failure that may pass: network, quota, Gemini busy, logged out.
const RETRY_MS = 60_000

type Titles = Record<string, string>

function readTitles(): Titles {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}")
    return stored && typeof stored === "object" ? (stored as Titles) : {}
  } catch {
    return {}
  }
}

function writeTitles(titles: Titles) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(titles))
  } catch {
    // Full or unavailable: the titles are asked for again next time.
  }
}

/**
 * Clean titles for the torrents in the movies and TV shows categories, from
 * Gemini (see api/titles.ts). Returns what to show for a torrent: its title,
 * or its name until the title arrives, if it never does, and for the other
 * categories.
 */
export function useTitles(torrents: Torrent[]) {
  const [titles, setTitles] = useState(readTitles)
  // Bumped to try again after a failure.
  const [attempt, setAttempt] = useState(0)
  // One request at a time; a new one starts when it ends.
  const busy = useRef(false)
  // Not configured (404) or refused (400): no use asking again until a reload.
  const off = useRef(false)
  // For dropping titles of torrents that are gone.
  const current = useRef(torrents)
  useEffect(() => {
    current.current = torrents
  }, [torrents])

  // The names to ask for, as a string: the effect below runs when they
  // change, not at every poll.
  const missing = useMemo(() => {
    const requests = new Map<string, TitleRequest>()
    for (const { name, category } of torrents) {
      const kind = mediaKind(category)
      if (kind && !(name in titles)) requests.set(name, { name, kind })
    }
    return JSON.stringify([...requests.values()])
  }, [torrents, titles])

  useEffect(() => {
    const requests = JSON.parse(missing) as TitleRequest[]
    if (requests.length === 0 || busy.current || off.current) return
    busy.current = true
    fetchTitles(requests.slice(0, BATCH_SIZE)).then(
      (found) => {
        busy.current = false
        const names = new Set(current.current.map((t) => t.name))
        setTitles((prev) => {
          const next: Titles = {}
          for (const [name, title] of Object.entries(prev)) {
            if (names.has(name)) next[name] = title
          }
          Object.assign(next, found)
          writeTitles(next)
          return next
        })
      },
      (err: unknown) => {
        busy.current = false
        console.warn("Clean titles:", err)
        if (err instanceof TitlesError && (err.status === 400 || err.status === 404)) {
          off.current = true
        } else {
          setTimeout(() => setAttempt((n) => n + 1), RETRY_MS)
        }
      }
    )
  }, [missing, attempt])

  return useCallback(
    (t: Torrent) => {
      const kind = mediaKind(t.category)
      const title = kind && titles[t.name]
      if (!title) return t.name
      return kind === "tv" ? lowerEpisodeCode(title) : title
    },
    [titles]
  )
}
