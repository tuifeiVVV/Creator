# usage: python tools/turntable-spin.py video... —— 估计地台从上往下看的旋转方向：前缘(下半)水平位移减后缘(上半)水平位移，正=逆时针
import sys, cv2, numpy as np
for path in sys.argv[1:]:
    cap = cv2.VideoCapture(path); n = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)); fr = []
    for i in range(n):
        ok, f = cap.read()
        if not ok: break
        if i % 3 == 0: fr.append(cv2.cvtColor(cv2.resize(f, (640, 360)), cv2.COLOR_BGR2GRAY))
    vals = []
    for a, b in zip(fr[:-1], fr[1:]):
        flow = cv2.calcOpticalFlowFarneback(a, b, None, .5, 3, 21, 3, 5, 1.1, 0)
        m = a < 200                                   # 地台比雾暗
        ys, xs = np.nonzero(m)
        if len(ys) < 500: continue
        y0, y1 = np.percentile(ys, 10), np.percentile(ys, 90); mid = (y0 + y1) / 2
        top = m.copy(); top[int(mid):] = False; bot = m.copy(); bot[:int(mid)] = False
        if top.sum() < 100 or bot.sum() < 100: continue
        vals.append(flow[..., 0][bot].mean() - flow[..., 0][top].mean())
    v = np.array(vals)
    print(f'{path.split("/")[-1]}: median {np.median(v):+.2f}px  正的比例 {np.mean(v>0):.0%}  → {"逆时针" if np.median(v)>0 else "顺时针"}')
