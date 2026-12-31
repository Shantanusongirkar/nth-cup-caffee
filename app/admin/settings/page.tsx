'use client';

import * as React from 'react';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { Loader2, Settings as SettingsIcon } from 'lucide-react';
import { UpgradeCard } from '@/components/premium-lock';
import type { PlanTier } from '@/lib/entitlements';

type Channel = 'STAFF_PORTAL' | 'WHATSAPP' | 'BOTH';

const OPTIONS: Array<{ id: Channel; label: string; description: string }> = [
  {
    id: 'STAFF_PORTAL',
    label: 'Staff Portal Only',
    description: 'Orders are saved and shown in the dashboard. WhatsApp does not open for the customer.',
  },
  {
    id: 'WHATSAPP',
    label: 'WhatsApp Only',
    description: 'WhatsApp opens for the customer to send the order. Orders are still saved in the dashboard as a backup.',
  },
  {
    id: 'BOTH',
    label: 'Both (Recommended)',
    description: 'Orders appear in the dashboard AND WhatsApp opens for the customer.',
  },
];

export default function SettingsPage() {
  const [channel, setChannel] = React.useState<Channel | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [isSaving, setIsSaving] = React.useState(false);
  const [forbidden, setForbidden] = React.useState(false);
  const [taxRate, setTaxRate] = React.useState<number | null>(null);
  const [phone, setPhone] = React.useState('');
  const [planTier, setPlanTier] = React.useState<PlanTier | null>(null);

  React.useEffect(() => {
    fetch('/api/admin/settings')
      .then((res) => res.json())
      .then((data) => {
        if (data.orderNotificationChannel) {
          setChannel(data.orderNotificationChannel);
        }
        if (data.taxRate !== undefined) {
          setTaxRate(data.taxRate);
        }
        setPhone(data.phone ?? '');
        setPlanTier(data.planTier ?? null);
      })
      .catch(() => toast.error('Failed to load settings.'))
      .finally(() => setIsLoading(false));
  }, []);

  const handleSave = async (newChannel: Channel = channel ?? 'BOTH') => {
    setIsSaving(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          orderNotificationChannel: newChannel,
          taxRate: taxRate,
          phone
        }),
      });

      if (res.status === 403) {
        setForbidden(true);
        toast.error('Only the cafe owner can change this setting.');
        return;
      }

      if (!res.ok) throw new Error('Failed to save.');

      setChannel(newChannel);
      toast.success('Cafe settings updated.');
    } catch {
      toast.error('Failed to save setting. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return <div className="p-8 text-sm text-muted-foreground">Loading settings...</div>;
  }

  return (
    <div className="max-w-2xl space-y-6 pb-16">
      <div className="flex items-center gap-2 border-b border-border/40 pb-4">
        <SettingsIcon className="w-5 h-5 text-primary" />
        <h1 className="font-heading font-extrabold text-2xl text-foreground">Order Settings</h1>
      </div>

      {planTier && (
        <p className="text-sm">
          Current plan: <strong>{planTier === 'PREMIUM' ? 'Premium' : 'Basic'}</strong>
        </p>
      )}
      {planTier === 'BASIC' && <UpgradeCard />}

      {/* Tax Rate Section */}
      <div className="space-y-4">
        <label className="block text-sm font-medium text-foreground mb-2">
          Tax Rate (%)
          <span className="text-xs text-muted-foreground">1-20</span>
        </label>
        <div className="flex items-center gap-4">
          <Input
            type="number"
            min="1"
            max="20"
            value={taxRate ?? ''}
            onChange={(e) => {
              const val = parseInt(e.target.value, 10);
              if (!isNaN(val) && val >= 1 && val <= 20) {
                setTaxRate(val);
              }
            }}
            className="rounded-lg border-border w-24"
          />
          <span className="text-sm text-muted-foreground">percentage</span>
        </div>
        <p className="text-xs text-muted-foreground">
          Applied to all orders from this cafe
        </p>
      </div>

      <div className="space-y-2">
        <label htmlFor="cafePhone" className="block text-sm font-medium">WhatsApp phone number</label>
        <Input id="cafePhone" type="tel" placeholder="+91 76204 13678" value={phone} onChange={(event) => setPhone(event.target.value)} className="rounded-lg border-border max-w-sm" />
        <p className="text-xs text-muted-foreground">Used for this café’s customer WhatsApp links.</p>
        <button type="button" disabled={isSaving || !channel} onClick={() => handleSave()} className="rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">Save tax and phone</button>
      </div>

      {forbidden && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          Only the cafe owner can change this setting.
        </div>
      )}

      <div className="space-y-3">
        <h2 className="font-semibold text-sm text-foreground">Where should new orders appear?</h2>
        {OPTIONS.map((option) => (
          <label
            key={option.id}
            className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-colors ${
              channel === option.id ? 'border-primary bg-primary/5' : 'border-border/50 hover:bg-muted/40'
            } ${isSaving ? 'opacity-60 pointer-events-none' : ''}`}
          >
            <input
              type="radio"
              name="channel"
              checked={channel === option.id}
              onChange={() => handleSave(option.id)}
              disabled={isSaving}
              className="accent-primary w-4 h-4 mt-0.5"
            />
            <div>
              <span className="text-sm font-semibold text-foreground block">{option.label}</span>
              <span className="text-xs text-muted-foreground">{option.description}</span>
            </div>
          </label>
        ))}
      </div>

      {isSaving && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          <span>Saving...</span>
        </div>
      )}
    </div>
  );
}