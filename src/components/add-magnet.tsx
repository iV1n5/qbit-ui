import { useRef, useState, type Ref } from "react"
import { Magnet } from "lucide-react"

import { AddTorrentForm } from "@/components/add-torrent-dialog"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { isMagnet, magnetFromClipboard, sourceOfMagnet } from "@/lib/magnet"

/**
 * The magnet button: takes a link, from the clipboard when the browser allows
 * it or else pasted in a field, then asks the usual add confirmation.
 */
export function AddMagnet({ onAdded }: { onAdded: () => void }) {
  const [open, setOpen] = useState(false)
  // Kept while the dialog closes, so it fades out with its content.
  const [magnet, setMagnet] = useState<string>()
  const field = useRef<HTMLInputElement>(null)

  function handleClick() {
    setMagnet(undefined)
    setOpen(true)
    void magnetFromClipboard().then((found) => {
      if (found) setMagnet(found)
    })
  }

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Add magnet link"
        title="Add magnet link"
        onClick={handleClick}
      >
        <Magnet />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        {/* The field gets the focus on touch too: on a phone, one tap to paste. */}
        <DialogContent
          className="flex max-h-[calc(100dvh-2rem)] flex-col sm:max-w-lg"
          initialFocus={field}
        >
          {magnet ? (
            <AddTorrentForm
              key={magnet}
              source={sourceOfMagnet(magnet)}
              onAdded={() => {
                setOpen(false)
                onAdded()
              }}
            />
          ) : (
            <MagnetField ref={field} onMagnet={setMagnet} />
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

/** Moves on by itself as soon as it holds a magnet link. */
function MagnetField({
  ref,
  onMagnet,
}: {
  ref: Ref<HTMLInputElement>
  onMagnet: (magnet: string) => void
}) {
  const [text, setText] = useState("")

  return (
    <>
      <DialogHeader>
        <DialogTitle>Add a magnet link</DialogTitle>
        <DialogDescription>
          Paste it here to choose its category and files.
        </DialogDescription>
      </DialogHeader>
      <Input
        ref={ref}
        aria-label="Magnet link"
        placeholder="magnet:?xt=urn:btih:…"
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        value={text}
        onChange={(e) => {
          if (isMagnet(e.target.value)) onMagnet(e.target.value.trim())
          else setText(e.target.value)
        }}
      />
      {text.trim() && (
        <p role="alert" className="text-sm text-destructive">
          That is not a magnet link.
        </p>
      )}
    </>
  )
}
