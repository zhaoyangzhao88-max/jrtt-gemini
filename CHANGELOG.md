# 今日头条爆文工厂自进化发布日志 (CHANGELOG.md)

## [v3.0] - 2026-06-26

### 🔧 工程加固（100% 可移植性）
- 全盘清除 `C:/Users/DELL/.agents/skills/jrtt-skill-pack` 与 `E:/VSCODE/文章/` 绝对路径硬编码
- 所有路径统一通过 `path.join(__dirname, '..')` 动态解析，项目可拷到任意目录独立运行
- Word 默认输出目录改为项目内 `output/`

### 🧹 清理 TODO 空桩
- 物理删除 `scripts/extract_hots.js`、`scripts/tavily_fetch.js`、`scripts/parse_hots.js`
- `validate_skill.js` 同步移除对应验证项

### 🔥 10 选 1 选题机制
- `orchestrator.js` 放开 Top-3 截断，展示 Top 10 并通过 Tavily 核验
- 终端高亮打印序号 / 真实热度值 / 头条受众爆点分析，readline 支持 1–10 选择

### 🛡️ 防幻觉信源引擎
- `hotspot_researcher.js`：Tavily 无结果时红色报错 + exit(1) 熔断，拒绝空载生成
- 写作前终端高亮打印 3 个真实信源（标题/URL/Snippet）
- `agent-3-viral.md` 注入"绝对接地"红线，`agent-4-quality.md` 致命层新增 D6 虚假事实检查

### 📚 文档对齐
- SKILL.md / README.md / DELIVERY_MANIFEST.md 统一标注 v3.0 + 10 选 1 + 防幻觉信源透明打印

---

## [v2.9] - 2026-06-25

### 📚 知识库升级技巧

- **揪心卡点段（A 五段论扩展）** → 注入Chapter 4
- **C 型 V 型 扩展规则（波谷波峰定位）** → 注入Chapter 5
- **3字断点密度升级 + 揪心卡点技巧定义** → 注入Chapter 6
- **新增标题公式 F19：半半对半式** → 注入Chapter undefined

### 📐 规则库升级公式

- 本次无规则库变更

---


## [v2.8] - 2026-06-25

### 📚 知识库升级技巧

- **建议 4：「更魔幻的是」反常识引导句** → 注入Chapter 4
- **建议 5：「3 字断点」密度强化版（含「插入式打断」+「双短句叠加」）** → 注入Chapter 5
- **建议 6：「大白话翻译」扩展对照表（特朗普范文补充）** → 注入Chapter 6

### 📐 规则库升级公式

- 本次无规则库变更

---

