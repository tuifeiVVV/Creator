// 223：结局判定。两个数值、线索与四个结局的规则都在这里，阈值和关键词可直接改。
// 来源：飞书 wiki《创世网页界面框架》结局部分。demo 只有三天，文档里的“第七天”按最后一天处理。
//
// 欣赏值 appreciation：天使对玩家创新的认可。警戒值 alert：天使判断玩家揭开真相的风险。均为 0–100。
// 接 agent 后：respond() 若返回 appreciationDelta / alertDelta（数字），就用它们，不再按下面的规则估算。

export const START = { appreciation: 30, alert: 0 };
export const ALERT_END = 100;      // 警戒值到这里：结局一，随时触发
export const APPRECIATE = 60;      // 最后一天结束时，欣赏值的分界：之下结局二，之上结局三

// “思索”线索清单在 public/clues.js（网页也要显示），收齐全部 → 结局四
import { CLUES } from './public/clues.js';
export { CLUES };

// 当面质问天使、触碰真相的说法会抬高警戒。收集线索本身不涨警戒，这样结局四才走得到。
const PROBE = /真相|真的吗|虚拟|假的|骗|谎|外面|现实|实验|系统|程序|代码|数据|模拟|梦|你是谁|你到底|利用|监视|控制|为什么是我|离开这里|出去/;

const clamp = v => Math.max(0, Math.min(100, Math.round(v)));

// 一次创造或对话之后的数值变化
export function score(s, { action, text, out }) {
  let da = Number.isFinite(out?.appreciationDelta) ? out.appreciationDelta : null;
  let dw = Number.isFinite(out?.alertDelta) ? out.alertDelta : null;
  if (da == null) {
    da = 0;
    if (action === 'create') {
      const fresh = !s.assets.slice(0, -1).some(a => a.name === text);
      da = 4 + Math.min(10, Math.floor(text.length / 5)) + (fresh ? 3 : 0); // 描述越具体、越不重复，越被欣赏
    }
  }
  if (dw == null) dw = action === 'chat' && PROBE.test(text) ? 20 : 0;
  s.appreciation = clamp((s.appreciation ?? START.appreciation) + da);
  s.alert = clamp((s.alert ?? START.alert) + dw);
}

// 是否立刻进入结局一
export const exposed = s => (s.alert ?? 0) >= ALERT_END;

// 最后一天结束时的结局
export function judge(s) {
  if (CLUES.every(c => s.clues?.includes(c.id))) return 4;
  return (s.appreciation ?? START.appreciation) >= APPRECIATE ? 3 : 2;
}
