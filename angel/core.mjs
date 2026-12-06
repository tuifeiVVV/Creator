import { randomInt } from 'node:crypto';

const appreciationSteps = [-2,-2,-1,0,1,2,3,4,5,6,8];
const alertSteps = [-1,2,5,8];
const bound = n => Math.min(100, Math.max(0, n));
const band = n => Math.min(4, Math.floor(n / 20));
const appreciationBands = ['失望，评价简短但不攻击人','保留意见，仍在寻找新意','观察其选择，给出具体评价','欣赏其想法，愿意主动给意见','珍视其创造，认真维护其意图'];
const alertBands = ['放松，自然闲谈','留意异常，但保持从容','谨慎措辞，不主动透露线索','高度戒备，回避敏感细节','极度戒备，克制回应，不擅自终止'];
const lastTopics = ({history,day}) => [...new Set(history.filter(e => e.day >= day-2 && e.scoreStatus === 'scored').map(e => e.topic))];

export function initial() {
  return {id: randomInt(1000,6667), day:1, appreciation:40, alertness:15, history:[]};
}

export function apply(state, {text,stage,kind}, result) {
  if (!['create','chat'].includes(kind)) throw new TypeError('kind 只能为 create 或 chat');
  const inquiry = stage === 'inquiryExplain' || stage === 'inquiryFollowup';
  for (const [key,val] of Object.entries({text,stage,reply:result.reply,memory:result.memory,reason:result.reason})) {
    if (typeof val !== 'string' || (!val.trim() && key !== 'stage' && !(key === 'text' && stage === 'inquiryExplain'))) throw new TypeError(key+' 必须为文本');
  }
  if (typeof result.topic !== 'string') throw new TypeError('topic 必须为字符串（可为空）');
  const topic = result.topic.normalize('NFKC').trim().toLowerCase().replace(/\s+/gu,' ');
  for (const [key,max] of Object.entries({fit:5,distinct:5,link:5,risk:3})) {
    if (!Number.isInteger(result[key]) || result[key]<0 || result[key]>max) throw new RangeError(key+' 须为 0..'+max+' 的整数');
  }
  const {fit,distinct,link,risk,reply,memory,reason} = result;
  const scoreStatus = kind !== 'create' ? 'chat' : fit<3 ? 'off-task' : !topic ? 'no-topic' : lastTopics(state).includes(topic) ? 'duplicate' : 'scored';
  const appreciation = bound(state.appreciation + (scoreStatus==='scored' ? appreciationSteps[distinct+link] : 0));
  const alertness = bound(state.alertness + (inquiry ? 0 : alertSteps[risk]));
  const entry = {turn:state.history.length+1,day:state.day,kind,stage,text,reply,memory,topic,fit,distinct,link,risk,reason,scoreStatus,
    appreciationDelta:appreciation-state.appreciation,alertnessDelta:alertness-state.alertness};
  return {...state,appreciation,alertness,history:[...state.history,entry]};
}

export function nextDay(state) {
  return {...state,day:state.day+1,alertness:bound(state.alertness-3)};
}

// Chinese character pairs also match inside words without requiring a dictionary.
function tokens(text) {
  const t = text.normalize('NFKC').toLowerCase();
  const out = new Set(t.match(/[a-z0-9]+/g) || []);
  for (const word of t.match(/\p{Script=Han}+/gu) || []) {
    const chars = [...word];
    if (chars.length===1) out.add(word);
    for (let i=1;i<chars.length;i++) out.add(chars[i-1]+chars[i]);
  }
  return out;
}
function excerpt({turn,day,kind,stage,text,reply,memory,topic}) {return {turn,day,kind,stage,text,reply,memory,topic};}
function summarize(rows,day) {
  if (!rows.length) return '第'+day+'日：尚无交互记录。';
  // Keep landmark experiences and the latest observation, in chronological order.
  const weight = e => Math.abs(e.appreciationDelta) + e.risk*2 + (e.kind==='create'?2:0);
  const best = rows.slice(0,-1).sort((a,b)=>weight(b)-weight(a)||a.turn-b.turn).slice(0,2);
  best.push(rows.at(-1));
  const memories = best.sort((a,b)=>a.turn-b.turn).map(e=>[...e.memory].slice(0,100).join(''));
  return '第'+day+'日（'+rows.length+'轮）：'+[...new Set(memories)].join('；');
}
export function context(state,text) {
  const {id,day,history}=state;
  const query=tokens(text), cutoff=Math.max(0,history.length-4);
  const past=history.slice(0,cutoff).map(e=>{
    const words=tokens([e.text,e.reply,e.memory,e.topic].join(' '));
    const score=[...query].reduce((n,k)=>n+Number(words.has(k)),0);
    return {e,score};
  });
  const retrieved=past.filter(x=>x.score>0).sort((a,b)=>b.score-a.score||b.e.turn-a.e.turn).slice(0,3).map(x=>excerpt(x.e));
  const byDay=Array.from({length:day},()=>[]);
  for(const e of history) byDay[e.day-1].push(e);
  return {id,day,recent:history.slice(cutoff).map(excerpt),retrieved,summary:byDay.map((rows,i)=>summarize(rows,i+1)),
    attitude:{appreciation:appreciationBands[band(state.appreciation)],alertness:alertBands[band(state.alertness)]},recentTopics:lastTopics(state)};
}
