# jrtt-skill-pack 文件地图与依赖图

> 本文件帮助 AI 模型快速定位需要阅读的文件，理解文件间的依赖关系，确定最佳阅读顺序。

---

## 一、完整文件清单

### 根目录（核心文件）

| 文件 | 行数 | 用途 | 优先级 |
|------|------|------|--------|
| `SKILL.md` | ~800 | **主入口文件**，定义全部架构、流程、规则 | ⭐⭐⭐ 必读 |
| `agent-1-topic.md` | ~300 | Agent #1：选题共识，七层分析+三角度方案 | ⭐⭐⭐ 必读 |
| `agent-2-title.md` | ~400 | Agent #2：标题风格，联网采集+17维规则+12公式 | ⭐⭐⭐ 必读 |
| `agent-3-viral.md` | ~300 | Agent #3：爆文规则，九层约束框架 | ⭐⭐⭐ 必读 |
| `agent-4-quality.md` | ~350 | Agent #4：质检标准，三层质检+修复机制 | ⭐⭐⭐ 必读 |
| `agent-5-hot-news.md` | ~400 | Agent #5：热点发现，12路采集+竞品分析 | ⭐⭐ 热点模式必读 |
| `rules-database.md` | ~250 | 公共规则：17维标题金字塔+12公式+22AI特征+概念拆解 | ⭐⭐⭐ 必读 |
| `writing-template.md` | ~500 | 共享知识库（grill-me可写）：13公式+6结构+8开头+4情绪+6结尾 | ⭐⭐⭐ 必读 |
| `quality-checklist.md` | ~200 | 五维诊断+22AI检测+三层质检合一清单 | ⭐⭐ 参考 |
| `grill-me-integration.md` | ~150 | grill-me ↔ jrtt-skill-pack 双向桥接协议 | ⭐⭐ 有grill-me时读 |
| `agent-browser-integration.md` | ~100 | agent-browser CLI 集成指南 | ⭐⭐ 链路A抓取时读 |
| `jrtt-methodology.md` | ~700 | 方法论文档（扩展参考，非核心流程） | ⭐ 可选 |

### scripts/ 目录（工具脚本）

| 文件 | 用途 | 优先级 |
|------|------|--------|
| `gen_docx_v5.js` | DOCX 生成主脚本（v5版本，**使用此版本**） | ⭐⭐⭐ |
| `gen_docx.js` | 备用 DOCX 生成脚本 | ⭐ |
| `gen_docx_fast.js` | 快速 DOCX 生成（牺牲功能换速度） | ⭐ |
| `gen_docx_template.js` | 模板-based DOCX 生成 | ⭐ |
| `md_to_json.js` | Markdown → JSON 转换 | ⭐⭐⭐ |
| `benchmark_docx.js` | DOCX 生成基准测试 | ⭐ |
| `validate_skill.js` | 技能验证脚本 | ⭐ |
| `tavily_fetch.js` | Tavily API 抓取工具 | ⭐⭐ |
| `extract_hots.js` | 热点提取工具 | ⭐⭐ |
| `parse_hots.js` | 热点解析工具 | ⭐⭐ |
| `template.docx` | DOCX 模板文件 | ⭐ |
| `node_modules/` | Node.js 依赖（docx, jszip 等） | — |
| `imgs/` | 文章配图存储目录 | ⭐⭐⭐ |
| `rankings/` | 排行榜爬虫目录 | ⭐ |

### 数据与缓存目录

| 目录/文件 | 用途 |
|-----------|------|
| `.firecrawl/` | 热榜缓存 + 标题缓存 |
| `.firecrawl/titles/` | 标题缓存（24h TTL，跨会话复用） |
| `analyses/` | grill-me 分析报告目录 |
| `article.md` | 当前正在编写的文章（写作过程中实时更新） |

---

## 二、文件依赖关系图

```
SKILL.md（主入口）
 ├──→ agent-1-topic.md（Agent #1 选题共识）
 │      └──→ writing-template.md（第1/3/4/5/6章：类别验证+结构+情绪+结尾）
 │
 ├──→ agent-2-title.md（Agent #2 标题风格）
 │      ├──→ rules-database.md（17维标题金字塔 + 12标题公式）
 │      └──→ writing-template.md（第2章：标题公式卡）
 │
 ├──→ agent-3-viral.md（Agent #3 爆文规则）
 │      ├──→ rules-database.md（7层爆文规则 + 概念拆解对照表）
 │      └──→ writing-template.md（第3-6/9-11章：结构+情绪+数据+技巧）
 │
 ├──→ agent-4-quality.md（Agent #4 质检标准）
 │      ├──→ rules-database.md（22项AI检测特征）
 │      └──→ writing-template.md（第5/6/7/8章：类型感知质检）
 │
 ├──→ agent-5-hot-news.md（Agent #5 热点发现）
 │      └──→ agent-browser-integration.md（链路A抓取指南）
 │
 ├──→ rules-database.md（公共规则数据）
 │      └──→ 被 Agent #2/#3/#4 引用
 │
 ├──→ writing-template.md（共享知识库）
 │      ├──→ 被所有 Agent 引用（只读）
 │      └──→ grill-me 可写入更新
 │
 ├──→ quality-checklist.md（质检清单）
 │      └──→ 引用 rules-database.md 的 22 项 AI 特征
 │
 └──→ grill-me-integration.md（桥接协议）
        ├──→ writing-template.md（共享读写）
        └──→ analyses/（grill-me 输出目录）
```

---

## 三、推荐阅读顺序

### 场景 A：完整理解整个技能

```
1. SKILL.md                    ← 先读这个，了解全貌
2. rules-database.md           ← 理解标题规则、AI特征、概念拆解
3. writing-template.md         ← 理解写作模板、公式、结构
4. agent-1-topic.md            ← 理解选题共识流程
5. agent-2-title.md            ← 理解标题生成流程
6. agent-3-viral.md            ← 理解爆文规则约束
7. agent-4-quality.md          ← 理解质检标准
8. agent-5-hot-news.md         ← 理解热点发现流程（如需要）
9. grill-me-integration.md     ← 理解桥接协议（如需要）
```

### 场景 B：执行写作任务时

```
1. SKILL.md（快速浏览，确认流程）
2. 根据当前阶段读取对应 Agent 文件：
   - 选题阶段 → agent-1-topic.md + writing-template.md 第1章
   - 标题阶段 → agent-2-title.md + rules-database.md
   - 写作阶段 → agent-3-viral.md + writing-template.md 第2-12章
   - 质检阶段 → agent-4-quality.md + quality-checklist.md
   - 热点模式 → agent-5-hot-news.md
3. scripts/gen_docx_v5.js（生成最终文档时）
```

### 场景 C：优化/调试技能时

```
1. SKILL.md（理解设计意图）
2. 定位需要修改的 Agent 文件
3. 检查依赖文件（rules-database.md / writing-template.md）
4. 修改后验证一致性（数字、阈值、文件名是否匹配）
```

---

## 四、关键常量速查

| 常量 | 值 | 来源 |
|------|-----|------|
| 标题最佳字数 | 23-28 字 | SKILL.md §五、Step 5b |
| 每段最大字数 | 80 字 | SKILL.md §五、Step 6 |
| 每钩子间隔 | 500 字 | SKILL.md §五、Step 6 |
| Agent #2 超时 | 30 秒 | SKILL.md §五、Step 5a |
| 标题缓存 TTL | 24 小时 | SKILL.md §五、Step 5a |
| AI 语义指纹红线 | 72% | agent-4-quality.md |
| 抄袭相似度红线 | 40% | agent-4-quality.md |
| 写作模板版本 | v2.6 | writing-template.md |
| 输出路径 | `E:/VSCODE/文章/YYYYMMDD_标题.docx` | SKILL.md §五、Step 11 |
| 配图数量 | 4-5 张 Unsplash | SKILL.md §五、Step 10a |
| 互动话术类型 | 5 种（开放两难/经验召唤/认知挑战/预测押注/补充召唤） | SKILL.md §五、Step 9c |
| 黄金窗口 | 发布后 30 分钟 | SKILL.md §五、Step 9c |
| 目标评论数 | 前 15 分钟 ≥ 5 条 | SKILL.md §五、Step 9c |
| 切换标题上限 | 24h 内最多 2 次 | SKILL.md §五、Step 6 |
| 情绪曲线类型 | 4 种（A/B/C/D） | writing-template.md 第五章 |
| 结构模板 | 6 种（A-F） | writing-template.md 第三章 |
| 标题公式 | 13 个（F1-F13） | rules-database.md §三 |
| AI 检测特征 | 22 个（4强+10中+3弱） | rules-database.md §四 |
| 概念拆解词 | 8 个 | rules-database.md §五 |
| 暂停点 | 3 个（定方向/定标题/定终稿） | SKILL.md §模式判定 |
