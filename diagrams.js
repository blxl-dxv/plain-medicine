import { ORGANS } from './schema.js';
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

export function draw(el, d) { ({ gate, stages, body })[d.type](el, d); }

function gate(el, d) {
  const s = { insulin: !!d.start.insulin, responds: !!d.start.responds };
  const names = { insulin: ['Insulin', 'Add insulin', 'Take insulin away'], responds: ['Cell response', 'Make the cell respond', 'Make the cell resistant'] };
  const dots = Array.from({ length: 9 }, (_, i) => i);
  el.innerHTML = `<svg viewBox="0 0 320 210" role="img" aria-label="Glucose in the blood above a cell">
    <rect class="blood" x="0" y="8" width="320" height="74" rx="12"/><text class="lab" x="12" y="28">Blood</text>
    <rect class="cell" x="24" y="108" width="272" height="96" rx="26"/><text class="lab" x="44" y="194">Cell</text>
    <g class="door"><rect class="leaf l" x="128" y="102" width="32" height="12" rx="3"/><rect class="leaf r" x="160" y="102" width="32" height="12" rx="3"/></g>
    <g class="key"><circle cx="226" cy="95" r="9"/><text class="lab small" x="240" y="99">insulin</text></g>
    ${dots.map(i => `<circle class="glu" r="7" cx="0" cy="0" data-i="${i}"/>`).join('')}
  </svg><p class="legend"><span class="sw glucose"></span>glucose <span class="sw insulin"></span>insulin</p>
  <p class="cap" aria-live="polite"></p><div class="row">${d.controls.map(k => `<button class="btn soft" data-k="${k}"></button>`).join('')}</div>`;
  const paint = () => {
    const open = s.insulin && s.responds, inside = open ? 7 : s.insulin ? 2 : 1;
    dots.forEach(i => {
      const isIn = i < inside;
      const x = isIn ? 84 + (i % 4) * 50 : 88 + i * 25, y = isIn ? 138 + Math.floor(i / 4) * 30 : 42 + (i % 2) * 20;
      el.querySelector(`[data-i="${i}"]`).style.transform = `translate(${x}px,${y}px)`;
    });
    el.querySelector('.door').classList.toggle('open', open);
    el.querySelector('.key').classList.toggle('off', !s.insulin);
    const key = open ? 'open' : s.insulin ? 'resistant' : 'noInsulin';
    el.querySelector('.cap').textContent = d.captions[key] || '';
    el.querySelectorAll('[data-k]').forEach(b => { b.textContent = names[b.dataset.k][s[b.dataset.k] ? 2 : 1]; });
  };
  el.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { s[b.dataset.k] = !s[b.dataset.k]; paint(); });
  paint();
}

function stages(el, d) {
  el.innerHTML = `<div class="bars">${d.bars.map((b, i) => `<div class="bar"><span>${esc(b)}</span><div class="track"><i class="fill f${i}"></i></div></div>`).join('')}</div>
  <p class="cap" aria-live="polite"></p><div class="row seg">${d.stages.map((s, i) => `<button class="btn soft" data-s="${i}">${esc(s.label)}</button>`).join('')}</div>
  <p class="note">Shows the pattern, not real measurements.</p>`;
  const paint = n => {
    d.stages[n].values.forEach((v, i) => { el.querySelector('.f' + i).style.width = Number(v) + '%'; });
    el.querySelector('.cap').textContent = d.stages[n].caption;
    el.querySelectorAll('[data-s]').forEach((b, i) => b.setAttribute('aria-pressed', i === n));
  };
  el.querySelectorAll('[data-s]').forEach(b => b.onclick = () => paint(+b.dataset.s));
  paint(0);
}

function body(el, d) {
  el.innerHTML = `<div class="bodywrap"><svg viewBox="20 0 160 350" aria-hidden="true">
    <g class="person"><circle cx="100" cy="36" r="26"/><rect x="90" y="58" width="20" height="20"/><rect x="66" y="74" width="68" height="134" rx="24"/>
    <rect x="42" y="82" width="20" height="124" rx="10"/><rect x="138" y="82" width="20" height="124" rx="10"/><rect x="72" y="190" width="25" height="150" rx="12"/><rect x="103" y="190" width="25" height="150" rx="12"/></g>
    ${d.points.map((p, i) => `<circle class="spot" data-p="${i}" cx="${ORGANS[p.organ][0]}" cy="${ORGANS[p.organ][1]}" r="9"/>`).join('')}</svg>
    <div class="col">${d.points.map((p, i) => `<button class="btn soft" data-b="${i}">${esc(p.label)}</button>`).join('')}</div></div>
    <p class="cap" aria-live="polite">Tap each one.</p>`;
  const pick = n => {
    el.querySelector('.cap').textContent = d.points[n].caption;
    el.querySelectorAll('[data-b]').forEach((b, i) => b.setAttribute('aria-pressed', i === n));
    el.querySelectorAll('[data-p]').forEach((c, i) => c.classList.toggle('on', i === n));
  };
  el.querySelectorAll('[data-b]').forEach(b => b.onclick = () => pick(+b.dataset.b));
  el.querySelectorAll('[data-p]').forEach(c => c.onclick = () => pick(+c.dataset.p));
}
