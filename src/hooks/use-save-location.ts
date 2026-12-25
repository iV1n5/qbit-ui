import { useEffect, useState } from "react"

import { getCategories, getDefaultSavePath, type AddOptions } from "@/api/client"
import { useFolders } from "@/hooks/use-folders"
import {
  categorySavePath,
  cleanSubfolder,
  joinSubfolder,
  splitSubfolder,
  type SaveTargets,
} from "@/lib/save-path"

// A convenience, not a credential: localStorage is fine.
const LAST_CATEGORY_KEY = "qbit-ui:last-category"

/**
 * Where torrents about to be added will go: a category (the last one used to
 * begin with) and an optional subfolder of its folder, which qBittorrent
 * creates if it isn't there; the existing ones are suggested. Categories are
 * loaded once, when the hook mounts.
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
  const path = base && joinSubfolder(base, folder ?? "")
  const { suggestions, isNew } = useSubfolders(base, subfolder)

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
    /** Existing subfolders matching what is typed, to complete it. */
    suggestions,
    /** The subfolder doesn't exist yet: qBittorrent will create it. */
    isNew,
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

/**
 * The folders inside `base` that can complete `text`: those in the folder
 * being typed in whose name contains the last part and, once that is the name
 * of a folder, the ones inside it too.
 */
function useSubfolders(base: string | undefined, text: string) {
  const { parent, name } = splitSubfolder(text)
  // Where the whole subfolder is, to know if it exists: for "Films/", unlike
  // `parent`, that is `base`.
  const whole = splitSubfolder(cleanSubfolder(text) ?? "")

  const parentPath =
    base && parent !== undefined ? joinSubfolder(base, parent) : undefined
  const wholePath =
    base && whole.name ? joinSubfolder(base, whole.parent ?? "") : undefined
  const found = useFolders(
    [parentPath, wholePath].filter((p) => p !== undefined)
  )
  const siblings = parentPath ? found[parentPath] : undefined
  const exactPath =
    parentPath && name && siblings?.includes(name)
      ? joinSubfolder(parentPath, name)
      : undefined
  const inside = useFolders(exactPath ? [exactPath] : [])

  const wanted = name.toLowerCase()
  const suggestions = [
    ...(siblings ?? [])
      .filter((n) => n !== name && n.toLowerCase().includes(wanted))
      .map((n) => joinSubfolder(parent ?? "", n)),
    ...((exactPath && inside[exactPath]) || []).map((n) =>
      joinSubfolder(joinSubfolder(parent ?? "", name), n)
    ),
  ].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))

  const isNew =
    wholePath !== undefined && found[wholePath]?.includes(whole.name) === false
  return { suggestions, isNew }
}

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
