# 本地模型生成与预览

服务端接口只做程序化 mock，不调用云服务。以同一份需求重复生成，网格相同，资产 ID 独立。试试“一棵高高的松树”“一座宽塔”“岩石山峰”“宽口花瓶”：关键词选择主体与轮廓，高、宽等描述改变比例，全文的散列值改变其余形状参数。未匹配的需求生成晶簇，而不是假装理解任意指令。

## 在 Node 中生成，在浏览器中展示

从工程根目录启动 Node：


```sh
node --input-type=module -e "import {generateAsset} from './creation/provider.mjs'; console.log(await generateAsset({text:'高高的松树',day:1}))"
```

返回字段如下（示意）：

```json
{"id":"<uuid>","name":"高高的松树","day":1,"modelUrl":"/models/<uuid>.obj","source":"mock"}
```

首次生成时自动创建 public/models/。仅以 public/ 为静态根目录；不要把工程根、密钥或服务端模块暴露出去。通过本地 HTTP 服务打开页面，无需互联网，不能直接以 file:// 打开。假设 asset 是后端返回的对象：

```js
import {renderAsset} from '/viewer.js';
const dispose = renderAsset(document.querySelector('#preview'), asset);
// 切换页面或移除容器时调用 dispose()。同一容器再次渲染会自动清理旧预览。
```

## 接入真实模型

将不超过 4 MB 的文本 Wavefront OBJ 放入 public/models/，例如 chair.obj，将 modelUrl 设置为 /models/chair.obj 即可。支持 v 和 f，正负顶点索引，v/vt/vn 或 v//vn；凸面扇形三角化，建议预先三角化。上限 50,000 顶点、30,000 三角面。预览投影真实三维坐标，支持拖拽及方向键旋转；适用于不透明低面数模型。usemtl 仅识别内置配色；忽略纹理、MTL 和文件法线，不支持动画或 GLB。相交面可能有深度排序误差。

替换真实 API 时保留 generateAsset({text,day}) 的异步签名和五个返回字段。只在服务端从环境读取密钥，提交任务、限时轮询，从许可的供应商域下载并验证网格。返回 GLB 等格式时先转成上述 OBJ，或为 viewer.js 增加离线加载器再放开格式检查。用服务端生成的 UUID 文件名将验证后的模型写入 public/models/，完成后返回同源 modelUrl 和实际 source；不要把临时下载链接作为 modelUrl，也不要在失败时把 mock 标为真实结果。
