import { useState } from "react"
import { LoaderCircle } from "lucide-react"

import { addErrorMessage, addTorrent } from "@/api/client"
import { AddTorrentsForm } from "@/components/add-torrents-form"
import { FileList } from "@/components/file-list"
import { SaveLocationFields } from "@/components/save-location-fields"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { toast } from "@/components/ui/toast"
import { useSaveLocation } from "@/hooks/use-save-location"
import { useTorrentMetadata } from "@/hooks/use-torrent-metadata"
import { SKIP } from "@/lib/files"
import { formatBytes } from "@/lib/format"
import type { TorrentSource } from "@/lib/search"

/**
 * Confirms adding one or more search results: category, the folder they will
 * end up in, and which files to download once qBittorrent has the lists.
 */
export function AddTorrentDialog({
  sources,
  open,
  onOpenChange,
  onAdded,
}: {
  /** Kept while the dialog closes, so it fades out with its content. */
  sources: TorrentSource[]
  open: boolean
  onOpenChange: (open: boolean) => void
  onAdded: () => void
}) {
  // Mounted at each opening: fresh categories, last category used.
  const key = sources.map((s) => s.url).join("\n")
  return (
    <Dialog open={open && sources.length > 0} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col sm:max-w-lg">
        {sources.length === 1 && (
          <AddTorrentForm key={key} source={sources[0]} onAdded={onAdded} />
        )}
        {sources.length > 1 && (
          <AddTorrentsForm key={key} sources={sources} onAdded={onAdded} />
        )}
      </DialogContent>
    </Dialog>
  )
}

/**
 * The dialog's content for one torrent (a search result or a magnet link),
 * to mount inside a dialog with a `key` per source.
 */
export function AddTorrentForm({
  source,
  onAdded,
}: {
  source: TorrentSource
  onAdded: () => void
}) {
  const location = useSaveLocation()
  const [metadata] = useTorrentMetadata([source])
  const name = source.name ?? metadata.name ?? "Magnet link"
  // The user's choices, over the priorities qBittorrent proposes.
  const [priorities, setPriorities] = useState<Record<number, number>>({})
  const [busy, setBusy] = useState(false)

  const files = metadata.files?.map((f) => ({
    ...f,
    priority: priorities[f.index] ?? f.priority,
  }))
  const wanted = files?.filter((f) => f.priority !== SKIP) ?? []

  async function handleAdd() {
    if (!location.options) return
    setBusy(true)
    try {
      await addTorrent(source.url, source.engine, {
        ...location.options,
        // Only if changed: for a torrent it already has, qBittorrent would
        // answer that with a 400 instead of the 409 explained below.
        // Files come in index order, as filePriorities wants them.
        filePriorities:
          Object.keys(priorities).length > 0
            ? files?.map((f) => f.priority)
            : undefined,
      })
      location.remember()
      toast.add({ type: "success", title: "Added", description: name })
      onAdded()
    } catch (err) {
      toast.add({
        type: "error",
        title: "Could not add the torrent",
        description: addErrorMessage(err),
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="wrap-anywhere">{name}</DialogTitle>
        {source.summary && <DialogDescription>{source.summary}</DialogDescription>}
      </DialogHeader>

      <DialogBody>
        <SaveLocationFields location={location} />

        <section className="flex flex-col gap-2 text-sm">
          <h3 className="font-medium">Files</h3>
          {metadata.error ? (
            <p className="text-muted-foreground">
              No file list ({metadata.error}): Add downloads them all.
            </p>
          ) : files === undefined ? (
            <p className="flex items-center gap-2 text-muted-foreground">
              <LoaderCircle className="size-4 shrink-0 animate-spin" />
              Fetching the file list… You can add it now and choose later.
            </p>
          ) : (
            <>
              <p className="text-muted-foreground tabular-nums">
                {wanted.length} of {files.length} files,{" "}
                {formatBytes(wanted.reduce((sum, f) => sum + f.size, 0))}
              </p>
              <FileList
                files={files}
                onChange={(index, priority) =>
                  setPriorities((p) => ({ ...p, [index]: priority }))
                }
              />
            </>
          )}
        </section>
      </DialogBody>

      <DialogFooter>
        <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
        <Button
          disabled={
            busy ||
            !location.options ||
            (files !== undefined && wanted.length === 0)
          }
          onClick={() => void handleAdd()}
        >
          Add
        </Button>
      </DialogFooter>
    </>
  )
}
