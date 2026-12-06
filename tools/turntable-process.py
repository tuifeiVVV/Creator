# usage: python tools/turntable-process.py in.mp4 out.mp4 poster.webp [preview.png bg.jpg]
# 雾的颜色对到网页背景色、主体四周椭圆羽化到同色、按全片主体包围盒居中；网页再用 mask-image 淡出边缘
import sys, subprocess, cv2, numpy as np
src, out, poster = sys.argv[1:4]; prev = sys.argv[4] if len(sys.argv) > 4 else None
cap = cv2.VideoCapture(src); fr = []
while True:
    ok, f = cap.read()
    if not ok: break
    fr.append(f)
H, W = fr[0].shape[:2]
g = np.array([cv2.cvtColor(f, cv2.COLOR_BGR2GRAY) for f in fr[::4]])
border = np.concatenate([g[:, :40].ravel(), g[:, -40:].ravel(), g[:, :, :60].ravel(), g[:, :, -60:].ravel()])
fog = float(np.percentile(border, 50))
# 雾的颜色逐通道对到网页背景色（RGB 243,241,240），边缘也羽化到这个颜色；网页再用 mask-image 把边缘淡出
cb = np.concatenate([np.array(fr[::4])[:, :40].reshape(-1, 3), np.array(fr[::4])[:, -40:].reshape(-1, 3)])
fogc = np.median(cb[cb.sum(1) > 3 * (fog - 12)], 0).astype(np.float32)
TGT = np.array([240, 241, 243], np.float32); gain = TGT / fogc
# 地台：明显暗于雾的像素；取各帧并集的稳健包围盒
m = (g < fog - 45).any(0).astype(np.uint8)
m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((9, 9), np.uint8))
ys, xs = np.nonzero(m)
x0, x1 = np.percentile(xs, [0.5, 99.5]); y0, y1 = np.percentile(ys, [0.5, 99.5])
cx, cy, bw, bh = (x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0
# 输出 1280x720：地台宽占 74% 或高占 72%，取较小的缩放
OW, OH = 1280, 720; s = min(OW * .74 / bw, OH * .72 / bh)
M = np.float32([[s, 0, OW / 2 - s * cx], [0, s, OH / 2 - s * cy]])
# 羽化椭圆跟着主体包围盒走：盒外 15% 开始变淡，到盒外 45% 全白；同时不超出画面
rx, ry = min(OW / 2, bw * s / 2 * 1.45), min(OH / 2, bh * s / 2 * 1.45)
yy, xx = np.mgrid[0:OH, 0:OW]; r = np.sqrt(((xx - OW / 2) / rx) ** 2 + ((yy - OH / 2) / ry) ** 2)
mask = np.clip((1.0 - r) / (1.0 - 1.15 / 1.45), 0, 1); # 原画面边缘也羽化（缩小时原画面的边框会落进输出画面里）
e = np.minimum.reduce([np.arange(W)[None, :].repeat(H, 0), (W - 1 - np.arange(W))[None, :].repeat(H, 0), np.arange(H)[:, None].repeat(W, 1), (H - 1 - np.arange(H))[:, None].repeat(W, 1)]).astype(np.float32)
e = np.clip(e / 140.0, 0, 1); e = cv2.warpAffine(e, M, (OW, OH), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
mask = np.minimum(mask, e)
mask = mask * mask * (3 - 2 * mask); mask = mask[..., None]
def proc(f):
    f = cv2.warpAffine(f, M, (OW, OH), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT, borderValue=(255, 255, 255))
    f = np.clip(f.astype(np.float32) * gain, 0, 255)
    return (TGT + (f - TGT) * mask).clip(0, 255).astype(np.uint8)
enc = subprocess.Popen(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{OW}x{OH}', '-r', '24', '-i', '-',
                        '-c:v', 'libx264', '-crf', '20', '-g', '6', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], stdin=subprocess.PIPE)
first = None
for f in fr:
    p = proc(f); first = p if first is None else first; enc.stdin.write(p.tobytes())
enc.stdin.close(); enc.wait()
cv2.imwrite(poster, first, [cv2.IMWRITE_WEBP_QUALITY, 88])
print(f'{src.split("/")[-1]}: fog {fog:.0f} bbox {bw:.0f}x{bh:.0f} @({cx:.0f},{cy:.0f}) scale {s:.2f} frames {len(fr)}')
if prev:
    bg = cv2.resize(cv2.imread(sys.argv[5]), (OW, OH)).astype(np.float32)
    yy2, xx2 = np.mgrid[0:OH, 0:OW]; rr = np.sqrt(((xx2 - OW / 2) / (OW / 2)) ** 2 + ((yy2 - OH / 2) / (OH / 2)) ** 2)
    cm = np.clip((1 - rr) / (1 - .7), 0, 1)[..., None]          # 模拟网页的 mask-image 椭圆淡出
    tiles = [(bg + (proc(fr[i]).astype(np.float32) - bg) * cm).astype(np.uint8) for i in (0, len(fr) // 3, 2 * len(fr) // 3)]
    cv2.imwrite(prev, cv2.resize(np.hstack(tiles), (OW * 3 // 2, OH // 2)))
