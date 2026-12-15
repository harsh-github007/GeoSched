import { DCS, parseCSV, weeklyProfiles, jobCost, placeJob } from './geo.js';
import { createMap } from './map.js';
import { showExperiment } from './experiment.js';
import { showYear } from './year.js';

const $ = id => document.getElementById(id);
const CORES = [8, 16, 32, 64, 128, 256, 512, 1024];
const shortDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const weekLabel = w => shortDate.format(new Date(Date.UTC(2013, 0, 1 + 7 * w)));

function money(value) {
  if (value >= 1) return '$' + value.toFixed(2);
  return (value * 100).toFixed(value < 0.001 ? 3 : value < 0.01 ? 2 : 1) + '¢';
}

const menu = document.querySelector('.menu');
function setMenu(open) {
  menu.setAttribute('aria-expanded', String(open));
  $('links').classList.toggle('open', open);
}
menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') !== 'true'));
document.addEventListener('click', e => {
  if (!menu.contains(e.target)) setMenu(false);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    setMenu(false);
    menu.focus();
  }
});
document.addEventListener('focusin', e => {
  if (!e.target.closest('.nav')) setMenu(false);
});

async function loadText(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`Failed to load ${path} (${response.status})`);
  return response.text();
}

async function loadProfiles() {
  const [temp, price] = await Promise.all(['data/weekly_temp_f.csv', 'data/weekly_price_usd_mwh.csv']
    .map(path => loadText(path).then(parseCSV)));
  return weeklyProfiles(temp, price);
}

function makeSite(dc) {
  const tr = document.createElement('tr');
  tr.innerHTML = `
    <th scope="row"><span class="siteName">${dc}</span> <span class="tag">Selected</span><small><span class="thermal"></span><span class="mobile-overhead"></span></small><small class="mobile-rate"></small></th>
    <td class="electricity"></td>
    <td class="cooling"></td>
    <td class="cost"></td>
    <td><label class="switch">
      <input type="checkbox" role="switch" class="siteAvailable" value="${dc}" aria-label="${dc} available" checked>
      <span></span>
    </label></td>`;
  $('sites').append(tr);
  return tr;
}

function explain({ chosen, ranked, origin, localOnly, available }) {
  const local = ranked.find(r => r.dc === origin);
  if (!chosen) {
    const reason = localOnly ? `${origin} is unavailable and this job must stay local.` : 'All five sites are unavailable.';
    return `<strong>Queued in ${origin}.</strong> ${reason}`;
  }
  const cost = money(chosen.cost);
  if (chosen.dc === origin) {
    const reason = localOnly ? 'Latency-sensitive jobs stay at their arrival site.' : 'The arrival site has the lowest available cost.';
    return `<strong>Stays in ${origin} for ${cost}.</strong> ${reason}`;
  }
  const reduction = 100 * (1 - chosen.cost / local.cost);
  let reason = `${origin} is unavailable. This is the lowest available cost.`;
  if (available.has(origin)) {
    reason = local.cost === chosen.cost ? `This matches the price in ${origin}.`
      : `${reduction.toFixed(1)}% less than running in ${origin} (${money(local.cost)}).`;
  }
  return `<strong>Route to ${chosen.dc} for ${cost}.</strong> ${reason}`;
}

function playground(profiles) {
  const sites = new Map(DCS.map(dc => [dc, makeSite(dc)]));
  const map = createMap($('world'), name => {
    $('origin').value = name;
    draw();
  });
  const controls = ['w', 'c', 'u', 'h', 'jobClass', 'origin'].map($);
  const defaults = controls.map(input => input.tagName === 'SELECT'
    ? [...input.options].find(option => option.defaultSelected)?.value ?? input.options[0].value
    : input.defaultValue);

  function draw() {
    const w = Number($('w').value);
    const cores = CORES[Number($('c').value)];
    const util = Number($('u').value);
    const hours = Number($('h').value);
    const origin = $('origin').value;
    const jobClass = Number($('jobClass').value);
    const available = new Set([...document.querySelectorAll('.siteAvailable:checked')].map(el => el.value));
    const quotes = jobCost(profiles[w], cores, util / 100, hours);
    const { ranked, chosen } = placeJob(quotes, origin, jobClass, available);
    const decision = { ranked, chosen, origin, available, localOnly: jobClass >= 2 };

    const values = [weekLabel(w), cores + ' cores', util + '%', hours + (hours === 1 ? ' hour' : ' hours')];
    values.forEach((label, i) => {
      const control = controls[i];
      $(control.id + 'Val').textContent = label;
      control.setAttribute('aria-valuetext', label);
      const fraction = (control.value - control.min) / (control.max - control.min);
      control.style.setProperty('--progress', fraction * 100 + '%');
    });
    $('prev').disabled = w === 0;
    $('next').disabled = w === profiles.length - 1;
    $('previewDate').textContent = weekLabel(w) + ' 2013';

    // Update rows in place so a keyboard user keeps focus on the same switch.
    ranked.forEach((row, i) => {
      const { dc, temp, price, mode, overhead, cost } = row;
      const tr = sites.get(dc);
      if ($('sites').children[i] !== tr) $('sites').insertBefore(tr, $('sites').children[i]);
      tr.classList.toggle('best', dc === chosen?.dc);
      tr.classList.toggle('unavailable', !available.has(dc));
      tr.querySelector('.thermal').textContent = temp.toFixed(2) + '°F · ' + (mode === 'Outside air' ? mode : 'Chillers');
      tr.querySelector('.electricity').textContent = '$' + price.toFixed(2) + '/MWh';
      tr.querySelector('.cooling').textContent = '+' + (overhead * 100).toFixed(0) + '%';
      tr.querySelector('.mobile-overhead').textContent = ' (+' + (overhead * 100).toFixed(0) + '%)';
      tr.querySelector('.mobile-rate').textContent = '$' + price.toFixed(2) + '/MWh';
      tr.querySelector('.cost').textContent = money(cost);
    });
    $('siteNote').innerHTML = explain(decision);
    $('route').innerHTML = !chosen ? `Queued in ${origin}` : chosen.dc === origin
      ? `Stays in ${origin}`
      : `${origin} <svg aria-label="to" role="img"><use href="assets/vendor/icons.svg#arrow-right"/></svg> <strong>${chosen.dc}</strong>`;
    map(decision, money);
  }

  $('settings').disabled = false;
  $('reset').disabled = false;
  $('settings').addEventListener('input', draw);
  $('sites').addEventListener('change', draw);
  $('prev').addEventListener('click', () => { $('w').stepDown(); draw(); });
  $('next').addEventListener('click', () => { $('w').stepUp(); draw(); });
  $('reset').addEventListener('click', () => {
    controls.forEach((el, i) => { el.value = defaults[i]; });
    document.querySelectorAll('.siteAvailable').forEach(el => { el.checked = true; });
    draw();
  });
  draw();
}

// Keep the independent experiment usable if a profile or chart fails.
loadText('results/demo.json').then(text => {
  showExperiment(JSON.parse(text));
  $('demoTables').hidden = false;
}).catch(error => {
  console.error(error);
  $('demoStatus').textContent = 'Experiment data could not load. Check results/demo.json and reload the page.';
  document.querySelector('#rerun [download]').hidden = true;
});

loadProfiles().then(profiles => {
  playground(profiles);
  try {
    showYear(profiles, weekLabel);
  } catch (error) {
    console.error(error);
    $('yearNote').textContent = 'Could not draw the chart. The weekly values are in the table below.';
    $('yearChart').parentElement.hidden = true;
    $('series').hidden = true;
    $('yearData').closest('details').open = true;
  }
}).catch(error => {
  console.error(error);
  $('dataError').hidden = false;
  $('workspace').hidden = true;
  $('route').textContent = 'Prices unavailable';
  document.querySelector('a[href="#year"]').hidden = true;
  $('year').hidden = true;
});
