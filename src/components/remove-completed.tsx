import { useState } from "react"
import { BrushCleaning } from "lucide-react"

import { deleteTorrents, errorMessage } from "@/api/client"
import type { Torrent } from "@/api/types"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { toast } from "@/components/ui/toast"
import { compareDefault, isFinished } from "@/lib/torrents"

/**
 * The broom button: removes every finished torrent from the list, after
 * asking, and their files only if asked to. Desktop only (from `md` up), to
 * keep the phone header uncluttered.
 */
export function RemoveCompleted({
  torrents,
  onRemoved,
}: {
  torrents: Torrent[]
  onRemoved: () => void
}) {
  const finished = torrents.filter((t) => isFinished(t.state))
  // Taken when the dialog opens: what is listed is what gets removed, even
  // if another torrent finishes meanwhile.
  const [listed, setListed] = useState<Torrent[]>([])
  const [open, setOpen] = useState(false)
  // Off at every opening: deleting files must be chosen each time.
  const [deleteFiles, setDeleteFiles] = useState(false)

  function handleClick() {
    setListed([...finished].sort(compareDefault))
    setDeleteFiles(false)
    setOpen(true)
  }

  async function handleRemove() {
    setOpen(false)
    try {
      await deleteTorrents(
        listed.map((t) => t.hash),
        deleteFiles
      )
      toast.add({
        type: "success",
        title: removed(listed.length) + (deleteFiles ? " and their files" : ""),
      })
      onRemoved()
    } catch (err) {
      toast.add({
        type: "error",
        title: "Could not remove the torrents",
        description: errorMessage(err),
      })
    }
  }

  const label =
    finished.length > 0
      ? `Remove completed torrents (${finished.length})`
      : "No completed torrents to remove"
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="hidden md:inline-flex"
        aria-label={label}
        title={label}
        disabled={finished.length === 0}
        onClick={handleClick}
      >
        <BrushCleaning />
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        {/* Wider than the default, so that long names fit. */}
        <AlertDialogContent className="data-[size=default]:max-w-[calc(100%-2rem)] data-[size=default]:sm:max-w-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>
              Remove {listed.length === 1 ? "1 completed torrent" : `${listed.length} completed torrents`}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              They leave the list and stop seeding.{" "}
              {deleteFiles
                ? "Their downloaded files are deleted too."
                : "Their files stay on disk."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <ul className="max-h-60 divide-y overflow-y-auto rounded-lg border text-sm">
            {listed.map((t) => (
              <li key={t.hash} className="px-3 py-2 wrap-anywhere">
                {t.name}
              </li>
            ))}
          </ul>
          <Label>
            <Checkbox checked={deleteFiles} onCheckedChange={setDeleteFiles} />
            Also delete the downloaded files
          </Label>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => void handleRemove()}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

function removed(n: number) {
  return n === 1 ? "Removed 1 torrent" : `Removed ${n} torrents`
}
