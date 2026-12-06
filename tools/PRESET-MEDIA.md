# 预设转盘素材制作与核验

游戏直接读取 public/presets 的六个 MP4 与六张 WebP；播放不依赖 Python 或 FFmpeg。

## 现行做法（12/6 起）

六天都是 Kling 4.0 生成的 10 秒环绕视频：把当天的图同时作为首帧和尾帧，提示词要求镜头匀速环绕一整圈、高度和距离不变。首尾同帧，可以无缝循环。原片在样张的“视频”目录（第一天到第六天的 `-环绕-kling.mp4`）。

原片再经 `tools/turntable-process.py` 处理，输出 1280×720、24 fps、H.264、每 6 帧一个关键帧（拖动才跟手）、faststart：

1. 方向：用 `tools/turntable-spin.py` 测光流，前缘向右移动即从上往下看逆时针。第一、二、三、六天原片是顺时针，处理前先倒放；第四、五天本来就是逆时针。
2. 居中：取全片地台（或生物）的包围盒，缩放到占画面宽约 74%，放在画面正中。
3. 背景：雾的颜色逐通道对到页面背景色 RGB(243,241,240)，主体四周按椭圆羽化到同一颜色；网页再用 `mask-image` 把边缘淡出（见 story-page.css 的 .turntable）。地台本身不透明，场景里的地平线不会透过来。
4. 封面 WebP 取处理后的第一帧。

试过逐帧抠图做真透明（rembg），模型下载太慢、千余帧 CPU 处理来不及，也容易在雾上闪烁，所以用了“背景色一致 + 边缘淡出”。

## 复现

~~~bash
# 需要 Python 3.11+、opencv-python-headless、numpy 和支持 libx264 的 ffmpeg
python tools/turntable-spin.py 第一天-环绕-kling.mp4          # 看方向
ffmpeg -i 第一天-环绕-kling.mp4 -an -vf "fps=24,reverse" -c:v libx264 -crf 14 day1-src.mp4   # 顺时针的才加 reverse
python tools/turntable-process.py day1-src.mp4 public/presets/day1.mp4 public/presets/day1.webp
~~~

旧的 `render-presets.py`（前三天单图视差）和 `verify-presets.py`（按样本哈希核对后三天）对应的是旧素材，已不适用。
