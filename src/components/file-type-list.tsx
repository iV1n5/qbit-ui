import { useState } from "react"
import { ChevronDown } from "lucide-react"

import { Checkbox } from "@/components/ui/checkbox"
import {
  compareFiles,
  countFiles,
  SKIP,
  splitPath,
  type FileItem,
} from "@/lib/files"
import { formatBytes } from "@/lib/format"
import { cn } from "@/lib/utils"

/** A file of one of several torrents. */
export interface TypedFile extends FileItem {
  /** Unique among all the torrents' files. */
  key: string
  /** Its extension, lowercase; "" for none. */
  type: string
}

/**
 * Files grouped by extension, the biggest group first: a checkbox per group
 * to take or leave every file of that type at once, and the group's files
 * one by one when it is opened.
 */
export function FileTypeList({
  files,
  onTypeChange,
  onFileChange,
}: {
  files: TypedFile[]
  onTypeChange: (type: string, wanted: boolean) => void
  onFileChange: (key: string, wanted: boolean) => void
}) {
  const [opened, setOpened] = useState<string[]>([])
  const groups = groupByType(files)

  function toggle(type: string) {
    setOpened((o) =>
      o.includes(type) ? o.filter((t) => t !== type) : [...o, type]
    )
  }

  return (
    <ul className="divide-y">
      {groups.map(({ type, files }) => {
        const label = type ? `.${type}` : "No extension"
        const wanted = files.filter((f) => f.priority !== SKIP)
        const all = wanted.length === files.length
        const some = wanted.length > 0 && !all
        const open = opened.includes(type)
        return (
          <li key={type} className="py-2">
            <div className="flex items-center gap-3">
              <Checkbox
                checked={all}
                indeterminate={some}
                onCheckedChange={(checked) => onTypeChange(type, checked)}
                aria-label={`Download the ${label} files`}
              />
              <button
                type="button"
                onClick={() => toggle(type)}
                aria-expanded={open}
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
              >
                <span
                  className={cn(
                    "font-medium wrap-anywhere",
                    wanted.length === 0 && "text-muted-foreground"
                  )}
                >
                  {label}
                </span>
                <span className="ml-auto shrink-0 text-xs text-muted-foreground tabular-nums">
                  {some
                    ? `${wanted.length} of ${files.length} files · ${formatBytes(totalSize(wanted))}`
                    : `${countFiles(files.length)} · ${formatBytes(totalSize(files))}`}
                </span>
                <ChevronDown
                  className={cn(
                    "size-4 shrink-0 text-muted-foreground transition-transform",
                    open && "rotate-180"
                  )}
                />
              </button>
            </div>
            {open && (
              <ul className="mt-2 ml-7 divide-y border-t">
                {files.map((f) => {
                  const { folder, file } = splitPath(f.name)
                  const skipped = f.priority === SKIP
                  return (
                    <li key={f.key} className="flex items-start gap-3 py-2">
                      <Checkbox
                        className="mt-0.5"
                        checked={!skipped}
                        onCheckedChange={(checked) => onFileChange(f.key, checked)}
                        aria-label={`Download ${file}`}
                      />
                      <div
                        className={cn(
                          "flex min-w-0 flex-1 flex-col gap-0.5",
                          skipped && "text-muted-foreground"
                        )}
                      >
                        <span className="wrap-anywhere">{file}</span>
                        <span className="text-xs text-muted-foreground tabular-nums wrap-anywhere">
                          {[folder, formatBytes(f.size)].filter(Boolean).join(" · ")}
                        </span>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </li>
        )
      })}
    </ul>
  )
}

function groupByType(files: TypedFile[]) {
  const groups = new Map<string, TypedFile[]>()
  for (const f of files) {
    const group = groups.get(f.type)
    if (group) group.push(f)
    else groups.set(f.type, [f])
  }
  return [...groups]
    .map(([type, files]) => ({ type, files: files.sort(compareFiles) }))
    .sort((a, b) => totalSize(b.files) - totalSize(a.files))
}

function totalSize(files: FileItem[]) {
  return files.reduce((sum, f) => sum + f.size, 0)
}
