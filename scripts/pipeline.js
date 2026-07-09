#!/usr/bin/env node

/**
 * pipeline.js — 今日头条爆文一键编排 Pipeline
 *
 * 用法：node pipeline.js <input_markdown_file>
 *
 * 端到端流水线：
 *   Step 1: md_to_json.js        — Markdown → 结构化 JSON
 *   Step 2: gen_title_variants.js — 生成备选标题
 *   Step 3: gen_quality_report.js — 质检报告
 *   Step 4: apply_ai_rewrite.js   — AI 腔改写
 *   Step 5: gen_docx_v5.js        — 生成 .docx（原始版）
 *   Step 6: gen_docx_v5.js        — 生成 .docx（改写版）
 *
 * 输出：
 *   article_input.json           — 结构化 JSON
 *   title_variants.json          — 备选标题
 *   analyses/quality-report.md   — 质检报告
 *   analyses/ai-rewrite-report.md — 改写报告
 *   article_input_rewritten.json — 改写后 JSON
 *   output/YYYYMMDD_标题.docx — 最终文档（由 gen_docx_v5.js 动态解析输出目录）
 */

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

// ─── CLI ──────────────────────────────────────────────────────────────────────

const [,, inputFile] = process.argv;

if (!inputFile) {
  console.error('❌ 用法：node pipeline.js <input_markdown_file>');
  console.error('   示例：node pipeline.js article.md');
  process.exit(1);
}

const inputPath = path.resolve(inputFile);
if (!fs.existsSync(inputPath)) {
  console.error(`❌ 文件不存在：${inputPath}`);
  process.exit(1);
}

const scriptsDir = path.join(__dirname);
const articleInputJson = path.join(__dirname, '..', 'article_input.json');
const articleRewrittenJson = path.join(__dirname, '..', 'article_input_rewritten.json');

// ─── 执行器 ───────────────────────────────────────────────────────────────────

function runStep(stepNum, total, name, cmd) {
  console.log('');
  console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
  console.log(`📌 Step ${stepNum}/${total}: ${name}`);
  console.log(`   $ ${cmd}`);
  console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
  try {
    const output = execSync(cmd, {
      cwd: path.join(__dirname, '..'),
      encoding: 'utf8',
      stdio: 'pipe',
      timeout: 120000,
    });
    if (output.trim()) console.log(output);
    console.log(`   ✅ 完成`);
    return true;
  } catch (err) {
    console.error(`   ❌ 失败：${err.message}`);
    if (err.stderr) console.error(err.stderr);
    return false;
  }
}

// ─── 主流程 ───────────────────────────────────────────────────────────────────

console.log('');
console.log('🚀 今日头条爆文一键编排 Pipeline');
console.log('══════════════════════════════════════');
console.log(`📄 输入：${inputPath}`);
console.log(`⏰ 开始：${new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}`);

const startTime = Date.now();
let failed = false;

// Step 1: Markdown → JSON
if (!runStep(1, 6, 'Markdown → 结构化 JSON', `node "${path.join(scriptsDir, 'md_to_json.js')}" "${inputPath}" "${articleInputJson}"`)) {
  failed = true;
}

// Step 2: 生成备选标题
if (!failed && !runStep(2, 6, '生成备选标题', `node "${path.join(scriptsDir, 'gen_title_variants.js')}" "${articleInputJson}"`)) {
  failed = true;
}

// Step 3: 质检报告
if (!failed && !runStep(3, 6, '质检报告', `node "${path.join(scriptsDir, 'gen_quality_report.js')}" "${articleInputJson}"`)) {
  failed = true;
}

// Step 4: AI 腔改写
if (!failed && !runStep(4, 6, 'AI 腔改写', `node "${path.join(scriptsDir, 'apply_ai_rewrite.js')}" "${articleInputJson}"`)) {
  failed = true;
}

// Step 5: 生成 .docx（原始版）
if (!failed && !runStep(5, 6, '生成 Word 文档（原始版）', `node "${path.join(scriptsDir, 'gen_docx_v5.js')}" "${articleInputJson}"`)) {
  failed = true;
}

// Step 6: 生成 .docx（改写版）
if (!failed && fs.existsSync(articleRewrittenJson)) {
  if (!runStep(6, 6, '生成 Word 文档（改写版）', `node "${path.join(scriptsDir, 'gen_docx_v5.js')}" "${articleRewrittenJson}"`)) {
    failed = true;
  }
} else if (!failed) {
  console.log('\n⚠️  改写后 JSON 不存在，跳过 Step 6');
}

// ─── 汇总 ────────────────────────────────────────────────────────────────────

const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);

console.log('');
console.log('══════════════════════════════════════');
if (failed) {
  console.log(`❌ Pipeline 执行中断（${elapsed}s）`);
  console.log('   请检查上方错误信息，修复后重新运行。');
  process.exit(1);
} else {
  console.log(`🎉 Pipeline 全部完成（${elapsed}s）`);
  console.log('');
  console.log('📦 输出文件：');
  console.log(`   • ${articleInputJson}`);
  console.log(`   • ${path.join(__dirname, '..', 'title_variants.json')}`);
  console.log(`   • ${path.join(__dirname, '..', 'analyses', 'quality-report.md')}`);
  console.log(`   • ${path.join(__dirname, '..', 'analyses', 'ai-rewrite-report.md')}`);
  if (fs.existsSync(articleRewrittenJson)) {
    console.log(`   • ${articleRewrittenJson}`);
  }
  console.log(`   • output/YYYYMMDD_标题.docx（动态输出目录）`);
  console.log('');
  console.log('💡 提示：');
  console.log('   • 查看质检报告：cat analyses/quality-report.md');
  console.log('   • 查看改写报告：cat analyses/ai-rewrite-report.md');
  console.log('   • 仅生成 docx：node scripts/gen_docx_v5.js article_input.json');
}
console.log('══════════════════════════════════════');
