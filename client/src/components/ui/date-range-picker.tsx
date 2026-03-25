import { useState } from "react";
import { format, parseISO } from "date-fns";
import { fr } from "date-fns/locale";
import { CalendarRange, X } from "lucide-react";
import type { DateRange } from "react-day-picker";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

interface DateRangePickerProps {
  from: string;
  to: string;
  onFromChange: (date: string) => void;
  onToChange: (date: string) => void;
  onClear?: () => void;
  placeholder?: string;
  className?: string;
  minDate?: Date;
  maxDate?: Date;
  disabled?: boolean;
  "data-testid"?: string;
}

function toDate(str: string): Date | undefined {
  if (!str) return undefined;
  try { return parseISO(str); } catch { return undefined; }
}

export function DateRangePicker({
  from,
  to,
  onFromChange,
  onToChange,
  onClear,
  placeholder = "Sélectionner une période",
  className,
  minDate,
  maxDate,
  disabled = false,
  "data-testid": testId,
}: DateRangePickerProps) {
  const [open, setOpen] = useState(false);

  const fromDate = toDate(from);
  const toDate2 = toDate(to);

  const range: DateRange = { from: fromDate, to: toDate2 };

  const handleSelect = (r: DateRange | undefined) => {
    if (!r) {
      onFromChange("");
      onToChange("");
      return;
    }
    if (r.from) onFromChange(format(r.from, "yyyy-MM-dd"));
    else onFromChange("");
    if (r.to) {
      onToChange(format(r.to, "yyyy-MM-dd"));
      setOpen(false);
    } else {
      onToChange(r.from ? format(r.from, "yyyy-MM-dd") : "");
    }
  };

  const hasValue = !!from || !!to;

  let label = placeholder;
  if (from && to && from !== to) {
    label = `${format(parseISO(from), "dd/MM/yyyy")} → ${format(parseISO(to), "dd/MM/yyyy")}`;
  } else if (from) {
    label = format(parseISO(from), "dd/MM/yyyy");
  }

  const disabledDays: any[] = [];
  if (minDate) disabledDays.push({ before: minDate });
  if (maxDate) disabledDays.push({ after: maxDate });

  return (
    <div className={cn("flex items-center gap-1", className)}>
      <Popover open={open && !disabled} onOpenChange={(v) => !disabled && setOpen(v)}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            data-testid={testId}
            disabled={disabled}
            className={cn(
              "h-9 gap-2 text-sm font-normal glass-input border",
              !hasValue && "text-muted-foreground"
            )}
          >
            <CalendarRange className="h-4 w-4 shrink-0" />
            <span>{label}</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0 glass-card border" align="start">
          <Calendar
            mode="range"
            selected={range}
            onSelect={handleSelect}
            locale={fr}
            numberOfMonths={2}
            defaultMonth={fromDate ?? minDate}
            fromDate={minDate}
            toDate={maxDate}
            disabled={disabledDays.length > 0 ? disabledDays : undefined}
          />
          <div className="border-t p-2 flex justify-end gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                onFromChange("");
                onToChange("");
                onClear?.();
                setOpen(false);
              }}
            >
              <X className="h-3 w-3 mr-1" />
              Effacer
            </Button>
            <Button size="sm" onClick={() => setOpen(false)}>
              OK
            </Button>
          </div>
        </PopoverContent>
      </Popover>
      {hasValue && onClear && (
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          onClick={() => { onFromChange(""); onToChange(""); onClear(); }}
          data-testid={testId ? `${testId}-clear` : undefined}
        >
          <X className="h-3 w-3" />
        </Button>
      )}
    </div>
  );
}
