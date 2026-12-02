# 偏振实验室 · Polarization Lab

一个从没写过游戏的人，借助 AI Agent 做的偏振物理游戏集。

## 这是什么

五个玩法共用一套 Jones 向量内核：

| 玩法 | 核心问题 | 关卡 |
| --- | --- | --- |
| 补考现场 | 限时内把读数停进目标区间 | 十题 |
| 基础训练 | 转到目标亮度 | 三关 |
| 不可能的光 | 破解反直觉的物理悖论 | 三关 |
| 偏振侦探 | 从读数模式猜黑盒元件 | 三案 |
| 光路迷宫 | 用分束器同时点亮两路 | 两关 |

**补考现场**是给"物理已经忘光"的人准备的入口。每题给一个目标亮度和倒计时，你只需要转检偏器，让读数落进绿框并保持一下。页面会直接告诉你读数偏低还是偏高，探测器上还有一条目标虚线；不用算公式，也不用知道两片差多少度。连对加倍、超时断连击，十题后给绩点评级。

**基础训练**是最朴素的起点：转动偏振片，让亮度落进绿色区间并保持 1 秒。

**不可能的光**不让你"调到目标值"，而是破解悖论——两片正交偏振片已经把光彻底消掉，不许碰它们，让光回来。答案是插进第三片。还有"怎么转都消不掉的圆偏振"，答案是再加一片波片。

**偏振侦探**把元件藏进黑盒，你只能转检偏器、读数值、看曲线，判断它是偏振片、1/4 波片还是 1/2 波片。

**光路迷宫**用偏振分束器把一束光劈成两路，你要摆元件改变偏振，让上下两个探测器同时达标。

## 为什么做这个

我一直在做偏振神经网络的论文复现，天天和偏振片、Jones 向量打交道，但从没写过游戏。第一版只做了三关"转偏振片到目标值"，做完发现太单调——整个游戏只有一个动词"转"。于是把物理内核从标量马吕斯定律推广到 Jones 向量，波片、圆偏振、分束都能算了，再在这套内核上长出另外三种玩法。旧公式作为特例被完整保留，成了基础训练。

四个解谜玩法做出来之后又发现另一个问题：它们都要求你先理解一点物理，门槛不低。补考现场就是补这个缺口——同样跑在 Jones 内核上，但玩家只需要看读数、动手试，理解可以晚一点再来。

## 怎么打开

- 在线试玩：https://polarization-gate.app.workbuddy.host/?sharecode=PVAUQBL77X
- 代码仓库：https://github.com/DuTaojun/polarization-game
- 本地运行：在项目根目录执行 `python -m http.server 8000`，浏览器打开 `http://localhost:8000`
- 不需要安装任何依赖。不要直接双击 `index.html`，浏览器会拦住关卡数据的读取

## 自动演示

打开 `demo/index.html` 看演示：页面内嵌视频，下面有复盘幻灯片和分镜记录的入口。

`demos/demo.webm` 是一段 28 秒的自动演示：先在真实 Chrome 里把迷宫两关玩通（第二关加半波片转到 22.5°，上下两路都是 0.25），再逐张复盘浏览器实测抓出的五个 bug。视频由 `scripts/record-demo.mjs` 自动生成，无需人工录屏。

`demo/story.html` 是视频后半段的复盘幻灯片，可以单独打开、用左右方向键翻页，也可以加 `?auto=1` 自动播放。视频分镜与实测读数记在 `demos/demo-steps.txt`。

重新生成演示：

```
python -m http.server 8000          # 另开一个终端先起服务器
npx playwright-core install ffmpeg  # 首次需要，只装一次
npm run demo                        # 输出 demos/demo.webm
```

## 游戏数据集

`dataset/` 把五个游戏整理成可复现、可校验的结构化数据集：21 个关卡的配置、标准答案，以及由 `src/jones.js` 现算的物理读数。所有读数都当场复算，不是从文档里抄的。

补考现场的第一片方向每局随机，所以它的标准答案不写绝对角度，写"与第一片的相对夹角"——这个值满足 `0.5·cos²Δ = target`，与第一片朝哪无关，换一局照样成立。

浏览器打开 `dataset/index.html` 可以搜索、按模式筛选、展开每关看解法和原始 JSON。文件说明见 `dataset/README.md`。

| 文件 | 用途 |
| --- | --- |
| `dataset/index.json` | 清单：元信息 + 五个游戏的分片路径 |
| `dataset/games/<id>.json` | 按游戏分片，可单独取用（浏览页从这里加载） |
| `dataset/dataset.json` | 主数据集，嵌套结构，含全部字段 |
| `dataset/records.jsonl` | 扁平记录，每关一行 |
| `dataset/games.csv` / `levels.csv` | 游戏清单与关卡表格，Excel 可直接打开 |
| `dataset/schema.json` | 字段定义与枚举 |
| `dataset/stats.json` | 统计信息 |

重新生成与校验：

```
npm run dataset        # 从 data/*.json + src/jones.js 重建
npm run test:dataset   # 用 Jones 内核独立复算，校验 29 项
```

## 规则背后的物理

旧版只用马吕斯定律，它是 Jones 向量在一个特例下的结果：

```
I = 0.5 × cos²(Δθ)        （线偏振过偏振片）
```

Jones 向量把光写成二维复向量 `E = [Ex, Ey]`，元件写成 2×2 复数矩阵 `J`，过元件就是 `E' = J·E`，强度 `I = |Ex|² + |Ey|²`。这一套能表达波片、圆偏振、分束：

```
偏振片 P(θ)   透振轴 θ 的投影矩阵
1/4 波片      两分量相位差 π/2，线偏振 ↔ 圆偏振
1/2 波片      两分量相位差 π，线偏振方向旋转 2θ
PBS           透射水平偏振、反射垂直偏振，一束变两路
```

四个解谜模式的谜题都是这些事实的直接后果：

- **三片悖论**：0° → 45° → 90°，每片只转一点角度，最终强度 0.125；去掉中间片则完全消光。
- **圆偏振消不掉**：线偏振过 1/4 波片（快轴 45°）变圆偏振，转检偏器读数恒定 0.25；再加一片 1/4 波片转回线偏振，就能消到 0。
- **分束**：45° 入射时 PBS 两路各得 0.25；0° 入射则全部走透射路，反射路一片黑。

补考现场不引入新物理，只是把马吕斯定律翻过来用：给定目标亮度，反解出该转到的角度。玩家不做这个反解，游戏替他把读数算出来，他只需要看。

## 实现内容

- **物理内核**：`src/jones.js`，复数运算 + 2×2 矩阵 + 偏振片/波片/PBS，纯函数不依赖浏览器
- **旧物理层**：`src/physics.js` + `src/game.js`，标量马吕斯定律与关卡逻辑，基础训练模式沿用
- **共用渲染**：`src/render.js`，深色画布、带辉光的光束、玻璃质感元件、探测器、手柄，五个模式视觉统一
- **界面主题**：`styles.css` 深色霓虹实验室（极光背景、玻璃卡片、HUD 式读数），`src/fx.js` 提供指针高光与切页入场动画，不参与玩法逻辑
- **五个模式**：`src/home.js` / `src/training.js` / `src/paradox.js` / `src/detective.js` / `src/maze.js` / `src/exam.js`，各自管理自己的关卡与交互
- **补考现场的判定与计分**：`src/exam-core.js`，与 DOM 无关的纯逻辑——倒计时、命中保持、连击倍率、评级，Node 里直接测
- **入口**：`src/app.js` 按 hash 切换模式，切走时清理渲染循环
- **关卡数据**：`data/` 下五个 JSON，参数集中，判定和提示都从这里读
- **测试**：物理验算 + 逻辑测试 + 三个浏览器实测脚本
- **自动演示**：`scripts/record-demo.mjs` 真实浏览器录制 + `demo/story.html` 复盘幻灯片
- **游戏数据集**：`scripts/build-dataset.mjs` 从关卡 JSON 与物理内核生成 `dataset/`，附 schema、CSV、JSONL 与浏览页

## 怎么验证

```
npm test              # 物理、逻辑、补考核心、数据集测试（含 Jones 内核独立复算）
npm run test:browser  # 浏览器实测（需先起本地服务器，且装了 playwright-core）
npm run dataset       # 重新生成数据集
```

`npm test` 现在一共 81 项断点，其中补考现场 31 项：十道题在四个第一片方向下都可解、读数与马吕斯定律逐值一致、保持时间没到不给分、命中但没动过手柄不算过关、连击倍率、超时断连击、评级边界。

浏览器实测分三层：`lab-check.mjs` 逐个模式打开、抓控制台错误、截图；`lab-playthrough.mjs` 真的把四个解谜模式玩通；`exam-check.mjs` 在真实 Chrome 里把补考现场十题全部拖进容差、走到 S 级结算、再点"再来一局"确认能重开。原始输出在 `screenshots/`。

## 文件结构

```
polarization-game/
├── index.html                 页面外壳（顶部导航 + 视图容器）
├── styles.css                 全部样式
├── data/
│   ├── levels.json            基础训练关卡
│   ├── paradox.json           解谜关卡
│   ├── detective.json         侦探案件
│   ├── maze.json              迷宫关卡
│   └── exam.json              补考现场十题（目标、容差、保持时间、时限）
├── src/
│   ├── app.js                 路由：按 hash 切换模式
│   ├── jones.js               Jones 向量物理内核
│   ├── physics.js             旧标量公式（基础训练用）
│   ├── game.js                旧关卡逻辑（基础训练用）
│   ├── render.js              共用光路渲染（深色画布 + 辉光光束）
│   ├── fx.js                  指针高光与切页入场动画
│   ├── home.js                首页
│   ├── training.js            基础训练模式
│   ├── paradox.js             不可能的光模式
│   ├── detective.js           偏振侦探模式
│   ├── maze.js                光路迷宫模式
│   ├── exam-core.js           补考现场核心逻辑（纯函数，可单测）
│   └── exam.js                补考现场界面与渲染
├── tests/
│   ├── physics.test.mjs       标量公式验算
│   ├── game.test.mjs          旧逻辑测试
│   ├── jones.test.mjs         Jones 内核测试
│   ├── exam.test.mjs          补考现场核心逻辑测试
│   ├── dataset.test.mjs       数据集结构 + 独立复算
│   ├── lab-check.mjs          浏览器打开与截图
│   ├── lab-playthrough.mjs    浏览器通关实测（四个解谜模式）
│   ├── exam-check.mjs         浏览器通关实测（补考现场）
│   └── browser-check.mjs      旧版浏览器实测
├── scripts/
│   ├── build-dataset.mjs      游戏数据集生成脚本
│   ├── record-demo.mjs        自动演示录制脚本
│   └── upload_to_github.py    早期 REST API 上传脚本
├── demo/
│   ├── index.html             演示入口页（内嵌视频）
│   └── story.html             演示复盘幻灯片
├── demos/
│   ├── demo.webm              自动演示视频（28 秒）
│   └── demo-steps.txt         视频分镜与读数记录
├── dataset/
│   ├── index.json             数据集清单与分片索引
│   ├── games/<id>.json        五个游戏的分片
│   ├── dataset.json           主数据集
│   ├── records.jsonl          扁平记录（每关一行）
│   ├── games.csv / levels.csv 清单与关卡表格
│   ├── schema.json            字段定义
│   ├── stats.json             统计信息
│   ├── index.html             可视化浏览页
│   └── README.md              数据集说明
├── screenshots/               验证输出与真实画面截图
├── README.md                  作品说明
├── PROCESS.md                 制作过程记录
└── EXECUTION.md               流程与验收方法
```

## 开发记录

- `PROCESS.md` 记录实际遇到的问题、怎么发现的、怎么改的
- `EXECUTION.md` 说明每个环节的目的、操作和验收方法
- `dataset/README.md` 说明数据集字段、物理约定与复算方法

## 已知不足

- 入射光按"自然光过第一片起偏"处理，没有完整实现部分偏振光的 Stokes/Mueller 描述
- 画面是 Canvas 手画的示意图，不是真实光路渲染
- 迷宫模式的元件只能放在入射段，不能摆在分叉后的两路上——玩法深度受限
- 补考现场只有"调亮度"一种题型，变化靠容差和时限，重玩几次后套路会固定
- 角度拖动在 0°/180° 交界处会绕回，这是偏振片轴 180° 周期的正常表现
