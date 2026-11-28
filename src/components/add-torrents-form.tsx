import { useState } from "react"
import { LoaderCircle } from "lucide-react"

import { addErrorMessage, addTorrent } from "@/api/client"
import { FileTypeList, type TypedFile } from "@/components/file-type-list"
import { SaveLocationFields } from "@/components/save-location-fields"
import { Button } from "@/components/ui/button"
import {
  DialogBody,
  DialogClose,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { toast } from "@/components/ui/toast"
import { useSaveLocation } from "@/hooks/use-save-location"
import { useTorrentMetadata } from "@/hooks/use-torrent-metadata"
import { countFiles, fileType, NORMAL, SKIP } from "@/lib/files"
import { formatBytes } from "@/lib/format"
import type { TorrentSource } from "@/lib/search"
import { cn } from "@/lib/utils"

/** A file as it will be added, with what qBittorrent proposed for it. */
interface PlannedFile extends TypedFile {
  proposed: number
}

/**
 * The add dialog's content for several search results at once: one
 * category and subfolder for all, and their files together, grouped by
 * extension. To mount inside a dialog, with a `key` per set of sources.
 */
export function AddTorrentsForm({
  sources,
  onAdded,
}: {
  sources: TorrentSource[]
  onAdded: () => void
}) {
  const location = useSaveLocation()
  const metadata = useTorrentMetadata(sources)
  // The user's choices, per extension and per file (which wins). Kept apart so
  // that a file list arriving late follows what was chosen for its types.
  const [byType, setByType] = useState<Record<string, boolean>>({})
  const [byFile, setByFile] = useState<Record<string, boolean>>({})
  const [busy, setBusy] = useState(false)

  const torrents = sources.map((source, i) => {
    const { name, files, error } = metadata[i]
    const planned = files?.map((f): PlannedFile => {
      const key = `${i}:${f.index}`
      const type = fileType(f.name)
      return {
        ...f,
        key,
        type,
        proposed: f.priority,
        priority: choose(f.priority, byFile[key] ?? byType[type]),
      }
    })
    return {
      source,
      name: source.name ?? name ?? "Magnet link",
      error,
      files: planned,
      wanted: planned?.filter((f) => f.priority !== SKIP),
    }
  })
  // Without a file list yet, a torrent comes with all its files.
  const toAdd = torrents.filter((t) => !t.wanted || t.wanted.length > 0)
  const known = torrents.flatMap((t) => t.files ?? [])
  const wanted = known.filter((f) => f.priority !== SKIP)
  const fetching = torrents.filter((t) => !t.files && !t.error).length

  function changeType(type: string, wanted: boolean) {
    setByType((t) => ({ ...t, [type]: wanted }))
    // The whole group follows, including the files set one by one.
    setByFile((chosen) =>
      Object.fromEntries(
        Object.entries(chosen).filter(
          ([key]) => known.find((f) => f.key === key)?.type !== type
        )
      )
    )
  }

  async function handleAdd() {
    const options = location.options
    if (!options) return
    setBusy(true)
    const outcomes = await Promise.allSettled(
      toAdd.map((t) =>
        addTorrent(t.source.url, t.source.engine, {
          ...options,
          // Only if changed: for a torrent it already has, qBittorrent would
          // answer that with a 400 instead of a 409. In index order.
          filePriorities: t.files?.some((f) => f.priority !== f.proposed)
            ? t.files.map((f) => f.priority)
            : undefined,
        })
      )
    )
    setBusy(false)

    const failed = outcomes.flatMap((outcome, i) =>
      outcome.status === "rejected"
        ? [{ name: toAdd[i].name, reason: addErrorMessage(outcome.reason) }]
        : []
    )
    const added = toAdd.length - failed.length
    if (failed.length === 0) {
      toast.add({
        type: "success",
        title: added === 1 ? "Added 1 torrent" : `Added ${added} torrents`,
      })
    } else {
      toast.add({
        type: "error",
        title:
          added > 0
            ? `Added ${added} of ${toAdd.length} torrents`
            : "Could not add the torrents",
        description: `Not added: ${failed.map((f) => f.name).join(", ")}. ${[
          ...new Set(failed.map((f) => f.reason)),
        ].join(" ")}`,
      })
    }
    if (added > 0) {
      location.remember()
      onAdded()
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Add {sources.length} torrents</DialogTitle>
      </DialogHeader>

      <DialogBody>
        <SaveLocationFields location={location} />

        <section className="flex flex-col gap-2 text-sm">
          <h3 className="font-medium">Files by type</h3>
          {known.length > 0 && (
            <p className="text-muted-foreground tabular-nums">
              {wanted.length} of {countFiles(known.length)},{" "}
              {formatBytes(totalSize(wanted))}
            </p>
          )}
          {fetching > 0 && (
            <p className="flex items-center gap-2 text-muted-foreground">
              <LoaderCircle className="size-4 shrink-0 animate-spin" />
              Fetching {fetching === 1 ? "a file list" : `${fetching} file lists`}…
              A torrent added before its list comes with all its files.
            </p>
          )}
          {known.length > 0 && (
            <FileTypeList
              files={known}
              onTypeChange={changeType}
              onFileChange={(key, wanted) =>
                setByFile((chosen) => ({ ...chosen, [key]: wanted }))
              }
            />
          )}
        </section>

        <section className="flex flex-col gap-2 text-sm">
          <h3 className="font-medium">Torrents</h3>
          <ul className="divide-y rounded-lg border">
            {torrents.map((t) => (
              <li key={t.source.url} className="flex flex-col gap-0.5 px-3 py-2">
                <span
                  className={cn(
                    "line-clamp-2 wrap-anywhere",
                    t.wanted?.length === 0 && "text-muted-foreground"
                  )}
                >
                  {t.name}
                </span>
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
                  {t.error ? (
                    `No file list (${t.error}): all its files.`
                  ) : !t.files || !t.wanted ? (
                    <>
                      <LoaderCircle className="size-3 shrink-0 animate-spin" />
                      Fetching the file list…
                    </>
                  ) : t.wanted.length === 0 ? (
                    "No file chosen: it won't be added."
                  ) : (
                    `${t.wanted.length} of ${countFiles(t.files.length)} · ${formatBytes(totalSize(t.wanted))}`
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </DialogBody>

      <DialogFooter>
        <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
        <Button
          disabled={busy || !location.options || toAdd.length === 0}
          onClick={() => void handleAdd()}
        >
          Add {toAdd.length}
        </Button>
      </DialogFooter>
    </>
  )
}

/** A file's priority once the user's choice (if any) applies. */
function choose(proposed: number, wanted: boolean | undefined) {
  if (wanted === undefined) return proposed
  if (!wanted) return SKIP
  return proposed === SKIP ? NORMAL : proposed
}

function totalSize(files: { size: number }[]) {
  return files.reduce((sum, f) => sum + f.size, 0)
}
