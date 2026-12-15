import { LAND_ROWS } from './land.js';

// Approximate city coordinates for the five sites in data/datacenters.csv.
// All layers use the same equirectangular extent as the land grid.
const cities = {
  Oregon: [-121.18, 45.59],
  Iowa: [-95.86, 41.26],
  Finland: [27.2, 60.57],
  Chile: [-70.73, -33.36],
  Singapore: [103.82, 1.35],
};
function point(site) {
  const [lon, lat] = cities[site];
  return [(180 + lon) / 360 * 1000, (85 - lat) / 145 * 500];
}

function drawLand(canvas) {
  const { width, height } = canvas.getBoundingClientRect();
  const scale = Math.min(3, window.devicePixelRatio || 1);
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  const radius = Math.max(0.84, width / 490);
  ctx.fillStyle = '#afc8b9';
  ctx.beginPath();
  for (const [y, start, end] of LAND_ROWS) {
    for (let x = start; x <= end; x++) {
      const cx = (x + 0.5) / 170 * width, cy = (y + 0.5) / 69 * height;
      ctx.moveTo(cx + radius, cy);
      ctx.arc(cx, cy, radius, 0, 2 * Math.PI);
    }
  }
  ctx.fill();
}

// Curves show the scheduling choice and alternative quotes, not network paths.
function drawRoutes(svg, origin, destination, available, localOnly) {
  svg.replaceChildren();
  if (localOnly || !destination) return;
  const [x, y] = point(origin);
  const ns = 'http://www.w3.org/2000/svg';
  for (const name of available) {
    if (name === origin) continue;
    const [toX, toY] = point(name);
    const lift = Math.min(Math.abs(x - toX) * 0.31 + 28, Math.min(y, toY) + 112);
    const curve = `M ${x},${y} Q ${(x + toX) / 2},${(y + toY) / 2 - lift} ${toX},${toY}`;
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', curve);
    path.setAttribute('vector-effect', 'non-scaling-stroke');
    if (name !== destination) {
      svg.prepend(path);
      continue;
    }
    path.classList.add('selected');
    svg.append(path);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) continue;
    const packet = document.createElementNS(ns, 'circle');
    packet.setAttribute('r', '6');
    const motion = document.createElementNS(ns, 'animateMotion');
    motion.setAttribute('path', curve);
    motion.setAttribute('begin', 'indefinite');
    motion.setAttribute('dur', '1.4s');
    motion.setAttribute('fill', 'freeze');
    packet.append(motion);
    svg.append(packet);
    motion.beginElement?.();
  }
}

export function createMap(world, changeOrigin) {
  const canvas = world.querySelector('canvas');
  const paths = world.querySelector('.routes');
  const pins = new Map();
  new ResizeObserver(() => drawLand(canvas)).observe(canvas);
  for (const name of Object.keys(cities)) {
    const [x, y] = point(name);
    const pin = document.createElement('div');
    pin.className = 'pin';
    pin.dataset.site = name;
    pin.style.left = x / 10 + '%';
    pin.style.top = y / 5 + '%';
    const button = document.createElement('button');
    button.type = 'button';
    button.title = 'Set arrival site to ' + name;
    const value = document.createElement('b');
    button.append(name + ' ', value);
    button.addEventListener('click', () => changeOrigin(name));
    pin.append(button);
    world.querySelector('#pins').append(pin);
    pins.set(name, { pin, button, value });
  }

  let lastRoute;
  return function update({ ranked, chosen, origin, available, localOnly }, money) {
    for (const { dc, cost } of ranked) {
      const { pin, button, value } = pins.get(dc);
      const selected = dc === chosen?.dc;
      pin.classList.toggle('destination', selected);
      pin.classList.toggle('origin', dc === origin);
      pin.classList.toggle('excluded', !available.has(dc));
      value.textContent = money(cost);
      button.setAttribute('aria-pressed', String(dc === origin));
      const state = selected ? ', selected destination' : !available.has(dc) ? ', unavailable' : '';
      button.setAttribute('aria-label', `${dc} ${money(cost)}${state}. Set as arrival site`);
    }
    const route = [origin, chosen?.dc, localOnly, ...available].join('/');
    if (route !== lastRoute) drawRoutes(paths, origin, chosen?.dc, available, localOnly);
    lastRoute = route;
  };
}
