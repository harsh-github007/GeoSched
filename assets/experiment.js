import { DCS } from './geo.js';

const shortMonth = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' });
const fullDate = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' });
const states = ['completed', 'running', 'queued', 'rejected'];

function row(label, ...values) {
  const tr = document.createElement('tr');
  const heading = document.createElement('th');
  heading.scope = 'row';
  heading.textContent = label;
  tr.append(heading);
  for (const value of values) tr.insertCell().textContent = value;
  return tr;
}

function comparison(label, local, geo) {
  return row(label,
    `$${local.cost_usd.toFixed(3)}`, `$${geo.cost_usd.toFixed(3)}`,
    `${(local.energy_j / 1e6).toFixed(2)} MJ`, `${(geo.energy_j / 1e6).toFixed(2)} MJ`,
    geo.completed
  );
}

function summarize(run) {
  const totals = { cost_usd: 0, energy_j: 0, completed: 0, running: 0, queued: 0, rejected: 0 };
  for (const dc of DCS) {
    const site = run.sites[dc];
    for (const key of Object.keys(totals)) {
      if (!Number.isFinite(site[key]) || site[key] < 0 || (states.includes(key) && !Number.isInteger(site[key]))) {
        throw new Error(`Invalid ${key} for ${dc}`);
      }
      totals[key] += site[key];
    }
  }
  const counts = states.map(key => totals[key]);
  if (counts.reduce((sum, n) => sum + n, 0) !== run.arrived_jobs) {
    throw new Error('Job counts do not match arrivals');
  }
  return { totals, counts: [...counts, run.arrived_jobs] };
}

function compareRuns(local, geo, jobs) {
  if (local.completed !== jobs || geo.completed !== jobs) {
    return 'Some jobs are unfinished or rejected. Check both policies’ counts before comparing their costs.';
  }
  if (!local.cost_usd || !local.energy_j) return 'Both policies completed all jobs. See site totals below.';
  const change = (a, b) => a === b ? 'the same' : Math.abs(100 * (b / a - 1)).toFixed(2) + (b < a ? '% less' : '% more');
  const cost = change(local.cost_usd, geo.cost_usd);
  const energy = change(local.energy_j, geo.energy_j);
  return `Both policies completed all ${jobs} jobs. Compared with local placement, GeoSched cost ${cost} and used ${energy} energy.`;
}

function prepare({ start, runs: { local, geosched } }) {
  // The simulator writes ISO timestamps without a time zone.
  const date = new Date(/(?:Z|[+-]\d{2}:\d{2})$/.test(start) ? start : `${start}Z`);
  const dateLabel = fullDate.format(date);
  const seconds = local.horizon_s;
  if (!Number.isFinite(seconds) || seconds <= 0 || seconds !== geosched.horizon_s ||
      local.arrived_jobs !== geosched.arrived_jobs) {
    throw new Error('Inconsistent experiment windows');
  }
  const a = summarize(local);
  const b = summarize(geosched);
  const duration = seconds === 3600 ? '1 hour' : `${seconds.toLocaleString('en-US')} seconds`;
  const jobs = local.arrived_jobs;
  return {
    month: shortMonth.format(date),
    date: dateLabel,
    status: `${dateLabel} · ${duration} · ${jobs} ${jobs === 1 ? 'job' : 'jobs'} per policy · Includes idle power`,
    rows: DCS.map(dc => comparison(dc, local.sites[dc], geosched.sites[dc])),
    totals: comparison('Total', a.totals, b.totals),
    summary: compareRuns(a.totals, b.totals, jobs),
    accounting: [row('Local', ...a.counts), row('GeoSched', ...b.counts)]
  };
}

export function showExperiment(demo) {
  if (!demo.experiments?.length) throw new Error('No experiments found');
  // Prepare every window before exposing controls so the caller can handle bad data.
  const windows = demo.experiments.map(prepare);
  const buttons = windows.map((item, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'chip';
    button.textContent = item.month;
    button.title = item.date;
    button.addEventListener('click', () => select(index));
    return button;
  });

  function select(index) {
    const current = windows[index];
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
    document.getElementById('demoRows').replaceChildren(...current.rows);
    document.getElementById('demoTotals').replaceChildren(current.totals);
    document.getElementById('demoAccounting').replaceChildren(...current.accounting);
    document.getElementById('demoSummary').textContent = current.summary;
    document.getElementById('demoStatus').textContent = current.status;
  }

  document.getElementById('demoMonths').replaceChildren(...buttons);
  select(0);
}
