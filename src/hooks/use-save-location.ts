import { useEffect, useState } from "react"

import { getCategories, getDefaultSavePath, type AddOptions } from "@/api/client"
import {
  categorySavePath,
  cleanSubfolder,
  joinPath,
  type SaveTargets,
} from "@/lib/save-path"

// A convenience, not a credential: localStorage is fine.
const LAST_CATEGORY_KEY = "qbit-ui:last-category"

/**
 * Where torrents about to be added will go: a category (the last one used to
 * begin with) and an optional subfolder of its folder, which qBittorrent
 * creates. Categories are loaded once, when the hook mounts.
 */
export function useSaveLocation() {
  const [category, setCategory] = useState(readLastCategory)
  const [subfolder, setSubfolder] = useState("")
  const [targets, setTargets] = useState<SaveTargets>()

  useEffect(() => {
    // On failure the picker just offers "No category".
    Promise.all([getCategories(), getDefaultSavePath()]).then(
      ([categories, defaultSavePath]) =>
        setTargets({ categories, defaultSavePath }),
      () => {}
    )
  }, [])

  const categories = targets?.categories ?? {}
  // The remembered category may have been deleted since.
  const chosen = category in categories ? category : ""
  const folder = cleanSubfolder(subfolder)
  const base = targets && categorySavePath(chosen, targets)
  const path = base !== undefined && folder ? joinPath(base, folder) : base

  // A subfolder needs the category's folder, to give qBittorrent the full path.
  const ready = folder !== undefined && (!folder || path !== undefined)
  const options: AddOptions | undefined = ready
    ? { category: chosen, savePath: folder ? path : undefined }
    : undefined

  return {
    categories: Object.keys(categories).sort((a, b) => a.localeCompare(b)),
    category: chosen,
    setCategory,
    subfolder,
    setSubfolder,
    /** The subfolder has a "." or ".." in it. */
    invalid: folder === undefined,
    /** The folder the files will be in; undefined until the categories load. */
    path,
    /** For addTorrent; undefined while that can't be known (or is invalid). */
    options,
    /** Makes this category the next one proposed. */
    remember: () => writeLastCategory(chosen),
  }
}

export type SaveLocation = ReturnType<typeof useSaveLocation>

// Storage can be unavailable (e.g. private browsing): then nothing is remembered.
function readLastCategory() {
  try {
    return localStorage.getItem(LAST_CATEGORY_KEY) ?? ""
  } catch {
    return ""
  }
}

function writeLastCategory(category: string) {
  try {
    localStorage.setItem(LAST_CATEGORY_KEY, category)
  } catch {
    // not remembered
  }
}
