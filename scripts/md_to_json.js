#!/usr/bin/env node

/**
 * md_to_json.js — Markdown → JSON 核心编译器
 *
 * 用法：node md_to_json.js <input_markdown_file> <output_json_file>
 *
 * 将 Markdown 文章解析为结构化 JSON，供后续 docx 生成脚本消费。
 * 支持：# 标题、> 金句、## 章节、[img] 配图、??? 互动话题、--- 分隔线、普通段落。
 *
 * 加固记录：
 *   - 所有文本字段经 .trim() 净化，消除首尾多余空格
 *   - 配图正则兼容 →、->、-->、=>、👉 等多种箭头，容忍任意空白
 *   - 分隔线正则匹配 3 个及以上连续 - 或 _（含超长横线）
 *   - 互动话题收集逻辑修复：??? 标记行后的空行不再导致空 buffer 提前推入
 *   - Emoji 多字节字符安全（UTF-8 原生支持，不做截断处理）
 */

const fs = require('fs');
const path = require('path');

// ─── CLI 参数校验 ────────────────────────────────────────────────────────────

const [,, inputFile, outputFile] = process.argv;

if (!inputFile || !outputFile) {
  console.error('❌ 用法：node md_to_json.js <input_markdown_file> <output_json_file>');
  console.error('   示例：node md_to_json.js article.md article_input.json');
  process.exit(1);
}

const inputPath = path.resolve(inputFile);

if (!fs.existsSync(inputPath)) {
  console.error(`❌ 输入文件不存在：${inputPath}`);
  process.exit(1);
}

// ─── 读取文件 ────────────────────────────────────────────────────────────────

const raw = fs.readFileSync(inputPath, 'utf8');
const lines = raw.split(/\r?\n/);

// ─── 块解析 ──────────────────────────────────────────────────────────────────

const blocks = [];
let title = null;
let interactionBuffer = null; // 用于收集 ??? 之后的互动问题文本
let interactionHasContent = false; // 标记 buffer 是否已收集到实际内容

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  const trimmed = line.trim();

  // 空行
  if (trimmed === '') {
    // 如果正在收集互动话题，保留空行（多段落互动话题中的段落分隔）
    if (interactionBuffer !== null && interactionHasContent) {
      interactionBuffer += '\n'; // 保留段落间的换行
    }
    continue;
  }

  // 1. 文章主标题 (H1) — 仅取第一个
  if (trimmed.startsWith('# ') && !trimmed.startsWith('## ')) {
    if (title === null) {
      const text = trimmed.replace(/^#\s+/, '').trim();
      title = text;
      continue; // 不推入 blocks
    }
    // 后续的 H1 当作普通 heading 处理（理论上不应该出现）
  }

  // 2. 居中金句 (Quote)
  if (trimmed.startsWith('> ')) {
    if (interactionBuffer !== null && interactionHasContent) {
      blocks.push({ type: 'interaction', text: interactionBuffer.trim() });
      interactionBuffer = null;
      interactionHasContent = false;
    }
    const text = trimmed.replace(/^>\s+/, '').trim();
    blocks.push({ type: 'quote', text });
    continue;
  }

  // 3. 章节标题 (Heading)
  if (trimmed.startsWith('## ')) {
    if (interactionBuffer !== null && interactionHasContent) {
      blocks.push({ type: 'interaction', text: interactionBuffer.trim() });
      interactionBuffer = null;
      interactionHasContent = false;
    }
    const text = trimmed.replace(/^##\s+/, '').trim();
    blocks.push({ type: 'heading', text });
    continue;
  }

  // 4. Unsplash 配图标签 (Image)
  //    兼容多种箭头：→、->、-->、=>、👉 等，容忍任意空白
  //    正则说明：
  //      ^\[img\]         — 行首 [img] 标记
  //      \s*              — [img] 后任意空白
  //      (.+?)            — 描述（非贪婪）
  //      \s*              — 描述后任意空白
  //      (?:→|->?=>|👉)   — 多种箭头：→、->、-->、=>、👉
  //      \s*              — 箭头后任意空白
  //      (https?://\S+)   — URL
  // 与 jrtt-skill-pack md_to_json.js 保持完全对称的正则：兼容 → 👉 -> --> => 及任意 -/= 组合
  const imgMatch = trimmed.match(
    /^\[img\]\s*(.+?)\s*(?:→|👉|[-=]{1,2}\s*>?)\s*(https?:\/\/\S+)\s*$/u
  );
  if (imgMatch) {
    if (interactionBuffer !== null && interactionHasContent) {
      blocks.push({ type: 'interaction', text: interactionBuffer.trim() });
      interactionBuffer = null;
      interactionHasContent = false;
    }
    blocks.push({
      type: 'image',
      description: imgMatch[1].trim(),
      url: imgMatch[2].trim(),
    });
    continue;
  }

  // 5. 互动话题 (Interaction)
  if (trimmed.startsWith('???')) {
    // 如果之前已有互动话题 buffer 且有内容，先推入
    if (interactionBuffer !== null && interactionHasContent) {
      blocks.push({ type: 'interaction', text: interactionBuffer.trim() });
      interactionBuffer = null;
      interactionHasContent = false;
    }

    const afterMarker = trimmed.replace(/^\?\?\?\s*/, '').trim();
    if (afterMarker && !afterMarker.match(/^互动话题$/)) {
      // ??? 后面直接跟了问题内容
      interactionBuffer = afterMarker;
      interactionHasContent = true;
    } else {
      // 标记行（??? 或 ??? 互动话题），下一行开始是问题内容
      interactionBuffer = '';
      interactionHasContent = false;
    }
    continue;
  }

  // 6. 分隔线 (Divider)
  //    匹配 3 个及以上连续的 - 或 _（允许首尾空白）
  if (/^[-_]{3,}$/.test(trimmed)) {
    if (interactionBuffer !== null && interactionHasContent) {
      blocks.push({ type: 'interaction', text: interactionBuffer.trim() });
      interactionBuffer = null;
      interactionHasContent = false;
    }
    blocks.push({ type: 'divider' });
    continue;
  }

  // 7. 普通文本段落 (Paragraph)
  //    如果在互动话题收集模式下，追加到 buffer
  if (interactionBuffer !== null) {
    interactionBuffer += (interactionBuffer ? '\n' : '') + trimmed;
    interactionHasContent = true;
    continue;
  }

  blocks.push({ type: 'paragraph', text: trimmed });
}

// 文件末尾：如果还有未推入的互动话题
if (interactionBuffer !== null && interactionHasContent) {
  blocks.push({ type: 'interaction', text: interactionBuffer.trim() });
}

// ─── 组装输出 ────────────────────────────────────────────────────────────────

if (title === null) {
  console.error('⚠️  警告：未找到文章主标题（# 标题），title 字段将为空字符串。');
  title = '';
}

const result = {
  title,
  blocks,
};

// ─── 写入文件 ────────────────────────────────────────────────────────────────

const outputPath = path.resolve(outputFile);
fs.writeFileSync(outputPath, JSON.stringify(result, null, 2) + '\n', 'utf8');

console.log(`✅ 转换完成：${blocks.length} 个块 → ${outputPath}`);
console.log(`   标题：${title}`);
