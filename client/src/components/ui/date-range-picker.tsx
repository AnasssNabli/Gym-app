import { useState } from "react";
import { format, parseISO, subDays, startOfWeek, endOfWeek, startOfMonth, endOfMonth, subWeeks, subMonths, startOfYear, endOfYear } from "date-fns";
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

  const applyPreset = (start: Date, end: Date) => {
    let s = start;
    let e = end;
    if (minDate && s < minDate) s = minDate;
    if (maxDate && e > maxDate) e = maxDate;
    if (minDate && e < minDate) return;
    if (maxDate && s > maxDate) return;
    onFromChange(format(s, "yyyy-MM-dd"));
    onToChange(format(e, "yyyy-MM-dd"));
    setOpen(false);
  };

  const today = new Date();
  const presets = [
    { label: "Aujourd'hui", action: () => applyPreset(today, today) },
    { label: "Hier", action: () => { const y = subDays(today, 1); applyPreset(y, y); } },
    { label: "7 derniers jours", action: () => applyPreset(subDays(today, 6), today) },
    { label: "30 derniers jours", action: () => applyPreset(subDays(today, 29), today) },
    { label: "Cette semaine", action: () => applyPreset(startOfWeek(today, { weekStartsOn: 1 }), endOfWeek(today, { weekStartsOn: 1 })) },
    { label: "Semaine dernière", action: () => { const lw = subWeeks(today, 1); applyPreset(startOfWeek(lw, { weekStartsOn: 1 }), endOfWeek(lw, { weekStartsOn: 1 })); } },
    { label: "Ce mois", action: () => applyPreset(startOfMonth(today), endOfMonth(today)) },
    { label: "Mois dernier", action: () => { const lm = subMonths(today, 1); applyPreset(startOfMonth(lm), endOfMonth(lm)); } },
    { label: "Cette année", action: () => applyPreset(startOfYear(today), endOfYear(today)) },
  ];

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
          <div className="flex flex-col sm:flex-row">
            <div className="flex sm:flex-col gap-1 p-2 sm:border-r border-b sm:border-b-0 overflow-x-auto sm:overflow-visible sm:min-w-[140px]">
              {presets.map((p) => (
                <Button
                  key={p.label}
                  variant="ghost"
                  size="sm"
                  className="justify-start whitespace-nowrap text-xs h-8"
                  onClick={p.action}
                  data-testid={`preset-${p.label.toLowerCase().replace(/\s+/g, "-")}`}
                >
                  {p.label}
                </Button>
              ))}
            </div>
            <Calendar
              mode="range"
              selected={range}
              onSelect={handleSelect}
              locale={fr}
              numberOfMonths={1}
              defaultMonth={fromDate ?? minDate}
              fromDate={minDate}
              toDate={maxDate}
              disabled={disabledDays.length > 0 ? disabledDays : undefined}
            />
          </div>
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
