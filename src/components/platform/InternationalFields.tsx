import { useId, useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { countries, nationalPhoneDisplay } from "@/lib/international-phone";

export function SearchChoice({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string; selectionLabel?: string }[];
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="min-w-0 space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            className="w-full justify-between text-left font-normal"
          >
            <span className="truncate">
              {options.find((o) => o.value === value)?.selectionLabel ??
                options.find((o) => o.value === value)?.label ??
                "Choose an option"}
            </span>
            <ChevronsUpDown size={15} className="ml-2 shrink-0" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-[min(90vw,360px)] p-0">
          <Command label={`Search ${label}`}>
            <CommandInput
              placeholder={`Search ${label.toLowerCase()}`}
              aria-label={`Search ${label}`}
            />
            <CommandList>
              <CommandEmpty>No results found.</CommandEmpty>
              {options.map((o) => (
                <CommandItem
                  key={o.value}
                  value={`${o.label} ${o.value}`}
                  onSelect={() => {
                    onChange(o.value);
                    setOpen(false);
                  }}
                >
                  {o.label}
                  {o.value === value && <Check size={15} className="ml-auto" />}
                </CommandItem>
              ))}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}
export function CountryPhone({
  country,
  phoneCountry,
  phone,
  onChange,
  phoneLabel = "Phone",
  required = true,
}: {
  country: string;
  phoneCountry: string;
  phone: string;
  onChange: (values: {
    country: string;
    phoneCountry: string;
    phone: string;
  }) => void;
  phoneLabel?: string;
  required?: boolean;
}) {
  const id = useId();
  return (
    <div className="space-y-5">
      <SearchChoice
        label="Country"
        value={country}
        options={countries.map((c) => ({ value: c.code, label: c.name }))}
        onChange={(code) =>
          onChange({ country: code, phoneCountry: code, phone })
        }
      />
      <div className="space-y-2">
        <Label htmlFor={id}>{phoneLabel}</Label>
        <div className="grid min-w-0 grid-cols-[minmax(0,140px)_minmax(0,1fr)] gap-2">
          <SearchChoice
            label="Dialing code"
            value={phoneCountry}
            options={countries.map((c) => ({
              value: c.code,
              label: `${c.dial} ${c.name}`,
              selectionLabel: c.dial,
            }))}
            onChange={(code) =>
              onChange({ country, phoneCountry: code, phone })
            }
          />
          <Input
            id={id}
            type="tel"
            autoComplete="tel-national"
            className="mt-auto"
            value={nationalPhoneDisplay(phone, phoneCountry)}
            onChange={(e) =>
              onChange({ country, phoneCountry, phone: e.target.value })
            }
            required={required}
            maxLength={40}
            placeholder="Phone number"
          />
        </div>
        <p className="text-xs leading-5 text-slate-500">
          Your phone country may differ from your country of residence.
        </p>
      </div>
    </div>
  );
}
