import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import type { SaveLocation } from "@/hooks/use-save-location"

/** Category and subfolder pickers, and the folder they lead to. */
export function SaveLocationFields({ location }: { location: SaveLocation }) {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-2">
      <Label htmlFor="add-category">Category</Label>
      <Label htmlFor="add-subfolder">Subfolder</Label>
      <NativeSelect
        id="add-category"
        className="w-full"
        value={location.category}
        onChange={(e) => location.setCategory(e.target.value)}
      >
        <NativeSelectOption value="">No category</NativeSelectOption>
        {location.categories.map((name) => (
          <NativeSelectOption key={name} value={name}>
            {name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <Input
        id="add-subfolder"
        placeholder="None"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        value={location.subfolder}
        onChange={(e) => location.setSubfolder(e.target.value)}
        aria-invalid={location.invalid || undefined}
        aria-describedby="add-save-path"
      />
      <p id="add-save-path" className="col-span-2 text-sm text-muted-foreground">
        {location.invalid ? (
          <span className="text-destructive">
            Folder names can't be "." or "..".
          </span>
        ) : (
          location.path !== undefined && (
            <>
              Saved to{" "}
              <span className="wrap-anywhere text-foreground">
                {location.path}
              </span>
            </>
          )
        )}
      </p>
    </div>
  )
}
