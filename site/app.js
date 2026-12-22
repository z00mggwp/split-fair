import { balances, decodeGroup, encodeGroup, expensesCsv, settle, toCents } from './split.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};
const KEY = 'split-fair';
let group = { title: '', currency: '', people: [], items: [] };
let notice = '';

try {
  if (location.hash.length > 1) group = decodeGroup(location.hash.slice(1));
  else group = decodeGroup(localStorage.getItem(KEY) ?? encodeGroup(group));
} catch (e) {
  notice = e.message;
}

const money = (cents) => `${(cents / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${group.currency ? ` ${group.currency}` : ''}`;

function render() {
  const code = encodeGroup(group);
  try {
    localStorage.setItem(KEY, code);
  } catch {}
  if (location.hash) history.replaceState(null, '', location.pathname);
  $('title').value = group.title;
  $('currency').value = group.currency;
  $('people').replaceChildren(
    ...group.people.map((p, i) => {
      const used = group.items.some((it) => it.by === i || it.weights[i] > 0);
      const x = el('button', { type: 'button', textContent: '×', title: used ? `${p} is part of an expense` : `Remove ${p}`, disabled: used });
      x.setAttribute('aria-label', `Remove ${p}`);
      x.onclick = () => {
        group.people.splice(i, 1);
        for (const it of group.items) {
          it.weights.splice(i, 1);
          if (it.by > i) it.by--;
        }
        render();
      };
      return el('li', {}, p, x);
    }),
  );
  $('expense').hidden = group.people.length < 2;
  $('hint').hidden = group.people.length >= 2;
  const by = $('by').value;
  $('by').replaceChildren(...group.people.map((p, i) => el('option', { value: i, textContent: p })));
  if (by && by < group.people.length) $('by').value = by;
  $('who').replaceChildren(
    ...group.people.map((p) => el('label', {}, `${p} `, el('input', { type: 'number', min: 0, max: 1000, step: 'any', value: 1 }))),
  );
  $('items').replaceChildren(
    ...group.items.map((it, i) => {
      const x = el('button', { type: 'button', textContent: 'Delete' });
      x.setAttribute('aria-label', `Delete ${it.what}`);
      x.onclick = () => {
        group.items.splice(i, 1);
        render();
      };
      const inIt = group.people.filter((_, k) => it.weights[k] > 0);
      const who = inIt.length === group.people.length ? 'everyone' : inIt.join(', ');
      return el('li', {}, el('div', {}, el('strong', { textContent: it.what }), el('span', { textContent: `${group.people[it.by]} paid for ${who}` })), el('b', { textContent: money(it.cents) }), x);
    }),
  );
  const pays = settle(balances(group.people, group.items));
  $('result').hidden = !group.items.length;
  $('csv').disabled = !group.items.length;
  $('total').textContent = `Total spent: ${money(group.items.reduce((a, i) => a + i.cents, 0))}`;
  $('pays').replaceChildren(
    ...(pays.length ? pays.map((p) => el('li', {}, el('strong', { textContent: group.people[p.from] }), ' pays ', el('strong', { textContent: group.people[p.to] }), el('b', { textContent: money(p.cents) }))) : [el('li', { textContent: 'Everyone is even.' })]),
  );
  $('error').textContent = notice;
  notice = '';
}

$('addperson').onsubmit = (e) => {
  e.preventDefault();
  for (const name of $('person').value.split(',').map((s) => s.trim().slice(0, 60)).filter(Boolean)) if (!group.people.includes(name)) group.people.push(name);
  $('person').value = '';
  render();
  $('person').focus();
};
$('expense').onsubmit = (e) => {
  e.preventDefault();
  try {
    const weights = [...$('who').querySelectorAll('input')].map((i) => Math.max(0, Number(i.value) || 0));
    if (!weights.some(Boolean)) throw new Error('At least one person needs a share');
    group.items.push({ what: $('what').value.trim().slice(0, 100) || 'Expense', cents: toCents($('amount').value), by: Number($('by').value), weights });
    $('what').value = $('amount').value = '';
    render();
    $('what').focus();
  } catch (err) {
    $('error').textContent = err.message;
  }
};
$('title').onchange = $('currency').onchange = () => {
  group.title = $('title').value.trim();
  group.currency = $('currency').value.trim();
  render();
};
$('share').onclick = async () => {
  const link = `${location.origin}${location.pathname}#${encodeGroup(group)}`;
  try {
    await navigator.clipboard.writeText(link);
    $('share').textContent = 'Link copied';
  } catch {
    prompt('Copy this link:', link);
  }
  setTimeout(() => ($('share').textContent = 'Copy link for the group'), 2000);
};
$('csv').onclick = () => {
  const blob = new Blob(['\uFEFF', expensesCsv(group)], { type: 'text/csv;charset=utf-8' });
  const href = URL.createObjectURL(blob);
  el('a', { href, download: 'expenses.csv' }).click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
};
$('reset').onclick = () => {
  if (!confirm('Delete this group from this browser?')) return;
  group = { title: '', currency: group.currency, people: [], items: [] };
  render();
};
render();
