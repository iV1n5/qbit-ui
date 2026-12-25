import { useEffect, useMemo, useState, type FormEvent } from "react"
import { ListChecks, LoaderCircle, Plus } from "lucide-react"

import { getSearchPlugins } from "@/api/client"
import { AddTorrentDialog } from "@/components/add-torrent-dialog"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useSearch } from "@/hooks/use-search"
import {
  compareResults,
  resultCount,
  resultSite,
  resultSize,
  resultSummary,
  sourceOfResult,
  type TorrentSource,
} from "@/lib/search"
import { cn } from "@/lib/utils"

/**
 * Searches with qBittorrent's plugins; picking a result offers to add it.
 * "Select" shows checkboxes to add several results at once, and then turns
 * into the button that adds them.
 * Keep it mounted (hidden) to keep the last search between visits.
 */
export function SearchView({ onAdded }: { onAdded: () => void }) {
  const search = useSearch()
  const [pluginsEnabled, setPluginsEnabled] = useState<boolean>()
  // Results by id (see below); undefined when not selecting.
  const [checked, setChecked] = useState<number[]>()
  // What the dialog adds, kept while it closes so that it fades out with
  // its content.
  const [adding, setAdding] = useState<TorrentSource[]>([])
  const [dialogOpen, setDialogOpen] = useState(false)

  // Results only get appended, so their index is a stable id.
  const results = useMemo(
    () =>
      search.results
        .map((result, id) => ({ id, result }))
        .sort((a, b) => compareResults(a.result, b.result)),
    [search.results]
  )

  useEffect(() => {
    // On failure this stays unknown: searching still works, or says why.
    getSearchPlugins().then(
      (plugins) => setPluginsEnabled(plugins.some((p) => p.enabled)),
      () => {}
    )
  }, [])

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const pattern = String(new FormData(event.currentTarget).get("pattern"))
    if (!pattern.trim()) return
    // The ids are about to mean other results.
    setChecked(undefined)
    void search.start(pattern.trim())
  }

  function open(sources: TorrentSource[]) {
    setAdding(sources)
    setDialogOpen(true)
  }

  function toggle(id: number) {
    setChecked((c) =>
      c?.includes(id) ? c.filter((other) => other !== id) : [...(c ?? []), id]
    )
  }

  /** A tap on a result: adds it, or (de)selects it while selecting. */
  function pick(id: number) {
    if (checked) toggle(id)
    else open([sourceOfResult(search.results[id])])
  }

  if (pluginsEnabled === false) {
    return (
      <p className="mx-auto mt-16 max-w-sm px-4 text-center text-sm text-muted-foreground">
        No search plugin is enabled. Enable some in qBittorrent's official
        WebUI, under Search → Search plugins.
      </p>
    )
  }

  const count = results.length
  const selecting = checked !== undefined
  return (
    <>
      <form onSubmit={handleSubmit} className="flex gap-2 p-4">
        <Input
          name="pattern"
          type="search"
          enterKeyHint="search"
          placeholder="Search torrents"
          aria-label="Search torrents"
          autoComplete="off"
          required
        />
        {search.status === "running" ? (
          <Button type="button" variant="outline" onClick={search.stop}>
            Stop
          </Button>
        ) : (
          <Button type="submit">Search</Button>
        )}
      </form>

      {/* "Select" turns into "Add N" in the same place, on the left. */}
      <div className="flex min-h-9 items-center gap-2 px-4 pb-2">
        {count > 0 &&
          (checked ? (
            <>
              <Button
                size="sm"
                disabled={checked.length === 0}
                onClick={() =>
                  open(
                    // In the list's order.
                    results
                      .filter(({ id }) => checked.includes(id))
                      .map(({ result }) => sourceOfResult(result))
                  )
                }
              >
                <Plus />
                Add {checked.length}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setChecked(undefined)}
              >
                Cancel
              </Button>
            </>
          ) : (
            <Button variant="outline" size="sm" onClick={() => setChecked([])}>
              <ListChecks />
              Select
            </Button>
          ))}
        <p
          role="status"
          className="flex min-w-0 flex-1 items-center justify-end gap-2 text-right text-sm text-muted-foreground"
        >
          {search.status === "running" && (
            <>
              <LoaderCircle className="size-4 shrink-0 animate-spin" />
              Searching…
              {/* A season or a partial episode takes many searches. */}
              {search.total > 1 &&
                ` ${search.finished} of ${search.total}${count > 0 ? " ·" : ""}`}
              {count > 0 && ` ${count} results`}
            </>
          )}
          {search.status === "done" &&
            (count > 0 ? `${count} results` : "No results.")}
          {search.error && (
            <span className="text-destructive">{search.error}</span>
          )}
        </p>
      </div>

      {count > 0 && (
        <>
          <ul className="divide-y border-t md:hidden">
            {results.map(({ id, result }) => {
              const content = (
                <span className="flex min-w-0 flex-col gap-1">
                  <span className="line-clamp-2 text-sm wrap-anywhere">
                    {result.fileName}
                  </span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {resultSummary(result)}
                  </span>
                </span>
              )
              const row = "flex w-full gap-3 px-4 py-3 text-left active:bg-muted"
              return (
                <li key={id}>
                  {/* While selecting, a tap anywhere on the row ticks its box. */}
                  {selecting ? (
                    <label className={cn(row, "items-start")}>
                      <Checkbox
                        className="mt-0.5"
                        checked={checked.includes(id)}
                        onCheckedChange={() => toggle(id)}
                        aria-label={`Select ${result.fileName}`}
                      />
                      {content}
                    </label>
                  ) : (
                    <button type="button" onClick={() => pick(id)} className={row}>
                      {content}
                    </button>
                  )}
                </li>
              )
            })}
          </ul>

          <div className="hidden md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  {selecting && (
                    <TableHead>
                      <span className="sr-only">Selected</span>
                    </TableHead>
                  )}
                  <TableHead className="w-full max-w-0">Name</TableHead>
                  <TableHead className="text-right">Size</TableHead>
                  <TableHead className="text-right">Seeds</TableHead>
                  <TableHead className="text-right">Leechers</TableHead>
                  <TableHead>Site</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {results.map(({ id, result }) => (
                  // The name is a button for the keyboard; its click bubbles here.
                  <TableRow
                    key={id}
                    onClick={() => pick(id)}
                    className="cursor-pointer"
                    data-state={checked?.includes(id) ? "selected" : undefined}
                  >
                    {selecting && (
                      <TableCell>
                        <Checkbox
                          checked={checked.includes(id)}
                          onCheckedChange={() => toggle(id)}
                          // The row would toggle it back.
                          onClick={(e) => e.stopPropagation()}
                          aria-label={`Select ${result.fileName}`}
                        />
                      </TableCell>
                    )}
                    <TableCell className="w-full max-w-0">
                      {selecting ? (
                        <span className="block truncate" title={result.fileName}>
                          {result.fileName}
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="block w-full truncate text-left"
                          title={result.fileName}
                        >
                          {result.fileName}
                        </button>
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {resultSize(result)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {resultCount(result.nbSeeders)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {resultCount(result.nbLeechers)}
                    </TableCell>
                    <TableCell>{resultSite(result)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}

      <AddTorrentDialog
        sources={adding}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onAdded={() => {
          setDialogOpen(false)
          setChecked(undefined)
          onAdded()
        }}
      />
    </>
  )
}
