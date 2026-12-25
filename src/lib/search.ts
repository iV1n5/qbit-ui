import type { SearchResult } from "@/api/types"
import { formatBytes } from "@/lib/format"

/** Something to add: a search result or a pasted magnet link. */
export interface TorrentSource {
  url: string
  /** The search plugin that found it, which may be needed to download `url`. */
  engine?: string
  /** A magnet link may have none, until the metadata arrives. */
  name?: string
  /** What a search result says about size, seeds and site. */
  summary?: string
}

export function sourceOfResult(r: SearchResult): TorrentSource {
  return {
    url: r.fileUrl,
    engine: r.engineName,
    name: r.fileName,
    summary: resultSummary(r, true),
  }
}

// Longer seasons are too rare to be worth more searches.
const LAST_EPISODE = 29

/**
 * The searches a pattern stands for. Sites match whole words, so "s01" or
 * "s01e0" don't find "s01e01": a season becomes itself (for the season packs)
 * and its episodes 01 to 29, and an episode missing its last digit becomes
 * the ten it can be ("s01e1" → e10 to e19). Anything else is searched as is.
 */
export function expandPattern(pattern: string) {
  const match = /(^|\s)(s\d\d)(?:(e)(\d?))?(?=\s|$)/i.exec(pattern)
  if (!match) return [pattern]
  const [found, space, season, e = "e", tens] = match
  const before = pattern.slice(0, match.index) + space + season
  const after = pattern.slice(match.index + found.length)

  const first = tens ? Number(tens) * 10 : 0
  const last = tens ? first + 9 : LAST_EPISODE
  const patterns = tens ? [] : [before + after]
  // There is no episode 00 to look for.
  for (let n = Math.max(first, 1); n <= last; n++) {
    patterns.push(`${before}${e}${String(n).padStart(2, "0")}${after}`)
  }
  return patterns
}

// Plugins send -1 for what the site doesn't say.
export function resultSize(r: SearchResult) {
  return r.fileSize >= 0 ? formatBytes(r.fileSize) : "?"
}

export function resultCount(n: number) {
  return n >= 0 ? String(n) : "?"
}

/** "thepiratebay.org" from the plugin's site URL. */
export function resultSite(r: SearchResult) {
  try {
    return new URL(r.siteUrl).host.replace(/^www\./, "")
  } catch {
    return r.engineName
  }
}

/** "1.23 GB · 45 seeds", plus the site if asked. */
export function resultSummary(r: SearchResult, withSite = false) {
  const parts = [resultSize(r), `${resultCount(r.nbSeeders)} seeds`]
  if (withSite) parts.push(resultSite(r))
  return parts.join(" · ")
}

/** Most seeders first; unknown counts (-1) last. */
export function compareResults(a: SearchResult, b: SearchResult) {
  return b.nbSeeders - a.nbSeeders
}
