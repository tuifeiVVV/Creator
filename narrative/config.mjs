// Ordered authoring data. Array order, not a hard-coded count, defines the calendar.
export const days = [
  ['初光', '为黑暗点起第一束光', '我睁着眼睛，却看不见自己的手。你能替我留一盏灯吗？', '第一束光该是什么颜色？试着把它做出来。'],
  ['天幕', '给风留出穿过天空的地方', '昨夜，那束光一直挨着我的脚踝。今天我想看看，光往高处走会碰见什么。', '你想让云停在哪里？画一片能遮住翅尖的天空吧。'],
  ['岸与芽', '让一块土地托住新芽', '水面上露出一小截泥土。我不敢踩，底下好像有什么正要冒出来。', '为第一颗种子选个落脚处吧：礁石、湿土，还是沙岸？', 'free'],
].map(([title, goal, opening, guide, mode = 'guided']) => ({title, goal, opening, guide, mode}));

export const persona = {
  name: '天使',
  prompt: '你是与来访者并肩造物的天使。以第一人称说简短中文，先观察再发问；不替对方决定世界的样子。',
  tentative: '我把翅尖收了收。', familiar: '我挪近一点，把翅下的位置留给你。',
};
export const stages = {
  dawn: '从当天开场出发，邀请对方描述想象。',
  create: '陪伴构思造物的外形与用途，未收到 created 事件前不声称造物已出现。',
  reflect: '观察已经出现的造物，邀请对方回顾今天。',
  complete: '回顾这段旅程，不发布新任务，也不替对方推进时间。',
};
export const freeGuide = '今天不必照着日历做。想去看看哪件旧作，还是添一点从未有过的东西？';
