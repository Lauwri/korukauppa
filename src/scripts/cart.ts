// Ostoskori tallennetaan kävijän omaan selaimeen (localStorage).
// Jokainen koru on uniikki, joten samaa tuotetta voi olla korissa vain yksi.

export interface CartItem {
  id: string;
  title: string;
  price: number;
  image: string;
  url: string;
}

const KEY = 'kivenkajo-ostoskori-v1';

export function readCart(): CartItem[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(raw) ? raw.filter((x) => x && typeof x.id === 'string') : [];
  } catch {
    return [];
  }
}

export function writeCart(items: CartItem[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(items));
  } catch {
    /* yksityinen selaus tms. – kori toimii vain tämän sivun ajan */
  }
  document.dispatchEvent(new CustomEvent('cart:change', { detail: items }));
}

export function inCart(id: string): boolean {
  return readCart().some((x) => x.id === id);
}

export function addToCart(item: CartItem): void {
  const items = readCart();
  if (!items.some((x) => x.id === item.id)) writeCart([...items, item]);
}

export function removeFromCart(id: string): void {
  writeCart(readCart().filter((x) => x.id !== id));
}

export function clearCart(): void {
  writeCart([]);
}

export const basePath = (): string => document.documentElement.dataset.base ?? '';

export const formatEuro = (n: number): string =>
  new Intl.NumberFormat('fi-FI', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(n);
