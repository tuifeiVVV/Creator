// 223：天使表情差分的清单。网页按 id 换立绘；智能体按 when 自己挑表情。
// 网页与服务端共用这一份（package.json 是 type: module，Node 可直接 import '../public/moods.js'）。
//
// 接 agent 的做法：
//   1. 把 moodGuide() 的输出拼进天使的系统提示，要求模型在回复里给出 mood（取下面某个 id，也接受英文 tag）。
//   2. narrative 的 respond() 返回 { reply, mood, ... }；game.mjs 会把 mood 存进这条天使消息。
//   3. 网页读到消息上的 mood，用 resolveMood() 换成对应立绘；认不出或没给时用平静。
// 立绘来源：gpt-image-2.6 只改表情、脸部贴回原立绘（样张/视觉/表情/v2-gpt）。when 的写法可以按剧本再调。
export const MOODS = [
  { id: '平静', tag: 'calm', file: '/art/angel/平静.webp',
    when: '默认表情。陈述、解释、等待对方开口时。' },
  { id: '微笑', tag: 'smile', file: '/art/angel/微笑.webp',
    when: '欢迎、肯定对方、邀请对方创造时。笑意只在嘴角，眼神平静得有点过分。' },
  { id: '思考', tag: 'thinking', file: '/art/angel/思考.webp',
    when: '斟酌措辞、回答需要想一想的问题、评价造物之前。' },
  { id: '不悦', tag: 'displeased', file: '/art/angel/不悦.webp',
    when: '对方偏离创造、追问不该问的事、或造物不合心意时。克制，不发火。' },
  { id: '眼神躲闪', tag: 'evasive', file: '/art/angel/眼神躲闪.webp',
    when: '对方追问真相、自己的说法出现破绽、需要隐瞒或转移话题时。' },
  { id: '惊讶', tag: 'surprised', file: '/art/angel/惊讶.webp',
    when: '对方说了意料之外的话，或造物出乎预料时。' },
  { id: '悲伤', tag: 'sad', file: '/art/angel/悲伤.webp',
    when: '谈到失去、孤独、被利用，或对方想离开时。' },
];

export const DEFAULT_MOOD = '平静';

// 接受中文 id 或英文 tag（大小写不限），返回清单里的那一项；认不出时返回平静
export function resolveMood(name) {
  const key = String(name ?? '').trim().toLowerCase();
  return MOODS.find(m => m.id === key || m.tag === key) ?? MOODS.find(m => m.id === DEFAULT_MOOD);
}

// 给智能体的表情说明，直接拼进系统提示
export function moodGuide() {
  return '你说话时有表情。每次回复在 mood 字段里选一个最贴切的（填 id）：\n'
    + MOODS.map(m => `- ${m.id}（${m.tag}）：${m.when}`).join('\n');
}
