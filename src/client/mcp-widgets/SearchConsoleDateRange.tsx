import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/client/components/ui/select";

enum DateRange {
  Custom = "custom",
  Last7Days = "last_7_days",
  Last28Days = "last_28_days",
  Last3Months = "last_3_months",
  Last6Months = "last_6_months",
  Last12Months = "last_12_months",
  Last16Months = "last_16_months",
}

const LABELS: Record<DateRange, string> = {
  [DateRange.Custom]: "Período personalizado",
  [DateRange.Last7Days]: "Últimos 7 dias",
  [DateRange.Last28Days]: "Últimos 28 dias",
  [DateRange.Last3Months]: "Últimos 3 meses",
  [DateRange.Last6Months]: "Últimos 6 meses",
  [DateRange.Last12Months]: "Últimos 12 meses",
  [DateRange.Last16Months]: "Últimos 16 meses",
};

export function SearchConsoleDateRange({
  input,
  disabled,
  onChange,
}: {
  input: Record<string, unknown>;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <Select
      items={LABELS}
      value={
        input.startDate && input.endDate
          ? DateRange.Custom
          : typeof input.dateRange === "string"
            ? input.dateRange
            : DateRange.Last28Days
      }
      disabled={disabled}
      onValueChange={(value) => {
        if (value != null) onChange(value);
      }}
    >
      <SelectTrigger aria-label="Período" className="w-44 bg-card pr-3">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {Object.values(DateRange).map((value) => (
          <SelectItem
            key={value}
            value={value}
            disabled={value === DateRange.Custom}
          >
            {LABELS[value]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
