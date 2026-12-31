'use client';

import { useState, useEffect, useCallback } from 'react';
import { MenuItem } from '@/types';
import { useCartStore } from '@/store/cart-store';
import { getCafeSlugFromSearch } from '@/lib/cafe-order-url';

interface UseMenuReturn {
  items: MenuItem[];
  isLoading: boolean;
  error: string | null;
  retry: () => void;
  cafeSlug: string;
  cafeName: string;
}

/**
 * Fetches only the active café's database menu and exposes a retry state.
 */
export function useMenu(): UseMenuReturn {
  const [items, setItems] = useState<MenuItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [cafeSlug, setCafeSlug] = useState('');
  const [cafeName, setCafeName] = useState('');
  const setCafeContext = useCartStore((state) => state.setCafeContext);

  useEffect(() => {
    let cancelled = false;

    async function fetchMenu() {
      try {
        setIsLoading(true);
        setError(null);
        const slug = getCafeSlugFromSearch(window.location.search);
        if (!slug) throw new Error('This menu link is missing its café identifier. Please scan the café QR code again.');
        setCafeSlug(slug);
        const response = await fetch(`/api/menu?cafeSlug=${encodeURIComponent(slug)}`, { cache: 'no-store' });
        if (!response.ok) throw new Error(`Menu could not be loaded (${response.status}).`);
        const json = await response.json();
        if (!Array.isArray(json.items)) throw new Error('Menu response was invalid.');
        const data: MenuItem[] = json.items;
        setCafeContext(slug, Number.isInteger(json.taxRate) ? json.taxRate : 0, data);
        if (!cancelled) {
          setItems(data);
          setCafeName(typeof json.cafeName === 'string' ? json.cafeName : '');
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load menu');
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    fetchMenu();

    return () => {
      cancelled = true;
    };
  }, [attempt, setCafeContext]);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  return { items, isLoading, error, retry, cafeSlug, cafeName };
}
