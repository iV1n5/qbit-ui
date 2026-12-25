import { useCallback, useEffect, useRef, useState } from "react"

import {
  ApiError,
  deleteSearch,
  deleteSearchOnUnload,
  errorMessage,
  getSearchResults,
  startSearch,
  stopSearch,
} from "@/api/client"
import type { SearchResult } from "@/api/types"
import { expandPattern } from "@/lib/search"

const POLL_INTERVAL_MS = 1000

// qBittorrent runs 5 searches at most, the official WebUI's included, and each
// one asks every site: leave some room, and don't hammer the sites.
const MAX_RUNNING = 3

interface SearchState {
  /** "running" while the plugins are still answering. */
  status: "idle" | "running" | "done"
  results: SearchResult[]
  /** qBittorrent searches finished, of those the pattern stands for. */
  finished: number
  total: number
  error: string | null
}

const IDLE: SearchState = {
  status: "idle",
  results: [],
  finished: 0,
  total: 0,
  error: null,
}

interface Job {
  stop: () => void
  /** Forgets the job and deletes its searches from qBittorrent. */
  discard: () => Promise<unknown>
  /** Deletes its searches as the page goes away. */
  unload: () => void
}

/**
 * One search at a time, which may be several for qBittorrent (see
 * expandPattern): a few run at once, the others wait, and their results are
 * put together without duplicates. `start` replaces the current one. Each
 * qBittorrent search is deleted once its results are here, or when replaced
 * or unmounted, since qBittorrent keeps them otherwise.
 */
export function useSearch() {
  const [state, setState] = useState(IDLE)
  const job = useRef<Job>(undefined)

  const start = useCallback(async (text: string) => {
    const cleared = job.current?.discard()
    const queue = expandPattern(text)
    const total = queue.length
    /** The searches in qBittorrent: id → how many of its results are here. */
    const running = new Map<number, number>()
    let discarded = false
    job.current = {
      stop: () => {
        queue.length = 0
        // The next poll takes their last results.
        for (const id of running.keys()) stopSearch(id).catch(ignore)
      },
      discard: () => {
        discarded = true
        return Promise.all([...running.keys()].map(forget))
      },
      unload: () => running.forEach((_, id) => deleteSearchOnUnload(id)),
    }
    setState({ ...IDLE, status: "running", total })

    const results: SearchResult[] = []
    const seen = new Set<string>()

    /** Starts what fits. */
    async function fill() {
      while (queue.length > 0 && running.size < MAX_RUNNING) {
        const pattern = queue[0]
        let id: number
        try {
          id = await startSearch(pattern)
        } catch (err) {
          // Too many searches, someone else's included: wait for ours to end.
          const full = err instanceof ApiError && err.status === 409
          if (full && running.size > 0) return
          throw err
        }
        // Replaced meanwhile: nobody will look at this one.
        if (discarded) return void forget(id)
        running.set(id, 0)
        // Stopped meanwhile: the queue is empty.
        if (queue.length === 0) stopSearch(id).catch(ignore)
        else queue.shift()
      }
    }

    /** Takes the new results, and drops the searches that have ended. */
    async function collect() {
      const pages = await Promise.all(
        [...running].map(async ([id, offset]) => ({
          id,
          offset,
          page: await getSearchResults(id, offset),
        }))
      )
      if (discarded) return
      for (const { id, offset, page } of pages) {
        for (const result of page.results) {
          if (seen.has(result.fileUrl)) continue
          seen.add(result.fileUrl)
          results.push(result)
        }
        if (page.status === "Running") {
          running.set(id, offset + page.results.length)
        } else {
          running.delete(id)
          void forget(id)
        }
      }
    }

    let error: string | null = null
    try {
      // The old searches count in qBittorrent's limit until they are gone.
      await cleared
      while (!discarded && (queue.length > 0 || running.size > 0)) {
        await fill()
        await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS))
        if (discarded) return
        await collect()
        if (discarded) return
        const finished = total - queue.length - running.size
        // The same array while nothing is new, so the list isn't sorted again.
        setState((s) => ({
          ...s,
          results:
            s.results.length === results.length ? s.results : [...results],
          finished,
        }))
      }
    } catch (err) {
      error = errorMessage(err)
    }
    if (discarded) return
    running.forEach((_, id) => void forget(id))
    running.clear()
    // Failed with nothing found: only the error, not "No results" too.
    const status = error && results.length === 0 ? "idle" : "done"
    setState((s) => ({ ...s, status, results: [...results], error }))
  }, [])

  const stop = useCallback(() => job.current?.stop(), [])

  useEffect(() => {
    // React cleanups don't run when the whole page goes away.
    const onPageHide = () => job.current?.unload()
    addEventListener("pagehide", onPageHide)
    return () => {
      removeEventListener("pagehide", onPageHide)
      void job.current?.discard()
    }
  }, [])

  return { ...state, start, stop }
}

/** Deleting a search stops it too. It may fail harmlessly: already gone. */
function forget(id: number) {
  return deleteSearch(id).catch(ignore)
}

function ignore() {}
