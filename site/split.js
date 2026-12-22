// Shared expenses. All money is whole cents, so nothing is ever lost to rounding.

export function toCents(text) {
  let s = String(text).trim().replace(/[\s'’]/g, '');
  const comma = s.lastIndexOf(',');
  const dot = s.lastIndexOf('.');
  if (comma >= 0 && dot >= 0) {
    // Whichever comes last is the decimal mark: 1.234,50 or 1,234.50
    s = comma > dot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else if (comma >= 0) s = /^\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) throw new Error(`"${text}" is not an amount`);
  const cents = Math.round(Number(s) * 100);
  if (cents <= 0) throw new Error('The amount must be more than zero');
  if (!Number.isSafeInteger(cents)) throw new Error('That amount is too large');
  return cents;
}

/** Splits cents by weight. The leftover cents go to the largest remainders, so the parts always add up. */
export function shares(cents, weights) {
  const total = weights.reduce((a, b) => a + b, 0);
  if (!(total > 0)) throw new Error('Choose at least one person');
  const exact = weights.map((w) => (cents * w) / total);
  const out = exact.map(Math.floor);
  let left = cents - out.reduce((a, b) => a + b, 0);
  const order = exact.map((e, i) => [e - out[i], i]).filter(([, i]) => weights[i] > 0).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let k = 0; left > 0; k++, left--) out[order[k % order.length][1]]++;
  return out;
}

// People added after this expense have no weight in it.
const itemShares = (people, item) => shares(item.cents, people.map((_, i) => item.weights[i] ?? 0));

/**
 * @param {string[]} people
 * @param {{ what: string, cents: number, by: number, weights: number[] }[]} items weights: one per person, 0 = not included
 * @returns {number[]} positive = is owed money, negative = owes money
 */
export function balances(people, items) {
  const net = people.map(() => 0);
  for (const it of items) {
    net[it.by] += it.cents;
    itemShares(people, it).forEach((c, i) => (net[i] -= c));
  }
  return net;
}

function csvText(text) {
  // CSV quoting alone doesn't stop spreadsheets from treating text as a formula.
  if (/^\s*[=+@-]|^[\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

function csvAmount(cents) {
  const digits = String(cents).padStart(3, '0');
  return digits.slice(0, -2) + '.' + digits.slice(-2);
}

export function expensesCsv({ people, items, currency }) {
  const rows = [['Expense', 'Paid by', 'Currency', 'Amount', ...people.map(csvText)].join(',')];
  for (const item of items) {
    const parts = itemShares(people, item);
    rows.push([csvText(item.what), csvText(people[item.by]), csvText(currency), csvAmount(item.cents), ...parts.map(csvAmount)].join(','));
  }
  return rows.join('\r\n') + '\r\n';
}

/** Payments that settle everything: at most (people - 1), matching equal debts first. */
export function settle(net) {
  const left = [...net];
  const pays = [];
  const pay = (from, to, cents) => {
    pays.push({ from, to, cents });
    left[from] += cents;
    left[to] -= cents;
  };
  left.forEach((n, i) => {
    if (n >= 0) return;
    const j = left.findIndex((m) => m === -n);
    if (j >= 0) pay(i, j, -n);
  });
  for (;;) {
    const from = left.indexOf(Math.min(...left));
    const to = left.indexOf(Math.max(...left));
    if (!left.length || left[from] >= 0) return pays;
    pay(from, to, Math.min(-left[from], left[to]));
  }
}

// ----- the whole group fits in a link -----
export function encodeGroup(g) {
  const bytes = new TextEncoder().encode(JSON.stringify([1, g.title, g.currency, g.people, g.items.map((i) => [i.what, i.cents, i.by, i.weights])]));
  return btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Reads a link and checks everything in it, because links come from other people. */
export function decodeGroup(s) {
  let raw;
  try {
    raw = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))));
  } catch {
    throw new Error('This link is damaged');
  }
  const [v, title, currency, people, items] = Array.isArray(raw) ? raw : [];
  const text = (x) => typeof x === 'string' && x.length <= 200;
  const ok =
    v === 1 && text(title) && text(currency) && Array.isArray(people) && people.length <= 100 && people.every(text) && Array.isArray(items) &&
    items.every((i) => Array.isArray(i) && text(i[0]) && Number.isSafeInteger(i[1]) && i[1] > 0 && Number.isInteger(i[2]) && i[2] >= 0 && i[2] < people.length &&
      Array.isArray(i[3]) && i[3].length <= people.length && i[3].every((w) => Number.isFinite(w) && w >= 0 && w <= 1000) && i[3].some((w) => w > 0));
  if (!ok) throw new Error('This link is damaged');
  return { title, currency, people, items: items.map(([what, cents, by, weights]) => ({ what, cents, by, weights })) };
}
