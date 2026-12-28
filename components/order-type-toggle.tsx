'use client';

export type OrderType = 'DINE_IN' | 'PARCEL';

export function OrderTypeToggle({
  value,
  onChange,
  disabled = false,
}: {
  value: OrderType;
  onChange: (v: OrderType) => void;
  disabled?: boolean;
}) {
  const options: { v: OrderType; label: string }[] = [
    { v: 'DINE_IN', label: 'Dine-in' },
    { v: 'PARCEL', label: 'Parcel' },
  ];

  return (
    <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted/50 p-1 border border-border/60">
      {options.map((o) => (
        <button
          key={o.v}
          type="button"
          disabled={disabled}
          onClick={() => onChange(o.v)}
          aria-pressed={value === o.v}
          className={`rounded-lg py-2 text-sm font-semibold transition-all disabled:opacity-50 ${
            value === o.v
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}