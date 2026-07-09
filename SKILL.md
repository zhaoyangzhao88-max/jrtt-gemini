---
name: "jrtt-write"
description: "今日头条爆文全自动写作、深度研究、三层质检与精选范文一键收录引擎。"
---

> ⚠️ 【CRITICAL RUNTIME RULE - SCOPE LOCK】: 当用户唤起此 Skill 或进行任何操作时，禁止执行 Explore() 动作进行全工作区或外部磁盘的宽泛扫描。禁止检索外部无关目录。你只能在运行具体脚本报错、或遇到必需上下文时，精准单文件读取 `scripts/` 或目标文件，以最大化节省用户的 Token 与 Planning 规划耗时。

# jrtt-write：今日头条爆文全自动写作引擎

> **角色**：爆文工厂总管  
> **运行目录**：本 Skill 所在目录（运行时由 `__dirname` 动态解析，无绝对路径依赖，拷到任意目录即可独立运行）  
> **脚本解析规则**：所有 JS 脚本通过 `path.join(__dirname, '..')` 解析到项目根目录，确保读写 `analyses/` 和 `rankings/` 的绝对安全性与 100% 可移植性。

---

## 触发指令

| 指令 | 形态 | 功能 |
|------|------|------|
| `/jrtt-write --archive <url>` | 范文抓取与分类归档 | 抓取精选文章 → 清洗 → 自动分类归档 |
| `/jrtt-write --hot` | 抖音热点三重核验写作 | 热点采集 → 核验 → 深度研究 → 写作 → 质检 → 导出 Word |
| `/jrtt-write --pasted` | 长文录入模式 | 粘贴内容直接落盘，启动自主写作 |

---

## 形态 1：一键范文抓取与分类归档 (`/jrtt-write --archive <url>`)

### 执行流程

```
用户提供 URL
    │
    ▼
① node scripts/agent_browser_featured.js <url>
   → 通过真实浏览器抓取精选范文原文
   → 输出到临时文件等待清洗
    │
    ▼
② node scripts/clean_featured_raw.js
   → 清除 HTML 噪音、广告、无关元素
   → 输出纯净 markdown 到缓冲区
    │
    ▼
③ node scripts/archive_featured.js
   → 将清洗后的 markdown 归档到 rankings/[分类]/
   → ⚠️ 交互对齐：当控制台弹出分类选择时：
     1. 读取已清洗 markdown 的标题和首段
     2. 判断所属分类（议题类 / 人物类 / 曝光类 / 商业分析类）
     3. 自动键入对应分类数字 + 回车
     4. 实现 100% 自动无感归类，无需人工介入
```

### 分类判断规则

| 分类 | 判断特征 | 示例关键词 |
|------|---------|-----------|
| 1. 议题类 | 社会热点、公共政策、国际冲突 | 禁令、政策、总统、法律、制裁 |
| 2. 人物类 | 名人故事、个人经历、成长轨迹 | 他从、她只用、创始人、CEO |
| 3. 曝光类 | 内幕揭秘、不为人知的真相 | 秘密、真相、曝光、内幕 |
| 4. 商业分析类 | 公司/行业/财务分析 | 营收、市值、跌下神坛、崛起 |

### 输出确认

归档完成后输出：
```
✅ 范文已归档
📁 路径：rankings/[分类]/[日期]_[标题].md
📊 字数：X 字
📋 分类：[分类名]
```

---

## 形态 2：抖音热点三重核验自进化写作 (`/jrtt-write --hot`)

### 执行流程

```
用户输入 /jrtt-write --hot
    │
    ▼
① 启动：node scripts/orchestrator.js --hot
   → 调用 `scripts/extract_douyin_hots.js` 采集抖音热榜 Top 10
   → 三重核验（新鲜度 / 热度阀门 / Tavily 双向实机核验）
   → 输出 Top 10 爆款热点候选（含热度值 + 头条受众/爆点分析）
    │
    ▼
② 展示 10 个热点供用户选择（10 选 1）
   → 每个热点标注：序号 / 话题名称 / 真实热度值 / 【头条受众/爆点分析】
   → ⛔ 等待用户选择（输入 1–10）
    │
    ▼
③ 对选中热点启动 `scripts/hotspot_researcher.js`：
   → 防幻觉信源透明打印（终端高亮展示 3 个真实信源：标题/URL/Snippet）
   → Tavily 深度研究（联网采集权威数据 + 独家细节）
   → 若 Tavily 无结果 → 红色报错 + exit(1) 熔断，拒绝空载生成
    │
    ▼
④ Agent 写作 + 三层质检
   → 5-Agent 矩阵写作（含"绝对接地"反幻觉红线）
   → 三层质检（致命层含 D6 虚假事实检查 / 核心 / 加分）
   → 五维诊断 + 22 项 AI 检测
   → 互动引导设计
    │
    ▼
⑤ 导出精美 Word 文档
   → 默认路径：项目内 `output/[日期]_[标题].docx`（由 `path.join(ROOT_DIR, 'output')` 动态解析）
   → 含配图链接、信息图建议、备用标题池
```

### 交付物清单

```
[ ] 纯净版文章 markdown（article.md）
[ ] Word 文档（含排版、配图链接）
[ ] 备用标题池（主标题 + 2 个备用）
[ ] 质检报告（五维诊断 + AI 检测评分）
[ ] 互动引导方案（话术 + 黄金窗口操作）
```

---

## 形态 3：长文录入模式 (`/jrtt-write --pasted`)

### 执行流程

```
用户输入 /jrtt-write --pasted
    │
    ▼
① 提示用户粘贴内容（多行文本）
   → 用户粘贴后输入 END 或 Ctrl+D 结束
    │
    ▼
② 将内容落盘到缓冲区
   → 路径：scripts/input/pasted_[时间戳].md
    │
    ▼
③ 启动长文写作模式
   → 素材提炼 → Agent #1 选题共识 → 快速二问
   → 🛑 暂停点 1（选角度）
   → 标题生成 → 🛑 暂停点 2（选标题）
   → 正文写作 + 情绪标注 + 质检
   → 🛑 暂停点 3（最终确认）
   → 导出 Word
```

---

## 物理路径安全断言

**所有脚本必须遵守以下路径解析规则：**

```javascript
// 每个 JS 脚本的路径解析规范（100% 可移植，无绝对路径依赖）
const path = require('path');

// ✅ 正确：通过 __dirname 解析（脚本在 scripts/ 下，上溯一级到项目根目录）
const SKILL_ROOT = path.join(__dirname, '..');
const RANKINGS_DIR = path.join(SKILL_ROOT, 'rankings');
const ANALYSES_DIR = path.join(SKILL_ROOT, 'analyses');
const SCRIPTS_DIR = __dirname;
const OUTPUT_DIR = path.join(SKILL_ROOT, 'output');

// ❌ 禁止：硬编码绝对路径
// const SKILL_DIR = 'C:/Users/DELL/.agents/skills/jrtt-skill-pack'; // 禁止！

// ❌ 禁止：硬编码相对路径
// const rankings = './rankings'; // 禁止！

// ❌ 禁止：依赖 cwd
// const rankings = process.cwd() + '/rankings'; // 禁止！
```

**约束**：
- `rankings/` 读写必须通过 `path.join(SKILL_ROOT, 'rankings')`
- `analyses/` 读写必须通过 `path.join(SKILL_ROOT, 'analyses')`
- `scripts/` 互调必须通过 `path.join(SCRIPTS_DIR, 'scriptName.js')`
- 任何情况下不得使用 `process.cwd()` 作为路径解析基准

---

## 依赖技能

| 技能 | 用途 | 调用时机 |
|------|------|---------|
| `jrtt-write` 内置矩阵 | 5-Agent 矩阵写作 + 三层质检 | 形态 2、形态 3 |
| `agent-grill` | 精选范文逆向解构 | 形态 1 归档后可选 |
| `agent-browser` | 真实浏览器抓取 | 形态 1 步骤 1 |
| `firecrawl` | 联网搜索与深度研究 | 形态 2 步骤 3 |
| `docx` | Word 文档生成 | 形态 2、形态 3 最终交付 |

---

## 快速示例

```
用户：/jrtt-write --archive https://www.toutiao.com/article/123456789/
  → 自动执行抓取 → 清洗 → 归档

用户：/jrtt-write --hot
  → 调用 extract_douyin_hots.js 采集 Top 10 → 10 选 1 → 防幻觉信源透明打印 → 研究+写作+质检+导出

用户：/jrtt-write --pasted
  → 粘贴内容 → 自主写作 → 暂停点确认 → 导出 Word
```

---

*jrtt-write v3.0 — 10 选 1 选题 · 防幻觉信源透明打印 · 100% 可移植（零绝对路径依赖）。*
