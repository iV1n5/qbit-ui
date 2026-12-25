import type { Category } from "@/api/types"

/** What qBittorrent's folders are made of: its categories and default folder. */
export interface SaveTargets {
  categories: Record<string, Category>
  defaultSavePath: string
}

/**
 * Where a category's torrents go, as qBittorrent 5.3 computes it
 * (`SessionImpl::categorySavePath`): its own folder if it has one, relative
 * paths being inside the default folder; without one, a subfolder named after
 * it inside its parent's folder ("Films/HD" → <Films' folder>/HD) or inside
 * the default folder.
 */
export function categorySavePath(category: string, targets: SaveTargets): string {
  const { categories, defaultSavePath } = targets
  if (!category) return defaultSavePath
  let path = categories[category]?.savePath ?? ""
  let base = defaultSavePath
  if (!path) {
    const slash = category.lastIndexOf("/")
    path = category.slice(slash + 1)
    base = categorySavePath(slash >= 0 ? category.slice(0, slash) : "", targets)
  }
  if (!path) return base
  return isAbsolute(path) ? path : joinPath(base, path)
}

/**
 * A subfolder as typed, tidied: " Films / Nolan/ " → "Films/Nolan", "" when
 * empty. Undefined when a part is "." or "..", which would not be a subfolder.
 */
export function cleanSubfolder(text: string) {
  const parts = text
    .split("/")
    .map((part) => part.trim())
    .filter(Boolean)
  if (parts.some((part) => part === "." || part === "..")) return undefined
  return parts.join("/")
}

/**
 * What is being typed in a subfolder field: "Films/No" → the name "No" inside
 * "Films". `parent` is undefined where cleanSubfolder is.
 */
export function splitSubfolder(text: string) {
  const start = text.lastIndexOf("/") + 1
  return {
    parent: cleanSubfolder(text.slice(0, start)),
    name: text.slice(start).trim(),
  }
}

/** `path` inside `base`; either may be "" (`base` itself, or just `path`). */
export function joinSubfolder(base: string, path: string) {
  return base && path ? joinPath(base, path) : base || path
}

export function joinPath(base: string, path: string) {
  return `${base.replace(/[\\/]+$/, "")}/${path}`
}

/** "/data", "C:\data" or "\\server\data". */
function isAbsolute(path: string) {
  return /^(\/|[A-Za-z]:[\\/]|\\\\)/.test(path)
}
