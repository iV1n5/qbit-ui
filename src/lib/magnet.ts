import type { TorrentSource } from "@/lib/search"

/** Whether the text is a magnet link, spaces around it aside. */
export function isMagnet(text: string) {
  return /^magnet:\?(.*&)?xt=urn:/i.test(text.trim())
}

export function sourceOfMagnet(url: string): TorrentSource {
  const query = new URLSearchParams(url.slice(url.indexOf("?") + 1))
  return { url, name: query.get("dn") || undefined }
}

/**
 * The magnet link in the clipboard, if there is one and the browser lets us
 * read it. Browsers offer the clipboard only on https and localhost, so over
 * plain http this finds nothing. Call it from a click: Safari refuses
 * otherwise.
 */
export async function magnetFromClipboard() {
  try {
    const text = await navigator.clipboard?.readText()
    return text && isMagnet(text) ? text.trim() : undefined
  } catch {
    return undefined // refused by the viewer or the browser
  }
}
