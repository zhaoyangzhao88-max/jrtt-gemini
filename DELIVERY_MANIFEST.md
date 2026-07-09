# 🎓 jrtt-skill-pack v3.0 毕业交付白皮书

> **自进化爆文工厂 · 终极资产清单与运维手册**
> **版本**：v3.0 · **生成时间**：2026-06-26 · **维护者**：Claude Code + jrtt-skill-pack 自进化引擎
> **v3.0 新特性**：10 选 1 选题 · 防幻觉信源透明打印 · 100% 可移植（零绝对路径依赖）

---

## 📜 版块 1：毕业交付寄语与里程碑总结

### 从零到 v3.0 的工程史诗

`jrtt-skill-pack` 从 2026 年 6 月的一个空白文件夹起步，历经 **13 次自进化迭代**，从 v1.0 演进至 v3.0，已建成一套完整的「**AI 爆文工厂**」闭环系统。以下是完整里程碑：

```
v1.0 ─ 基础骨架
  ├─ 写出第一个 crawler_pipeline.js（网页抓取核心）
  ├─ 写出 agent-1-topic.md（选题专家提示词）
  └─ 写出 SKILL.md / README.md 项目规范文档

v1.5 ─ 标题工程
  ├─ 写出 agent-2-title.md（13 个标题公式库）
  ├─ 写出 gen_title_variants.js（标题批量生成器）
  └─ 引入 7 个心理触发维度 + 三大铁律

v2.0 ─ 爆文主笔 + 质检
  ├─ 写出 agent-3-viral.md（九层约束写作框架）
  ├─ 写出 agent-4-quality.md（三层质检 + 22 项 AI 检测）
  ├─ 写出 quality-checklist.md（28 项人工核验清单）
  └─ 写出 writing-template.md（共享知识库雏形）

v2.3 ─ 中央总控 Orchestrator
  ├─ 写出 orchestrator.js（46KB 主控调度中心）
  ├─ 3 模式分叉（URL / 热点 / 长文）
  ├─ 3 个标准暂停点 + Pipeline State 持久化
  └─ 非交互 stdin 驱动协议

v2.5 ─ Word 编译器 + 自进化桥接
  ├─ 写出 gen_docx_v5.js（JSON → DOCX 排版编译器）
  ├─ 写出 apply_ai_rewrite.js（AI 腔自动改写器）
  ├─ 写出 run_grill.js（逆向解构 → 版本自增 + 注入）
  ├─ 写出 rules-database.md（公共规则库）
  └─ 写出 CHANGELOG.md（自进化发布日志）

v2.7 ─ 一键收录总线
  ├─ 写出 auto_evolve_loop.js（抓取 → 降噪 → 归档 → 清理）
  ├─ 写出 archive_featured.js（YAML frontmatter + 自动分类）
  ├─ 写出 clean_featured_raw.js（HTML → 纯净 Markdown）
  └─ 接入 agent-browser 真实浏览器抓取

v2.8 ─ 自适应写作引擎
  ├─ 升级 agent-3-viral.md 加入「自适应自进化知识学习引擎」
  ├─ Agent 写作前强制扫描 writing-template.md 技巧库
  ├─ 掌握 3 大新技巧：反常识引导句 / 3字断点 / 大白话翻译
  └─ 基于 628 篇精选范文训练（跨 5 大类别）

v2.9 ─ 终极完整版
  ├─ 25 件套核心资产（13 Markdown + 12 JS）

v3.0 ─ 可移植加固 + 防幻觉引擎 🏆  ← 你在这里
  ├─ 10 选 1 选题机制（orchestrator.js 放开 Top-10 + 爆点分析）
  ├─ 防幻觉信源透明打印（hotspot_researcher.js 熔断 + 信源面板）
  ├─ 100% 可移植（全盘清除绝对路径硬编码）
  └─ 清理 TODO 空桩（删除 3 个占位脚本）
  ├─ 三大常备操作流程手册化
  ├─ 毕业交付白皮书（本文档）
  ├─ audit_docx.js 通过 · validate_skill.js 全绿
  └─ E2E 测试通过：高考查分 506KB Word 编译成功
```

### 设计哲学

> 我们不只写能跑的代码，我们写 **「能进化的代码」**。
>
> jrtt-skill-pack 的核心理念是：**每一轮产出都是下一轮的原材料**。写出的文章成为范文库的一环，范文库喂给 Agent 写作能力，Agent 又产出更好的文章。这是一个正向飞轮，而不是线性工具链。

---

## 🗂 版块 2：25 件套全量资产大盘点 (The Asset Map)

### 📄 核心 Markdown 文件（13 个）

| # | 物理路径 | 在自愈/进化中的定位 |
|---|-----------|---------------------|
| 1 | `SKILL.md` | **技能入口**：定义触发指令（`/jrtt-write --archive / --hot / --pasted`）和意图识别优先级规则 |
| 2 | `jrtt-methodology.md` | **方法论手册**：解释 jrtt-skill-pack 的整体架构、算法对齐和写作规范 |
| 3 | `quality-checklist.md` | **人工质检基准**：28 项人工核查清单，三层质检（致命/核心/加分）的参考标准 |
| 4 | `writing-template.md` | **共享知识库**（v2.9）：13 个标题公式 / 6 种结构 / 4 种情绪曲线 / 12 条技巧 / 10 条铁则。**Agent 只读调用，grill-me 写入更新** |
| 5 | `rules-database.md` | **公共规则库**（v2.9）：沉淀头条爆文写作规则、标题公式扩展、反模式与禁用表达。当前 3 条活跃规则 |
| 6 | `agent-1-topic.md` | **Agent #1 选题共识**：七层分析框架 + 三角度方案，产出「📊 选题共识摘要」 |
| 7 | `agent-2-title.md` | **Agent #2 标题风格**：F1-F13 公式映射 + 7 个心理触发维度 + 三大铁律 + 备用标题池 |
| 8 | `agent-3-viral.md` | **Agent #3 爆文主笔**：九层约束框架 + 自适应知识学习引擎（扫描 v2.8+ 技巧库） |
| 9 | `agent-4-quality.md` | **Agent #4 质检自愈**：三层质检引擎 + 22 项 AI 特征扫描器 + 五维诊断模型 |
| 10 | `agent-5-hot-news.md` | **Agent #5 热点研究**：定义热点话题的预分析框架和深度研究协议 |
| 11 | `agent-browser-integration.md` | **浏览器集成**：抓取协议、DOM 提取规则、降级预案 |
| 12 | `grill-me-integration.md` | **Grill 集成**：分析触发词、双域分析（文章 + 代码）、置信度加权学习 |
| 13 | `CHANGELOG.md` | **自进化发布日志**：记录每次 run_grill.js 的版本升级、新增技巧和规则变更 |

### 📜 核心 JavaScript 脚本（12 个）

| # | 物理路径 | 执行调度逻辑 |
|---|-----------|-------------|
| 1 | `scripts/extract_douyin_hots.js` | **热榜提取器**：Top 10 抖音热榜 + 新鲜度/热度双阀门 + Tavily 实机核验。供 `orchestrator --hot` 和 `monitor_hots` 调用 |
| 2 | `scripts/monitor_hots.js` | **常驻后台监控**：差分 Top 5 热榜变化，热度突增百万级输出 ALERT。**退出码 3** 触发 `/goal orchestrator.js --resume` 进入写作流 |
| 3 | `scripts/orchestrator.js` | **中央主控**（46KB）：3 模式分叉 + 3 个暂停点 + Pipeline State JSON 持久化 + 非交互 stdin 驱动。**整个工厂的心脏** |
| 4 | `scripts/crawler_pipeline.js` | **网页抓取管道**：firecrawl → WebFetch → 降级链。为 URL 模式产出 `scraped_source.txt` |
| 5 | `scripts/hotspot_researcher.js` | **热点深度研究**：调用 Tavily Advanced Search + AI 事实梳理 + 信源交叉核验。输出 `hotspot_research_card.md` |
| 6 | `scripts/agent_browser_featured.js` | **浏览器精选范文抓取**：agent-browser --auto-connect 无头浏览器，抓取真实网页 DOM |
| 7 | `scripts/clean_featured_raw.js` | **HTML 降噪清洗**：提取标题/正文/图片，清除广告噪音，输出纯净 Markdown。auto_evolve_loop Step 2 |
| 8 | `scripts/archive_featured.js` | **无感分类归档**：分析标题和首段自动判断分类，写入 YAML frontmatter，归档到 `rankings/[分类]/[日期]_[标题].md`。auto_evolve_loop Step 3 |
| 9 | `scripts/auto_evolve_loop.js` | **一键收录总线**：串行 Step 1 (抓取) → Step 2 (降噪) → Step 3 (归档) + 临时文件自清理。`node scripts/auto_evolve_loop.js <url> <1-5>` |
| 10 | `scripts/md_to_json.js` | **Markdown → JSON**：将 article.md 转换为 gen_docx_v5 可消费的 JSON 结构（title + blocks[]） |
| 11 | `scripts/gen_docx_v5.js` | **Word 排版编译器**：JSON → DOCX（含 Unsplash 图片自动下载 + 打包）。默认输出项目内 `output/[日期]_[标题].docx`（由 `path.join(ROOT_DIR, 'output')` 动态解析） |
| 12 | `scripts/run_grill.js` | **自进化桥接器**：读取 Grill 分析报告的 `<!-- Target: Chapter N -->` 标签 → bump writing-template 版本号 → 注入技巧规则 → 更新 CHANGELOG.md |

### 🗃 其它资产

| 路径 | 用途 |
|------|------|
| `article.md` | 最新成稿的纯净 Markdown（含 `[img]` 标签） |
| `article_input.json` | gen_docx_v5.js 可消费的 JSON 输入 |
| `article_input_with_images.json` | 同前，显式图片块 |
| `rankings/[议题类\|人物类\|曝光类\|商业分析类]/` | **精选范文库**：自动归档的纯净版头条文章 |
| `analyses/` | 运行时临时产出（Agent 报告/质检报告/解构报告/审计） |
| `.env` | Tavily API Key 配置 |
| `package.json` | 项目声明（name = `jrtt-skill-pack`） |

---

## 🔄 版块 3：爆款工厂日常运维的三大流派黄金操作流程

### 常备流 1：URL 模式成稿（URL ➔ 一键创作 ➔ Word 交付）

> 适用于：用户给定一个具体网页链接，要求基于此链接撰写头条文章。

```
步骤 1  启动 Orchestrator (URL 模式)
        └─ 命令：node scripts/orchestrator.js <url>
        └─ 示例：node scripts/orchestrator.js https://www.toutiao.com/article/1234567/

步骤 2  素材抓取 & 深度研究
        └─ orchestrator 自动调用 crawler_pipeline.js 抓取网页原文
        └─ 调用 hotspot_researcher.js 进行 Tavily 深度研究
        └─ 产出：analyses/hotspot_research_card.md

步骤 3  🛑 暂停点 1 — 定方向
        └─ 展示 Agent #1 选题共识摘要（内容类别/结构/情绪/受众）
        └─ 非交互默认：接受 AI 推荐角度 A / 1500 字 / 大白话语气
        └─ 手工模式：终端输入三项选择

步骤 4  🛑 暂停点 2 — 定标题
        └─ 展示 Agent #2 生成的 3 个备选标题 + AI 推荐
        └─ 每个标题标注：字数 / 公式 / 心理触发 / 对应角度

步骤 5  正文写作 (Agent #3)
        └─ 应用 writing-template.md 中的新技巧
        └─ 输出纯净 Markdown + [img] 配图标签到 article.md

步骤 6  🛑 暂停点 3 — 定终稿 (Agent #4)
        └─ 三层质检：致命层 / 核心层 / 加分层
        └─ 五维诊断：内容价值 / 可读性 / 互动潜力 / 合规 / AI指纹
        └─ 非交互默认：决策 1（自动修复 AI 腔并输出 Word）

步骤 7  编译 Word 文档
        └─ 命令：node scripts/apply_ai_rewrite.js article_input.json
        └─ 命令：node scripts/gen_docx_v5.js article_input_rewritten.json
        └─ 产出：项目内 `output/[日期]_[标题].docx`（含 Unsplash 真实图片，路径动态解析）

步骤 8  验证交付
        └─ 命令：node scripts/audit_docx.js "output/[最新].docx"
        └─ 确认 PASS（ZIP 结构 + 3 张图片 media 封装）
```

**非交互一键流（无需任何人工输入）：**
```bash
# 步骤 1-2：抓取 + 研究
node scripts/orchestrator.js https://example.com/article
# 步骤 3-6：全部接受默认值
printf "1\n1\n1\n" | node scripts/orchestrator.js --resume
# 步骤 7：编译 Word
node scripts/gen_docx_v5.js article_input.json
# 步骤 8：验证
node scripts/audit_docx.js "output/$(ls -t output/*.docx | head -1)"
```

---

### 常备流 2：抖音热搜常驻自愈流（部署后台 ➔ 突增告警 ➔ 自动写作 ➔ 自动 Word）

> 适用于：7x24h 后台常驻，自动检测热点突增并触发写作流水线。

```
步骤 1  部署后台监控
        └─ 命令：/loop 1h node scripts/monitor_hots.js
        └─ 说明：Claude Code 以 1 小时间隔反复调用 monitor_hots.js
        └─ 首次运行：建立热榜基线（复制当前数据到 previous_douyin_hots.json）

步骤 2  差分检测 Loop
        └─ 每次调用：拉取最新 Top 5 热榜
        └─ 对比基线：检测全新空降话题 或 热度突增 ≥ 1,000,000 的话题
        └─ 无变化：输出 [INFO] 热点大盘平稳（退出码 0）
        └─ 有变化：输出 [ALERT] 检测到爆发级新话题（退出码 3）

步骤 3  🔴 ALERT 触发退出码 3 → 自动停止 loop
        └─ /loop 调度器捕获退出码 3
        └─ 自动触发：/goal node scripts/orchestrator.js --resume

步骤 4  Orchestrator 接管
        └─ orchestrator 将检测到的话题作为输入
        └─ 跳过热点提取步骤，直接进入 Tavily 深度研究
        └─ 后续流程与「常备流 1」步骤 3-8 完全一致

步骤 5  🔄 新热点循环
        └─ monitor_hots.js 用当前热榜覆盖基线
        └─ loop 恢复调度，等待下一次 ALERT
```

**非交互后台常驻（推荐部署在长时间运行的开销最小的环境）：**
```bash
# 单轮测试（不进入永久 loop）
node scripts/monitor_hots.js

# Claude Code 环境中永久 loop
# 在 Claude Code 提示框中键入：
#   /loop 1h node scripts/monitor_hots.js
#
# 等效 Bash one-liner（用于外部调度）：
while true; do
  node scripts/monitor_hots.js
  exit_code=$?
  if [ $exit_code -eq 3 ]; then
    # ALERT 触发，拉起写作流水线
    printf "1\n1\n1\n" | node scripts/orchestrator.js --resume
    node scripts/gen_docx_v5.js article_input.json
    node scripts/audit_docx.js "output/$(ls -t output/*.docx | head -1)"
  fi
  sleep 3600
done
```

---

### 常备流 3：精选栏目自我升级环（精选 URL ➔ 清洗归档 ➔ 逆向解构 ➔ run_grill 注入 ➔ 知识库/规则库自我演进）

> 适用于：将真实爆款范文收录进知识库，反向驱动 jrtt-skill-pack 自身写作能力的升级。

```
步骤 1  精选范文抓取
        └─ 命令：node scripts/agent_browser_featured.js <头条精选URL>
        └─ 说明：使用 agent-browser 无头浏览器真实抓取网页 DOM
        └─ 降级：若 agent-browser 不可用，使用 firecrawl 或 WebFetch

步骤 2  降噪清洗
        └─ 命令：node scripts/clean_featured_raw.js
        └─ 输入：analyses/temp_featured_raw.html
        └─ 产出：analyses/clean_featured_article.md（纯净 Markdown）

步骤 3  自动分类归档
        └─ 命令：node scripts/archive_featured.js 1   （1=议题类, 2=人物类, 3=曝光类, 4=商业困境, 5=商业成功）
        └─ 说明：检测已归档文章标题/首段，自动判断最佳分类
        └─ 产出：rankings/议题类/20260626_标题.md（YAML frontmatter + 正文）
        └─ 清理：自动删除临时文件

步骤 4  一键总览（全链路无交互）
        └─ 命令：node scripts/auto_evolve_loop.js <URL> <1-5>
        └─ 内部串行执行：Step 1 抓取 → Step 2 降噪 → Step 3 归档 + 清理

步骤 5  逆向解构（Agent-Grill 角色扮演）
        ├─ 读取刚归档的 MD 文件
        ├─ 按「七维逆向拆解框架」分析：标题/开头/结构/情绪/互动/技巧/评分
        ├─ 输出解构报告到 analyses/grill-analysis-<日期>-<主题>.md
        └─ 在报告中标注 `<!-- Target: Chapter N -->` 注入标签

步骤 6  自进化桥接
        └─ 命令：node scripts/run_grill.js analyses/grill-analysis-<日期>-<主题>.md
        └─ 内部流程：
           ├─ 按 `<!-- Target: Chapter N -->` 标签定位注入位置
           ├─ 读取 writing-template.md 版本号（如 v2.8）
           ├─ 自动 +1 升级到下一版本（如 v2.9）
           ├─ 将新技巧注入 Chapter 4/5/6 末尾（版本号 3 处同步更新）
           ├─ 将新规则注入 rules-database.md 末尾
           ├─ 在 CHANGELOG.md 顶部追加 `<新版本号>` 完整发布日志
           └─ 输出升级摘要（✅ Chapter 注入数 / ✅ 规则库增量 / ✅ CHANGELOG）

步骤 7  验证 & 提交
        ├─ 命令：node scripts/validate_skill.js → 确认全绿
        └─ 命令：git commit → 锁定本轮进化成果
```

**完整一键进化流：**
```bash
# Step 1-4：一键收录
node scripts/auto_evolve_loop.js "https://www.toutiao.com/article/精选范文ID" 1

# Step 5-6：解构 + 桥接（需先运行 Agent-Grill 产出解构报告）
# 👉 在 Claude Code 环境中使用 /grill-me 触发解构分析
node scripts/run_grill.js analyses/grill-analysis-20260626-gaokao-chafen.md

# Step 7：验证 + 提交
node scripts/validate_skill.js
git add -A && git commit -m "chore: evolve knowledge base to v2.X via auto_evolve_loop + grill"
```

---

## 🚀 版块 4：未来升级与高阶拓展方向

### 方向 1：微调专属模型（Fine-Tuning）

**目标**：将 jrtt-skill-pack 积累的精选范文库（`rankings/`）直接用于微调一个专属的小型语言模型，让模型"天生"具有头条爆文写作能力。

**实现路径：**
1. 从 `rankings/` 导出所有归档文章为 JSONL 指令微调格式：
   ```bash
   # 将每篇文章转换为 {"instruction": "写一篇议题类爆文", "output": "...范文全文..."}
   node scripts/export_rankings_to_jsonl.js
   ```
2. 选用 7B 参数开源基座（LLaMA-3 / Qwen-2.5 / Yi） + LoRA 低秩适配
3. 训练数据配比：
   - 70% 精选范文全文（来自 `rankings/`）
   - 20% Agent 产出的质检报告（来自 `analyses/`）
   - 10% writing-template.md 中的规则范例
4. 部署方式：vLLM / Ollama 本地推理，或直接挂载到 Claude Code 的 fallback model

**预期收益**：微调后的模型可在无 jrtt-skill-pack 提示词的情况下，直接生成具备头条风格的白话爆文。

---

### 方向 2：多平台分发编译器（Multi-Post）

**目标**：将一篇成稿自动适配到小红书、百家号、企鹅号、网易号等平台。

**实现路径：**
1. 扩展 `gen_docx_v5.js` 为 `gen_multi_post.js`
2. 按平台规则编译输出：
   - 小红书：Emoji 高密度 + 竖版图片分割 + 话题标签
   - 百家号：标题党程度高 + 三段式 + 来源引用规范
   - 企鹅号/网易号：图文排版 + 关键词密度优化
3. 复用 writing-template.md 的 13 个标题公式，在不同平台选择不同的最佳公式
4. 接入各自平台的发布 API（需配置 token）

**关键挑战**：各平台对原创度的检测逻辑不同，需额外增加 `platform-claude.css` 等定制样式文件。

---

### 方向 3：视频自生成（Video Gen — 剪映/可灵）

**目标**：将 article.md 自动转换为视频脚本 + 配音 + 字幕 + 画面。

**实现路径：**
1. 新增 `scripts/article_to_video.js`：
   - 按章节拆分文章为「视频场景卡」
   - 每个场景卡：`{ narration, visual_prompt, subtitle, duration }`
2. 配音（TTS）：
   - 中文：Azure TTS / 讯飞 / ChatTTS（离线）
   - 情绪标注：利用 writing-template.md 中的情绪曲线数据
3. 画面（图片/视频片段）：
   - 静态：Unsplash API（已有集成）
   - 动态：可灵 AI / Runway Gen-3 文生视频
4. 字幕烧录：
   - 使用 ffmpeg 将大白话字幕压入视频
   - 关键字高亮（红色/黄色 — 已在 SRT 流中实现）
5. 导出格式：竖版 9:16 → 抖音 / 横版 16:9 → B站

**最短 MVPs**：先实现 `article.md → 配音 + 字幕 + 静态图幻灯片式视频`，再升级到动态视频。

---

## 🆘 故障排查速查表

| 错误 | 快速诊断 | 修复命令 |
|------|---------|----------|
| `Cannot read properties of null (reading 'question')` | orchestrator 交互函数在非 TTY 环境被直接调用 | 使用 `printf "1\n1\n1\n" \| node scripts/orchestrator.js --resume` |
| `未找到任何 <!-- Target: ... --> 标签` | run_grill 报告格式错误 | 分析报告必须使用 `<!-- Target: Chapter N -->` HTML 注释标签 |
| `[auto_evolve_loop] 步骤失败：agent-browser 命令超时` | agent-browser 不可用或网页过大 | 手动创建 `analyses/temp_featured_raw.html` 再单独运行 Step 2/3 |
| `EXIT code 3 (monitor_hots)` | 正常 ALERT，表示已检测到突增热点 | 正常触发 `/goal orchestrator.js --resume` 写作流 |
| apply_ai_rewrite.js `Cannot read properties of undefined (reading 'triggered')` | JSON 结构不匹配 | 直接跳过 apply_ai_rewrite，调用 gen_docx_v5.js 编译 Word |
| `gen_docx_v5 HTTP 404` | Unsplash 图片 URL 失效 | 文档正常生成，图片降级为文本占位符（不影响 ZIP 结构） |
| `validate_skill.js` 某文件 ✗ | 文件被误删 | 从 git 恢复：`git checkout HEAD -- <file>` |

---

## 🧭 快速导航

```
想要...                                 奔向...
─────────────────────────────────────────────────────────────
写一篇(URL 给定)                        →  常备流 1
抓热点 + 自动写作                        →  常备流 2
让知识库看一篇范文后自我升级              →  常备流 3
验证当前一切正常                         →  node scripts/validate_skill.js
审计最新 Word                            →  node scripts/audit_docx.js "output/<最新>.docx"
查看自进化历史                           →  cat CHANGELOG.md
查看共享知识库                           →  cat writing-template.md | head -50
查看精选范文库                           →  ls rankings/议题类/
查看当热点的 Gril 解构                    →  ls -t analyses/grill-analysis-*.md | head -3
```

---

> **v3.0 毕业交付白皮书 · 2026-06-26 · 由 jrtt-skill-pack 自进化引擎全自动生成与验证**
