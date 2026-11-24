'use client'

import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { AuthUser, Product, Settings } from '@/lib/types'

export type CartItem = {
  productId: string
  code: string
  name: string
  brand: string
  price: number
  image: string
  cpu: string
  ram: string
  gpu: string
  storage: string
  qty: number
}

type AppStore = {
  user: AuthUser | null
  impersonating: boolean
  impersonatorName: string | null
  settings: Settings | null
  products: Product[]
  categories: { key: string; label: string }[]
  cart: CartItem[]
  wishlist: string[]
  cartOpen: boolean
  searchOpen: boolean
  quickView: Product | null
  mobileMenuOpen: boolean
  custLoginOpen: boolean
  saleModal: { productId?: string; orderId?: string } | null
  blinkAccountId: string | null

  setUser: (u: AuthUser | null) => void
  setImpersonation: (on: boolean, name?: string | null) => void
  setSettings: (s: Settings) => void
  setProducts: (p: Product[]) => void
  setCategories: (c: { key: string; label: string }[]) => void
  addToCart: (p: Product) => void
  removeFromCart: (productId: string) => void
  setQty: (productId: string, qty: number) => void
  clearCart: () => void
  toggleWishlist: (productId: string) => void
  setCartOpen: (open: boolean) => void
  setSearchOpen: (open: boolean) => void
  setQuickView: (p: Product | null) => void
  setMobileMenuOpen: (open: boolean) => void
  setCustLoginOpen: (open: boolean) => void
  openSaleModal: (target?: { productId?: string; orderId?: string }) => void
  closeSaleModal: () => void
  setBlinkAccountId: (id: string | null) => void
}

export const useApp = create<AppStore>()(
  persist(
    (set, get) => ({
      user: null,
      impersonating: false,
      impersonatorName: null,
      settings: null,
      products: [],
      categories: [],
      saleModal: null,
      blinkAccountId: null,
      cart: [],
      wishlist: [],
      cartOpen: false,
      searchOpen: false,
      quickView: null,
      mobileMenuOpen: false,
      custLoginOpen: false,

      setUser: (user) => set({ user }),
      setImpersonation: (impersonating, name = null) => set({ impersonating, impersonatorName: impersonating ? name : null }),
      setSettings: (settings) => set({ settings }),
      setProducts: (products) => set({ products }),
      setCategories: (categories) => set({ categories }),

      addToCart: (p) => {
        const existing = get().cart.find((c) => c.productId === p.id)
        if (existing) {
          set({
            cart: get().cart.map((c) =>
              c.productId === p.id ? { ...c, qty: Math.min(c.qty + 1, Math.max(p.stock, 1)) } : c
            ),
          })
        } else {
          set({
            cart: [
              ...get().cart,
              {
                productId: p.id,
                code: p.code,
                name: p.name,
                brand: p.brand,
                price: p.price,
                image: p.image,
                cpu: p.cpu,
                ram: p.ram,
                gpu: p.gpu,
                storage: p.storage,
                qty: 1,
              },
            ],
          })
        }
      },

      removeFromCart: (productId) => set({ cart: get().cart.filter((c) => c.productId !== productId) }),
      setQty: (productId, qty) =>
        set({
          cart: get()
            .cart.map((c) => (c.productId === productId ? { ...c, qty: Math.max(0, qty) } : c))
            .filter((c) => c.qty > 0),
        }),
      clearCart: () => set({ cart: [] }),

      toggleWishlist: (productId) => {
        const w = get().wishlist
        set({ wishlist: w.includes(productId) ? w.filter((x) => x !== productId) : [...w, productId] })
      },

      setCartOpen: (cartOpen) => set({ cartOpen }),
      setSearchOpen: (searchOpen) => set({ searchOpen }),
      setQuickView: (quickView) => set({ quickView }),
      setMobileMenuOpen: (mobileMenuOpen) => set({ mobileMenuOpen }),
      setCustLoginOpen: (custLoginOpen) => set({ custLoginOpen }),
      openSaleModal: (target) => set({ saleModal: target ?? {} }),
      closeSaleModal: () => set({ saleModal: null }),
      setBlinkAccountId: (blinkAccountId) => set({ blinkAccountId }),
    }),
    {
      name: 'glm-store',
      partialize: (s) => ({ cart: s.cart, wishlist: s.wishlist }),
    }
  )
)
