import { draw } from './diagrams.js';
import { problems, STRANDS, ORGANS } from './schema.js';
import { day, fresh, next } from './schedule.js';

const KEY = 'plain-medicine';
const REVIEW_SECONDS = 180, TALK_SECONDS = 60;
const CUES = ['What it is', 'Why it happens', 'Why it matters'];
const STEPS = ['recall', 'learn', 'vocab', 'explain', 'feedback'];
const STEP_NAMES = { recall: 'Recall', learn: 'Learn', vocab: 'Vocab', explain: 'Explain', feedback: 'Feedback' };
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const app = $('#app'), top_ = $('#top'), nav = $('#nav');

let builtIn = [];
let cleanup = () => { };
let audioUrl = null;
const blank = () => ({ app: KEY, v: 1, reviews: {}, learned: {}, custom: [], session: null });
let state = load();

// ---------- saving ----------
function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); return s && s.app === KEY ? { ...blank(), ...s } : blank(); } catch { return blank(); }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch { alert('Your progress could not be saved on this device. Storage may be full or blocked.'); }
}
const concepts = () => [...builtIn, ...state.custom.filter(c => !builtIn.some(b => b.id === c.id))];
const byId = id => concepts().find(c => c.id === id);

// ---------- screen helpers ----------
function show(html, { step, label, tab } = {}) {
  cleanup(); cleanup = () => { };
  app.innerHTML = html;
  if (step || label) {
    const n = STEPS.indexOf(step);
    top_.innerHTML = `<button aria-label="Save and leave">✕</button><div class="steps" aria-hidden="true">${STEPS.map((_, i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</div><span class="stepname">${esc(label || STEP_NAMES[step])}</span>`;
    $('button', top_).onclick = home;
    nav.innerHTML = '';
  } else {
    top_.innerHTML = '';
    nav.innerHTML = [['Today', home], ['Library', library], ['Curious?', curious], ['Settings', settings]].map(([t]) => `<button ${t === tab ? 'aria-current="page"' : ''}>${t}</button>`).join('');
    [home, library, curious, settings].forEach((f, i) => { $$('button', nav)[i].onclick = () => f(); });
  }
  scrollTo(0, 0);
  const h = $('h1', app); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
}
const on = (sel, fn) => { const el = $(sel, app); if (el) el.onclick = fn; };
const go = patch => { Object.assign(state.session, patch); save(); lesson(); };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const sourceList = c => `<details class="card"><summary>Sources (${c.sources.length})</summary><ul class="src">${c.sources.map(s => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title)}</a></li>`).join('')}</ul></details>`;
const sourceLinks = (c, ids) => `<p class="note">Source: ${ids.map(i => c.sources.find(s => s.id === i)).filter(Boolean).map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title)}</a>`).join(' · ')}</p>`;
const unchecked = c => c.checked === true ? '' : '<p class="tag">Not fact-checked yet. Check it against the sources.</p>';

function quiz(box, q, done) {
  const order = q.options.map((_, i) => i).sort(() => Math.random() - .5);
  box.innerHTML = `<div class="col">${order.map(i => `<button class="btn opt" data-o="${i}">${esc(q.options[i])}</button>`).join('')}</div><div aria-live="polite"></div>`;
  $$('[data-o]', box).forEach(b => b.onclick = () => {
    const pick = +b.dataset.o, right = pick === q.answer;
    $$('[data-o]', box).forEach(x => { x.disabled = true; if (+x.dataset.o === q.answer) x.classList.add('right'); });
    if (!right) b.classList.add('wrong');
    box.lastElementChild.innerHTML = `<p class="fb ${right ? '' : 'no'}"><b>${right ? 'Yes.' : 'Not quite.'}</b> ${esc(q.why)}</p>`;
    done(right);
  });
}

async function copy(text, button) {
  let ok = true;
  try { await navigator.clipboard.writeText(text); }
  catch {
    const t = document.createElement('textarea'); t.value = text; document.body.append(t); t.select();
    ok = document.execCommand('copy'); t.remove();
  }
  button.textContent = ok ? 'Copied' : 'Copy failed. Try again';
  return ok;
}

// ---------- Today ----------
const dueCards = () => Object.entries(state.reviews)
  .filter(([, r]) => r.due <= day())
  .map(([key, r]) => { const [id, word] = key.split('|'); const c = byId(id); return { key, r, c, term: word && c?.terms.find(t => t.word === word), word }; })
  .filter(x => x.c && (!x.word || x.term))
  .sort((a, b) => a.r.due.localeCompare(b.r.due));
const nextNew = () => concepts().find(c => !state.learned[c.id]);
const doneToday = () => Object.values(state.learned).some(l => l.date === day());

function home() {
  const s = state.session && byId(state.session.id) ? state.session : null;
  const due = dueCards().length;
  const c = s ? byId(s.id) : doneToday() ? null : nextNew();
  const soon = Object.values(state.reviews).map(r => r.due).sort()[0];
  const nice = soon && new Date(soon + 'T12:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  show(`<h1>${c ? esc(c.title) : due ? 'Time to review' : 'You’re done for today'}</h1>
    ${c ? `<p class="mute">${esc(c.strand)} · about 10 minutes</p>` : ''}
    ${due ? `<p class="big">${plural(due, 'review')} first, 3 minutes at most.</p>` : c ? '<p class="big">Learn it in short steps, then explain it out loud.</p>' : nice ? `<p class="big">Next review: ${nice}.</p>` : ''}
    ${c || due ? `<button class="btn full" id="go">${s ? 'Carry on' : c ? 'Start session' : 'Start reviews'}</button>` : '<p>Want more? Look up something you’re curious about.</p><button class="btn full soft" id="cur">I’m curious</button>'}
    ${Object.keys(state.learned).length ? `<p class="mute">${plural(Object.keys(state.learned).length, 'concept')} explained so far.</p>` : ''}`, { tab: 'Today' });
  on('#cur', () => curious());
  on('#go', () => review(() => { if (s) lesson(); else if (c) begin(c.id); else home(); }));
}

function begin(id) {
  state.session = { id, step: 'recall', i: 0, phase: 'show', recall: '', said: '', ticks: [] };
  save(); lesson();
}

// ---------- Reviews ----------
function review(after) {
  const cards = dueCards();
  if (!cards.length) return after();
  const end = Date.now() + REVIEW_SECONDS * 1000;
  let n = 0, timer;
  const finish = () => {
    clearInterval(timer);
    const left = dueCards().length;
    show(`<h1>${left ? 'That’s 3 minutes' : 'Reviews done'}</h1><p class="big">${left ? `${plural(left, 'review')} left. They’ll come first next time.` : `You reviewed ${plural(n, 'item')}.`}</p><div class="push"><button class="btn full" id="n">Continue</button></div>`, { label: 'Review' });
    on('#n', after);
  };
  const card = () => {
    if (n >= cards.length || Date.now() >= end) return finish();
    const { c, term, key, r } = cards[n];
    show(`<p class="mute">${n + 1} of ${cards.length}</p>
      <h1 class="${term ? 'word' : ''}">${esc(term ? term.word : c.title)}</h1>
      <p class="big">${term ? 'Say what it means, and what each part means.' : 'Out loud, in a few sentences: what it is, why it happens, why it matters.'}</p>
      <div id="ans" hidden>${term
        ? `<div class="card"><p class="big"><b>${esc(term.meaning)}</b></p><p>${term.parts.map(p => `<b>${esc(p.part)}</b>: ${esc(p.means)}`).join('<br>')}</p></div>`
        : `<div class="card">${c.checklist.map(k => `<p>${esc(k.point)}</p>`).join('')}</div>`}</div>
      <div class="push"><button class="btn full" id="rev">I’ve said it. Show me</button>
      <div class="row" id="rate" hidden><button class="btn soft" id="miss">Missed it</button><button class="btn" id="got">Got it</button></div></div>`, { label: 'Review' });
    const tick = () => {
      const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      $('.stepname').textContent = `Review ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
      if (!left) finish();
    };
    timer = setInterval(tick, 500); cleanup = () => clearInterval(timer); tick();
    on('#rev', () => { $('#ans').hidden = false; $('#rate').hidden = false; $('#rev').hidden = true; });
    const rate = ok => { state.reviews[key] = next(r, ok, day()); save(); n++; card(); };
    on('#got', () => rate(true)); on('#miss', () => rate(false));
  };
  card();
}

// ---------- Lesson ----------
function lesson() {
  const s = state.session, c = s && byId(s.id);
  if (!c) return home();
  ({ recall, learn, vocab, explain, listen, checklist, model, feedback })[s.step](s, c);
}

function recall(s, c) {
  show(`<h1>What do you already know about ${esc(c.title.toLowerCase())}?</h1>
    <p class="big">Say it out loud. Rough is fine.</p>
    ${c.recallPrompts.map(p => `<p class="cue">${esc(p)}</p>`).join('')}
    <label for="r">Jot a few words (optional)</label><textarea id="r">${esc(s.recall)}</textarea>
    <div class="push"><button class="btn full" id="n">I’ve had a go</button><button class="btn full line" id="no">Nothing comes to mind</button></div>`, { step: 'recall' });
  const on_ = () => go({ step: 'learn', i: 0, phase: 'show' });
  $('#r').oninput = e => { s.recall = e.target.value; save(); };
  on('#n', on_); on('#no', on_);
}

function learn(s, c) {
  const idea = c.ideas[s.i], count = `${s.i + 1} of ${c.ideas.length}`;
  if (s.phase === 'show') {
    show(`<p class="mute">Idea ${count}</p><h1>${esc(idea.title)}</h1><p class="big">${esc(idea.text)}</p><div class="diagram"></div>${unchecked(c)}
      <div class="push"><button class="btn full" id="n">Ask me</button>${sourceLinks(c, idea.src)}</div>`, { step: 'learn' });
    draw($('.diagram'), idea.diagram);
    on('#n', () => go({ phase: 'ask' }));
  } else {
    show(`<p class="mute">Question ${count}</p><h1>${esc(idea.question.q)}</h1><div id="q" class="col"></div>
      <div class="push"><button class="btn full" id="n" disabled>Next</button><button class="btn full line" id="b">Look again</button></div>`, { step: 'learn' });
    quiz($('#q'), idea.question, () => { $('#n').disabled = false; });
    on('#b', () => go({ phase: 'show' }));
    on('#n', () => s.i + 1 < c.ideas.length ? go({ i: s.i + 1, phase: 'show' }) : go({ step: 'vocab', i: 0, phase: 'show' }));
  }
}

function vocab(s, c) {
  const t = c.terms[s.i], count = `${s.i + 1} of ${c.terms.length}`;
  if (s.phase === 'show') {
    show(`<p class="mute">Word ${count}</p><h1 class="word">${esc(t.word)}</h1><p class="big">Guess each part, then tap to check.</p>
      <div class="parts">${t.parts.map((p, i) => `<button class="btn part" data-i="${i}"><b>${esc(p.part)}</b><span>?</span></button>`).join('')}</div>
      <div id="m" class="card" hidden><p>Put together:</p><p class="big"><b>${esc(t.meaning)}</b></p></div>
      <div class="push"><button class="btn full" id="n" disabled>Try a new word</button></div>`, { step: 'vocab' });
    $$('.part').forEach(b => b.onclick = () => {
      b.classList.add('open'); $('span', b).textContent = t.parts[+b.dataset.i].means;
      if ($$('.part:not(.open)').length === 0) { $('#m').hidden = false; $('#n').disabled = false; }
    });
    on('#n', () => go({ phase: 'ask' }));
  } else {
    show(`<p class="mute">New word ${count}</p><h1 class="word">${esc(t.newWord.word)}</h1><p class="big">Clue: ${esc(t.newWord.hint)}</p><p>Say your guess, then choose.</p><div id="q" class="col"></div>
      <div class="push"><button class="btn full" id="n" disabled>Next</button></div>`, { step: 'vocab' });
    quiz($('#q'), t.newWord, () => { $('#n').disabled = false; $('#n').insertAdjacentHTML('afterend', sourceLinks(c, t.src)); });
    on('#n', () => s.i + 1 < c.terms.length ? go({ i: s.i + 1, phase: 'show' }) : go({ step: 'explain' }));
  }
}

function explain(s, c) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  show(`<h1>Explain ${esc(c.title.toLowerCase())}</h1><p>To someone with no science background. Follow the highlighted line.</p>
    <p class="clock" role="timer">1:00</p>
    ${CUES.map(x => `<p class="cue">${x}</p>`).join('')}
    ${SR ? `<label class="tick"><input type="checkbox" id="tr" checked><span>Turn my speech into text<br><span class="note">Your browser may send the audio to its speech service. Needs internet.</span></span></label>` : '<p class="note">This browser can’t turn speech into text. You can type a short version afterwards.</p>'}
    <p class="err" id="e" role="alert"></p>
    <div class="push"><button class="btn full" id="rec">Start recording</button><button class="btn full line" id="nomic" hidden>Use the timer without recording</button></div>`, { step: 'explain' });

  let stream, rec, sr, timer, running = false, gone = false, base = '', live = '';
  const halt = () => {
    clearInterval(timer); running = false;
    try { sr?.stop(); } catch { }
    stream?.getTracks().forEach(t => t.stop());
  };
  cleanup = () => { gone = true; if (rec && rec.state !== 'inactive') { rec.onstop = null; rec.stop(); } halt(); };

  const finish = () => {
    if (!running) return;
    running = false; clearInterval(timer);
    $('#rec').disabled = true;
    try { sr?.stop(); } catch { }
    const leave = () => { if (gone) return; s.said = (base + ' ' + live).replace(/\s+/g, ' ').trim(); go({ step: 'listen' }); };
    // Give the speech service a moment to send its last words.
    const wait = () => setTimeout(leave, sr ? 900 : 0);
    if (rec && rec.state !== 'inactive') { rec.onstop = () => { if (chunks.length) audioUrl = URL.createObjectURL(new Blob(chunks, { type: rec.mimeType })); wait(); }; rec.stop(); } else wait();
  };
  const chunks = [];
  const run = () => {
    if (audioUrl) { URL.revokeObjectURL(audioUrl); audioUrl = null; }
    running = true; const t0 = Date.now();
    $('#rec').textContent = 'Stop'; $('#rec').disabled = false; $('#rec').onclick = finish; $('#nomic').hidden = true; if ($('#tr')) $('#tr').disabled = true;
    const tick = () => {
      const gone_ = (Date.now() - t0) / 1000, left = Math.max(0, Math.ceil(TALK_SECONDS - gone_));
      $('.clock').textContent = left === 60 ? '1:00' : `0:${String(left).padStart(2, '0')}`;
      const n = Math.min(2, Math.floor(gone_ / (TALK_SECONDS / 3)));
      $$('.cue').forEach((x, i) => x.classList.toggle('on', i === n));
      if (!left) finish();
    };
    timer = setInterval(tick, 200); tick();
  };
  const listenIn = () => {
    if (!SR || !$('#tr').checked) return;
    sr = new SR(); sr.lang = 'en-GB'; sr.continuous = true; sr.interimResults = true;
    let dead = false;
    sr.onresult = e => { live = [...e.results].map(r => r[0].transcript).join(' '); };
    sr.onerror = e => { if (e.error !== 'no-speech') dead = true; };
    sr.onend = () => { if (running && !dead) { base += ' ' + live; live = ''; try { sr.start(); } catch { } } };
    try { sr.start(); } catch { sr = null; }
  };
  on('#rec', async () => {
    $('#rec').disabled = true; $('#e').textContent = '';
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (gone) return halt();
      rec = new MediaRecorder(stream);
      rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      rec.start();
    } catch {
      stream?.getTracks().forEach(t => t.stop()); rec = null;
      if (gone) return;
      $('#e').textContent = 'The microphone isn’t available. Allow it in your browser, or use the timer and speak anyway.';
      $('#rec').disabled = false; $('#rec').textContent = 'Try the microphone again'; $('#nomic').hidden = false; return;
    }
    listenIn(); run();
  });
  on('#nomic', run);
}

function listen(s, c) {
  show(`<h1>${audioUrl ? 'Listen back' : 'How did that feel?'}</h1>
    ${audioUrl ? `<p>Where did you lose your thread, if anywhere?</p><audio controls src="${audioUrl}"></audio><p class="note">The recording is deleted when you close or reload the app.</p>` : '<p>There’s no recording to play this time.</p>'}
    <label for="said">${s.said ? 'What you said (fix any mistakes)' : 'Type roughly what you said'}</label>
    <textarea id="said" placeholder="A few sentences, or use your keyboard’s microphone">${esc(s.said)}</textarea>
    <div class="push"><button class="btn full" id="n" ${audioUrl ? 'disabled' : ''}>${audioUrl ? 'Play it first' : 'Show the checklist'}</button><button class="btn full line" id="again">Record again</button></div>`, { step: 'explain' });
  $('#said').oninput = e => { s.said = e.target.value; save(); };
  const a = $('audio'), ready = () => { $('#n').disabled = false; $('#n').textContent = 'Show the checklist'; };
  if (a) { a.onplay = ready; a.onerror = ready; }
  on('#n', () => go({ step: 'checklist', ticks: [] }));
  on('#again', () => go({ step: 'explain' }));
}

function checklist(s, c) {
  let cue = '';
  show(`<h1>What did you cover?</h1><p>Tick only what you actually said.</p><div class="card">${c.checklist.map((k, i) => {
    const h = k.cue === cue ? '' : `<h2>${esc(k.cue)}</h2>`; cue = k.cue;
    return `${h}<label class="tick"><input type="checkbox" data-i="${i}" ${s.ticks.includes(i) ? 'checked' : ''}><span>${esc(k.point)}</span></label>`;
  }).join('')}</div><div class="push"><button class="btn full" id="n">Show a model answer</button></div>`, { step: 'feedback' });
  $$('[data-i]').forEach(b => b.onchange = () => { s.ticks = $$('[data-i]').filter(x => x.checked).map(x => +x.dataset.i); save(); });
  on('#n', () => go({ step: 'model' }));
}

function model(s, c) {
  show(`<h1>One way to say it</h1><p class="big pre">${esc(c.modelAnswer)}</p>${unchecked(c)}${sourceLinks(c, c.modelSrc)}
    <div class="push"><button class="btn full" id="n">Get feedback</button><button class="btn full line" id="again">Have another go</button></div>`, { step: 'feedback' });
  on('#n', () => go({ step: 'feedback' })); on('#again', () => go({ step: 'explain' }));
}

const feedbackText = (s, c) => `I'm practising explaining medical concepts to people with no science background. I have a Biomedicine BSc, but my knowledge is rusty.

CONCEPT: ${c.title}

KEY POINTS I SHOULD COVER
${c.checklist.map((k, i) => `${s.ticks.includes(i) ? '[x]' : '[ ]'} ${k.cue}: ${k.point}`).join('\n')}
([x] = I think I covered it)

MY 60-SECOND EXPLANATION${s.said.trim() ? ` (it may contain speech-to-text errors)\n"""\n${s.said.trim()}\n"""` : '\n(I have not added it. Ask me to type it or say it.)'}

Please give me honest feedback. Don't be nice for the sake of it. Keep it short:
1. Accuracy: anything wrong, misleading or missing?
2. Clarity: did it flow, and where did I lose the thread?
3. Jargon: which words would a non-scientist not know, and what could I say instead?
Then tell me the one thing to fix first, and ask me to try again.`;

function feedback(s, c) {
  show(`<h1>Get honest feedback</h1><p>Copy this, then paste it into Claude.</p>
    <label for="said">Your explanation</label><textarea id="said" placeholder="Type roughly what you said">${esc(s.said)}</textarea>
    <button class="btn full" id="cp">Copy for Claude</button>
    <details class="card"><summary>See what gets copied</summary><p class="pre note" id="pv"></p></details>
    ${s.recall.trim() ? `<div class="card"><h2>At the start, you wrote</h2><p class="pre">${esc(s.recall)}</p></div>` : ''}
    ${sourceList(c)}<div class="push"><button class="btn full soft" id="end">Finish session</button></div>`, { step: 'feedback' });
  const pv = () => { $('#pv').textContent = feedbackText(s, c); }; pv();
  $('#said').oninput = e => { s.said = e.target.value; save(); pv(); $('#cp').textContent = 'Copy for Claude'; };
  on('#cp', e => copy(feedbackText(s, c), e.currentTarget));
  on('#end', () => {
    const t = day();
    // Repeating a concept early never pushes its review dates back.
    [c.id, ...c.terms.map(x => `${c.id}|${x.word}`)].forEach(k => { state.reviews[k] ??= fresh(t); });
    const first = !state.learned[c.id];
    state.learned[c.id] = { date: first ? t : state.learned[c.id].date, said: s.said, ticks: s.ticks.length };
    state.session = null; save();
    if (audioUrl) { URL.revokeObjectURL(audioUrl); audioUrl = null; }
    show(`<h1>${esc(c.title)}: done</h1><p class="big">You covered ${s.ticks.length} of ${c.checklist.length} key points.</p><p>${first ? 'The concept and its 3 words come back tomorrow.' : 'Your review dates stay the same.'}</p><div class="push"><button class="btn full" id="n">Finish</button></div>`, { tab: 'Today' });
    on('#n', () => home());
  });
}

// ---------- Library ----------
function library() {
  const all = concepts();
  show(`<h1>Library</h1>${STRANDS.map(st => {
    const cs = all.filter(c => c.strand === st);
    return cs.length ? `<h2>${esc(st)}</h2><div class="col">${cs.map(c => `<button class="btn item" data-id="${esc(c.id)}"><span>${esc(c.title)}</span><small>${state.learned[c.id] ? 'Learned' : 'New'}</small></button>`).join('')}</div>` : '';
  }).join('')}`, { tab: 'Library' });
  $$('[data-id]').forEach(b => b.onclick = () => concept(b.dataset.id));
}

function concept(id) {
  const c = byId(id), l = state.learned[id], own = !builtIn.some(b => b.id === id);
  show(`<h1>${esc(c.title)}</h1><p class="mute">${esc(c.strand)}</p>${unchecked(c)}
    <button class="btn full" id="n">${state.session?.id === id ? 'Carry on' : l ? 'Do it again' : 'Start this lesson'}</button>
    ${l?.said ? `<div class="card"><h2>Your last explanation</h2><p class="pre">${esc(l.said)}</p></div>` : ''}
    <div class="card"><h2>Words</h2><p>${c.terms.map(t => esc(t.word)).join(', ')}</p></div>${sourceList(c)}
    ${own ? '<button class="btn full line" id="del">Delete this lesson</button>' : ''}`, { tab: 'Library' });
  on('#n', () => state.session?.id === id ? lesson() : begin(id));
  on('#del', () => {
    if (!confirm(`Delete "${c.title}" and its review dates? This can't be undone.`)) return;
    state.custom = state.custom.filter(x => x.id !== id); delete state.learned[id];
    Object.keys(state.reviews).forEach(k => { if (k.split('|')[0] === id) delete state.reviews[k]; });
    if (state.session?.id === id) state.session = null;
    save(); library();
  });
}

// ---------- Curious? ----------
const lessonRequest = topic => `Make me a short lesson on this topic: ${topic}

It is for my study app, "Plain Medicine". I have a Biomedicine BSc but I'm rusty. I want to be able to explain this simply out loud.

RULES
- Search the web first. Use only NHS, NICE, MHRA/GOV.UK, MedlinePlus and OpenStax pages that you have actually opened. Link to the exact pages. Leave out anything you can't confirm on them.
- If the topic is too broad, pick the single most useful concept inside it.
- Use UK spelling, your own words, and short, plain sentences.
- 3 or 4 ideas. All idea titles and texts together: 110 words at most.
- Each idea has one question with 3 options. "answer" is the position of the right option, counting from 0.
- Exactly 3 terms, split into word parts. "newWord" is a different real word that reuses at least one of those parts. "hint" explains any new part.
- checklist: 6 points. "cue" is exactly "What it is", "Why it happens" or "Why it matters".
- modelAnswer: about 120 words, with no jargon.
- strand: exactly one of ${STRANDS.map(x => `"${x}"`).join(', ')}.
- diagram: use only these two types.
  "stages": 1 to 4 bars, and 2 to 5 stages with one value from 0 to 100 per bar. Good for change over time or comparisons.
  "body": points on a body. "organ" is one of ${Object.keys(ORGANS).join(', ')}.
- "src" and "modelSrc" list ids from "sources".
- "id" is the title in lower case with hyphens. Set "checked" to false.

Reply with ONLY one JSON code block, in exactly the same shape as this example. The example's "gate" diagram is special to that lesson, so don't use it.

${JSON.stringify(builtIn[0])}`;

const chatRequest = topic => `Teach me about this medical topic: ${topic}

I have a Biomedicine BSc but I'm rusty, and long text doesn't sink in. Teach me through conversation:
1. Ask what I already know first, and wait for my answer.
2. Teach one idea at a time, in 40 words or fewer, with a question after each. Wait for my answer before moving on.
3. Break the key medical words into their parts.
4. At the end, ask me to explain it in 60 seconds to someone with no science background: what it is, why it happens, why it matters. Then give me honest feedback.
Use UK spelling, check facts on NHS, NICE, MHRA, MedlinePlus or OpenStax pages, and give me the links.`;

function curious(topic = '') {
  show(`<h1>What are you curious about?</h1>
    <label for="t">A topic, word or question</label><input type="text" id="t" autocomplete="off" maxlength="200" placeholder="e.g. how do statins work?" value="${esc(topic)}">
    <div id="hits" class="col"></div>
    <div class="card"><h2>Get a lesson in this app</h2><p>1. Copy the request and paste it into Claude.</p><button class="btn" id="cp">Copy lesson request</button>
      <label for="p">2. Paste Claude’s whole reply here</label><textarea id="p"></textarea><button class="btn soft" id="add">Add lesson</button><div id="msg" role="alert"></div></div>
    <div class="card"><h2>Or learn it in a chat</h2><p>Claude teaches you one idea at a time.</p><button class="btn soft" id="chat">Copy chat request</button></div>`, { tab: 'Curious?' });
  const t = $('#t'), msg = $('#msg');
  const val = () => t.value.trim();
  const STOP = new Set(['what', 'how', 'why', 'does', 'the', 'and', 'are', 'for', 'type', 'with', 'work', 'about', 'can', 'you']);
  const look = () => {
    const ws = val().toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2 && !STOP.has(w));
    const hits = ws.length ? concepts().filter(c => { const hay = (c.title + ' ' + c.terms.map(x => x.word).join(' ')).toLowerCase(); return ws.some(w => hay.includes(w)); }) : [];
    $('#hits').innerHTML = hits.length ? `<p>Already in your library:</p>${hits.map(c => `<button class="btn item" data-id="${esc(c.id)}">${esc(c.title)}<small>Open</small></button>`).join('')}` : '';
    $$('#hits [data-id]').forEach(b => b.onclick = () => concept(b.dataset.id));
  };
  t.oninput = () => { look(); $('#cp').textContent = 'Copy lesson request'; $('#chat').textContent = 'Copy chat request'; }; look();
  const ask = make => e => { if (!val()) { t.focus(); t.placeholder = 'Type a topic first'; return; } copy(make(val()), e.currentTarget); };
  on('#cp', ask(lessonRequest)); on('#chat', ask(chatRequest));
  on('#add', () => {
    const raw = $('#p').value, a = raw.indexOf('{'), z = raw.lastIndexOf('}');
    let c, bad;
    try { c = JSON.parse(raw.slice(a, z + 1)); if (Array.isArray(c.concepts)) c = c.concepts[0]; bad = problems(c, 140); }
    catch { bad = ['The reply isn’t complete, valid JSON. Copy the whole code block.']; }
    if (!bad.length && concepts().some(x => x.id === c.id)) bad = ['You already have a lesson with this id. Delete the old one first, or ask for a different id.'];
    if (bad.length) {
      msg.innerHTML = `<p class="err">This lesson can’t be added yet:</p><ul class="src">${bad.slice(0, 6).map(b => `<li>${esc(b)}</li>`).join('')}</ul><button class="btn soft" id="fix">Copy these problems for Claude</button>`;
      on('#fix', e => copy(`The lesson JSON has these problems:\n- ${bad.join('\n- ')}\n\nPlease fix them and reply with the full corrected JSON code block only.`, e.currentTarget));
      return;
    }
    c.checked = false; state.custom.push(c); save(); concept(c.id);
  });
}

// ---------- Settings ----------
function settings() {
  show(`<h1>Settings</h1><div class="card"><h2>Back up your progress</h2><p>Progress is saved only on this device. Export a copy to keep it safe or move it.</p>
    <button class="btn" id="ex">Export progress</button><button class="btn soft" id="im">Import progress</button><input type="file" id="f" accept=".json,application/json" hidden><p id="msg" role="status"></p></div>
    <p class="note">For learning only. This is not medical advice.</p>`, { tab: 'Settings' });
  on('#ex', () => {
    const a = document.createElement('a'), u = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
    a.href = u; a.download = `plain-medicine-${day()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 10000);
    $('#msg').textContent = 'Exported.';
  });
  on('#im', () => $('#f').click());
  $('#f').onchange = async e => {
    const file = e.target.files[0]; if (!file) return;
    e.target.value = '';
    let d;
    try { d = readBackup(JSON.parse(await file.text())); } catch { $('#msg').textContent = 'That file isn’t a Plain Medicine backup. Nothing was changed.'; return; }
    if (!confirm(`Replace the progress on this device with this backup (${plural(Object.keys(d.learned).length, 'concept')} learned)?`)) return;
    state = d; save(); $('#msg').textContent = 'Imported.';
  };
}

function readBackup(d) {
  const plain = x => x && typeof x === 'object' && !Array.isArray(x);
  const date = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x);
  if (!plain(d) || d.app !== KEY || d.v !== 1 || !plain(d.reviews) || !plain(d.learned) || !Array.isArray(d.custom)) throw 0;
  if (!Object.values(d.reviews).every(r => plain(r) && date(r.due) && [0, 1, 2, 3, 4].includes(r.stage))) throw 0;
  if (!Object.values(d.learned).every(l => plain(l) && date(l.date))) throw 0;
  if (!d.custom.every(c => problems(c, 140).length === 0)) throw 0;
  const s = d.session, steps = ['recall', 'learn', 'vocab', 'explain', 'listen', 'checklist', 'model', 'feedback'];
  const okSession = plain(s) && steps.includes(s.step) && typeof s.id === 'string' && typeof s.recall === 'string' && typeof s.said === 'string' && Array.isArray(s.ticks) && Number.isInteger(s.i) && s.i >= 0 && s.i < 2;
  return { ...blank(), reviews: d.reviews, learned: d.learned, custom: d.custom.map(c => ({ ...c, checked: false })), session: okSession ? s : null };
}

// ---------- start ----------
try {
  const r = await fetch('content.json');
  builtIn = (await r.json()).concepts.filter(c => { const p = problems(c); if (p.length) console.error(c.id, p); return !p.length; });
  home();
} catch (e) {
  console.error(e);
  app.innerHTML = '<h1>The lessons didn’t load</h1><p>On your PC, open the app with start.bat rather than index.html. Otherwise, check your connection and reload.</p>';
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(e => console.error(e));
navigator.storage?.persist?.();
