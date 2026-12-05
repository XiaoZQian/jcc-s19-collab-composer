# 金铲铲 S19 合奏配阵器 · JCC S19 Collab Composer

《金铲铲之战》S19 赛季「棱彩音乐盛典」的**合奏阵容自动求解工具**。

输入你本局拿到的 3~6 张合奏卡（或它们的组合），求解器会自动算出可落地的阵容：

- **6 级主阵 + 7 级补位**：前期能直接上的阵容，含装备叠层建议
- **9 级解锁阵**：固定锚点（蕾欧娜 + 蒙多医生）+ 核心合奏卡 + 高费拼卡，保证 ≥9 个羁绊
- **10 级双路线对比**：两套终局阵容横向比较，并给出娑娜客串推荐
- 每套阵容附带**阵容码**，可复制后在游戏内导入

数据覆盖 S19 全部 **94 个弈子 / 48 个羁绊 / 40 组「合奏」组合**，40 组全部扫测验证可达 ≥9 羁绊。

## 仓库结构

| 目录 | 内容 |
| --- | --- |
| `python-solver/` | Python 求解器：`composer.py`（求解逻辑）、`s19-data.json`（弈子/羁绊/合奏池数据）、`SKILL.md`（规则与用法说明） |
| `web-app/` | 同一求解器的 JavaScript 移植版离线网页应用：`solver.js`（求解器）、`data.js`（数据）、`index.html` + `app.js`（界面） |

网页版可完全离线运行，已打包为 Android APK 与 Windows 桌面应用（WebView / Electron 壳）。

## 用法（Python 版）

```bash
cd python-solver
python3 composer.py <合奏卡1> <合奏卡2> <合奏卡3> [--level 9]
```

具体参数与输出格式见 `python-solver/SKILL.md`。

## English summary

A lineup solver for the "Collab" (合奏) mechanic in *Teamfight Tactics: Golden Spatula* Season 19. Given 3–6 collab cards drawn in a match, it searches for playable team compositions across levels 6–10 under fixed late-game anchor constraints, guaranteeing 9+ active traits, and exports shareable team codes. Includes a Python solver and an offline JavaScript web app port (also packaged as Android APK and Windows desktop builds). Data covers all 94 champions, 48 traits and 40 collab pools of the season.
