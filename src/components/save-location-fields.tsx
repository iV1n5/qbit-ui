import {
  Autocomplete,
  AutocompleteContent,
  AutocompleteInput,
  AutocompleteItem,
  AutocompleteList,
} from "@/components/ui/autocomplete"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import type { SaveLocation } from "@/hooks/use-save-location"

/**
 * Category and subfolder pickers, and the folder they lead to. The subfolder
 * is free text, completed with the folders that already exist.
 */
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
      <Autocomplete
        items={location.suggestions}
        mode="none" // The suggestions come already filtered.
        openOnInputClick
        value={location.subfolder}
        onValueChange={location.setSubfolder}
      >
        <AutocompleteInput
          id="add-subfolder"
          triggerLabel="Show existing folders"
          placeholder="None"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={location.invalid || undefined}
          aria-describedby="add-save-path"
        />
        <AutocompleteContent>
          <AutocompleteList>
            {(folder: string) => (
              <AutocompleteItem key={folder} value={folder}>
                {folder}
              </AutocompleteItem>
            )}
          </AutocompleteList>
        </AutocompleteContent>
      </Autocomplete>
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
              {location.isNew && " (new folder)"}
            </>
          )
        )}
      </p>
    </div>
  )
}
