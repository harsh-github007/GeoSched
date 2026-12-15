import { DCS } from './geo.js';

const colors = { Oregon: '#137353', Iowa: '#ab5c1f', Finland: '#37699f', Chile: '#8c516c', Singapore: '#6848a2' };
const $ = id => document.getElementById(id);

function insights(profiles) {
  const wins = new Map();
  for (const rows of profiles) {
    const best = rows.reduce((a, b) => b.effective < a.effective ? b : a).dc;
    wins.set(best, (wins.get(best) || 0) + 1);
  }
  const ranking = [...wins].sort((a, b) => b[1] - a[1]).map(([dc, n]) => dc + ' in ' + n + ' weeks');
  return {
    effective: 'The lowest combined rate came from ' + ranking.join(' and ') + '.',
    price: 'Singapore has the highest electricity price all year. Chile uses monthly prices and Iowa uses the 2013 MISO West average.',
    temp: 'Singapore stays above the 65°F threshold for chillers all year. Iowa and Oregon cross it in summer.',
  };
}

export function showYear(profiles, weekLabel) {
  const labels = profiles.map((_, i) => weekLabel(i));
  const table = $('yearData');
  const notes = insights(profiles);
  const hidden = new Set();
  const controls = [...document.querySelectorAll('#yearChips button')];
  let chart;
  let metric = 'effective';
  const legend = DCS.map(dc => {
    const button = document.createElement('button');
    button.textContent = dc;
    button.style.setProperty('--color', colors[dc]);
    button.addEventListener('click', () => {
      if (hidden.has(dc)) hidden.delete(dc);
      else if (hidden.size < DCS.length - 1) hidden.add(dc);
      chart?.setDatasetVisibility(DCS.indexOf(dc), !hidden.has(dc));
      chart?.update('none');
      updateLegend();
    });
    $('series').append(button);
    return button;
  });
  function updateLegend() {
    legend.forEach((button, i) => {
      const active = !hidden.has(DCS[i]);
      button.setAttribute('aria-pressed', String(active));
      button.disabled = active && hidden.size === DCS.length - 1;
    });
  }
  function draw() {
    const unit = metric === 'temp' ? '°F' : '$/MWh';
    const active = controls.find(b => b.dataset.m === metric);
    controls.forEach(b => b.setAttribute('aria-pressed', String(b === active)));
    $('yearNote').textContent = notes[metric];
    table.caption.textContent = `${active.textContent} (${unit}) for all sites in 2013`;
    table.tHead.innerHTML = '<tr><th>Week of</th>' + DCS.map(dc => `<th>${dc}</th>`).join('') + '</tr>';
    table.tBodies[0].innerHTML = profiles.map((rows, i) =>
      `<tr><th scope="row">${labels[i]}</th>${rows.map(row => `<td>${row[metric].toFixed(2)}</td>`).join('')}</tr>`
    ).join('');

    if (!window.Chart) {
      $('series').hidden = true;
      $('yearChart').parentElement.hidden = true;
      table.closest('details').open = true;
      return;
    }
    const datasets = DCS.map((dc, i) => ({
      label: dc, data: profiles.map(rows => rows[i][metric]),
      borderColor: colors[dc], backgroundColor: colors[dc], borderWidth: 2,
      pointRadius: 0, pointHoverRadius: 4, hidden: hidden.has(dc),
    }));
    chart?.destroy();
    chart = new Chart($('yearChart'), {
      type: 'line', data: { labels, datasets },
      options: {
        animation: false, maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        scales: {
          x: { ticks: { maxTicksLimit: 12, maxRotation: 0, color: '#52645b' }, grid: { display: false } },
          y: { title: { display: true, text: unit, color: '#52645b' }, ticks: { color: '#52645b' }, grid: { color: '#e7ede8' } },
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#162e25', padding: 12,
            callbacks: { label: c => ` ${c.dataset.label}  ${c.parsed.y.toFixed(2)} ${unit}` },
          },
        },
      },
    });
  }
  controls.forEach(b => b.addEventListener('click', () => { metric = b.dataset.m; draw(); }));
  updateLegend();
  draw();
}
