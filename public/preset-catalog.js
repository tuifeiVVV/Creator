// Canonical text goes to the angel unchanged, including punctuation.
const prompts = [
  "这片天地，应该左边高低起伏不平，右边则是地势低矮，一马平川。",
  "这片天地，左侧的起伏应当是山脉，右侧就应该是平原，有一条小河从上面流过。",
  "这片天地，那条平原上的河流应当从山脉中发源，在平原上蜿蜒流淌，最终消失在大地的彼端。",
  "这片天地，山脉顶端应当有白色的积雪，地部则要绿意盎然；小河要潺潺流淌，平原要有绿色的植被。",
  "这片天地有一种生物：体型庞大，身披羽毛，长着四条有力的短腿，背上生有一对羽翼。它的尾巴如老鼠一般细长，它的牙口如狮子一般锐利。",
  "这生物应当喜好居住在那山脉之间，独来独往；在平原则是基本见不到它们的身影。"
];
const names = ['高地与平野','山脉与小河','源远之河','雪顶与绿野','羽翼巨兽','山间独居者'];
export function presetPrompt(day){return Number.isInteger(day) ? prompts[day-1] || '' : '';}
export function presetAsset(day){
 const description=presetPrompt(day);if(!description) return null;
 return {id:'preset-day'+day,source:'preset',day,presetDay:day,name:names[day-1],description,modelUrl:'/presets/day'+day+'.mp4',posterUrl:'/presets/day'+day+'.webp'};
}
