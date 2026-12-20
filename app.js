{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// [text](https://…) in course text becomes a link; everything else stays plain text
const md = s => esc(s).replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g, '<a href="$2">$1</a>');

const isVideo = x => x.kind === 'video' || x.kind === 'playlist';
const watchUrl = x => x.kind === 'playlist' ? 'https://www.youtube.com/playlist?list=' + x.yt : 'https://www.youtube.com/watch?v=' + x.yt;
const embedUrl = x => x.kind === 'playlist' ? 'https://www.youtube-nocookie.com/embed/videoseries?list=' + x.yt : 'https://www.youtube-nocookie.com/embed/' + x.yt;
const linkOf = x => isVideo(x) ? watchUrl(x) : x.url;

let framed = true;
try { framed = window.self !== window.top } catch (e) { framed = true }

// Progress is keyed by each item's stable id. A video's id is its YouTube id,
// so a lecture ticked in one course counts as done in every course that has it.
const KEY = 'learning-done', OLD_KEY = 'llmfree-done';
// The first version saved progress as "week-item" positions in the LLM Engineering course.
const LEGACY = [
  ['yt:114i2Kz-LZA', 'yt:GaIeu3npx04', 'llm-engineering/notebooks-week-1'],
  ['yt:S3bCDcJhz4s', 'yt:3Vaj0Oka_t4', 'llm-engineering/notebooks-week-2'],
  ['yt:kCc8FmEb1nY', 'yt:zduSFxRajkE', 'yt:p3sij8QzONQ', 'llm-engineering/notebooks-week-3'],
  ['yt:25KIyaeI_Fg', 'yt:uoSynlTDyMs', 'llm-engineering/notebooks-week-4'],
  ['yt:I7_WXKhyGms', 'llm-engineering/notebooks-week-5'],
  ['yt:CcrC5zSv1iA', 'llm-engineering/notebooks-weeks-6-7'],
  ['yt:nU2a2lm6vDE', 'yt:AZDSpS5v57w', 'llm-engineering/notebooks-week-8'],
  ['yt:rkByitBwAQo', 'yt:gx4J9WvG1cY', 'pl:PLoROMvodv4rMqXOcazWaTUHhq-yembLCV', 'pl:PLAqhIrjkxbuWI23v9cThsA9GvCAUhRvKZ']
];
let done = {};
try {
  const saved = localStorage.getItem(KEY);
  if (saved) done = JSON.parse(saved) || {};
  else {
    const old = JSON.parse(localStorage.getItem(OLD_KEY) || '{}') || {};
    for (const k in old) {
      const [w, i] = k.split('-').map(Number);
      const id = LEGACY[w]?.[i];
      if (old[k] && id) done[id] = true;
    }
    if (Object.keys(done).length) localStorage.setItem(KEY, JSON.stringify(done));
  }
} catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(done)) } catch (e) {} };

let courses = [], course = null, items = [], expanded = false;

const play = id => {
  const x = items.find(a => a.id === id);
  if (!x) return;
  $('player').innerHTML = framed || x.embed === false
    ? `<a class="poster" href="${esc(watchUrl(x))}"><span class="go" aria-hidden="true"></span><span class="src">${esc(x.by)}</span><span class="t">${esc(x.title)}</span><span class="hint">${x.embed === false ? 'Watch on YouTube. The owner only allows this video to play there.' : 'Opens on YouTube. Videos play inline when this page is opened as a normal web page.'}</span></a>`
    : `<iframe src="${esc(embedUrl(x))}" title="${esc(x.title)}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
  $('nowt').textContent = x.title + ' · ' + x.by;
  document.querySelectorAll('.ls .pl[data-id]').forEach(b => b.classList.toggle('on', b.dataset.id === id));
};

const stats = () => {
  const n = items.filter(x => done[x.id]).length;
  $('stats').textContent = `${course.weeks.length} sections · ${items.length} items · ${n} of ${items.length} completed`;
  $('prog').style.width = (n / items.length * 100) + '%';
};

const itemHtml = (x, i) => {
  const body = `<span>${esc(x.title)}<span class="who">${esc(x.by)}</span>${x.topics ? `<span class="tp">${esc(x.topics.join(' · '))}</span>` : ''}</span>`;
  const main = isVideo(x)
    ? `<button class="pl" data-id="${esc(x.id)}">${body}</button>`
    : `<a class="pl ${esc(x.tag || '')}" href="${esc(x.url)}">${body}</a>`;
  return `<li><input type="checkbox" id="c${i}" data-id="${esc(x.id)}" aria-label="Mark ${esc(x.title)} done"${done[x.id] ? ' checked' : ''}>
    ${main}
    ${(x.links || []).map(l => `<a class="ex" href="${esc(l.url)}">${esc(l.label)}</a>`).join('')}
    ${x.length ? `<small>${esc(x.length)}</small>` : ''}</li>`;
};

const render = id => {
  course = courses.find(c => c.id === id) || courses[0];
  items = course.weeks.flatMap(w => w.items);
  const videos = items.filter(isVideo);

  $('tabs').innerHTML = courses.map(c => `<a href="#${esc(c.id)}"${c === course ? ' aria-current="page"' : ''}>${esc(c.short)}</a>`).join('');
  $('crumb').textContent = course.crumb;
  $('h1').textContent = course.title;
  $('sub').textContent = course.sub;
  $('meta').innerHTML = course.meta.map(([k, v]) => `<span>${k ? esc(k) + ': <b>' + esc(v) + '</b>' : esc(v)}</span>`).join('');
  $('cta').textContent = course.cta.label;
  $('cta').href = course.cta.url;
  $('inc').innerHTML = course.includes.map(s => `<li>${esc(s.replace('{videos}', videos.length))}</li>`).join('');
  $('learn').innerHTML = course.learn.map(s => `<li>${esc(s)}</li>`).join('');
  $('howto').innerHTML = course.howto.map(s => `<li>${md(s)}</li>`).join('');
  $('req').textContent = course.requirements;
  $('note').textContent = course.note;

  let n = 0;
  $('weeks').innerHTML = course.weeks.map((w, wi) => `
    <div class="wk${wi === 0 ? ' open' : ''}">
      <button aria-expanded="${wi === 0}"><span class="lbl"><b>${esc(w.title)}</b></span><span>${w.items.length} items</span></button>
      <ul class="ls">${w.items.map(x => itemHtml(x, n++)).join('')}</ul>
    </div>`).join('');
  expanded = false;
  $('tog').textContent = 'Expand all sections';

  play(videos[0]?.id);
  stats();
};

$('weeks').addEventListener('click', e => {
  const head = e.target.closest('.wk>button');
  if (head) {
    const w = head.parentElement;
    w.classList.toggle('open');
    head.setAttribute('aria-expanded', w.classList.contains('open'));
    return;
  }
  const b = e.target.closest('.pl[data-id]');
  if (b) {
    play(b.dataset.id);
    if (innerWidth < 900) $('side').scrollIntoView({behavior: 'smooth'});
  }
});
$('weeks').addEventListener('change', e => {
  const id = e.target.dataset.id;
  if (!id) return;
  done[id] = e.target.checked;
  save();
  stats();
});
$('tog').addEventListener('click', () => {
  expanded = !expanded;
  document.querySelectorAll('.wk').forEach(w => { w.classList.toggle('open', expanded); w.firstElementChild.setAttribute('aria-expanded', expanded) });
  $('tog').textContent = expanded ? 'Collapse all sections' : 'Expand all sections';
});
addEventListener('hashchange', () => { if (courses.length) render(location.hash.slice(1)) });
addEventListener('claude:export', e => course && e.detail.setRows('#weeks', course.weeks.flatMap(w => w.items.map(x => ({
  Section: w.title, Item: x.title, By: x.by, Length: x.length || '', Link: linkOf(x),
  Extras: (x.links || []).map(l => l.label + ': ' + l.url).join(', '), Done: done[x.id] ? 'yes' : 'no'
})))));

fetch('courses.json')
  .then(r => { if (!r.ok) throw new Error(r.status); return r.json() })
  .then(d => {
    // Items take their course's lecturer unless they name their own
    courses = d.courses.map(c => ({...c, weeks: c.weeks.map(w => ({...w, items: w.items.map(x => ({by: c.by, ...x}))}))}));
    render(location.hash.slice(1));
  })
  .catch(() => { $('h1').textContent = 'The course list could not be loaded.' });
}
