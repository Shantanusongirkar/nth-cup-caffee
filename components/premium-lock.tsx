import { Lock } from 'lucide-react';

export function PremiumBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
      <Lock className="h-3 w-3" /> Premium
    </span>
  );
}

export function UpgradeCard() {
  return (
    <div className="space-y-2 rounded-xl border border-border/50 p-4">
      <PremiumBadge />
      <p className="text-sm text-muted-foreground">
        Add-ons, combos, coupons, branding and more. Contact us to upgrade.
      </p>
    </div>
  );
}