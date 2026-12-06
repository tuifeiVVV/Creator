import {renderGenesis} from './script.js';

const $ = id => document.getElementById(id);
export const dayName = day => '第' + ('〇一二三四五六七八九十'[day] || day) + '日';
const key = 'genesis.storyDayIntro';
let record;
try { record = JSON.parse(localStorage.getItem(key)); } catch {}

// The server revision changes on reset, even when resetting at the first line.
export function claimIntro(s, previous) {
  const first = s.day === 1 && s.phase === 'intro' && s.dialogue[0]?.cue === 'blink';
  const wake = s.day >= 2 && s.day <= 7 && s.phase === 'wake' + s.day && s.dialogue[0]?.cue === 'blink';
  if (!first && !wake) return null;
  const code = s.experimentId;
  if (!Number.isInteger(code) || (record?.code === code && record.day === s.day && record.revision === s.revision)) return null;
  record = {day:s.day, revision:s.revision, code};
  try { localStorage.setItem(key, JSON.stringify(record)); } catch {}
  return code;
}

function card(day, code, calm, sound) {
  const box = $('interlude'), words = renderGenesis($('interlude-text'), day);
  $('interlude-day').textContent = dayName(day);
  $('interlude-code').textContent = '编号 ' + code;
  const ms = calm ? 1600 : words ? 4200 + words.length * 120 : 4600;
  box.style.setProperty('--dur', ms + 'ms');
  box.hidden = false;
  box.classList.toggle('calm', calm);
  box.classList.remove('play'); void box.offsetWidth; box.classList.add('play');
  sound();
  return new Promise(resolve => {
    function end() { clearTimeout(timer); box.onclick = null; box.hidden = true; resolve(); }
    const timer = setTimeout(end, ms);
    box.onclick = end;
  });
}

export async function showIntro(day, code, calm, sound) {
  const box = $('opening'), video = $('opening-video');
  const layers = [$('stage'), $('talk'), document.querySelector('.bar')];
  document.body.classList.add('cinema');
  layers.forEach(el => el.inert = true);
  try {
    if (day <= 2) {
      // Keep the video's black cover BELOW the card throughout its fade.
      box.classList.add('under'); box.hidden = false; box.inert = true;
      video.pause(); video.currentTime = 0;
    }
    await card(day, code, calm, sound);
    if (day >= 3) {
      // Open the eyes onto the empty world, not the movie's portrait.
      const blink = document.createElement('div');
      blink.className = 'empty-world-blink'; document.body.append(blink);
      try {
        if (!calm) await blink.animate([{opacity:1},{opacity:.15,offset:.5},{opacity:.8,offset:.63},{opacity:0}], {duration:1300, easing:'ease-in-out'}).finished;
      } finally { blink.remove(); }
      return;
    }
    box.classList.remove('under'); box.inert = false;
    await new Promise(resolve => {
      let done = false;
      const end = () => {
        if (done) return;
        done = true; video.pause(); box.classList.add('out');
        setTimeout(resolve, calm ? 1 : 900);
      };
      video.onended = video.onerror = box.onclick = end;
      video.play().catch(end);
    });
  } finally {
    video.onended = video.onerror = box.onclick = null;
    box.hidden = true; box.inert = false; box.classList.remove('under', 'out');
    layers.forEach(el => el.inert = false);
    document.body.classList.remove('cinema');
  }
}