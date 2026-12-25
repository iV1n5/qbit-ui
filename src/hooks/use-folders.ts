import { useEffect, useRef, useState } from "react"

import { getFolders } from "@/api/client"

/**
 * The names of the folders inside each of `paths`, on qBittorrent's machine,
 * by path. Each path is listed once, when first asked for; it is missing from
 * the answer until then, and if it can't be listed.
 */
export function useFolders(paths: string[]) {
  const [found, setFound] = useState<Record<string, string[]>>({})
  const asked = useRef(new Set<string>())
  // The same paths in a new array are nothing new.
  const key = JSON.stringify(paths)

  useEffect(() => {
    for (const path of JSON.parse(key) as string[]) {
      if (asked.current.has(path)) continue
      asked.current.add(path)
      getFolders(path).then(
        (names) => setFound((f) => ({ ...f, [path]: names })),
        // Only a help for typing: no error shown, asked again if needed again.
        () => asked.current.delete(path)
      )
    }
  }, [key])

  return found as Record<string, string[] | undefined>
}
