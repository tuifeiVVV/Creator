# 天使叙事模块

纯 ESM，无第三方依赖，不调用模型、网络或存储。页面负责渲染、推进日期与保存状态；本模块只读入状态，给出下一句和建议的变化。

## 从页面调用

```js
import { days, buildInput, respond } from './narrative/index.mjs';
const state = {day: 1, stage: 'create', trust: 20, memories: [], messages: [], assets: [{name:'琥珀灯'}]};
const request = {event:'created', text:'一盏蜂蜜色的小灯', state};
console.debug(buildInput(request)); // 可选：检查 mock 实际收到的结构化输入
const {reply, trustDelta, memory} = await respond(request);
state.trust = Math.max(0, Math.min(100, state.trust + trustDelta));
if (memory !== null) state.memories.push(memory);
state.messages.push({role:'assistant', text:reply, day:state.day});
```

- day 从 1 开始；当天数据为 days[state.day - 1]。阶段依次为 dawn / create / reflect / complete，事件为 chat（默认）或 created。created 应在新物件追加到 assets 之后发出，text 保留玩家原需求。回复是纯文本，界面请用 textContent 等文本 API 展示。
- 信任范围 **0–100**。正常聊天 +1，成功造物 +3，空话轮与回忆查询 +0，变化不超过上限；达到 50 时语气更亲近。说“我喜欢……”或“记住……”会产生记忆；问“还记得吗？”会先回忆最近的记忆，没有记忆再找之前的玩家发言。
- buildInput 的返回值可序列化，包含人设、阶段提示、日期章节、当日引导、事件、玩家文本和有限状态。不复制图像/像素，只取最近 12 个造物名、12 条消息与 8 条记忆，不携带 state 中其他字段。相同输入得到相同规则回复，不会解释任意自然语言指令。

## 如何改写剧本

[config.mjs](./config.mjs) 集中存放人设 persona、四个阶段的提示 stages、自由模式引导 freeGuide 和日期表。每行依次是标题、目标、开场、引导、可选模式。前四项必填；至少保留一天。可增删或重排日期，数组长度就是本轮天数。默认前六天使用当天引导，第七天设为 free：目标只是灵感，不是完成条件。可在任意行末加 'free' 或删去它以切换模式；越过最后一天只进入 complete，不生成无限天数。

persona.prompt 与 stages 是可检查的创作指令，不是实际模型；修改 mock 口吻可改 persona.tentative / familiar、开场与引导。要更改触发规则或记忆提取，编辑 [index.mjs](./index.mjs) 的 respond。

在工程根目录运行：`node --test narrative/narrative.test.mjs`（Node 18+）。
