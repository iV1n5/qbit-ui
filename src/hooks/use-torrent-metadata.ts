import { useEffect, useState } from "react"

import { errorMessage, fetchMetadata } from "@/api/client"
import { NORMAL, type FileItem } from "@/lib/files"
import type { TorrentSource } from "@/lib/search"

// How often the official WebUI asks again while the metadata is on its way.
const RETRY_MS = 1000

export interface TorrentMetadata {
  name?: string
  files?: FileItem[]
  error: string | null
}

const PENDING: TorrentMetadata = { error: null }

/**
 * The names and files of torrents about to be added, in the order of
 * `sources`, all fetched at once. They stay undefined while qBittorrent gets
 * them (from the peers, for a magnet), which may never end.
 */
export function useTorrentMetadata(sources: TorrentSource[]) {
  const [found, setFound] = useState<Record<string, TorrentMetadata>>({})
  // The same sources in a new array must not start everything again.
  const key = JSON.stringify(sources.map((s) => [s.url, s.engine]))

  useEffect(() => {
    let cancelled = false
    const timers = new Set<ReturnType<typeof setTimeout>>()
    const list = JSON.parse(key) as [string, string | undefined][]

    async function load(url: string, engine: string | undefined) {
      try {
        const { pending, metadata } = await fetchMetadata(url, engine)
        if (cancelled) return
        if (pending || !metadata.info) {
          const timer = setTimeout(() => {
            timers.delete(timer)
            void load(url, engine)
          }, RETRY_MS)
          timers.add(timer)
          return
        }
        const { info } = metadata
        setFound((f) => ({
          ...f,
          [url]: {
            name: info.name,
            files: (info.files ?? []).map((file, index) => ({
              index,
              name: file.path,
              size: file.length,
              // qBittorrent pre-skips files matching its excluded-names filter.
              priority: file.priority ?? NORMAL,
            })),
            error: null,
          },
        }))
      } catch (err) {
        if (!cancelled) {
          setFound((f) => ({ ...f, [url]: { error: errorMessage(err) } }))
        }
      }
    }

    for (const [url, engine] of list) void load(url, engine)
    return () => {
      cancelled = true
      timers.forEach(clearTimeout)
    }
  }, [key])

  return sources.map((s) => found[s.url] ?? PENDING)
}
