// Paper-informed illustration. Incremental job pricing follows Eq. 9–10.
// Whole-site idle power is accounted in simulator/engine.py, not added to each job.
export const DCS = ['Iowa', 'Oregon', 'Singapore', 'Chile', 'Finland'];
export const PUE = [[25, 1.05], [35, 1.07], [50, 1.09], [60, 1.10], [65, 1.17]];
export const T_SUPPLY_C = 20, ECON_MAX_F = 65, P_STATIC = 6.25, P_DYNAMIC = 12.5, CORES_PER_NODE = 64;

export const cop = t => 0.0068 * t * t + 0.0008 * t + 0.458;

export function cooling(tempF) {
  if (tempF < ECON_MAX_F) for (const [top, pue] of PUE) if (tempF < top) return { mode: 'Outside air', overhead: pue - 1 };
  return { mode: 'Chillers (CRAC)', overhead: 1 / cop(T_SUPPLY_C) };
}

export function parseCSV(text) {
  const [head, ...rows] = text.trim().split(/\r?\n/).map(l => l.split(','));
  const out = {};
  head.forEach((h, i) => { out[h] = rows.map(r => r[i]?.trim() ? Number(r[i]) : NaN); });
  return out;
}

// For one week: every data center's temperature, price, cooling mode and all-in cost per MWh of IT energy.
export function week(temp, price, w) {
  return DCS.map(dc => {
    const t = temp[dc][w], p = price[dc][w], c = cooling(t);
    return { dc, temp: t, price: p, ...c, effective: p * (1 + c.overhead) };
  });
}

// Pair profiles only when both files cover the same 53 weeks in order.
export function weeklyProfiles(temp, price) {
  for (const data of [temp, price]) {
    if (data.week?.length !== 53 || !data.week.every((n, i) => n === i + 1)) {
      throw new Error('The weekly profiles must cover weeks 1 to 53 in order');
    }
    for (const dc of DCS) {
      if (data[dc]?.length !== 53 || !data[dc].every(Number.isFinite)) {
        throw new Error('Incomplete profiles for ' + dc);
      }
    }
  }
  return temp.week.map((_, i) => week(temp, price, i));
}

// Cost in dollars of a job (cores, utilisation 0-1, hours) at each data center in week w.
export function jobCost(rows, cores, util, hours) {
  const kw = cores * P_DYNAMIC * util / 1000;
  return rows.map(r => ({ ...r, kwh: kw * hours * (1 + r.overhead), cost: kw * hours / 1000 * r.effective }));
}

// Rank every quote for display. A null choice means the job queues at its origin.
export function placeJob(rows, origin, jobClass, available) {
  const ranked = [...rows].sort((a, b) => a.cost - b.cost);
  const localOnly = Number(jobClass) >= 2;
  const chosen = ranked.find(row =>
    available.has(row.dc) && (!localOnly || row.dc === origin)
  ) ?? null;
  return { ranked, chosen };
}
