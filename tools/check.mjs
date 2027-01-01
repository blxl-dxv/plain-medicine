// Run: node tools/check.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { problems, learnWords, words } from '../schema.js';
import { addDays, fresh, next } from '../schedule.js';
const data = JSON.parse(readFileSync(new URL('../content.json', import.meta.url), 'utf8'));
let bad = 0; const seen = new Set();
for (const c of data.concepts) {
  const p = problems(c);
  if (seen.has(c.id)) p.push('Duplicate id.'); seen.add(c.id);
  console.log(`${p.length ? 'FAIL' : 'ok  '} ${c.id}: ${learnWords(c)} learn words, ${words(c.modelAnswer)} model-answer words, checked: ${c.checked === true}`);
  p.forEach(x => console.log('     - ' + x)); bad += p.length;
}
let card = fresh('2027-01-01'), t = '2027-01-01'; const gaps = [];
for (let i = 0; i < 6; i++) { gaps.push(Math.round((Date.parse(card.due) - Date.parse(t)) / 864e5)); t = card.due; card = next(card, true, t); }
assert.deepEqual(gaps, [1, 3, 7, 16, 35, 35]);
assert.deepEqual(next({ stage: 3, due: t }, false, '2027-03-27'), { stage: 0, due: '2027-03-28' });
assert.equal(addDays('2028-02-28', 1), '2028-02-29');
console.log('ok   review dates: ' + gaps.slice(0, 5).join(', ') + ' days; a miss returns in 1');
process.exit(bad ? 1 : 0);
