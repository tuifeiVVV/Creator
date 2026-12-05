import { days, persona, stages, freeGuide } from './config.mjs';
export { days };

const clip = (s, n) => typeof s === 'string' ? [...s.trim().replace(/\s+/gu, ' ')].slice(0, n).join('') : '';
const tail = (xs, n) => Array.isArray(xs) ? xs.slice(-n) : [];
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

// Only include author prompts and small, explicit state fields. No DOM, storage or I/O.
export function buildInput({text = '', state = {}, event = 'chat'} = {}) {
  const rawDay = Number.isInteger(state.day) ? state.day : 1;
  const day = clamp(rawDay, 1, days.length);
  const chapter = days[day - 1];
  const stage = rawDay > days.length ? 'complete' : Object.hasOwn(stages, state.stage) ? state.stage : 'dawn';
  return {
    persona: {...persona}, stagePrompt: stages[stage], day, stage, chapter: {...chapter},
    guidance: chapter.mode === 'free' ? freeGuide : chapter.guide,
    trust: clamp(Number.isFinite(state.trust) ? state.trust : 0, 0, 100),
    memories: tail(state.memories, 8).map(s => clip(s, 160)).filter(Boolean),
    messages: tail(state.messages, 12).filter(m => m && typeof m.text === 'string')
      .map(m => ({role: clip(m.role, 24), text: clip(m.text, 240), day: Number.isInteger(m.day) ? m.day : day})),
    assets: tail(state.assets, 12).map(a => clip(a?.name, 60)).filter(Boolean),
    event: event === 'created' ? 'created' : 'chat', text: clip(text, 500),
  };
}

export async function respond(request) {
  const i = buildInput(request);
  const {chapter, text, trust, day, stage} = i;
  const quote = clip(text, 40);
  const latest = i.assets.at(-1);
  const previous = i.memories.at(-1);
  let reply, memory = null, gain = 0;
  if (i.event === 'created') {
    const name = latest || quote || '无名的造物';
    reply = '「' + name + '」真的在这里了。' + (trust >= 50 ? '我们挨近一点看吧。' : '我可以走近一点看看吗？');
    memory = '第' + day + '日，我们留下了「' + name + '」。';
    gain = 3;
  } else {
    const recall = /记得|还记|以前|昨天|回忆/.test(text);
    const prior = i.messages.slice().reverse().find(m => m.role === 'user' && m.text !== text);
    if (recall) {
      reply = previous ? '我还记得：' + previous : prior ? '我记得你说过「' + clip(prior.text, 40) + '」。' : '我还没有记下故事。你想让我记住什么？';
    } else {
      const voice = trust >= 50 ? i.persona.familiar : i.persona.tentative;
      const lead = quote ? '你说「' + quote + '」。' : '';
      if (stage === 'complete') reply = lead + (previous ? '日历合上了，我还记得：' + previous : '日历合上了。我会陪你在这里再坐一会儿。');
      else if (stage === 'reflect') reply = lead + (latest ? '看着「' + latest + '」，' : '回头看看今天，') + '你最想把哪一刻留下来？';
      else if (stage === 'dawn' && !quote) reply = chapter.opening;
      else reply = lead + voice + i.guidance;
    }
    if (text && !recall) {
      gain = 1;
      if (/记住|我喜欢|我希望|我想叫/.test(text)) memory = '第' + day + '日，你说「' + quote + '」。';
    }
  }
  if (memory && i.memories.includes(memory)) memory = null;
  return {reply, trustDelta: Math.min(100 - trust, gain), memory};
}
