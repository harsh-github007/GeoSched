import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cop, cooling, parseCSV, week, weeklyProfiles, jobCost, placeJob } from '../assets/geo.js';

const temp = parseCSV(readFileSync('data/weekly_temp_f.csv', 'utf8'));
const price = parseCSV(readFileSync('data/weekly_price_usd_mwh.csv', 'utf8'));

test('cooling matches Table V and the COP formula', () => {
  assert.equal(cooling(20).overhead.toFixed(2), '0.05');
  assert.equal(cooling(62).overhead.toFixed(2), '0.17');
  assert.equal(cooling(64.99).mode, 'Outside air');
  assert.equal(cooling(65).mode, 'Chillers (CRAC)');
  assert.equal(cooling(80).overhead, 1 / cop(20));
});

test('53 weeks of data for all five sites', () => {
  for (const dc of ['Iowa', 'Oregon', 'Singapore', 'Chile', 'Finland']) { assert.equal(temp[dc].length, 53); assert.equal(price[dc].length, 53); }
});

test('Singapore is the most expensive site every week', () => {
  for (let w = 0; w < 53; w++) {
    const rows = week(temp, price, w);
    assert.equal(rows.reduce((a, b) => (b.effective > a.effective ? b : a)).dc, 'Singapore');
  }
});

test('job cost scales with hours', () => {
  const r = week(temp, price, 0), a = jobCost(r, 64, 0.5, 1), b = jobCost(r, 64, 0.5, 2);
  assert.ok(Math.abs(b[0].cost - 2 * a[0].cost) < 1e-12);
});

test('incremental cost excludes idle power and has correct MWh units', () => {
  const profile=[{dc:'example',effective:105,overhead:.05}];
  assert.equal(jobCost(profile,64,0,1)[0].cost,0);
  assert.ok(Math.abs(jobCost(profile,64,1,1)[0].cost-.084)<1e-12);
});

// Default playground workload, week of January 15.
const quotes = Object.freeze(jobCost(week(temp, price, 2), 128, 0.25, 12).map(Object.freeze));
const allSites = new Set(quotes.map(row => row.dc));

test('batch placement ranks all sites without changing the quotes', () => {
  const { ranked, chosen } = placeJob(quotes, 'Singapore', '0', allSites);
  assert.deepEqual(ranked.map(row => row.dc), ['Oregon', 'Iowa', 'Finland', 'Chile', 'Singapore']);
  assert.ok(ranked.every(row => quotes.includes(row)));
  assert.equal(chosen, ranked[0]);
});

test('batch jobs skip unavailable sites and queue locally if none are available', () => {
  const available = new Set(['Finland', 'Iowa']);
  const { ranked, chosen } = placeJob(quotes, 'Singapore', 1, available);
  assert.equal(ranked[0].dc, 'Oregon');
  assert.equal(chosen, ranked[1]);
  assert.equal(chosen.dc, 'Iowa');
  assert.equal(placeJob(quotes, 'Singapore', 0, new Set()).chosen, null);
});

test('latency-sensitive jobs run at their origin or queue even when cheaper sites are available', () => {
  const { chosen } = placeJob(quotes, 'Singapore', '2', allSites);
  assert.equal(chosen.dc, 'Singapore');
  assert.equal(placeJob(quotes, 'Singapore', 3, new Set(['Oregon'])).chosen, null);
});

test('weekly profiles reject blank quotes and misaligned weeks', () => {
  const broken = { ...price, Iowa: [...price.Iowa] };
  broken.Iowa[2] = parseCSV('week,Iowa,Chile\n3, ,4').Iowa[0];
  assert.throws(() => weeklyProfiles(temp, broken), /Incomplete profiles/);
  assert.throws(() => weeklyProfiles({ ...temp, week: [...temp.week].reverse() }, price), /in order/);
  assert.deepEqual(weeklyProfiles(temp, price)[52], week(temp, price, 52));
});
