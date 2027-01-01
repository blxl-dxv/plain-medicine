// Checks that a concept has the right shape. Used by the app and by tools/check.mjs.
export const STRANDS = ['Body systems', 'Common diseases', 'How drugs and diagnostic tests work', 'How medicines are trialled and approved in the UK'];
export const ORGANS = { brain: [100, 24], eyes: [100, 38], throat: [100, 70], lungs: [82, 108], heart: [108, 112], liver: [86, 140], stomach: [113, 142], pancreas: [102, 152], kidneys: [116, 160], bowel: [100, 178], bladder: [100, 200], hands: [42, 200], legs: [84, 260], feet: [84, 336] };
const HOSTS = ['nhs.uk', 'nice.org.uk', 'gov.uk', 'medlineplus.gov', 'openstax.org'];
const CUES = ['What it is', 'Why it happens', 'Why it matters'];
export const words = s => String(s).trim().split(/\s+/).filter(Boolean).length;
export const learnWords = c => c.ideas.reduce((n, i) => n + words(i.title) + words(i.text), 0);

export function problems(c, maxWords = 120) {
  const out = [];
  const need = (ok, msg) => { if (!ok) out.push(msg); return !!ok; };
  const str = x => typeof x === 'string' && x.trim().length > 0;
  const list = (x, min, max) => Array.isArray(x) && x.length >= min && x.length <= max;
  const obj = x => x && typeof x === 'object';
  const quiz = (q, where) => need(obj(q) && list(q.options, 2, 4) && q.options.every(str) && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length && str(q.why), `${where} needs 2 to 4 options, a valid answer number and a "why".`);
  if (!obj(c)) return ['This is not a concept.'];
  need(typeof c.id === 'string' && /^[a-z0-9-]{2,60}$/.test(c.id), 'id must be lower-case letters, numbers and hyphens.');
  need(str(c.title), 'title is missing.');
  need(STRANDS.includes(c.strand), `strand must be one of: ${STRANDS.join('; ')}.`);
  need(list(c.recallPrompts, 1, 4) && c.recallPrompts.every(str), 'recallPrompts needs 1 to 4 short questions.');
  const ids = new Set();
  if (need(list(c.sources, 1, 20), 'sources needs at least one link.')) c.sources.forEach((s, n) => {
    let ok = false;
    try { const u = new URL(s.url); ok = u.protocol === 'https:' && HOSTS.some(h => u.hostname === h || u.hostname.endsWith('.' + h)); } catch { }
    need(ok && str(s.id) && str(s.title), `Source ${n + 1} needs an id, a title and an https link on ${HOSTS.join(', ')}.`);
    if (s) ids.add(s.id);
  });
  const src = (x, where) => need(list(x, 1, 20) && x.every(i => ids.has(i)), `${where} must list ids from sources.`);
  if (need(list(c.ideas, 2, 6), 'ideas needs 2 to 6 items.')) {
    c.ideas.forEach((i, n) => {
      const w = `Idea ${n + 1}`;
      if (!need(obj(i) && str(i.title) && str(i.text), `${w} needs a title and text.`)) return;
      src(i.src, `${w} src`);
      if (need(obj(i.question) && str(i.question.q), `${w} needs a question.`)) quiz(i.question, `${w} question`);
      const d = i.diagram;
      if (!need(obj(d), `${w} needs a diagram.`)) return;
      if (d.type === 'gate') need(list(d.controls, 1, 2) && d.controls.every(x => ['insulin', 'responds'].includes(x)) && obj(d.start) && obj(d.captions) && Object.values(d.captions).every(str), `${w} gate diagram is incomplete.`);
      else if (d.type === 'stages') need(list(d.bars, 1, 4) && d.bars.every(str) && list(d.stages, 2, 5) && d.stages.every(s => obj(s) && str(s.label) && str(s.caption) && list(s.values, d.bars.length, d.bars.length) && s.values.every(v => typeof v === 'number' && v >= 0 && v <= 100)), `${w} stages diagram needs bars, and 2 to 5 stages with one value (0 to 100) per bar.`);
      else if (d.type === 'body') need(list(d.points, 1, 6) && d.points.every(p => obj(p) && Object.hasOwn(ORGANS, p.organ) && str(p.label) && str(p.caption)), `${w} body diagram: organ must be one of ${Object.keys(ORGANS).join(', ')}.`);
      else need(false, `${w} diagram type must be stages or body.`);
    });
    if (!out.length) need(learnWords(c) <= maxWords, `The ideas add up to ${learnWords(c)} words. The limit is ${maxWords}.`);
  }
  if (need(list(c.terms, 3, 3), 'terms needs exactly 3 items.')) c.terms.forEach((t, n) => {
    const w = `Term ${n + 1}`;
    if (!need(obj(t) && str(t.word) && str(t.meaning), `${w} needs a word and a meaning.`)) return;
    need(list(t.parts, 1, 5) && t.parts.every(p => obj(p) && str(p.part) && str(p.means)), `${w} needs its parts.`);
    if (need(obj(t.newWord) && str(t.newWord.word) && str(t.newWord.hint), `${w} needs a newWord with a hint.`)) quiz(t.newWord, `${w} newWord`);
    src(t.src, `${w} src`);
  });
  need(list(c.checklist, 3, 9) && c.checklist.every(k => obj(k) && CUES.includes(k.cue) && str(k.point)), `checklist needs 3 to 9 points, each with a cue: ${CUES.join(', ')}.`);
  need(str(c.modelAnswer), 'modelAnswer is missing.');
  src(c.modelSrc, 'modelSrc');
  return out;
}
