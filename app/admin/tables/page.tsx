'use client';

import * as React from 'react';
import Link from 'next/link';
import { QRCodeCanvas } from 'qrcode.react';
import { AdminCafeTable } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from '@/components/ui/sheet';
import {
  ArrowLeft,
  Coffee,
  QrCode,
  Plus,
  Layers,
  Search,
  Copy,
  Check,
  Download,
  Printer,
  Trash2,
  Loader2,
  AlertCircle,
  ExternalLink,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import { buildCafeOrderPath, buildCafeOrderUrl } from '@/lib/cafe-order-url';

interface CafeInfo {
  id: string;
  name: string;
  slug: string;
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export default function AdminTablesPage() {
  const [cafe, setCafe] = React.useState<CafeInfo | null>(null);
  const [tables, setTables] = React.useState<AdminCafeTable[]>([]);
  const [suggestedNumbers, setSuggestedNumbers] = React.useState<number[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);

  // Single-table sheet state
  const [addSheetOpen, setAddSheetOpen] = React.useState(false);
  const [newTableNumber, setNewTableNumber] = React.useState('');
  const [newTableLabel, setNewTableLabel] = React.useState('');
  const [isSavingSingle, setIsSavingSingle] = React.useState(false);

  // Bulk-range sheet state
  const [rangeSheetOpen, setRangeSheetOpen] = React.useState(false);
  const [rangeFrom, setRangeFrom] = React.useState('1');
  const [rangeTo, setRangeTo] = React.useState('10');
  const [isSavingRange, setIsSavingRange] = React.useState(false);

  const fetchTables = React.useCallback(async () => {
    try {
      const res = await fetch('/api/admin/tables', { cache: 'no-store' });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.message || `HTTP ${res.status}`);
      }
      const data = await res.json();
      setCafe(data.cafe ?? null);
      setTables(data.tables ?? []);
      setSuggestedNumbers(data.suggestedTableNumbers ?? []);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load tables.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch('/api/admin/tables', { cache: 'no-store' });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.message || `HTTP ${res.status}`);
        }
        const data = await res.json();
        if (active) {
          setCafe(data.cafe ?? null);
          setTables(data.tables ?? []);
          setSuggestedNumbers(data.suggestedTableNumbers ?? []);
          setError(null);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load tables.');
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const publicAppUrl = process.env.NEXT_PUBLIC_APP_URL;
  const buildOrderPath = (tableNumber: number) =>
    buildCafeOrderPath(cafe?.slug, tableNumber);
  const buildOrderUrl = (tableNumber: number) =>
    buildCafeOrderUrl(publicAppUrl, cafe?.slug, tableNumber);

  const getQrDataUrl = (tableNumber: number): string | null => {
    const sourceCanvas = document.getElementById(
      `qr-canvas-${tableNumber}`
    ) as HTMLCanvasElement | null;
    if (!sourceCanvas) return null;

    // Compose a clean high-resolution printable card PNG from the canvas
    const cardCanvas = document.createElement('canvas');
    cardCanvas.width = 480;
    cardCanvas.height = 560;
    const ctx = cardCanvas.getContext('2d');
    if (!ctx) return sourceCanvas.toDataURL('image/png');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, cardCanvas.width, cardCanvas.height);

    ctx.strokeStyle = '#e7dfd5';
    ctx.lineWidth = 4;
    ctx.strokeRect(12, 12, cardCanvas.width - 24, cardCanvas.height - 24);

    ctx.fillStyle = '#6b4423';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(cafe?.name || 'Nth Cup Caffee', cardCanvas.width / 2, 58);

    ctx.fillStyle = '#24150e';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(`Table ${tableNumber}`, cardCanvas.width / 2, 102);

    ctx.drawImage(sourceCanvas, 70, 126, 340, 340);

    ctx.fillStyle = '#6b5e55';
    ctx.font = '18px sans-serif';
    ctx.fillText('Scan to view menu & order', cardCanvas.width / 2, 508);

    return cardCanvas.toDataURL('image/png');
  };

  const handleCopyUrl = async (table: AdminCafeTable) => {
    const url = buildOrderUrl(table.tableNumber);
    if (!url) {
      toast.error('Set NEXT_PUBLIC_APP_URL and load café details before generating customer links.');
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(table.id);
      toast.success(`Table ${table.tableNumber} link copied!`);
      setTimeout(() => {
        setCopiedId((prev) => (prev === table.id ? null : prev));
      }, 2000);
    } catch {
      toast.error('Could not copy link to clipboard.');
    }
  };

  const handleDownloadQr = (table: AdminCafeTable) => {
    if (!buildOrderUrl(table.tableNumber)) {
      toast.error('Set NEXT_PUBLIC_APP_URL and load café details before generating customer QR codes.');
      return;
    }
    const dataUrl = getQrDataUrl(table.tableNumber);
    if (!dataUrl) {
      toast.error('QR code is still rendering. Please try again.');
      return;
    }
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `table-${table.tableNumber}-qr.png`;
    link.click();
    toast.success(`Downloaded Table ${table.tableNumber} QR.`);
  };

  const openPrintWindow = (items: AdminCafeTable[]) => {
    if (!cafe?.slug || !publicAppUrl || items.some((table) => !buildOrderUrl(table.tableNumber))) {
      toast.error('Set NEXT_PUBLIC_APP_URL and load café details before printing customer QR codes.');
      return;
    }
    const cardsHtml = items
      .map((table) => {
        const canvas = document.getElementById(
          `qr-canvas-${table.tableNumber}`
        ) as HTMLCanvasElement | null;
        const imgData = canvas ? canvas.toDataURL('image/png') : '';
        const cafeName = escapeHtml(cafe?.name || 'Nth Cup Caffee');
        const labelHtml = table.label
          ? `<div class="label">${escapeHtml(table.label)}</div>`
          : '';
        return `
          <div class="tent">
            <div class="brand">${cafeName}</div>
            <div class="title">Table ${table.tableNumber}</div>
            ${labelHtml}
            <div class="qr-box">
              <img src="${imgData}" alt="Table ${table.tableNumber} QR" />
            </div>
            <div class="hint">Scan with your camera to browse menu &amp; order</div>
          </div>
        `;
      })
      .join('');

    const printWin = window.open('', '_blank', 'width=820,height=900');
    if (!printWin) {
      toast.error('Popup blocked. Please allow popups to print QR cards.');
      return;
    }

    printWin.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>${escapeHtml(cafe?.name || 'Nth Cup Caffee')} — Table QRs</title>
          <style>
            * { box-sizing: border-box; }
            body {
              margin: 0;
              padding: 24px;
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
              background: #faf6f0;
              color: #24150e;
            }
            .grid {
              display: grid;
              grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
              gap: 20px;
            }
            .tent {
              background: #ffffff;
              border: 1.5px solid #dfd3c3;
              border-radius: 20px;
              padding: 24px 20px;
              text-align: center;
              page-break-inside: avoid;
              break-inside: avoid;
            }
            .brand {
              font-size: 12px;
              font-weight: 700;
              letter-spacing: 0.08em;
              text-transform: uppercase;
              color: #7c4d25;
              margin-bottom: 6px;
            }
            .title {
              font-size: 28px;
              font-weight: 800;
              margin-bottom: 4px;
            }
            .label {
              font-size: 12px;
              color: #6b5e55;
              margin-bottom: 10px;
            }
            .qr-box {
              display: inline-block;
              padding: 10px;
              border: 1px solid #ede4d8;
              border-radius: 14px;
              margin: 12px 0;
              background: #fff;
            }
            .qr-box img {
              width: 190px;
              height: 190px;
              display: block;
            }
            .hint {
              font-size: 12px;
              color: #6b5e55;
              margin-top: 6px;
            }
            @media print {
              body { background: #fff; padding: 12px; }
            }
          </style>
        </head>
        <body>
          <div class="grid">${cardsHtml}</div>
          <script>
            window.onload = function () {
              setTimeout(function () { window.print(); }, 200);
            };
          </script>
        </body>
      </html>
    `);
    printWin.document.close();
  };

  const handleAddSingleTable = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTableNumber.trim();
    if (!/^(?:[1-9]|[1-9][0-9])$/.test(trimmed)) {
      toast.error('Enter a whole table number between 1 and 99.');
      return;
    }

    setIsSavingSingle(true);
    try {
      const res = await fetch('/api/admin/tables', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tableNumber: Number(trimmed),
          label: newTableLabel.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.message || 'Failed to add table.');
        return;
      }

      toast.success(`Table ${trimmed} added!`);
      setNewTableNumber('');
      setNewTableLabel('');
      setAddSheetOpen(false);
      await fetchTables();
    } catch {
      toast.error('Failed to add table.');
    } finally {
      setIsSavingSingle(false);
    }
  };

  const handleAddRange = async (e: React.FormEvent) => {
    e.preventDefault();
    const from = Number(rangeFrom.trim());
    const to = Number(rangeTo.trim());
    if (
      !Number.isInteger(from) ||
      !Number.isInteger(to) ||
      from < 1 ||
      to > 99 ||
      from > to
    ) {
      toast.error('Range must be whole numbers between 1 and 99 (From <= To).');
      return;
    }

    setIsSavingRange(true);
    try {
      const res = await fetch('/api/admin/tables', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ from, to }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.message || 'Failed to create tables.');
        return;
      }

      const count = data.createdCount ?? 0;
      toast.success(
        count > 0
          ? `Added ${count} new ${count === 1 ? 'table' : 'tables'}!`
          : 'All tables in that range already exist.'
      );
      setRangeSheetOpen(false);
      await fetchTables();
    } catch {
      toast.error('Failed to add table range.');
    } finally {
      setIsSavingRange(false);
    }
  };

  const handleQuickImport = async (tableNumber: number) => {
    try {
      const res = await fetch('/api/admin/tables', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tableNumber }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        toast.error(data.message || `Could not add Table ${tableNumber}.`);
        return;
      }
      toast.success(`Imported Table ${tableNumber}!`);
      await fetchTables();
    } catch {
      toast.error('Failed to import table.');
    }
  };

  const handleDeleteTable = async (table: AdminCafeTable) => {
    setDeletingId(table.id);
    try {
      const res = await fetch(`/api/admin/tables/${table.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        toast.error(data.message || 'Failed to remove table.');
        return;
      }
      setTables((prev) => prev.filter((t) => t.id !== table.id));
      toast.success(`Removed Table ${table.tableNumber}.`);
    } catch {
      toast.error('Failed to remove table.');
    } finally {
      setDeletingId(null);
    }
  };

  const filteredTables = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return tables;
    return tables.filter(
      (t) =>
        `table ${t.tableNumber}`.includes(q) ||
        String(t.tableNumber).includes(q) ||
        (t.label && t.label.toLowerCase().includes(q))
    );
  }, [tables, searchQuery]);

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border/40 pb-4">
        <div className="flex items-center gap-3">
          <Link href="/admin">
            <Button
              variant="ghost"
              size="icon"
              className="rounded-full w-9 h-9"
              title="Back to Overview"
            >
              <ArrowLeft className="w-5 h-5 text-foreground" />
            </Button>
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-heading font-extrabold text-2xl sm:text-3xl text-foreground tracking-tight">
                Table QR Codes
              </h1>
              <span className="text-xs bg-primary/10 text-primary px-2.5 py-0.5 rounded-full font-semibold">
                Admin
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              Generate, download, and print scannable QR table tents that pre-fill the customer&apos;s table number.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {filteredTables.length > 0 && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => openPrintWindow(filteredTables)}
              className="rounded-full gap-1.5 text-xs font-semibold"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print All ({filteredTables.length})</span>
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={() => setRangeSheetOpen(true)}
            className="rounded-full gap-1.5 text-xs font-semibold"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Bulk Add</span>
          </Button>
          <Button
            size="sm"
            onClick={() => setAddSheetOpen(true)}
            className="rounded-full gap-1.5 text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Table</span>
          </Button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-2xl border border-border bg-card p-4 space-y-1 shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-medium uppercase tracking-wider">
              Configured Tables
            </span>
            <QrCode className="w-4 h-4 text-primary" />
          </div>
          <p className="font-heading font-extrabold text-2xl text-foreground">
            {tables.length}
          </p>
        </div>

        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 space-y-1 shadow-sm">
          <div className="flex items-center justify-between text-amber-800 dark:text-amber-300">
            <span className="text-xs font-medium uppercase tracking-wider">
              Active Cafe
            </span>
            <Coffee className="w-4 h-4" />
          </div>
          <p className="font-heading font-bold text-lg text-foreground truncate">
            {cafe?.name || 'Loading café…'}
          </p>
          <p className="text-[11px] font-mono text-muted-foreground truncate">
            {cafe?.slug || 'Café identifier unavailable'}
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-1 shadow-sm">
          <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-300">
            <span className="text-xs font-medium uppercase tracking-wider">
              Auto Table Sync
            </span>
            <Sparkles className="w-4 h-4" />
          </div>
          <p className="font-heading font-bold text-sm text-emerald-900 dark:text-emerald-200">
            Pre-fills Checkout
          </p>
          <p className="text-[11px] font-mono text-muted-foreground truncate">
            {cafe?.slug ? `/?cafeSlug=${encodeURIComponent(cafe.slug)}&table=1` : 'Café identifier unavailable'}
          </p>
        </div>
      </div>

      {(!publicAppUrl || !cafe?.slug) && !isLoading && !error && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/5 px-4 py-3 text-sm text-foreground">
          {!publicAppUrl
            ? 'Customer QR codes are unavailable. Configure NEXT_PUBLIC_APP_URL with the permanent public production URL in Vercel, then redeploy.'
            : 'Customer QR codes are unavailable because this café identifier could not be loaded. Retry loading the café tables.'}
        </div>
      )}

      {/* Suggested tables found in past orders */}
      {suggestedNumbers.length > 0 && (
        <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-foreground">
              Tables spotted in recent orders
            </p>
            <p className="text-xs text-muted-foreground">
              Click any table number below to add a QR code for it right away.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {suggestedNumbers.map((num) => (
              <Button
                key={num}
                size="sm"
                variant="outline"
                onClick={() => handleQuickImport(num)}
                className="rounded-full text-xs h-7 px-3 bg-background hover:bg-primary hover:text-primary-foreground"
              >
                + Table {num}
              </Button>
            ))}
          </div>
        </div>
      )}

      {/* Search Bar */}
      {tables.length > 0 && (
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">
            Showing <span className="font-semibold text-foreground">{filteredTables.length}</span> of{' '}
            <span className="font-semibold text-foreground">{tables.length}</span> tables
          </p>
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Search table number or label..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 rounded-full text-xs bg-background border-border"
            />
          </div>
        </div>
      )}

      {/* Content */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="rounded-2xl border border-border bg-card p-6 space-y-4 animate-pulse"
            >
              <div className="h-5 bg-muted rounded w-1/3" />
              <div className="h-44 bg-muted rounded-2xl w-44 mx-auto" />
              <div className="h-9 bg-muted rounded-xl w-full" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-8 text-center space-y-3">
          <AlertCircle className="w-10 h-10 text-destructive mx-auto" />
          <h3 className="font-heading font-bold text-lg text-foreground">
            Failed to Load Tables
          </h3>
          <p className="text-xs text-muted-foreground max-w-sm mx-auto">{error}</p>
          <Button
            onClick={() => {
              setIsLoading(true);
              void fetchTables();
            }}
            className="rounded-full px-6 text-xs"
          >
            Try Again
          </Button>
        </div>
      ) : filteredTables.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border bg-card/50 p-12 text-center space-y-4">
          <div className="w-14 h-14 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto">
            <QrCode className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h3 className="font-heading font-bold text-lg text-foreground">
              {searchQuery ? 'No Matching Tables' : 'No Tables Configured Yet'}
            </h3>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto">
              {searchQuery
                ? `No tables match "${searchQuery}". Try clearing your search.`
                : 'Add a single table or bulk-generate Tables 1–10 to get printable QR codes for your cafe.'}
            </p>
          </div>
          {!searchQuery && (
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              <Button
                onClick={() => setAddSheetOpen(true)}
                className="rounded-full px-5 text-xs gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                Add First Table
              </Button>
              <Button
                variant="outline"
                onClick={() => setRangeSheetOpen(true)}
                className="rounded-full px-5 text-xs gap-1.5"
              >
                <Layers className="w-3.5 h-3.5" />
                Bulk Add 1–10
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredTables.map((table) => {
            const orderUrl = buildOrderUrl(table.tableNumber);
            const orderPath = buildOrderPath(table.tableNumber);
            const isCopied = copiedId === table.id;
            const isDeleting = deletingId === table.id;

            return (
              <div
                key={table.id}
                className="group rounded-2xl border border-border bg-card overflow-hidden shadow-sm hover:shadow-md hover:border-primary/40 transition-all flex flex-col"
              >
                {/* Card Header */}
                <div className="flex items-center justify-between gap-3 px-5 py-3.5 bg-primary/5 border-b border-border/50">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-primary text-primary-foreground font-heading font-extrabold text-sm flex items-center justify-center shrink-0 shadow-xs">
                      T{table.tableNumber}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-heading font-bold text-base text-foreground leading-tight">
                        Table {table.tableNumber}
                      </h3>
                      <p className="text-[11px] text-muted-foreground truncate">
                        {table.label || 'Dine-in table tent'}
                      </p>
                    </div>
                  </div>

                  <Button
                    variant="ghost"
                    size="icon"
                    disabled={isDeleting}
                    title={`Delete Table ${table.tableNumber}`}
                    onClick={() => handleDeleteTable(table)}
                    className="rounded-full w-8 h-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10 shrink-0"
                  >
                    {isDeleting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Trash2 className="w-4 h-4" />
                    )}
                  </Button>
                </div>

                {/* QR Showcase */}
                <div className="p-5 flex-1 flex flex-col items-center justify-center gap-4">
                  <div className="bg-white p-3.5 rounded-2xl border border-amber-900/10 shadow-sm group-hover:scale-[1.02] transition-transform">
                    {orderUrl ? (
                      <QRCodeCanvas
                        id={`qr-canvas-${table.tableNumber}`}
                        value={orderUrl}
                        size={168}
                        level="M"
                        includeMargin
                        fgColor="#24150e"
                        bgColor="#ffffff"
                      />
                    ) : (
                      <div className="w-[168px] h-[168px] flex items-center justify-center text-center text-xs text-muted-foreground">
                        Configure public URL and café details to generate QR
                      </div>
                    )}
                  </div>

                  <div className="w-full flex items-center justify-between gap-2 bg-muted/60 border border-border/50 rounded-xl px-3 py-1.5">
                    <span className="font-mono text-[11px] text-muted-foreground truncate">
                      {orderUrl || orderPath || 'Customer link unavailable'}
                    </span>
                    {orderUrl && (
                      <Link
                        href={orderUrl}
                        target="_blank"
                        title="Test ordering link"
                        className="text-muted-foreground hover:text-primary shrink-0"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </Link>
                    )}
                  </div>
                </div>

                {/* Actions */}
                <div className="px-5 pb-4 pt-1 grid grid-cols-3 gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!orderUrl}
                    onClick={() => handleCopyUrl(table)}
                    className="rounded-xl text-xs gap-1.5 font-medium"
                  >
                    {isCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </Button>

                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!orderUrl}
                    onClick={() => handleDownloadQr(table)}
                    className="rounded-xl text-xs gap-1.5 font-medium"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>PNG</span>
                  </Button>

                  <Button
                    size="sm"
                    disabled={!orderUrl}
                    onClick={() => openPrintWindow([table])}
                    className="rounded-xl text-xs gap-1.5 font-medium"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print</span>
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Single Table Sheet */}
      <Sheet open={addSheetOpen} onOpenChange={setAddSheetOpen}>
        <SheetContent className="sm:max-w-md">
          <SheetHeader>
            <SheetTitle className="font-heading text-xl">Add New Table</SheetTitle>
            <SheetDescription className="text-xs">
              Enter a table number (1–99) and an optional seating label to generate its QR code.
            </SheetDescription>
          </SheetHeader>

          <form onSubmit={handleAddSingleTable} className="space-y-4 mt-6">
            <div className="space-y-1.5">
              <Label htmlFor="newTableNumber" className="text-xs font-semibold">
                Table Number (1–99) <span className="text-destructive">*</span>
              </Label>
              <Input
                id="newTableNumber"
                type="number"
                min={1}
                max={99}
                required
                placeholder="e.g. 5"
                value={newTableNumber}
                onChange={(e) => setNewTableNumber(e.target.value)}
                disabled={isSavingSingle}
                className="rounded-xl"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="newTableLabel" className="text-xs font-semibold">
                Area / Seating Label{' '}
                <span className="text-muted-foreground font-normal">(Optional)</span>
              </Label>
              <Input
                id="newTableLabel"
                type="text"
                maxLength={40}
                placeholder="e.g. Window Booth, Patio"
                value={newTableLabel}
                onChange={(e) => setNewTableLabel(e.target.value)}
                disabled={isSavingSingle}
                className="rounded-xl"
              />
            </div>

            <SheetFooter className="pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setAddSheetOpen(false)}
                className="rounded-full text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSavingSingle}
                className="rounded-full text-xs gap-1.5"
              >
                {isSavingSingle ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5" />
                    <span>Create Table QR</span>
                  </>
                )}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Bulk Add Range Sheet */}
      <Sheet open={rangeSheetOpen} onOpenChange={setRangeSheetOpen}>
        <SheetContent className="sm:max-w-md">
          <SheetHeader>
            <SheetTitle className="font-heading text-xl">Bulk Add Tables</SheetTitle>
            <SheetDescription className="text-xs">
              Create a range of tables at once (existing table numbers are safely skipped).
            </SheetDescription>
          </SheetHeader>

          <form onSubmit={handleAddRange} className="space-y-4 mt-6">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="rangeFrom" className="text-xs font-semibold">
                  From Table
                </Label>
                <Input
                  id="rangeFrom"
                  type="number"
                  min={1}
                  max={99}
                  required
                  value={rangeFrom}
                  onChange={(e) => setRangeFrom(e.target.value)}
                  disabled={isSavingRange}
                  className="rounded-xl"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="rangeTo" className="text-xs font-semibold">
                  To Table
                </Label>
                <Input
                  id="rangeTo"
                  type="number"
                  min={1}
                  max={99}
                  required
                  value={rangeTo}
                  onChange={(e) => setRangeTo(e.target.value)}
                  disabled={isSavingRange}
                  className="rounded-xl"
                />
              </div>
            </div>

            <SheetFooter className="pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setRangeSheetOpen(false)}
                className="rounded-full text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSavingRange}
                className="rounded-full text-xs gap-1.5"
              >
                {isSavingRange ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Generating...</span>
                  </>
                ) : (
                  <>
                    <Layers className="w-3.5 h-3.5" />
                    <span>Generate Tables</span>
                  </>
                )}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
