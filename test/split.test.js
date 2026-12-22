import assert from 'node:assert/strict';
import { test } from 'node:test';
import { balances, decodeGroup, encodeGroup, expensesCsv, settle, shares, toCents } from '../site/split.js';

const sum = (a) => a.reduce((x, y) => x + y, 0);

test('reads amounts from different countries', () => {
  for (const [t, c] of [['12', 1200], ['12.5', 1250], ['12,50', 1250], ['1.234,50', 123450], ['1,234.50', 123450], ['1,234', 123400], ['1 234,5', 123450]]) assert.equal(toCents(t), c, t);
  for (const bad of ['', 'abc', '-5', '0', '1.234.5', '9999999999999999999']) assert.throws(() => toCents(bad), Error, bad);
});

test('shares always add up to the cent', () => {
  assert.deepEqual(shares(1000, [1, 1, 1]), [334, 333, 333]);
  assert.deepEqual(shares(100, [1, 0, 3]), [25, 0, 75]);
  assert.throws(() => shares(100, [0, 0]), /at least one/);
  for (let i = 1; i < 500; i++) assert.equal(sum(shares(i * 7, [1, 2.5, 0, 3, 1])), i * 7);
});

test('CSV uses the same cent allocation for equal, weighted and late participants', () => {
  const people = ['Ada', 'Ben', 'Cem', 'Dee'];
  const items = [
    { what: 'Snacks', cents: 100, by: 1, weights: [1, 1, 1] },
    { what: 'Taxi', cents: 1250, by: 3, weights: [1, 0, 0, 3] },
  ];
  assert.equal(expensesCsv({ people, items, currency: 'EUR' }), [
    'Expense,Paid by,Currency,Amount,"Ada","Ben","Cem","Dee"',
    '"Snacks","Ben","EUR",1.00,0.34,0.33,0.33,0.00',
    '"Taxi","Dee","EUR",12.50,3.13,0.00,0.00,9.37',
    '',
  ].join('\r\n'));
});

test('CSV quotes multiline text and keeps formula-like labels as text', () => {
  const people = ['@Ada', 'Zoë "Z"'];
  const items = [
    { what: 'Bread, "tea"\nand jam', cents: 7, by: 1, weights: [1, 1] },
    { what: ' =Lunch', cents: 1, by: 0, weights: [1, 0] },
  ];
  assert.equal(expensesCsv({ people, items, currency: '+test' }), [
    `Expense,Paid by,Currency,Amount,"'@Ada","Zoë ""Z"""`,
    `"Bread, ""tea""\nand jam","Zoë ""Z""","'+test",0.07,0.04,0.03`,
    `"' =Lunch","'@Ada","'+test",0.01,0.01,0.00`,
    '',
  ].join('\r\n'));
});

test('CSV preserves the last cent even for large amounts', () => {
  const items = [{ what: 'Total', cents: Number.MAX_SAFE_INTEGER, by: 0, weights: [1] }];
  const csv = expensesCsv({ people: ['Ada'], items, currency: '' });
  assert.ok(csv.endsWith(',90071992547409.91,90071992547409.91\r\n'));
});

test('settling clears every debt with few payments', () => {
  let seed = 7;
  const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
  for (let round = 0; round < 300; round++) {
    const people = Array.from({ length: 2 + rnd(8) }, (_, i) => `p${i}`);
    const items = Array.from({ length: 1 + rnd(12) }, () => {
      const weights = people.map(() => rnd(3));
      weights[rnd(people.length)] = 1;
      return { what: 'x', cents: 1 + rnd(90000), by: rnd(people.length), weights };
    });
    const net = balances(people, items);
    assert.equal(sum(net), 0);
    const pays = settle(net);
    assert.ok(pays.length < people.length);
    for (const p of pays) {
      assert.ok(p.cents > 0 && p.from !== p.to);
      net[p.from] += p.cents;
      net[p.to] -= p.cents;
    }
    assert.ok(net.every((n) => n === 0));
  }
  assert.deepEqual(settle([]), []);
});

test('links round-trip and bad links are refused', () => {
  const g = { title: 'Kaş gezisi 🏖', currency: '₺', people: ['Ada', 'Çağrı'], items: [{ what: 'Akşam yemeği', cents: 4850, by: 1, weights: [1, 1] }] };
  assert.deepEqual(decodeGroup(encodeGroup(g)), g);
  assert.match(encodeGroup(g), /^[\w-]+$/);
  for (const bad of ['???', 'abc', encodeGroup({ ...g, items: [{ what: 'x', cents: 1, by: 9, weights: [1] }] }), encodeGroup({ ...g, items: [{ what: 'x', cents: 1.5, by: 0, weights: [1] }] }), encodeGroup({ ...g, items: [{ what: 'x', cents: 5, by: 0, weights: [0, 0] }] })]) assert.throws(() => decodeGroup(bad), /damaged/);
});
