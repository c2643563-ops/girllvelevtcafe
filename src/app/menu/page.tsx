'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ThemeToggle } from '@/components/ThemeToggle';
import {
  ChefHat,
  Clock,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  UtensilsCrossed,
  X,
  ArrowRight,
} from 'lucide-react';
import type { MenuItem, Order, OrderType } from '@/lib/types';
import { formatPKR } from '@/lib/format';

interface CartEntry {
  item: MenuItem;
  quantity: number;
  notes: string;
}

function MenuContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const initialTable = Math.min(15, Math.max(1, parseInt(searchParams.get('table') || '1', 10) || 1));
  const activeOrderId = searchParams.get('orderId') || '';
  const [tableNumber, setTableNumber] = useState<number>(initialTable);
  const [existingOrder, setExistingOrder] = useState<Order | null>(null);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [cartOpen, setCartOpen] = useState(false);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [orderType, setOrderType] = useState<OrderType>('DINE_IN');
  const [orderNotes, setOrderNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const t = parseInt(searchParams.get('table') || '', 10);
    if (!Number.isNaN(t) && t >= 1 && t <= 15) {
      setTableNumber(t);
    }
  }, [searchParams]);

  useEffect(() => {
    if (!activeOrderId) {
      setExistingOrder(null);
      return;
    }
    fetch(`/api/orders/${activeOrderId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.order && d.order.status !== 'CANCELLED' && !d.order.isSettledClosed) {
          setExistingOrder(d.order);
          setTableNumber(d.order.tableNumber);
        } else {
          setExistingOrder(null);
        }
      })
      .catch(() => setExistingOrder(null));
  }, [activeOrderId]);

  useEffect(() => {
    fetch('/api/menu')
      .then((r) => r.json())
      .then((data) => {
        setMenu((data.items || []).filter((i: MenuItem) => i.isAvailable));
      })
      .finally(() => setLoading(false));
  }, []);

  const categories = useMemo(() => {
    const cats = Array.from(new Set(menu.map((m) => m.category)));
    return ['All', ...cats];
  }, [menu]);

  const filteredMenu = useMemo(() => {
    return menu.filter((item) => {
      const catMatch = activeCategory === 'All' || item.category === activeCategory;
      const q = search.trim().toLowerCase();
      const textMatch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return catMatch && textMatch;
    });
  }, [menu, activeCategory, search]);

  const addToCart = (item: MenuItem) => {
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.item.id === item.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + 1 };
        return copy;
      }
      return [...prev, { item, quantity: 1, notes: '' }];
    });
  };

  const updateQty = (itemId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.item.id === itemId ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0)
    );
  };

  const updateItemNotes = (itemId: string, notes: string) => {
    setCart((prev) =>
      prev.map((c) => (c.item.id === itemId ? { ...c, notes } : c))
    );
  };

  const getQty = (itemId: string) => cart.find((c) => c.item.id === itemId)?.quantity || 0;

  const cartCount = cart.reduce((s, c) => s + c.quantity, 0);
  const cartTotal = cart.reduce((s, c) => s + c.item.price * c.quantity, 0);

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;
    setError('');
    setSubmitting(true);

    try {
      if (existingOrder) {
        const res = await fetch(`/api/orders/${existingOrder.id}/items`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tableNumber: existingOrder.tableNumber,
            notes: orderNotes.trim() || undefined,
            clientRequestId: `add-${existingOrder.id}-${Date.now()}`,
            items: cart.map((c) => ({
              menuItemId: c.item.id,
              name: c.item.name,
              price: c.item.price,
              quantity: c.quantity,
              notes: c.notes.trim() || undefined,
            })),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || 'Could not add items to existing order');
          setSubmitting(false);
          return;
        }
        setCart([]);
        setCartOpen(false);
        router.push(`/order/${existingOrder.id}`);
        return;
      }

      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tableNumber,
          customerName: customerName.trim() || `Table ${tableNumber} Guest`,
          customerPhone: customerPhone.trim() || undefined,
          orderType,
          notes: orderNotes.trim() || undefined,
          items: cart.map((c) => ({
            menuItemId: c.item.id,
            name: c.item.name,
            price: c.item.price,
            quantity: c.quantity,
            notes: c.notes.trim() || undefined,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not place order');
        setSubmitting(false);
        return;
      }
      setCart([]);
      setCartOpen(false);
      router.push(`/order/${data.order.id}`);
    } catch {
      setError('Network error while placing order');
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF6F0] pb-28 text-[#24140B] dark:bg-[#140C07] dark:text-[#FAF6F0] transition-colors">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-[#C9A227]/30 bg-[#FFFDF9]/95 backdrop-blur dark:bg-[#1A100A]/95 dark:border-[#C9A227]/20">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#5C3620] text-[#E8D28A] shadow">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-serif text-lg font-bold text-[#3B2314] dark:text-[#FFFDF9] sm:text-xl">
                Cafe Time
              </h1>
              <p className="text-[11px] font-semibold uppercase tracking-widest text-[#9A7418] dark:text-[#C9A227]">
                QR Table Ordering
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            <label className="hidden text-xs font-semibold text-[#664F42] dark:text-[#D7C8BD] sm:inline">
              Table:
            </label>
            <select
              value={tableNumber}
              disabled={Boolean(existingOrder)}
              onChange={(e) => setTableNumber(Number(e.target.value))}
              className="rounded-xl border border-[#C9A227]/60 bg-[#FAF6F0] px-3 py-2 text-xs font-bold text-[#3B2314] focus:outline-none disabled:opacity-75 dark:bg-[#2B1B12] dark:text-[#E8D28A]"
            >
              {Array.from({ length: 15 }, (_, idx) => idx + 1).map((t) => (
                <option key={t} value={t}>
                  Table {t}
                </option>
              ))}
            </select>

            <button
              onClick={() => setCartOpen(true)}
              className="relative flex items-center gap-2 rounded-xl bg-[#5C3620] px-3.5 py-2 text-xs font-bold text-[#FFFDF9] shadow hover:bg-[#3B2314] transition"
            >
              <ShoppingBag className="h-4 w-4 text-[#E8D28A]" />
              <span>{cartCount}</span>
            </button>

            <ThemeToggle compact />
          </div>
        </div>
      </header>

      {/* Active Order Addition Banner */}
      {existingOrder && (
        <div className="border-b border-[#C9A227]/50 bg-[#24160E] px-4 py-3 text-[#FAF6F0]">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
            <div className="text-xs">
              <span className="mr-2 rounded-full bg-[#C9A227] px-2.5 py-0.5 text-[10px] font-bold text-[#24140B]">
                ADDING TO ACTIVE ORDER
              </span>
              <strong className="text-[#E8D28A]">
                {existingOrder.orderNumber} (Table {existingOrder.tableNumber})
              </strong>{' '}
              • Current Bill: <strong>{formatPKR(existingOrder.total)}</strong> • New items will merge into the same bill.
            </div>
            <Link
              href={`/order/${existingOrder.id}`}
              className="rounded-lg border border-[#C9A227]/50 px-3 py-1 text-xs font-bold text-[#E8D28A] hover:bg-white/10"
            >
              Back to Order Tracker →
            </Link>
          </div>
        </div>
      )}

      {/* Elegant Table Banner */}
      <div className="bg-gradient-to-r from-[#3B2314] via-[#5C3620] to-[#3B2314] px-4 py-6 text-[#FFFDF9]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#C9A227] px-3 py-0.5 text-[11px] font-bold text-[#24140B]">
              <UtensilsCrossed className="h-3 w-3" />
              DINE-IN • TABLE {tableNumber}
            </span>
            <h2 className="mt-2 font-serif text-2xl font-bold sm:text-3xl">
              Curated Charcoal Grill &amp; Cafe Menu
            </h2>
            <p className="mt-1 text-xs text-[#EDE0D5] sm:text-sm">
              Order straight from your table — track kitchen progress live &amp; pay with Easypaisa, JazzCash, Bank or Cash.
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#C9A227]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search steaks, burgers, chai..."
              className="w-full rounded-xl border border-[#E8D28A]/40 bg-white/10 py-2.5 pl-9 pr-3 text-sm text-white placeholder:text-[#D4BEB0] focus:bg-white/15 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Category Pills */}
      <div className="sticky top-[65px] z-20 border-b border-[#E7DCCB] bg-[#FAF6F0]/95 backdrop-blur dark:border-[#C9A227]/20 dark:bg-[#1A100A]/95">
        <div className="mx-auto flex max-w-6xl gap-2 overflow-x-auto px-4 py-3">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition ${
                activeCategory === cat
                  ? 'bg-[#5C3620] text-[#FFFDF9] shadow'
                  : 'border border-[#D8CCBA] bg-white text-[#3B2314] hover:border-[#5C3620] dark:border-[#C9A227]/30 dark:bg-[#2B1B12] dark:text-[#FAF6F0]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Menu Grid */}
      <main className="mx-auto max-w-6xl px-4 py-6">
        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="h-48 animate-pulse rounded-2xl bg-[#EFE5D5]" />
            ))}
          </div>
        ) : filteredMenu.length === 0 ? (
          <div className="rounded-2xl border border-[#E3D7C5] bg-white p-10 text-center">
            <p className="font-serif text-xl font-bold text-[#3B2314]">No dishes match your search</p>
            <p className="mt-1 text-xs text-[#6E5648]">Try clearing your search or selecting All categories.</p>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredMenu.map((item) => {
              const qty = getQty(item.id);
              return (
                <div
                  key={item.id}
                  className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-[#E3D7C5] bg-[#FFFDF9] shadow-sm hover:border-[#C9A227] hover:shadow-lg dark:border-[#C9A227]/25 dark:bg-[#24160E] transition"
                >
                  <div>
                    {/* Dish Photo */}
                    <div className="relative h-48 w-full overflow-hidden bg-[#2A170D]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.imageUrl || `/menu/${item.id}.jpg`}
                        alt={item.name}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        loading="lazy"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/20" />
                      <div className="absolute left-3 right-3 top-3 flex items-center justify-between gap-2">
                        <span className="rounded-full bg-[#FFFDF9]/95 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#5C3620] shadow">
                          {item.category}
                        </span>
                        {item.tag && (
                          <span className="rounded-full bg-[#C9A227] px-2.5 py-0.5 text-[10px] font-bold text-[#24140B] shadow">
                            {item.tag}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="p-5 pb-0">
                      <h3 className="font-serif text-xl font-bold text-[#3B2314] dark:text-[#FFFDF9] leading-snug">
                        {item.name}
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#6A5245] dark:text-[#D7C8BD]">
                        {item.description}
                      </p>
                    </div>
                  </div>

                  <div className="mx-5 mb-5 mt-5 flex items-center justify-between border-t border-[#F0E7D8] pt-3.5 dark:border-[#C9A227]/20">
                    <div>
                      <p className="font-serif text-lg font-bold text-[#5C3620] dark:text-[#E8D28A]">
                        {formatPKR(item.price)}
                      </p>
                      <p className="flex items-center gap-1 text-[10px] text-[#876D5E] dark:text-[#B39B8D]">
                        <Clock className="h-3 w-3" /> {item.prepMinutes} mins
                      </p>
                    </div>

                    {qty === 0 ? (
                      <button
                        onClick={() => addToCart(item)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#5C3620] px-4 py-2 text-xs font-bold text-[#FFFDF9] shadow hover:bg-[#3B2314] transition"
                      >
                        <Plus className="h-3.5 w-3.5 text-[#E8D28A]" />
                        Add
                      </button>
                    ) : (
                      <div className="flex items-center gap-2 rounded-xl border border-[#5C3620] bg-[#FAF6F0] p-1">
                        <button
                          onClick={() => updateQty(item.id, -1)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-[#3B2314] shadow-sm hover:bg-[#5C3620] hover:text-white transition"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="min-w-[20px] text-center text-xs font-bold text-[#3B2314]">
                          {qty}
                        </span>
                        <button
                          onClick={() => updateQty(item.id, 1)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#5C3620] text-white shadow-sm hover:bg-[#3B2314] transition"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Floating Bottom Cart Bar */}
      {cartCount > 0 && !cartOpen && (
        <div className="fixed bottom-4 left-0 right-0 z-30 px-4">
          <div className="mx-auto flex max-w-xl items-center justify-between rounded-2xl border border-[#C9A227]/60 bg-[#3B2314] px-5 py-3.5 text-[#FFFDF9] shadow-2xl">
            <div>
              <p className="text-xs text-[#E8D28A] font-semibold">
                Table {tableNumber} • {cartCount} {cartCount === 1 ? 'item' : 'items'}
              </p>
              <p className="font-serif text-lg font-bold">{formatPKR(cartTotal)}</p>
            </div>
              <button
              onClick={() => setCartOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#C9A227] px-5 py-2.5 text-sm font-bold text-[#24140B] shadow hover:bg-[#E8D28A] transition"
            >
              {existingOrder ? 'Review Additional Items' : 'View Cart & Order'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Slide-over Cart & Checkout Drawer */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm">
          <div className="flex h-full w-full max-w-md flex-col bg-[#FFFDF9] shadow-2xl dark:bg-[#24160E] dark:text-[#FAF6F0]">
            <div className="flex items-center justify-between border-b border-[#E5DAC8] bg-[#3B2314] px-5 py-4 text-[#FFFDF9] dark:border-[#C9A227]/30">
              <div>
                <h3 className="font-serif text-xl font-bold">
                  {existingOrder
                    ? `Add to Order ${existingOrder.orderNumber}`
                    : 'Your Cafe Time Order'}
                </h3>
                <p className="text-xs text-[#E8D28A]">
                  Table {tableNumber} • {existingOrder ? 'Additional Kitchen Ticket' : 'Cafe Time'}
                </p>
              </div>
              <button
                onClick={() => setCartOpen(false)}
                className="rounded-lg p-1.5 text-[#E8D28A] hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handlePlaceOrder} className="flex flex-1 flex-col overflow-hidden">
              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                {cart.length === 0 ? (
                  <p className="py-12 text-center text-sm text-[#6E5648]">
                    Your cart is empty. Add signature dishes from the menu!
                  </p>
                ) : (
                  <>
                    <div className="space-y-3">
                      {cart.map((entry) => (
                        <div
                          key={entry.item.id}
                          className="rounded-xl border border-[#E6DAC8] bg-[#FAF6F0] p-3 space-y-2"
                        >
                          <div className="flex items-center justify-between">
                            <div className="pr-3">
                              <p className="text-sm font-bold text-[#3B2314]">{entry.item.name}</p>
                              <p className="text-xs text-[#6E5648]">
                                {formatPKR(entry.item.price)} each
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => updateQty(entry.item.id, -1)}
                                className="h-7 w-7 rounded-lg border border-[#D8CCBA] bg-white text-xs font-bold text-[#3B2314]"
                              >
                                -
                              </button>
                              <span className="w-5 text-center text-xs font-bold">{entry.quantity}</span>
                              <button
                                type="button"
                                onClick={() => updateQty(entry.item.id, 1)}
                                className="h-7 w-7 rounded-lg bg-[#5C3620] text-xs font-bold text-white"
                              >
                                +
                              </button>
                            </div>
                          </div>
                          <input
                            type="text"
                            value={entry.notes}
                            onChange={(e) => updateItemNotes(entry.item.id, e.target.value)}
                            placeholder="Cooking preference (e.g. spicy, no mayo)..."
                            className="w-full rounded-lg border border-[#D8CCBA] bg-white px-2.5 py-1.5 text-[11px] text-[#24140B] focus:outline-none"
                          />
                        </div>
                      ))}
                    </div>

                    {!existingOrder && (
                    <div className="space-y-3 border-t border-[#E6DAC8] pt-4">
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setOrderType('DINE_IN')}
                          className={`rounded-xl border py-2 text-xs font-bold transition ${
                            orderType === 'DINE_IN'
                              ? 'border-[#5C3620] bg-[#5C3620] text-white'
                              : 'border-[#D8CCBA] bg-white text-[#3B2314]'
                          }`}
                        >
                          Dine-In (Table {tableNumber})
                        </button>
                        <button
                          type="button"
                          onClick={() => setOrderType('TAKEAWAY')}
                          className={`rounded-xl border py-2 text-xs font-bold transition ${
                            orderType === 'TAKEAWAY'
                              ? 'border-[#5C3620] bg-[#5C3620] text-white'
                              : 'border-[#D8CCBA] bg-white text-[#3B2314]'
                          }`}
                        >
                          Takeaway Bag
                        </button>
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-[#5C4538] dark:text-[#E8D28A]">
                          Your Name (optional)
                        </label>
                        <input
                          type="text"
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          placeholder={`Table ${tableNumber} Guest`}
                          className="w-full rounded-xl border border-[#D8CCBA] bg-white px-3 py-2 text-sm text-[#24140B] focus:border-[#5C3620] focus:outline-none dark:border-[#C9A227]/35 dark:bg-[#2B1B12] dark:text-[#FAF6F0]"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-[#5C4538] dark:text-[#E8D28A]">
                          Phone (optional)
                        </label>
                        <input
                          type="tel"
                          value={customerPhone}
                          onChange={(e) => setCustomerPhone(e.target.value)}
                          placeholder="0300-1234567"
                          className="w-full rounded-xl border border-[#D8CCBA] bg-white px-3 py-2 text-sm text-[#24140B] focus:border-[#5C3620] focus:outline-none dark:border-[#C9A227]/35 dark:bg-[#2B1B12] dark:text-[#FAF6F0]"
                        />
                      </div>
                    </div>
                    )}

                    <div className="border-t border-[#E6DAC8] pt-3">
                      <label className="mb-1 block text-xs font-semibold text-[#5C4538] dark:text-[#E8D28A]">
                        Kitchen Special Instructions
                      </label>
                      <textarea
                        rows={2}
                        value={orderNotes}
                        onChange={(e) => setOrderNotes(e.target.value)}
                        placeholder="e.g., Medium-well steak, extra garlic sauce..."
                        className="w-full rounded-xl border border-[#D8CCBA] bg-white px-3 py-2 text-sm text-[#24140B] focus:border-[#5C3620] focus:outline-none dark:border-[#C9A227]/35 dark:bg-[#2B1B12] dark:text-[#FAF6F0]"
                      />
                    </div>
                  </>
                )}

                {error && (
                  <div className="rounded-xl bg-red-50 p-3 text-xs font-semibold text-red-700">
                    {error}
                  </div>
                )}
              </div>

              {cart.length > 0 && (
                <div className="border-t border-[#E5DAC8] bg-[#FAF6F0] p-5 space-y-3 dark:border-[#C9A227]/25 dark:bg-[#1A100A]">
                  {existingOrder ? (
                    <div className="space-y-1 text-xs">
                      <div className="flex justify-between text-[#664F42] dark:text-[#D7C8BD]">
                        <span>Existing Order ({existingOrder.orderNumber})</span>
                        <span>{formatPKR(existingOrder.total)}</span>
                      </div>
                      <div className="flex justify-between text-[#5C3620] font-semibold dark:text-[#E8D28A]">
                        <span>Additional Items</span>
                        <span>+{formatPKR(cartTotal)}</span>
                      </div>
                      <div className="flex items-center justify-between border-t border-[#D8CCBA] pt-1.5">
                        <span className="text-sm font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                          Updated Grand Total
                        </span>
                        <span className="font-serif text-xl font-bold text-[#5C3620] dark:text-[#E8D28A]">
                          {formatPKR(existingOrder.total + cartTotal)}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-[#664F42] dark:text-[#D7C8BD]">Order Total</span>
                      <span className="font-serif text-2xl font-bold text-[#5C3620] dark:text-[#E8D28A]">
                        {formatPKR(cartTotal)}
                      </span>
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#5C3620] py-3.5 text-sm font-bold text-[#FFFDF9] shadow-lg hover:bg-[#3B2314] disabled:opacity-60 transition"
                  >
                    <ChefHat className="h-4 w-4 text-[#E8D28A]" />
                    {submitting
                      ? 'Sending to Kitchen...'
                      : existingOrder
                      ? 'Add to Existing Order'
                      : 'Place Order & Proceed to Payment'}
                  </button>
                </div>
              )}
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function MenuPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#FAF6F0] text-[#3B2314]">
          Loading Cafe Time Menu...
        </div>
      }
    >
      <MenuContent />
    </Suspense>
  );
}
