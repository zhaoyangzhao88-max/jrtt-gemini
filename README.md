# jrtt-skill-pack — 今日头条爆文自动创作系统 v3.0

> **官方用户手册 & 架构白皮书**
> 版本：v3.0 稳定版 | 适用平台：今日头条（2026 年） | 语言：中文
> 更新日期：2026-06-26
> **v3.0 新特性**：10 选 1 选题机制 · 防幻觉信源透明打印 · 100% 可移植（零绝对路径依赖，拷到任意目录独立运行）

---

## 目录

1. [系统简介与 2026 头条算法应对机制](#1-系统简介与-2026-头条算法应对机制)
2. [全量工程目录地图与文件解释](#2-全量工程目录地图与文件解释)
3. [极客操作指令速查](#3-极客操作指令速查)
4. [双重熔断与防烧 Token 安全机制](#4-双重熔断与防烧-token-安全机制)
5. [版本演进与第五阶段前瞻](#5-版本演进与第五阶段自进化学习前瞻)
6. [附录：快速开始 Checklist](#附录快速开始-checklist)

---

## 1. 系统简介与 2026 头条算法应对机制

### 1.1 技能定位

`jrtt-skill-pack` 是一个 **今日头条爆文自动创作系统**。它接收用户指令（网页 URL / 粘贴长文 / 无内容抓热点），通过 **5-Agent 协作矩阵 + 12 步流水线**，自动生成符合 2026 年头条推荐算法的高质量文章，最终输出为 `.docx` 文件。

整个系统设计为 **AI 原生**——所有规则均为硬约束，可直接作为 AI 系统提示词注入，也支持人工在 Claude Code 等 AI 编码助手中以 `/jrtt-skill-pack` 技能方式调用。

### 1.2 2026 头条推荐算法 5 大变化

本系统的所有规则均围绕 2026 年头条算法的以下核心变化设计：

| # | 算法变化 | 系统应对策略 |
|---|---------|-------------|
| 1 | **信息增量权重 > 点击量** — 单纯复述新闻推荐量下降 40% | Agent #1 七层分析强制产出独家角度 + 概念拆解扫盲 |
| 2 | **搜索流量占比 40%** — 标题必须包含搜索关键词 | Agent #2 13 标题公式 + 搜索关键词硬约束 |
| 3 | **垂直账号标签化** — 连续 30 篇同类后跳领域权重下降 | 6 种结构模板 + 4 种情绪曲线自动轮换 |
| 4 | **深度图文黄金时代** — 平台重点扶持深度内容 | 九层爆文约束框架 + 4-5 张 Unsplash 配图 |
| 5 | **AI 内容识别加强** — AI 味过重的内容会被打压 | **22 项 AI 腔扫描** + 刻意粗糙感注入 |

### 1.3 5-Agent 协作体系

```
┌─────────────────────────────────────────────────────────────┐
│                    用户输入（URL / 长文 / 无内容）              │
└──────────────────────────┬──────────────────────────────────┘
                           ▼
┌─────────────────────────────────────────────────────────────┐
│  Agent #1 选题共识  │  七层分析 + 三角度方案（暂停点 1）        │
│  Agent #2 标题风格  │  联网采集 + 17 维规则 + 12 公式（暂停点 2）│
│  Agent #3 爆文规则  │  九层约束框架，注入写作                   │
│  Agent #4 质检标准  │  五维诊断 + 22AI 检测 + 三层质检（暂停点 3）│
│  Agent #5 热点发现  │  12 路采集 + 竞品分析（热点模式专属）       │
└─────────────────────────────────────────────────────────────┘
                           ▼
                    最终 .docx 交付
```

**5 个 Agent 的分工与触发时机：**

| Agent | 名称 | 触发时机 | 联网 | 用户交互 | 输出 |
|-------|------|---------|------|---------|------|
| #1 | 选题共识 | 收到内容后 | 链路 B 轻量 | **暂停点 1 同步展示** | 七层分析报告 + 三角度方案 |
| #2 | 标题风格 | Agent #1 后 | **30s 超时** 联网采集 | **暂停点 2 展示** | 风格快报 + 3 个标题 + AI 自选最佳 |
| #3 | 爆文规则 | 正文生成 | 每 30 天刷新 | 隐式 | 九层约束，注入写作 |
| #4 | 质检标准 | 正文完成后 | 无 | **暂停点 3 展示** | 五维诊断 + 22AI 检测 + 三层质检 |
| #5 | 热点发现 | 热点模式启动 | 链路 B 全开 | **暂停点选择** | Top5 清单 + Top3 全文预分析 |

### 1.4 12 步流水线（5 阶段分组）

```
【第一阶段：分析与增补】
  Step 1  ：素材获取（URL 抓取 / 联网搜索 / 直接用草稿）
  Step 2  ：快速二问（所有模式通用：字数 + 语气，1 次给出）
  Step 3  ：素材提炼 → 素材卡
  Step 3b ：Agent #1 选题共识摘要（暂停点 1 同步展示）

【第二阶段：写作】
  Step 4  ：概念拆解（扫模糊大词，替换成人话）
  Step 5a ：Agent #2 联网采集标题（30s 超时 + 24h 缓存）
  Step 5b ：生成备选标题（触发器匹配 + 12 公式 + 7 心理维度）
  Step 6  ：正文写作（写前自查 + 头条风格）
  Step 6b ：逐段情绪标注（每段标注目标情绪 + 写后验证情绪曲线）

【第三阶段：暂停诊断】
  Step 7  ：五维诊断 + 🛑 暂停点 3（最终确认）
            用户决定：单项改 / 全改 / 跳过 / 直接交付

【第四阶段：优化】
  Step 8  ：开头优化（3 版开头供选）
  Step 9  ：AI 检测 + 改写（22 特征扫描 + 强/中/弱分级处理）
  Step 9b ：Agent #4 三层质检（致命/核心/加分）
  Step 9c ：互动引导设计（话术模板 + 黄金窗口 + 自导互动）

【第五阶段：交付】
  Step 10a：配图链接（4-5 张 Unsplash）+ 信息图建议
  Step 10b：备用标题池（主标题 + 2 备用 + 切换时机）
  Step 11 ：生成 .docx 文件
  Step 12 ：展示最终文章
```

### 1.5 3 个统一暂停点

所有模式（URL / 长文 / 热点）均执行以下 3 个暂停点，无一例外：

| 暂停点 | 名称 | 展示内容 | 用户操作 |
|--------|------|---------|---------|
| 1 | 定方向 | Agent #1 选题共识摘要（内容类别 + 推荐结构 + 情绪曲线建议） | 选角度 + 选字数 + 选语气 |
| 2 | 定标题 | 3 个备选标题 + Agent #2 风格快报摘要 + AI 自选最佳 | 选标题（可改选） |
| 3 | 定终稿 | 五维诊断报告 + Agent #4 三层质检摘要 | 单项改 / 全改 / 跳过 / 直接交付 |

### 1.6 实时双向流量验证（Tavily）

系统通过 **Tavily API** 实现"实时双向流量验证"，确保选题和标题具有真实流量基础：

- **正向验证**：`{候选话题} 抖音 热搜` — 确认话题在抖音平台确有热搜流量
- **反向验证**：`{候选话题} 今日头条 推荐` — 确认话题在头条平台有推荐流量
- **双向通过**才标记 `tavily_verified=true`，防止单向误判

### 1.7 22 项 AI 腔扫描

2026 年头条算法对 AI 内容识别显著加强。系统内置 **22 项 AI 检测特征**扫描，按严重程度分级处理：

**强信号（4 个，必须修复）：**

| # | 特征 | 修复方法 |
|---|------|---------|
| S1 | 没有任何犹豫 | 加一句"这个不一定对" |
| S2 | 精确到不真实的细节 | 删，用真实体验代替 |
| S3 | 假故事（"我有一个朋友"） | 要么真，要么别说 |
| S4 | 过拟合深刻 | 允许自己说废话 |

**中信号（10 个，高频出现需修复）：**

| # | 特征 | 修复方法 |
|---|------|---------|
| M1 | 匀速排比 | 打断节奏，长短句交替 |
| M2 | 情绪曲线太光滑 | 留一处真的困惑 |
| M3 | 替读者说蠢话 | 别预设读者是傻子 |
| M4 | 「不是X是Y」高密度 | 全篇 ≤ 2 次 |
| M5 | 结论包装成协议 | 用大白话 |
| M6 | 句子节奏均匀 | 插入超短句（2-3 字） |
| M7 | 连接词过多 | 砍掉一半"然而""事实上" |
| M8 | 翻译腔 | "我们来探讨"→"聊几句" |
| M9 | 结尾祝福 | 删掉"希望你能" |
| M10 | 开头模板化 | 第一句直接进画面/冲突 |

**弱信号（3 个，体裁相关）：**
- W1: 每段结构太规整
- W2: 例子过于典型
- W3: 没有真实数字

> **核心原则：改完之后读一遍。如果心想"这篇好完美"——说明 AI 味还在。**

---

## 2. 全量工程目录地图与文件解释

### 2.1 项目文件结构

```
jrtt-gemini/
├── .env                          # 环境变量（Tavily API Key 等，不提交 Git）
├── .firecrawl/                   # 热榜缓存 + 标题缓存（24h TTL，跨会话复用）
│   └── titles/                   # 标题缓存目录
├── .gitignore                    # Git 排除规则（含安全防泄漏）
├── SKILL.md                      # 技能包主入口（Claude Code 技能调度）
│
├── agent-1-topic.md              # Agent #1：选题共识 — 七层分析 + 三角度方案
├── agent-2-title.md              # Agent #2：标题风格 — 联网采集 + 17 维规则 + 12 公式
├── agent-3-viral.md              # Agent #3：爆文规则 — 九层约束框架
├── agent-4-quality.md            # Agent #4：质检标准 — 三层质检 + 修复机制
├── agent-5-hot-news.md           # Agent #5：热点发现 — 12 路采集 + 竞品分析
├── agent-browser-integration.md  # agent-browser CLI 集成指南
│
├── rules-database.md             # 公共规则：17 维标题金字塔 + 12 公式 + 22AI 特征 + 概念拆解
├── writing-template.md           # 共享知识库（grill-me 可写）：13 公式 + 6 结构 + 8 开头 + 4 情绪 + 6 结尾
├── quality-checklist.md          # 五维诊断 + 22AI 检测 + 三层质检合一清单
├── grill-me-integration.md       # grill-me ↔ jrtt-skill-pack 双向桥接协议
├── jrtt-methodology.md           # 方法论文档（扩展参考）
│
├── analyses/                     # 分析报告与运行时数据目录
│   ├── final-system-audit-report.md    # 系统审计交付物（纳入 Git）
│   ├── douyin_hots.json              # 最新抖音热榜数据
│   ├── previous_douyin_hots.json      # 热榜基线（monitor_hots 差分用）
│   ├── scraped_source.txt             # URL 模式抓取的素材原文
│   ├── hotspot_research_card.md       # 热点研究卡
│   ├── pipeline_state.json            # 流水线状态（暂停点恢复用）
│   ├── agent1_output.md               # Agent #1 输出报告
│   ├── agent2_output.md               # Agent #2 输出报告
│   └── test-agent4-quality-report.md  # Agent #4 质检报告
│
├── scripts/                      # 工具脚本目录
│   ├── orchestrator.js           # ★ 中央主控调度器（3 模式 + 3 暂停点 + --resume）
│   ├── monitor_hots.js           # ★ 常驻后台监控器（热榜差分 + 状态码 3 告警）
│   ├── extract_douyin_hots.js    # 抖音热榜抓取器（三重流量验证 + 熔断器）
│   ├── gen_docx_v5.js            # ★ DOCX 生成主脚本（v5 版本，使用此版本）
│   ├── md_to_json.js             # ★ Markdown → JSON 转换
│   ├── audit_docx.js             # ★ Word 二进制 ZIP 级逆向审计
│   ├── benchmark_docx.js         # ★ 性能与压力测试
│   ├── validate_skill.js         # ★ 项目完整性自检
│   ├── gen_quality_report.js     # 质检报告生成器
│   ├── gen_title_variants.js     # 标题变体生成器
│   ├── apply_ai_rewrite.js       # AI 改写器（22 特征扫描）
│   ├── crawler_pipeline.js       # 爬虫管线
│   ├── firecrawl_scraper.js      # Firecrawl 抓取器
│   ├── hotspot_researcher.js     # 热点研究员
│   ├── agent_browser_scraper.js  # agent-browser 抓取器
│   ├── tavily_fetch.js           # Tavily API 抓取工具
│   ├── gen_docx.js               # 备用 DOCX 生成脚本
│   ├── gen_docx_fast.js          # 快速 DOCX 生成（牺牲功能换速度）
│   ├── gen_docx_template.js      # 模板-based DOCX 生成
│   ├── extract_hots.js           # 热点提取工具
│   ├── parse_hots.js             # 热点解析工具
│   ├── package.json              # Node.js 依赖声明
│   ├── package-lock.json         # 依赖锁文件
│   ├── node_modules/             # Node.js 依赖（docx, pizzip 等）
│   └── imgs/                     # 文章配图存储目录
│
├── output/                       # 降级输出目录（防止意外提交生成物）
├── rankings/                     # 排行榜爬虫数据
├── article.md                    # 当前正在编写的文章（写作过程中实时更新）
├── article_input.json            # 当前文章的 JSON 中间态
└── README.md                     # ← 本文件（系统主说明书）
```

### 2.2 核心文件优先级速查

| 文件 | 用途 | 优先级 |
|------|------|--------|
| `SKILL.md` | 主入口文件，定义全部架构、流程、规则 | 必读 |
| `agent-1-topic.md` ~ `agent-5-hot-news.md` | 5 个 Agent 的完整行为规格 | 必读 |
| `rules-database.md` | 公共规则数据（标题规则、AI 特征、概念拆解） | 必读 |
| `writing-template.md` | 共享知识库（公式、结构、情绪、技巧） | 必读 |
| `quality-checklist.md` | 质检清单 | 参考 |
| `grill-me-integration.md` | grill-me 桥接协议 | 有 grill-me 时读 |
| `jrtt-methodology.md` | 方法论文档 | 可选 |

### 2.3 文件依赖关系

```
SKILL.md（主入口）
 ├──→ agent-1-topic.md ──→ writing-template.md
 ├──→ agent-2-title.md ──→ rules-database.md + writing-template.md
 ├──→ agent-3-viral.md ──→ rules-database.md + writing-template.md
 ├──→ agent-4-quality.md ──→ rules-database.md + writing-template.md
 ├──→ agent-5-hot-news.md ──→ agent-browser-integration.md
 ├──→ rules-database.md（公共规则数据）
 ├──→ writing-template.md（共享知识库）
 ├──→ quality-checklist.md
 └──→ grill-me-integration.md ──→ writing-template.md + analyses/
```

---

## 3. 极客操作指令速查

### 3.1 常驻后台监控

```bash
# 每 1 小时自动拉取抖音热榜，检测突发流量话题
/loop 1h node scripts/monitor_hots.js
```

**联动规则说明：**
- `monitor_hots.js` 持续监控抖音热榜 Top 5 的差分变化
- 当检测到 **全新空降 Top 5** 或 **热度狂飙百万级** 话题时，输出 `[ALERT]` 并以 **退出码 3** 终止当前进程
- 在 Claude Code 的 `/loop` 调度中，退出码 3 会 **自动终止 loop** 并触发 `/goal node scripts/orchestrator.js --resume` — 即自动拉起中央主控，将检测到的突发话题作为输入进入写作流水线
- 无告警时正常退出（状态码 0），loop 继续下一轮调度

### 3.2 启动中央主控

```bash
# URL 模式：抓取指定网页并装配 scraped_source.txt
node scripts/orchestrator.js <url>

# 抖音热搜模式：Top 10 热榜 → 10 选 1 → 防幻觉信源透明打印 → Tavily 深度研究
node scripts/orchestrator.js --hot
node scripts/orchestrator.js --douyin

# 长文录入模式：直接粘贴原始参考素材 / 草稿文本
node scripts/orchestrator.js --long

# 精准进入暂停点（1 定方向 / 2 定标题 / 3 定终稿）
node scripts/orchestrator.js --pause direction
node scripts/orchestrator.js --pause title
node scripts/orchestrator.js --pause quality

# 读取 pipeline_state.json，自动恢复并完成未完成暂停点
node scripts/orchestrator.js --resume

# 无参数 → 交互菜单
node scripts/orchestrator.js
```

**三种模式说明：**

| 模式 | 触发方式 | 流程 |
|------|---------|------|
| URL 模式 | 传入网页 URL | 完整流程 + 3 暂停点（角度→标题→确认） |
| 抖音热搜模式 | `--hot` / `--douyin` | Top 10 热榜 → 10 选 1 → 防幻觉信源透明打印 → 3 暂停点（选题→标题→确认） |
| 长文录入模式 | `--long` | 精简流程 + 3 暂停点（角度→标题→确认） |

### 3.3 手动转换与编译 Word

```bash
# Step 1: Markdown → JSON 中间态
node scripts/md_to_json.js article.md article_input.json

# Step 2: JSON → DOCX（使用 v5 版本）
node scripts/gen_docx_v5.js article_input.json
```

输出路径默认：项目内 `output/YYYYMMDD_文章标题.docx`（由 `path.join(ROOT_DIR, 'output')` 动态解析，无外部绝对路径依赖）

### 3.4 Word 二进制 ZIP 级逆向审计

```bash
# 对生成的 .docx 进行逆向审计（验证 XML 结构、内容完整性）
node scripts/audit_docx.js
```

该脚本会解压 .docx ZIP 包，逐层检查 `word/document.xml`、`word/styles.xml`、`word/media/` 等核心文件的完整性与正确性。

### 3.5 性能与压力测试

```bash
# 运行 DOCX 生成基准测试
node scripts/benchmark_docx.js
```

### 3.6 项目完整性自检

```bash
# 验证所有核心文件与脚本是否齐全
node scripts/validate_skill.js
```

### 3.7 环境变量配置

在项目根目录创建 `.env` 文件（已自动被 `.gitignore` 排除）：

```env
TAVILY_API_KEY=your_tavily_api_key_here
```

---

## 4. 双重熔断与防烧 Token 安全机制

### 4.1 概述

系统通过 **双重熔断机制** 自动保护 API 额度，防止因接口异常或频繁调用导致 Token 额度耗尽或触发平台风控。

### 4.2 第一重熔断：连续失败熔断

**触发条件：** 连续 5 次接口调用失败

**实现位置：** `scripts/extract_douyin_hots.js`

```javascript
// 熔断器常量
const CIRCUIT_BREAKER_EXIT_CODE = 5;
const CONSECUTIVE_FAILURE_THRESHOLD = 5;

// 连续失败计数器
if (!result.success) {
  consecutive_failures += 1;
  if (consecutive_failures >= CONSECUTIVE_FAILURE_THRESHOLD) {
    console.error('🔴 [熔断] 连续失败达到阈值，触发红色警报');
    process.exit(CIRCUIT_BREAKER_EXIT_CODE);  // 退出码 5
  }
}
```

**行为：**
- 每次接口调用失败时 `consecutive_failures` 累加
- 达到 5 次连续失败时，立即以 **退出码 5** 终止进程
- 退出码 5 可被上层调度器（如 `/loop`）捕获，自动停止调度

### 4.3 第二重熔断：单日累计限额熔断

**触发条件：** 单日累计调用次数达到 10 次

**实现位置：** `scripts/extract_douyin_hots.js`

```javascript
// 每日限额
const DAILY_RUN_LIMIT = 10;

if (daily_runs_count >= DAILY_RUN_LIMIT) {
  console.error('🔴 [熔断] 单日累计调用已达上限');
  process.exit(CIRCUIT_BREAKER_EXIT_CODE);  // 退出码 5
}
```

**行为：**
- 每次成功调用后 `daily_runs_count` 累加
- 达到 10 次单日限额时，立即以 **退出码 5** 终止进程
- 防止在热点模式下过度调用 API

### 4.4 三重流量验证防线

在熔断器之外，系统还部署了 **三重流量验证防线**，确保采集到的热榜数据真实有效：

| 防线 | 验证内容 | 失败处理 |
|------|---------|---------|
| 时间新鲜度 | 数据必须为当日且延迟 ≤ 4 小时 | 丢弃并触发告警 |
| 热度规模 | Top 1 话题热度 ≥ 3,000,000 | 丢弃并触发告警 |
| Tavily 双向验证 | 正向 + 反向搜索均通过 | 标记 `tavily_verified=false` |

### 4.5 降级预案

| 场景 | 处理方式 |
|------|---------|
| Agent #2 联网三路全部超时（30s） | 纯静态规则库生成，标注"⚠️ 联网超时" |
| Agent #2 搜索成功但标题 < 5 条 | 快报标注"⚠️ 样本不足（N条）" |
| 所有搜索工具不可用 | 直接降级 WebSearch，15s 超时 |
| 热点模式 12 路全部失败 | 告知用户手动提供 URL，切长文模式 |
| 文件写入路径异常 | 自动降级到 `output/` 目录 |

### 4.6 安全防泄漏机制

`.gitignore` 规则确保以下敏感文件不会被提交至 Git：

| 排除规则 | 保护对象 |
|---------|---------|
| `.env` / `.env.*` | API 密钥与敏感配置 |
| `node_modules/` | 依赖包 |
| `.firecrawl/` | 热榜缓存 |
| `output/` | 降级输出 |
| `*.docx` / `*.doc` / `*.pdf` | 生成物 |
| `*.png` / `*.jpg` / `*.jpeg` / `*.webp` | 图片资源 |
| `*.mp4` / `*.srt` / `*.log` | 视频、字幕、日志 |

---

## 5. 版本演进与第五阶段自进化学习前瞻

### 5.1 当前版本：v3.0 稳定版

v3.0 在 v2.9 基础上完成以下核心升级：

- **10 选 1 选题机制** — `orchestrator.js` 放开 Top-3 截断，展示 Top 10 并通过 Tavily 核验，终端高亮热度值 + 头条受众/爆点分析
- **防幻觉信源引擎** — `hotspot_researcher.js` 在 Tavily 无结果时红色报错 + exit(1) 熔断，拒绝空载生成；写作前透明打印 3 个真实信源
- **100% 可移植性** — 全盘清除绝对路径硬编码，所有路径由 `path.join(__dirname, '..')` 动态解析
- **清理 TODO 空桩** — 删除 3 个从未使用的占位脚本
- **绝对接地红线** — Agent #3 注入反幻觉指令，Agent #4 致命层新增 D6 虚假事实检查

v1.0 标志着系统已完成以下核心能力建设：

- **3 模式分叉**（URL / 长文 / 热点）— 覆盖全部用户输入场景
- **5-Agent 协作矩阵** — 全流程 AI 驱动，3 个暂停点确保人类可控
- **12 步流水线** — 5 阶段分组，结构清晰可审计
- **22 项 AI 腔扫描** — 完美适配 2026 年头条去 AI 化算法
- **双重熔断 + 三重流量验证** — API 额度安全保护
- **grill-me 双向桥接** — 知识库共享，可读写协同

### 5.2 grill-me 集成接口

系统已完美配置好 `grill-me-integration.md` 的接口，支持双向桥接：

**方向 1：grill-me → jrtt-skill-pack**
- grill-me 完成爆款/素材的结构化分析后
- 保存分析报告至 `analyses/` 目录
- 读取 `writing-template.md` 识别当前版本号
- 根据分析报告更新对应章节（版本号 +1）
- 可选更新 `rules-database.md`（仅平台规则/算法变化时）

**方向 2：jrtt-skill-pack → grill-me**
- 用户输入"深度分析"/"grill"/"先研究一下"时
- 检测 grill-me 是否存在
- 执行 grill-me 方法论（逐项提问）
- 输出结构化分析报告至 `analyses/`
- 各 Agent 读取最新分析报告作为输入

**共享知识库：** `writing-template.md`（grill-me 可写，jrtt-skill-pack 只读）

### 5.3 第五阶段前瞻：自进化学习闭环（第 11-15 课）

接下来的版本演进将聚焦于 **Skill 自我升级的闭环学习机制**：

**目标：** 通过对"今日头条精选"栏目进行逆向工程分析，实现 `writing-template.md` 知识库自动重写与 Skill 自我升级。

**预期实现：**

| 阶段 | 内容 | 产出 |
|------|------|------|
| 第 11 课 | 今日头条精选栏目逆向工程分析 | 精选栏目结构图谱 |
| 第 12 课 | 爆文模式提取与规则抽象 | 新版写作规则集 |
| 第 13 课 | `writing-template.md` 自动重写机制 | 知识库自动更新脚本 |
| 第 14 课 | Skill 自我升级闭环 | 端到端自进化管线 |
| 第 15 课 | 完整集成测试与稳定性验证 | v2.0 稳定版发布 |

**闭环学习机制设计：**

```
┌────────────────────────────────────────────────────────────┐
│  抓取精选栏目 → 逆向分析 → 提取模式 → 抽象规则 → 更新知识库  │
│       ↑                                              │      │
│       └──────────── 反馈循环（A/B 验证）←──────────────┘      │
└────────────────────────────────────────────────────────────┘
```

通过这一机制，系统将具备持续自我进化的能力——每次分析精选爆文后，自动将新发现的写作模式、标题公式、情绪曲线注入 `writing-template.md`，使后续文章质量持续提升。

---

## 附录：快速开始 Checklist

### 首次使用

- [ ] 确保已安装 Node.js（v16+）
- [ ] 在项目根目录创建 `.env` 文件并填入 `TAVILY_API_KEY`
- [ ] 运行 `node scripts/validate_skill.js` 确认项目完整性
- [ ] 确认项目内 `output/` 目录可写（Word 文档默认输出到 `output/`，由 `path.join(ROOT_DIR, 'output')` 动态解析）

### 日常写作

- [ ] 启动后台监控：`/loop 1h node scripts/monitor_hots.js`
- [ ] 收到状态码 3 告警后，自动触发 `/goal node scripts/orchestrator.js --resume`
- [ ] 手动写作：`node scripts/orchestrator.js <url>` 或 `--hot` 或 `--long`
- [ ] 生成 Word：`node scripts/md_to_json.js article.md article_input.json && node scripts/gen_docx_v5.js article_input.json`
- [ ] 审计 Word：`node scripts/audit_docx.js`

### 关键数值速查

| 常量 | 值 | 来源 |
|------|-----|------|
| 标题最佳字数 | 23-28 字 | SKILL.md |
| 每段最大字数 | 80 字 | SKILL.md |
| 每钩子间隔 | 500 字 | SKILL.md |
| Agent #2 超时 | 30 秒 | SKILL.md |
| 标题缓存 TTL | 24 小时 | SKILL.md |
| AI 语义指纹红线 | 72% | agent-4-quality.md |
| 抄袭相似度红线 | 40% | agent-4-quality.md |
| 写作模板版本 | v2.6 | writing-template.md |
| 连续失败熔断阈值 | 5 次 | extract_douyin_hots.js |
| 单日累计限额 | 10 次 | extract_douyin_hots.js |
| 熔断退出码 | 5 | extract_douyin_hots.js |
| 监控告警退出码 | 3 | monitor_hots.js |
| 热度狂飙阈值 | 1,000,000 | monitor_hots.js |
| 配图数量 | 4-5 张 Unsplash | SKILL.md |
| 互动话术类型 | 5 种 | SKILL.md |
| 黄金窗口 | 发布后 30 分钟 | SKILL.md |
| 目标评论数 | 前 15 分钟 ≥ 5 条 | SKILL.md |
| 切换标题上限 | 24h 内最多 2 次 | SKILL.md |

---

## 附录：5 种互动话术模板

| 类型 | 模板示例 |
|------|---------|
| 开放两难 | "你觉得 A 还是 B？评论区说说你的选择" |
| 经验召唤 | "有没有人遇到过类似的情况？" |
| 认知挑战 | "知道为什么吗？答案可能出乎你意料" |
| 预测押注 | "猜猜接下来会发生什么？" |
| 补充召唤 | "你还知道哪些？评论区补充" |

---

## 附录：概念拆解对照表（写前必扫）

| 模糊词 | 替换为 |
|--------|--------|
| 认知 | "以前不知道，现在知道了" |
| 底层逻辑 | "最根本的原因是" |
| 赋能 | "让……有能力做……" |
| 思维模型 | "看问题的方法" |
| 赛道 | "方向" |
| 共鸣 | "说到心坎里了" |
| 格局 | 删掉，直接说 |
| 本质上是 | "说白了就是" |

---

> **jrtt-skill-pack v3.0** — 10 选 1 选题 · 防幻觉信源透明打印 · 100% 可移植（零绝对路径依赖）。
> 本系统由 Claude Code (OWL) 辅助生成与维护。

---

*最后更新：2026-06-26*
