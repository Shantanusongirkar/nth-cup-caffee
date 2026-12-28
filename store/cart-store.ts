'use client';

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { CartStore, MenuItem } from '@/types';

export const useCartStore = create<CartStore>()(
  persist(
    (set, get) => ({
      items: [],
      tableNumber: '',
      taxRate: 5,
      cafeSlug: '',
      orderType: 'PARCEL',

      addItem: (item: MenuItem) => {
        set((state) => {
          const existing = state.items.find((ci) => ci.item.id === item.id);
          if (existing) {
            return {
              items: state.items.map((ci) =>
                ci.item.id === item.id
                  ? { ...ci, quantity: ci.quantity + 1 }
                  : ci
              ),
            };
          }
          return { items: [...state.items, { item, quantity: 1 }] };
        });
      },

      removeItem: (itemId: string) => {
        set((state) => ({
          items: state.items.filter((ci) => ci.item.id !== itemId),
        }));
      },

      increaseQuantity: (itemId: string) => {
        set((state) => ({
          items: state.items.map((ci) =>
            ci.item.id === itemId
              ? { ...ci, quantity: ci.quantity + 1 }
              : ci
          ),
        }));
      },

      decreaseQuantity: (itemId: string) => {
        set((state) => {
          const existing = state.items.find((ci) => ci.item.id === itemId);
          if (existing && existing.quantity <= 1) {
            return { items: state.items.filter((ci) => ci.item.id !== itemId) };
          }
          return {
            items: state.items.map((ci) =>
              ci.item.id === itemId
                ? { ...ci, quantity: ci.quantity - 1 }
                : ci
            ),
          };
        });
      },

      clearCart: () => {
        set({ items: [] });
      },

      clearTableNumber: () => {
        set({ tableNumber: '' });
      },

      setTableNumber: (value: string) => {
        set({ tableNumber: value.trim(), ...(value.trim() ? { orderType: 'DINE_IN' as const } : {}) });
      },
      setOrderType: (value) => set({ orderType: value, ...(value === 'PARCEL' ? { tableNumber: '' } : {}) }),
      setCafeContext: (cafeSlug: string, taxRate: number, menuItems?: MenuItem[]) => {
        const current = get().cafeSlug;
        if (current !== cafeSlug && get().items.length > 0) set({ items: [], tableNumber: '', orderType: 'PARCEL' });
        const menuById = new Map((menuItems ?? []).map((item) => [item.id, item]));
        set((state) => ({
          cafeSlug,
          taxRate,
          items: state.items.map((cartItem) => ({ ...cartItem, item: menuById.get(cartItem.item.id) ?? cartItem.item })),
        }));
      },

      getSubtotal: () => {
        return get().items.reduce(
          (sum, ci) => sum + (ci.item.priceInPaise ?? Math.round(ci.item.price * 100)) * ci.quantity,
          0
        );
      },

      getTax: () => {
        return Math.round(get().getSubtotal() * get().taxRate / 100);
      },

      getTotal: () => {
        return get().getSubtotal() + get().getTax();
      },

      getItemCount: () => {
        return get().items.reduce((sum, ci) => sum + ci.quantity, 0);
      },
    }),
    {
      name: 'nth-cup-cart',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        items: state.items,
        tableNumber: state.tableNumber,
        taxRate: state.taxRate,
        cafeSlug: state.cafeSlug,
        orderType: state.orderType,
      }),
    }
  )
);
