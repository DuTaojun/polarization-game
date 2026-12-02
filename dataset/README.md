# 偏振实验室 · 游戏数据集

把四个偏振物理小游戏整理成一份可复现、可校验的结构化数据集。所有读数都由 `src/jones.js` 现算，不是从文档里抄的旧数字。

## 概览

| 项目 | 值 |
| --- | --- |
| 游戏数 | 4 |
| 关卡数 | 11（基础训练 3 / 不可能的光 3 / 偏振侦探 3 / 光路迷宫 2） |
| 已验算关卡 | 11 / 11 |
| 物理元件 | 偏振片、1/4 波片、1/2 波片、PBS |
| 目标阈值范围 | 0.02 ~ 0.25 |
| 生成脚本 | `scripts/build-dataset.mjs` |
| 校验脚本 | `tests/dataset.test.mjs` |

## 包含什么

每个游戏都带完整元信息：核心问题、玩家动作序列、涉及的物理事实、关卡数、原始关卡 JSON 路径、实现模块、在线试玩直达链接。

每个关卡是一条独立记录，包含：

- `config` — 原始关卡 JSON 的全量字段，未做删改
- `solution` — 标准答案与文字解法（含角度区间、元件类型、检偏器角度）
- `physics` — 由 Jones 向量内核现算的读数：空手读数、正确解法读数、角度扫描曲线、是否达标
- `verified` — 该关卡是否通过物理验算
- `evidence` — 对应的截图、实测输出、演示视频路径

四种玩法各自的 `physics` 字段结构不同，见 `schema.json`：

| 模式 | 关键读数 |
| --- | --- |
| 基础训练 | 达标所需相对夹角、示例角度下的读数、0~180° 亮度扫描 |
| 不可能的光 | 空手读数、正解读数、解法元件链、可拖动检偏器的消光角 |
| 偏振侦探 | 三个候选元件在 6 个检偏角下的读数曲线、可区分性判定 |
| 光路迷宫 | PBS 分束后上下两路的空手/正解读数 |

## 文件清单

| 文件 | 用途 |
| --- | --- |
| `index.json` | 数据集清单：元信息、物理约定、四个游戏的分片路径 |
| `games/*.json` | 按游戏分片，每个文件含该游戏全部关卡，可单独取用 |
| `dataset.json` | 完整合并视图，含全部字段（等价于分片合并） |
| `records.jsonl` | 扁平记录，每关一行，便于逐条加载 |
| `games.csv` | 四个游戏的清单 |
| `levels.csv` | 11 个关卡的扁平表格，Excel 可直接打开 |
| `schema.json` | 字段定义、类型、枚举 |
| `stats.json` | 统计信息 |
| `index.html` | 浏览器可视化浏览页（搜索 / 筛选 / 展开详情） |
| `README.md` | 本文件 |

浏览页从 `index.json` + 四个分片加载，不用一次性拉取完整文件；`dataset.json` 是等价的合并视图，由 `npm run dataset` 生成，适合离线整体处理。

## 怎么用

```bash
npm run dataset        # 从 data/*.json + src/jones.js 重新生成
npm test               # 已包含数据集校验
npm run test:dataset   # 单独跑数据集校验
```

打开 `index.html` 需要 HTTP 服务器（数据用 `fetch` 加载）：

```bash
python -m http.server 8000
# 浏览器打开 http://localhost:8000/dataset/index.html
```

也可以直接用 `dataset.json` / `records.jsonl` 做二次加工。示例：

```js
import { readFileSync } from 'node:fs';
const rows = readFileSync('dataset/records.jsonl', 'utf8')
  .trim().split('\n').map(JSON.parse);
const solved = rows.filter(r => r.verified && r.physics.targetMet);
```

## 物理约定

- 强度 `I = |Ex|² + |Ey|²`；入射自然光强度记为 1，过第一片偏振片后为 0.5
- 角度单位是度，透振轴 / 快轴 0° 沿 x 方向；偏振片轴以 180° 为周期
- 光写成 Jones 向量 `E = [Ex, Ey]`，元件写成 2×2 复数矩阵，过元件就是 `E' = J·E`
- PBS 透射水平偏振、反射垂直偏振
- 示例角度取答案区间的中点；任何落在区间内的角度都成立

## 数据质量

`tests/dataset.test.mjs` 不信任生成脚本，直接调用 `src/jones.js` 独立复算，校验 23 项：结构完整性、字段齐全、记录行数、物理读数一致、侦探曲线可区分、迷宫两路均衡，以及每个解谜关卡都满足「空手达不到、正解能达到」。

一个体现数据质量的例子：解谜第二关光插 λ/4 波片还不够，必须把末端那个可拖动的检偏器转到 90° 才消光（空手 0.25 → 正解 0）。数据集把这一步写进了 `solution.analyzer` 和 `physics.analyzerSolution`，否则解法不成立。

## 来源与许可

数据来自本项目 `data/` 下的四份关卡 JSON 与 `src/jones.js` 物理内核，证据来自 `screenshots/` 与 `demos/`。作品仓库：https://github.com/DuTaojun/polarization-game
