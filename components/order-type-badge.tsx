import { MapPin, ShoppingBag } from 'lucide-react';

export function OrderTypeBadge({
  type,
  tableNumber,
}: {
  type: 'DINE_IN' | 'PARCEL';
  tableNumber?: string | null;
}) {
  if (type === 'PARCEL') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30 whitespace-nowrap shrink-0">
        <ShoppingBag className="w-3 h-3" />
        <span>Parcel</span>
      </span>
    );
  }

  const table = tableNumber ? tableNumber.replace(/^Table\s*/i, '') : null;
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-primary/15 text-primary border border-primary/30 whitespace-nowrap shrink-0">
      <MapPin className="w-3 h-3" />
      <span>{table ? `Dine-in · Table ${table}` : 'Dine-in'}</span>
    </span>
  );
}