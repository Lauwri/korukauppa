import settingsData from '../data/settings.json';
import homeData from '../data/home.json';

export const settings = settingsData;
export const home = homeData;

const base = import.meta.env.BASE_URL.replace(/\/$/, '');

/** Sisäinen linkki, joka toimii myös GitHub Pagesin alipolussa. */
export function url(path = '/'): string {
  if (/^(https?:|mailto:|tel:|#)/.test(path)) return path;
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

/** Täysi osoite (esim. some-jakoja ja hakukoneita varten). */
export function absoluteUrl(path: string, site: URL | undefined): string {
  return new URL(url(path), site ?? 'http://localhost').toString();
}

const euro = new Intl.NumberFormat('fi-FI', { style: 'currency', currency: 'EUR', minimumFractionDigits: 0, maximumFractionDigits: 2 });
const euroFixed = new Intl.NumberFormat('fi-FI', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2 });

export function formatPrice(value: number): string {
  return (Number.isInteger(value) ? euro : euroFixed).format(value);
}

const dateFmt = new Intl.DateTimeFormat('fi-FI', { day: 'numeric', month: 'long', year: 'numeric' });
export function formatDate(d: Date): string {
  return dateFmt.format(d);
}

export const categoryLabels: Record<string, string> = {
  korvakorut: 'Korvakorut',
  korvarenkaat: 'Korvarenkaat',
  kaulakorut: 'Kaulakorut',
  rannekorut: 'Rannekorut',
  muut: 'Muut korut',
};
export function categoryLabel(id: string): string {
  return categoryLabels[id] ?? id.charAt(0).toUpperCase() + id.slice(1);
}

export const statusLabels = { available: 'Saatavilla', reserved: 'Varattu', sold: 'Myyty' } as const;

/** Tilaaminen on käytössä, kun sähköposti tai lomakeavain on asetettu. */
export const ordersOpen = Boolean(settings.email?.trim() || settings.orders?.web3formsKey?.trim());

/** Pysyvä luku tekstistä: sama koru saa aina saman koristeen samaan kulmaan. */
export function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
