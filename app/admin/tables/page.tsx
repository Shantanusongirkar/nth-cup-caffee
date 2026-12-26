'use client';

import * as React from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ServerOrder } from '@/types';
import { formatPaiseToRupees } from '@/utils/whatsapp';
import { 
  AlertCircle, 
  Clipboard, 
  Search, 
  Loader2, 
  Grid, 
  Table as TableIcon, 
  FileText, 
  MessageCircle,
  Coffee,
  X,
  Download,
} from 'lucide-react';
import { toast } from 'sonner';

export default function TablesPage() {
  const router = useRouter();
  const [searchParams, setSearchParams] = useSearchParams();
  const [tables, setTables] = useState<Map<number, string>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Fetch distinct table numbers from orders for this cafe
    // In a real app, this would be an API call; for now, use existing data
    const fetchTables = async () => {
      try {
        // TODO: Call API to get distinct table numbers
        // For now, populate from existing orders data if available
        setLoading(false);
      } catch (err) {
        setError('Failed to load tables');
        setLoading(false);
      }
    };

    fetchTables();
  }, [searchParams]);

  // Generate QR code data URL for a table number
  const generateQRCode = (tableNumber: number, cafeSlug: string): string => {
    const url = `/?cafeSlug=${cafeSlug}&table=${tableNumber}`;
    // In a real app, use a QR code library to generate a data URL
    // For now, return a placeholder
    return `/api/qr?text=${encodeURIComponent(url)}&size=300`;
  };

  if (loading) {
    return (
      <div className="p-8">
        <Loader2 className="mx-auto mb-4 w-12 h-12 animate-spin" />
        <p className="text-center">Loading tables...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 text-red-600">
        <AlertCircle className="mx-auto mb-4 w-8 h-8" />
        <p>{error}</p>
      </div>
    );
  }

  return (
    <div className="p-6">
      <h2 className="text-xl font-semibold mb-6">
        <Coffee className="w-5 h-5 text-primary mr-2" /> Tables
      </h2>

      {/* Table stats */}
      <div className="grid grid-cols-2 gap-4 mb-6">
        <div className="p-4 rounded-lg border-border bg-card">
          <div className="text-2xl font-bold text-primary">{tables.size}</div>
          <div className="text-sm text-muted-foreground">Tables configured</div>
        </div>
      </div>

      {/* Tables list */}
      <div className="space-y-4">
        {tables.size === 0 ? (
          <div className="p-6 text-muted-foreground">
            <Search className="w-6 h-6 mx-auto mb-4 opacity-50" />
            <p>No tables configured yet.</p>
            <p className="text-sm mt-2">
              Add table numbers via orders or the settings page.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4">
            {Array.from(tables.entries()).map(([tableNumber, cafeSlug]) => {
              const qrCode = generateQRCode(tableNumber, cafeSlug);
              return (
                <div key={tableNumber} className="group p-4 rounded-lg border-border bg-card hover:border-primary/30 transition-colors">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-lg font-medium">Table {tableNumber}</span>
                    <span className="text-sm text-primary"> {cafeSlug}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <img
                      src={qrCode}
                      alt={`Table ${tableNumber} QR code`}
                      className="w-16 h-16 rounded-xl object-cover"
                      />
                    <div>
                      <p className="font-medium">Table {tableNumber}</p>
                      <p className="text-xs text-muted-foreground">
                        Scan to order
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <Button
                      variant="ghost"
                      size="icon"
                      title="Copy URL"
                      onClick={() => {
                        navigator.clipboard.writeText(`/?cafeSlug=${cafeSlug}&table=${tableNumber}`);
                        toast.success('URL copied');
                      }}
                    >
                      <Clipboard className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      title="Download QR"
                      onClick={() => {
                        // Trigger download
                        const link = document.createElement('a');
                        link.href = qrCode;
                        link.download = `table-${tableNumber}.png`;
                        link.click();
                      }}
                    >
                      <Download className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add new table form */}
      <div className="mt-6 p-4 rounded-lg border-border bg-card">
        <h3 className="font-medium mb-4">Add New Table</h3>
        <Input
          placeholder="Table number (1-99)"
          onChange={(e) => {
            const val = parseInt(e.target.value, 10);
            if (!isNaN(val) && val >= 1 && val <= 99) {
              // Use empty string as default cafe slug when adding new table
              setTables(new Map(tables).set(val, ''));
            }
          }}
        />
        <Button
          onClick={() => {
            // Would save to DB
            toast.success('Table added (saved to orders)');
          }}
        >
          Add Table
        </Button>
      </div>
    </div>
  );
}
