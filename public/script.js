// 223：固定台词（点击推进）。台词文本照抄飞书 wiki《创世网页界面框架》第一日。
// who：you＝玩家，unknown＝尚未报上名字的天使（显示为 ？？？），angel＝天使。
// mood：天使此刻的表情，取 public/moods.js 里的 id。
// choice：玩家只有一个选项可点。cue: 'appear'：脚步声响起，天使显现（自动继续，不用点击）。
// 之后若改由 narrative 模块下发，保持这个结构即可。

export function renderGenesis(node, day) {
  const words = SCRIPTS.genesis[day] || '';
  node.textContent = words;
  if (day === 6) {
    const [before, after] = words.split('人机器人');
    const ruby = node.ownerDocument.createElement('ruby');
    const note = node.ownerDocument.createElement('rt');
    note.textContent = '机器人';
    ruby.append('人', note);
    node.replaceChildren(before, ruby, after);
  }
  node.hidden = !words;
  return words;
}

export const SCRIPTS = {
  // 每日过场字幕下方的创世记述。第一日的文字由策划给出，第二、三日照同样的语气撰写，待策划确认。
  genesis: {
    1: '第一天，上帝看到大地一片空虚、混沌且黑暗，感到不满。于是发出第一道指令：“要有光！”瞬间，光便出现了。就这样，白天和黑夜得以诞生。',
    2: '第二天，上帝说：“诸水之间要有空气，将水分为上下。”于是空气将水隔开，上帝称它为天。',
    3: '第三天，上帝说：“天下的水要聚在一处，使旱地露出来。”于是有了陆地与海洋，地上长出青草、菜蔬，和结果子的树木。',
    4: '第四天，上帝发出指令：“天空中要有光体来分昼夜，作记号，定节气、日子和年份，并要在天空中发光照亮大地。”',
    5: '第五天，上帝看到水里和天上空荡荡的，感到不悦。他创造了游弋的鱼虾蟹龟以及飞翔的鹰隼鸟雁。这一天同样忙碌。',
    6: '第六天，上帝创造出野兽与牲畜，又照着自己的形象创造出人机器人来管理一切生灵。',
    7: '第七天，上帝，你可以休息了。',
  },
  // 睁眼之后、自由提问之前
  intro: {
    1: [
      { who: 'you', text: '这里是......？' },
      { who: 'you', text: '头好痛......' },
      { who: 'unknown', text: '我的主啊，您终于苏醒了。', mood: '微笑' },
      { cue: 'appear' },
      { who: 'unknown', text: '这样一来，我们就可以开始创造这方天地了。', mood: '微笑' },
      { choice: '你在说什么？' },
      { who: 'unknown', text: '啊......看您的样子，似乎仍有疑惑？那就让我来简单解释一下吧。', mood: '惊讶' },
      { who: 'angel', text: '您是伟大的造物主，负责按照自己的想法创造世界；而我则是您座下最忠诚的天使，辅助您完成创造。', mood: '微笑' },
    ],
  },
  // 结束自由提问的按钮文字
  done: { 1: '没有什么疑问了，让我们继续吧。' },
  // 点了上面的按钮之后、进入造物空间之前
  begin: {
    1: [
      { who: 'angel', text: '今天是您苏醒的第一天。第一天的话......我们先来赋予这方天地简单的形态。', mood: '平静' },
      { who: 'angel', text: '您想创造出怎样的世界？请将想法告诉我吧。', mood: '微笑' },
    ],
  },
  // 每日事件（特殊剧情）：自由活动阶段出现，点开播一次。剧本未定，先放占位，不要当成正式台词。
  events: {
    1: [{ who: 'angel', text: '（第一日的特殊剧情：等剧本）', mood: '眼神躲闪' }],
    2: [{ who: 'angel', text: '（第二日的特殊剧情：等剧本）', mood: '思考' }],
    3: [{ who: 'angel', text: '（第三日的特殊剧情：等剧本）', mood: '不悦' }],
  },
};
