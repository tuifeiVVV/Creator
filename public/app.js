// 223：网页交互。只经由 /api 的五个接口读写状态，服务端持有权威状态。
// 与天使对话的入口是 talk(text)，创造的入口是 create(text)；接入大模型时改服务端 narrative 模块即可，网页无需变动。
import { SCRIPTS } from '/script.js';
import { MOODS, resolveMood } from '/moods.js';
import { CLUES } from '/clues.js';
const $ = id => document.getElementById(id);
const el = (tag, text, cls) => { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; };
const CN = ['〇', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
const dayName = n => '第' + (n >= 0 && n <= 10 ? CN[n] : n) + '日';
const SCENES = ['/art/day1.jpg', '/art/day2.jpg', '/art/day3.jpg']; // 每天一张场景，超出的天数沿用最后一张
const sceneOf = day => SCENES[Math.min(day, SCENES.length) - 1];
const loopOf = day => sceneOf(day).replace('/art/', '/video/').replace('.jpg', '.mp4'); // 每张场景配一段同名的无缝循环视频
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
const prefs = Object.assign({ instant: false, grain: true, sound: true }, store.get('genesis.prefs', {}));
const calm = () => prefs.instant || matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = ms => new Promise(r => setTimeout(r, ms));
SCENES.forEach(src => { new Image().src = src; });

const WHO = { you: '你', unknown: '？？？', angel: '天使' };
// 固定台词播完后留在对话框里的最后一句；服务端有了新对话（消息数变化）就让位
let overlay = store.get('genesis.overlay', null), scripted = false, developEnd = 0;
// 自由活动：debrief＝刚造完、天使在点评；chatting＝点了天使、正在和她说话；inspect＝在造物空间里走近看造物
let finaleOn = false, debrief = false, chatting = false, inspect = false, folded = false, angelOut = false, spot = 0, lastPage = null;
// 天使背对玩家站立的几处位置，每次回到天地换一处
const SPOTS = [{ x: '26%', y: '19vh', h: '31vh' }, { x: '71%', y: '23vh', h: '26vh' }, { x: '45%', y: '16vh', h: '36vh' }];
MOODS.forEach(m => { new Image().src = m.file; });
let state = null, busy = false, page = 'world', pick = null, mode = 'chat', lastStage = null, shownLine = null, shownAsset = null, dispose = null, moving = false;

// —— 声音：天地与造物空间各一段循环音乐，过场与显影各一个音效。浏览器要求用户先有一次操作才能出声。 ——
const sound = {
  bgm: { world: new Audio('/audio/bgm-world.mp3'), forge: new Audio('/audio/bgm-forge.mp3') },
  sfx: { day: '/audio/sfx-day.mp3', reveal: '/audio/sfx-reveal.mp3', steps: '/audio/sfx-steps.mp3' },
  current: null, unlocked: false,
  music(name) {
    this.current = name;
    if (!this.unlocked) return;
    for (const [key, track] of Object.entries(this.bgm)) {
      const on = prefs.sound && key === name;
      if (on && track.paused) { track.volume = 0; track.play().catch(() => {}); }
      if (on || !track.paused) fade(track, on ? 0.42 : 0, on ? 2200 : 1400);
    }
  },
  play(name) {
    if (!this.unlocked || !prefs.sound) return;
    const a = new Audio(this.sfx[name]); a.volume = 0.75; a.play().catch(() => {});
  },
};
for (const t of Object.values(sound.bgm)) { t.loop = true; t.preload = 'auto'; }
function fade(track, to, ms) {
  cancelAnimationFrame(track._fade);
  if (Math.abs(track.volume - to) < 0.01 && (to > 0 || track.paused)) return;
  const from = track.volume, start = performance.now();
  const tick = now => {
    const k = Math.min(1, (now - start) / ms);
    track.volume = Math.min(1, Math.max(0, from + (to - from) * k));
    if (k < 1) track._fade = requestAnimationFrame(tick); else if (to === 0) track.pause();
  };
  track._fade = requestAnimationFrame(tick);
}
const unlock = () => { if (sound.unlocked) return; sound.unlocked = true; sound.music(sound.current || 'world'); };
addEventListener('pointerdown', unlock, { once: true });
addEventListener('keydown', unlock, { once: true });

// —— 与服务端通信 ——
async function request(endpoint, data) {
  if (busy) return;
  busy = true; lock(); notice('');
  if (endpoint === 'create') { waiting('造物正在成形'); $('forge').classList.add('brewing'); }
  try {
    const res = await fetch('/api/' + endpoint, data === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    let next;
    try { next = await res.json(); } catch { throw Error('服务没有返回可读的内容（HTTP ' + res.status + '），请确认 node server.mjs 仍在运行'); }
    if (!res.ok || next.error) throw Error(next.error || '请求失败（HTTP ' + res.status + '）');
    const before = state;
    state = next;
    $('forge').classList.remove('brewing'); waiting('');
    await settle(endpoint, before);
  } catch (e) {
    notice('没能完成：' + e.message);
  } finally {
    busy = false; waiting(''); $('forge').classList.remove('brewing'); lock();
  }
}
const talk = text => request('chat', { text });
const create = text => request('create', { text });
const advance = () => request('advance', {});

async function settle(endpoint, before) {
  const first = !before;
  // 存档被别处重置（对话比本机上次见到的少）时，本机记下的过场、台词、事件也一并清掉，否则会以为已经播过
  if (state.messages.length < store.get('genesis.len', 0) && endpoint !== 'reset') {
    for (const k of ['genesis.seen', 'genesis.intro', 'genesis.event']) store.set(k, 0);
    store.set('genesis.overlay', null); store.set('genesis.log', []); overlay = null;
  }
  store.set('genesis.len', state.messages.length);
  if (endpoint === 'reset') { store.set('genesis.seen', 0); store.set('genesis.code', null); store.set('genesis.intro', 0); store.set('genesis.overlay', null); store.set('genesis.event', 0); store.set('genesis.log', []); overlay = null; pick = null; shownLine = null; clearFinale(); }
  if (endpoint === 'advance' || endpoint === 'reset') { debrief = chatting = inspect = false; }
  if (endpoint === 'create') { debrief = true; inspect = false; } // 造物就在聚光灯下显影，天使点评
  if (endpoint === 'chat' || endpoint === 'create' || endpoint === 'reset') { $('words').value = ''; grow(); }
  let want = page;
  if (state.stage === 'create' || endpoint === 'create') want = 'forge';
  else if (first || endpoint === 'advance' || endpoint === 'reset') want = 'world';
  if (endpoint === 'create') pick = state.assets.at(-1)?.id ?? null;
  if (want !== page && !first) await travel(want, render);
  else { page = want; render(endpoint === 'create'); }
  if (endpoint === 'create') await reveal();
  // 存档被别处重置（天数比本机记录的小）时，本机的过场记录也跟着回退，否则第一日的过场不会再播
  if (store.get('genesis.seen', 0) > state.day) store.set('genesis.seen', state.day - 1);
  if (store.get('genesis.intro', 0) > state.day) store.set('genesis.intro', 0);
  if (store.get('genesis.event', 0) > state.day) store.set('genesis.event', 0);
  const fresh = state.stage === 'dawn' && store.get('genesis.seen', 0) < state.day;
  const story = state.stage === 'dawn' && SCRIPTS.intro[state.day] && store.get('genesis.intro', 0) < state.day;
  if (fresh || story) cinema(state.day, fresh, story); // 不等它：台词要靠点击推进，不能占着 busy
  if (state.stage === 'complete' && before && before.stage !== 'complete' && state.ending) finale(state.ending); // 不等它：结局要靠点击推进
  if (endpoint === 'create' || endpoint === 'chat') $('words').focus({ preventScroll: true });
}

// 转场：当前空间被推近、模糊、化进白光，另一个空间从白光里浮现
async function travel(to, swap) {
  if (moving) return;
  moving = true;
  const from = $(page), veil = $('veil'), fast = calm(), deeper = to === 'forge';
  const out = { duration: fast ? 1 : 900, easing: 'cubic-bezier(.7,0,.84,0)', fill: 'forwards' };
  const push = from.animate([{ transform: 'none', filter: 'none' }, { transform: deeper ? 'scale(1.18)' : 'scale(.94)', filter: 'blur(14px) brightness(1.25)' }], out);
  const whiten = veil.animate([{ opacity: 0 }, { opacity: 1 }], out);
  await Promise.all([push.finished, whiten.finished]);
  page = to; swap(true);
  push.cancel();
  const into = $(to), ease = { duration: fast ? 1 : 1300, easing: 'cubic-bezier(.16,1,.3,1)' };
  into.animate([{ transform: deeper ? 'scale(.94)' : 'scale(1.08)', filter: 'blur(12px)' }, { transform: 'none', filter: 'none' }], ease);
  const clear = veil.animate([{ opacity: 1 }, { opacity: 0 }], ease);
  whiten.cancel(); // 去掉停在全白的那一帧，否则白幕会一直盖住画面
  await clear.finished;
  moving = false;
}
const go = (to, id) => { if (id) pick = id; if (moving) return; chatting = false; if (to === page) { render(); return; } travel(to, render); };

// —— 绘制 ——
function render(fresh = false) {
  const { day, totalDays, stage, title, goal, messages, assets, trust } = state;
  if (stage === 'create' && lastStage !== 'create') mode = 'create';
  if (stage !== 'create') mode = 'chat';
  lastStage = stage;
  const forge = page === 'forge';

  $('stage').dataset.page = page;
  $('backdrop').style.setProperty('--scene', 'url(' + sceneOf(day) + ')');
  scenery(day);
  $('day').textContent = stage === 'complete' ? '终章' : dayName(day);
  $('theme').textContent = stage === 'complete' ? '第一章已经结束' : title + '　·　' + goal;
  document.title = (stage === 'complete' ? '终章' : dayName(day)) + '　创世';
  const at = { dawn: 0, create: 1, reflect: 2, complete: 3 }[stage];
  [...$('steps').children].forEach((li, i) => { li.className = i < at ? 'done' : i === at ? 'now' : ''; li.toggleAttribute('aria-current', i === at); });
  $('next-day').textContent = day >= totalDays ? '走向终章' : '结束这一天';
  $('next-day').title = stage === 'reflect' ? '' : '完成今天的创造之后才能结束这一天';

  // 自由活动时对话框收起，只有点了天使（或在播台词）才出现
  const free = (stage === 'reflect' || stage === 'complete') && !debrief;
  if (!free) chatting = false;
  if (page === 'world' && lastPage !== 'world' && free) spot = (spot + 1) % SPOTS.length;
  lastPage = page;
  const talking = scripted || !free || chatting;
  $('stage').classList.toggle('roam', !talking);
  $('talk').classList.toggle('away', !talking);
  $('talk').classList.toggle('folded', folded && talking);
  $('fold').textContent = folded ? '展开' : '收起';
  $('fold').setAttribute('aria-expanded', String(!folded));
  $('angel').classList.toggle('out', angelOut || !talking);
  const roamWorld = !talking && page === 'world';
  $('wander').hidden = !roamWorld;
  const at2 = SPOTS[spot];
  $('wander').style.cssText = `left:${at2.x};bottom:${at2.y};height:${at2.h}`;
  $('forge').dataset.view = stage === 'create' || debrief ? 'work' : inspect ? 'down' : 'orb';
  $('orb').hidden = !(forge && free && !inspect && assets.length);
  $('step-back').hidden = !(forge && free && inspect);
  const hint = !talking ? (forge ? (inspect ? '' : '点击那团光，走近看看') : '点击天使，与她交谈' + (assets.length ? '　·　点左侧箭头，去看你的造物' : '')) : '';
  $('hint').hidden = !hint; $('hint').textContent = hint;

  // 天使最近的一句话、她此刻的表情，以及玩家刚说的话
  if (!scripted) {
    const lastAngel = messages.findLastIndex(m => m.role === 'angel');
    const held = overlay && overlay.day === day && overlay.at === messages.length ? overlay : null;
    const text = held ? held.text : lastAngel >= 0 ? messages[lastAngel].text : (state.opening || '');
    $('speaker').textContent = WHO[held?.who ?? 'angel'];
    mood(held ? held.mood : messages[lastAngel]?.mood);
    if (text !== shownLine) { develop($('line'), text); shownLine = text; }
    const said = !held && lastAngel > 0 && lastAngel === messages.length - 1 && messages[lastAngel - 1].role === 'user' ? messages[lastAngel - 1].text : '';
    $('you').hidden = !said; $('you').textContent = said ? '你：' + said : '';
  }

  // 往下走的按钮：缩小放在对话框右下角，输入框才是主体
  const options = [];
  if (stage === 'dawn') options.push([SCRIPTS.done[day] || '开始创造吧', () => begin(day)]);
  if (stage === 'reflect' && debrief) options.push(['就先到这里', () => { debrief = inspect = false; go('world'); }]);
  if (free && chatting) options.push(['先到这里', () => { chatting = false; render(); }]);
  $('proceed').replaceChildren(...options.map(([label, fn]) => { const b = el('button', label); b.type = 'button'; b.onclick = fn; return b; }));

  // 输入：创造阶段默认是“描述造物”，可切回对话；终章之后不再对话
  const making = mode === 'create';
  $('say').hidden = stage === 'complete' || (forge && stage !== 'create' && !debrief);
  $('words').placeholder = making ? '描述你要创造的事物……' : '对天使说……';
  $('words-label').textContent = making ? '描述你要创造的事物' : '对天使说';
  $('send').textContent = making ? '创造' : '说';
  $('mode').hidden = stage !== 'create';
  $('mode').textContent = making ? '先和她说说话' : '回到创造';

  // 左右箭头：自由活动时，天地的左边是造物空间，造物空间的右边回到天地
  $('prev').hidden = !(!talking && assets.length && page === 'world');
  $('next').hidden = !(!talking && page === 'forge');
  $('event').hidden = !(stage === 'reflect' && !debrief && SCRIPTS.events[day] && store.get('genesis.event', 0) < day);
  showRelic(fresh);

  $('trust').textContent = trust + ' / 100';
  $('appreciation').textContent = (state.appreciation ?? '—') + ' / 100';
  $('alert').textContent = (state.alert ?? '—') + ' / 100';
  $('clue-count').textContent = (state.clues?.length ?? 0) + ' / ' + CLUES.length;
  $('code').textContent = code();
  sound.music(page);
  lock();
}

// 背景：当日场景的循环视频（雾在流动）；减少动态效果时停在静帧
function scenery(day) {
  const v = $('scene-video'), src = loopOf(day);
  if (v.dataset.src !== src) { v.dataset.src = src; v.poster = sceneOf(day); v.src = src; }
  for (const video of [v, $('forge-video')]) {
    if (calm()) video.pause(); else if (video.paused) video.play().catch(() => {});
  }
}

function develop(node, text) {
  node.classList.remove('settled');
  if (calm()) { node.textContent = text; developEnd = 0; return; }
  const chars = [...text], step = Math.min(34, 2600 / Math.max(chars.length, 1));
  developEnd = performance.now() + chars.length * step + 700;
  node.replaceChildren(...chars.map((c, i) => { const s = el('span', c); s.style.animationDelay = Math.round(i * step) + 'ms'; return s; }));
  node.scrollTop = 0;
}

// 换立绘表情：按 public/moods.js 的清单，接受中文 id 或英文 tag，认不出时用平静
function mood(name) {
  const m = resolveMood(name), img = $('angel-img');
  if (img.dataset.mood !== m.id) { img.dataset.mood = m.id; img.src = m.file; }
}

function lock() {
  const live = !!state && state.stage !== 'complete';
  $('words').disabled = $('send').disabled = busy || !live;
  $('mode').disabled = busy;
  $('next-day').disabled = busy || state?.stage !== 'reflect';
  $('reset').disabled = busy || !state;
  for (const b of $('proceed').querySelectorAll('button')) b.disabled = busy;
}

function waiting(text) { $('status').textContent = text; $('status').hidden = !text; }
function notice(text) { $('notice').textContent = text; $('notice').hidden = !text; }

// —— 造物空间里的造物 ——
async function showRelic(force = false) {
  const assets = state.assets;
  const show = page === 'forge' && assets.length > 0 && state.stage !== 'create' && (inspect || debrief);
  $('relic-caption').hidden = !show;
  if (!show) { teardown(); return; }
  let i = assets.findIndex(a => a.id === pick);
  if (i < 0) { i = assets.length - 1; pick = assets[i].id; }
  const asset = assets[i];
  $('relic-day').textContent = dayName(asset.day) + '的造物';
  $('relic-name').textContent = asset.name;
  $('relic-count').textContent = (i + 1) + ' / ' + assets.length;
  $('relic-nav').hidden = assets.length < 2;
  $('relic-prev').disabled = i === 0; $('relic-next').disabled = i === assets.length - 1;
  if (shownAsset === asset.id && !force) return;
  teardown(); shownAsset = asset.id;
  const mount = el('div');
  $('viewer').replaceChildren(mount);
  try {
    const { renderAsset } = await import('/viewer.js');
    if (!mount.isConnected) return;
    const cleanup = await renderAsset(mount, asset);
    if (!mount.isConnected) { if (typeof cleanup === 'function') cleanup(); } else dispose = cleanup;
  } catch (e) {
    if (mount.isConnected) mount.replaceChildren(el('p', '无法展示这件造物：' + e.message, 'relic-error'));
  }
}
function teardown() { if (typeof dispose === 'function') dispose(); dispose = null; shownAsset = null; $('viewer').replaceChildren(); }
// 显影：天使拍手，白光一闪，造物从过曝中浮现
async function reveal() {
  const relic = $('relic');
  relic.classList.remove('reveal');
  sound.play('reveal');
  if (calm()) return;
  void relic.offsetWidth; relic.classList.add('reveal');
  await wait(400);
}
function step(d) { const a = state.assets, i = a.findIndex(x => x.id === pick); const n = a[i + d]; if (n) { pick = n.id; render(); } }

// —— 过场、侧页 ——
// 一日的开头：过场字幕 →（第一日）睁眼视频 → 固定台词。对话框在台词开始前一直收着。
async function cinema(day, fresh, story) {
  const film = fresh && day === 1;
  if (story) {
    document.body.classList.add('cinema');
    angelOut = SCRIPTS.intro[day].some(l => l.cue === 'appear'); // 天使在台词中途才走过来
    render();
  }
  if (film) cover(); // 睁眼视频的黑色首帧先垫在过场字幕底下，字幕淡出时直接接上，不露出页面
  if (fresh) { store.set('genesis.seen', day); await interlude(day); }
  if (film) await opening();
  if (story) await intro(day);
  document.body.classList.remove('cinema');
}
function interlude(day) {
  const box = $('interlude');
  $('interlude-day').textContent = dayName(day);
  $('interlude-code').textContent = '编号 ' + code();
  const words = SCRIPTS.genesis[day] || '';
  $('interlude-text').textContent = words; $('interlude-text').hidden = !words;
  const ms = calm() ? 1600 : words ? 4200 + words.length * 120 : 4600; // 留够读完创世记述的时间
  box.style.setProperty('--dur', ms + 'ms');
  box.hidden = false; box.classList.remove('play'); void box.offsetWidth; box.classList.add('play');
  sound.play('day');
  return new Promise(resolve => {
    const end = () => { clearTimeout(timer); box.hidden = true; box.onclick = null; resolve(); };
    const timer = setTimeout(end, ms);
    box.onclick = end;
  });
}
// 开场：第一视角睁眼，看见天使（点击任意处跳过）。视频的最后一帧与页面上天使的位置一致。
function cover() {
  const box = $('opening'), v = $('opening-video');
  box.hidden = false; box.classList.add('under'); v.pause(); v.currentTime = 0;
}
function opening() {
  const box = $('opening'), v = $('opening-video');
  box.classList.remove('under');
  return new Promise(resolve => {
    let done = false;
    const finish = () => {
      if (done) return; done = true;
      v.pause(); box.classList.add('out');
      setTimeout(() => { box.hidden = true; box.classList.remove('out'); resolve(); }, calm() ? 1 : 900);
    };
    box.hidden = false; v.currentTime = 0;
    v.onended = finish; box.onclick = finish;
    v.play().catch(finish);
  });
}

// —— 固定台词：点击对话框（或按空格、回车）推进；字还在显影时，第一下先让整句显出来 ——
async function play(lines, ctx = {}) {
  scripted = true; folded = false;
  $('talk').classList.add('scripted');
  render();
  document.body.classList.remove('cinema');
  $('you').hidden = true; $('choices').replaceChildren();
  for (const ln of lines) {
    if (ln.if && !ctx[ln.if]) continue;
    if (ln.cue && ln.cue !== 'appear') { await cue(ln.cue); continue; }
    if (ln.cue === 'appear') { // 脚步声，天使走近、显现
      document.body.classList.remove('cinema');
      $('talk').classList.add('asking');
      sound.play('steps'); await wait(calm() ? 1 : 1500);
      angelOut = false; render(); await wait(calm() ? 1 : 1100);
      $('talk').classList.remove('asking');
      continue;
    }
    if (ln.choice) { await choose(ln.choice); note('you', ln.choice); continue; }
    $('speaker').textContent = WHO[ln.who];
    $('talk').dataset.who = ln.who;
    if (ln.mood) mood(ln.mood);
    develop($('line'), ln.text); shownLine = ln.text;
    note(ln.who, ln.text);
    await tap();
  }
  scripted = false;
  $('talk').classList.remove('scripted');
  delete $('talk').dataset.who;
}
// 固定台词也记进“回顾对话”：at＝当时服务端已有的消息数，用来排进对话顺序
function note(who, text) {
  const log = store.get('genesis.log', []);
  log.push({ day: state.day, at: state.messages.length, who, text });
  store.set('genesis.log', log);
}
function tap() {
  return new Promise(resolve => {
    const on = e => {
      if (folded || (e.type === 'keydown' ? !(e.key === ' ' || e.key === 'Enter') || e.target.closest?.('textarea,input,dialog,button') : e.target.closest('.bar,dialog,button'))) return;
      e.preventDefault();
      if (performance.now() < developEnd) { $('line').classList.add('settled'); developEnd = 0; return; }
      removeEventListener('click', on); removeEventListener('keydown', on);
      resolve();
    };
    addEventListener('click', on); addEventListener('keydown', on);
  });
}
function choose(label) {
  return new Promise(resolve => {
    const b = el('button', label); b.type = 'button';
    b.onclick = e => { e.stopPropagation(); $('choices').replaceChildren(); resolve(); };
    $('talk').classList.add('asking');
    $('choices').replaceChildren(b);
  }).finally(() => $('talk').classList.remove('asking'));
}
// 台词播完，最后一句留在对话框里，直到服务端有了新对话
function hold(day, lines) {
  const last = lines.at(-1);
  overlay = { day, at: state.messages.length, who: last.who, text: last.text, mood: last.mood };
  store.set('genesis.overlay', overlay);
}
async function intro(day) {
  await play(SCRIPTS.intro[day]);
  hold(day, SCRIPTS.intro[day]);
  store.set('genesis.intro', day);
  render();
}
async function begin(day) {
  const lines = SCRIPTS.begin[day];
  if (lines) { await play(lines); hold(day, lines); }
  advance();
}
function code() {
  let c = store.get('genesis.code', null);
  if (!Number.isInteger(c)) { c = 1000 + Math.floor(Math.random() * 5667); store.set('genesis.code', c); }
  return c;
}
function ponder() {
  const clues = (state?.clues ?? []).map(id => CLUES.find(c => c.id === id)?.text ?? id);
  const list = $('clues');
  if (clues.length) list.replaceChildren(...clues.map(c => el('li', String(c))));
  else { const li = el('li', '还没有想通的事。', 'none'); li.append(el('small', '向天使追问那些对不上的地方，线索会记在这里。')); list.replaceChildren(li); }
  $('ponder').showModal();
}
// 回顾对话：服务端的消息 + 本机记下的固定台词，按发生顺序排；被固定台词取代的当日开场白不列出
function history() {
  const body = $('log-body'); body.replaceChildren();
  const msgs = state?.messages ?? [], items = [];
  msgs.forEach((m, i) => {
    const opening = m.role === 'angel' && (i === 0 || msgs[i - 1].day !== m.day);
    if (opening && SCRIPTS.intro[m.day]) return;
    items.push({ key: i, day: m.day, who: m.role === 'user' ? 'you' : 'angel', text: m.text });
  });
  store.get('genesis.log', []).forEach((n, j) => items.push({ key: n.at - 0.5 + j * 1e-4, day: n.day, who: n.who, text: n.text }));
  items.sort((x, y) => x.key - y.key);
  let day = 0;
  for (const m of items) {
    if (m.day !== day) { day = m.day; body.append(el('h3', dayName(day))); }
    const p = el('p'); p.append(el('b', WHO[m.who]), document.createTextNode(m.text)); body.append(p);
  }
  if (!body.childElementCount) body.append(el('p', '还没有对话。'));
  $('log').showModal();
  body.parentElement.scrollTop = body.parentElement.scrollHeight;
}

// 每日事件：确认后播一段特殊剧情，播完按钮消失，直到下一天的自由活动
async function happen() {
  const day = state.day, box = $('event-confirm');
  box.returnValue = ''; box.showModal();
  await new Promise(r => box.addEventListener('close', r, { once: true }));
  if (box.returnValue !== 'go') return;
  store.set('genesis.event', day);
  if (page !== 'world') await travel('world', render);
  chatting = true;
  await play(SCRIPTS.events[day]);
  chatting = false;
  if (CLUES.some(c => c.id === 'day' + day)) await request('clue', { id: 'day' + day }); // 播完得到当天的“思索”线索
  else render();
}

// —— 结局 ——
// 正式结局由服务端判定（state.ending）；设置里的结局预览只在本机演一遍，不改存档
async function finale(n, preview = false) {
  const e = SCRIPTS.endings[n];
  if (!e || finaleOn) return;
  finaleOn = true; document.body.classList.add('finale');
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  if (page !== 'world') await travel('world', render);
  chatting = true; folded = false;
  await play(e.lines, { admired: preview || !!state.admired });
  document.body.classList.add('cinema');
  const box = $('ending');
  box.dataset.tone = e.tone || 'light';
  $('ending-title').textContent = e.title;
  $('ending-text').textContent = e.text;
  $('ending-note').textContent = e.note || '';
  $('ending-restart').hidden = preview;
  $('ending-close').textContent = preview ? '结束预览' : '合上';
  box.hidden = false;
}
function clearFinale() {
  finaleOn = false; chatting = false; angelOut = false; document.body.classList.remove('finale');
  $('ending').hidden = true;
  $('fx').className = 'fx';
  $('cg').className = 'cg'; $('cg-video').pause();
  $('stage').classList.remove('glitch');
  document.body.classList.remove('cinema');
  if (state) render();
}
// 结局里的画面效果
async function cue(name) {
  const fx = $('fx'), fast = calm();
  if (name === 'dark') { fx.className = 'fx dark'; await wait(fast ? 300 : 3600); }
  if (name === 'close') { fx.className = 'fx close'; await wait(fast ? 300 : 3000); }
  if (name === 'opening') { // 记忆被清除：重新睁眼，天使还没走过来
    document.body.classList.add('cinema');
    cover(); fx.className = 'fx';
    angelOut = true; render();
    await opening();
  }
  if (name === 'glitch') { // 幻境碎裂：画面错位、闪白
    document.body.classList.add('cinema');
    $('stage').classList.add('glitch'); sound.play('reveal');
    await wait(fast ? 300 : 2200);
    fx.className = 'fx flash'; await wait(fast ? 100 : 700);
  }
  if (name === 'vats') { // 缸中之脑：先是一只缸，再拉远，露出成千上万只
    const cg = $('cg'), v = $('cg-video');
    cg.className = 'cg on'; fx.className = 'fx';
    // 有拉远的视频就播视频，没有（或加载失败）就用近景、远景两张图交叉
    const film = !fast && await new Promise(r => {
      v.oncanplay = () => r(true); v.onerror = () => r(false); setTimeout(() => r(false), 2500);
      v.src = '/video/end-vats.mp4'; v.load();
    });
    if (film) {
      cg.classList.add('film'); v.currentTime = 0;
      await new Promise(r => { v.onended = r; v.play().catch(r); setTimeout(r, 12000); });
    } else {
      await wait(fast ? 300 : 3200); cg.classList.add('wide'); await wait(fast ? 300 : 4200);
    }
  }
}

// 走近那团光：镜头推近并向下看，换成俯视的光池，造物在中间
async function descend() {
  if (moving) return;
  moving = true;
  const bg = $('forge').querySelector('.forge-bg'), down = $('forge').querySelector('.forge-down'), fast = calm();
  const t = { duration: fast ? 1 : 1200, easing: 'cubic-bezier(.55,0,.45,1)', fill: 'forwards' };
  const a = bg.animate([{ transform: 'scale(1.12) translateY(-7%)', filter: 'none' }, { transform: 'scale(1.9) translateY(-26%)', filter: 'blur(10px) brightness(1.2)' }], t);
  const o = $('orb').animate([{ opacity: 1 }, { opacity: 0 }], t);
  await a.finished;
  inspect = true; render(true);
  down.animate([{ transform: 'scale(1.3) translateY(6%)', filter: 'blur(12px)', opacity: 0 }, { transform: 'none', filter: 'none', opacity: 1 }], { duration: fast ? 1 : 1300, easing: 'cubic-bezier(.16,1,.3,1)' });
  a.cancel(); o.cancel();
  moving = false;
}

// —— 输入与按钮 ——
function grow() { const t = $('words'); t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; }
function submit() {
  if (!state || busy) return;
  const text = $('words').value.trim();
  if (!text) { notice(mode === 'create' ? '先描述你想创造的事物。' : '先写下想对天使说的话。'); $('words').focus(); return; }
  if (state.stage === 'create' && mode === 'create') create(text); else talk(text);
}
$('say').onsubmit = e => { e.preventDefault(); submit(); };
$('words').addEventListener('input', grow);
$('words').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); } });
$('mode').onclick = () => { mode = mode === 'create' ? 'chat' : 'create'; render(); $('words').focus(); };
$('line').onclick = () => $('line').classList.add('settled');
$('next-day').onclick = advance;
$('fold').onclick = () => { folded = !folded; render(); };
$('wander').onclick = () => { chatting = true; render(); $('words').focus({ preventScroll: true }); };
$('orb').onclick = descend;
$('step-back').onclick = () => { inspect = false; render(); };
$('event').onclick = () => state && happen();
$('prev').onclick = () => go('forge');
$('next').onclick = () => go('world');
$('relic-prev').onclick = () => step(-1);
$('relic-next').onclick = () => step(1);
$('ponder-open').onclick = () => state && ponder();
$('log-open').onclick = history;
$('settings-open').onclick = () => { $('reset').classList.remove('armed'); $('reset').textContent = '重新开始'; $('settings').showModal(); };
$('ending-close').onclick = clearFinale;
$('ending-restart').onclick = () => { clearFinale(); request('reset', {}); };
$('preview').onclick = e => { const n = e.target.closest('[data-ending]')?.dataset.ending; if (n && state && !busy) { $('settings').close(); finale(Number(n), true); } };
$('reset').onclick = () => {
  const b = $('reset');
  if (!b.classList.contains('armed')) { b.classList.add('armed'); b.textContent = '再点一次：清空对话、造物与记忆'; return; }
  $('settings').close(); clearFinale(); request('reset', {});
};
document.addEventListener('keydown', e => {
  if (e.target.closest?.('textarea,input,canvas,dialog') || moving) return;
  if (e.key === 'ArrowLeft' && !$('prev').hidden) go('forge');
  if (e.key === 'ArrowRight' && !$('next').hidden) go('world');
});
$('pref-sound').checked = prefs.sound;
$('pref-instant').checked = prefs.instant;
$('pref-grain').checked = prefs.grain;
document.body.classList.toggle('no-grain', !prefs.grain);
const savePrefs = () => store.set('genesis.prefs', prefs);
$('pref-sound').onchange = e => { prefs.sound = e.target.checked; savePrefs(); sound.music(page); };
$('pref-instant').onchange = e => { prefs.instant = e.target.checked; savePrefs(); };
$('pref-grain').onchange = e => { prefs.grain = e.target.checked; savePrefs(); document.body.classList.toggle('no-grain', !prefs.grain); };

request('state');
