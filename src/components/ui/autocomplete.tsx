import { Autocomplete as AutocompletePrimitive } from "@base-ui/react/autocomplete"
import { cn } from "cn"
import { ChevronDownIcon } from "lucide-react"

import { Input } from "@/components/ui/input"

// qbit-ui: a text field with suggestions, where any text is allowed. shadcn
// only has the Combobox, which wants one of its items; this is Base UI's
// Autocomplete with the Combobox's styles.
const Autocomplete = AutocompletePrimitive.Root

/** The field, with a button that shows the suggestions without typing. */
function AutocompleteInput({
  className,
  triggerLabel,
  ...props
}: AutocompletePrimitive.Input.Props & { triggerLabel: string }) {
  return (
    <AutocompletePrimitive.InputGroup
      data-slot="autocomplete-input-group"
      className={cn("relative", className)}
    >
      <AutocompletePrimitive.Input
        data-slot="autocomplete-input"
        render={<Input className="pr-8" />}
        {...props}
      />
      <AutocompletePrimitive.Trigger
        data-slot="autocomplete-trigger"
        aria-label={triggerLabel}
        className="absolute inset-y-0 right-0 flex w-8 items-center justify-center rounded-r-lg text-muted-foreground outline-none hover:text-foreground"
      >
        <ChevronDownIcon className="size-4" />
      </AutocompletePrimitive.Trigger>
    </AutocompletePrimitive.InputGroup>
  )
}

/** At least as wide as the field, wider when the items need it. */
function AutocompleteContent({
  className,
  align = "end",
  sideOffset = 6,
  ...props
}: AutocompletePrimitive.Popup.Props &
  Pick<AutocompletePrimitive.Positioner.Props, "align" | "sideOffset">) {
  return (
    <AutocompletePrimitive.Portal>
      <AutocompletePrimitive.Positioner
        align={align}
        sideOffset={sideOffset}
        className="isolate z-50"
      >
        <AutocompletePrimitive.Popup
          data-slot="autocomplete-content"
          className={cn(
            "relative max-h-(--available-height) w-max max-w-[min(var(--available-width),--spacing(112))] min-w-(--anchor-width) origin-(--transform-origin) overflow-hidden rounded-lg bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10 duration-100 data-empty:hidden data-[side=bottom]:slide-in-from-top-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
            className
          )}
          {...props}
        />
      </AutocompletePrimitive.Positioner>
    </AutocompletePrimitive.Portal>
  )
}

function AutocompleteList({
  className,
  ...props
}: AutocompletePrimitive.List.Props) {
  return (
    <AutocompletePrimitive.List
      data-slot="autocomplete-list"
      className={cn(
        "max-h-[min(--spacing(64),var(--available-height))] scroll-py-1 overflow-y-auto overscroll-contain p-1",
        className
      )}
      {...props}
    />
  )
}

function AutocompleteItem({
  className,
  ...props
}: AutocompletePrimitive.Item.Props) {
  return (
    <AutocompletePrimitive.Item
      data-slot="autocomplete-item"
      // Taller below md, to be tapped.
      className={cn(
        "flex w-full cursor-default items-center rounded-md px-1.5 py-2 text-sm wrap-anywhere outline-hidden select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground md:py-1",
        className
      )}
      {...props}
    />
  )
}

export {
  Autocomplete,
  AutocompleteContent,
  AutocompleteInput,
  AutocompleteItem,
  AutocompleteList,
}
