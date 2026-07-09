#!/usr/bin/env node

/**
 * scripts / auto_evolve_loop.js
 *
 * 全自动自进化中央调度器 — 抓取 → 降噪 → 归档 一键闭环
 *
 * 用法：
 *   node scripts/auto_evolve_loop.js <featured_url> <category_id>
 *
 * 示例：
 *   node scripts/auto_evolve_loop.js https://www.toutiao.com/article/1234567/ 1
 *
 * 工作流：
 *   Step 1: agent_browser_featured.js <url>   → 拉取网页 DOM
 *   Step 2: clean_featured_raw.js           → HTML 降噪清洗
 *   Step 3: archive_featured.js <category>  → 无感分类归档 + 清理
 */

'use strict';

const { spawnSync } = require('child_process');
const path = require('path');
const fs = require('fs');

// ──────────────────────────────────────────────
// 0. ANSI 颜色工具
// ──────────────────────────────────────────────
const green  = (t) => `\x1b[32m${t}\x1b[0m`;
const red    = (t) => `\x1b[31m${t}\x1b[0m`;
const cyan   = (t) => `\x1b[36m${t}\x1b[0m`;
const yellow = (t) => `\x1b[33m${t}\x1b[0m`;
const dim    = (t) => `\x1b[2m${t}\x1b[0m`;
const bold   = (t) => `\x1b[1m${t}\x1b[0m`;

// ──────────────────────────────────────────────
// 1. CLI 参数校验
// ──────────────────────────────────────────────
const featuredUrl = process.argv[2];
const categoryId  = process.argv[3];

if (!featuredUrl || !categoryId) {
  console.log('');
  console.log(red('  ✗ [auto_evolve_loop] 参数不足。'));
  console.log('');
  console.log('  用法：node scripts/auto_evolve_loop.js <featured_url> <category_id>');
  console.log('');
  console.log('  示例：node scripts/auto_evolve_loop.js https://www.toutiao.com/article/1234567/ 1');
  console.log('');
  console.log('  分类编号：');
  console.log('    1 — 议题类');
  console.log('    2 — 人物类');
  console.log('    3 — 曝光类');
  console.log('    4 — 商业分析·困境');
  console.log('    5 — 商业分析·成功');
  console.log('');
  process.exit(1);
}

try {
  new URL(featuredUrl);
} catch {
  console.log('');
  console.log(red(`  ✗ [auto_evolve_loop] 无效 URL：${featuredUrl}`));
  console.log('');
  process.exit(1);
}

const catNum = parseInt(categoryId, 10);
if (isNaN(catNum) || catNum < 1 || catNum > 5) {
  console.log('');
  console.log(red(`  ✗ [auto_evolve_loop] 无效分类 ID：${categoryId}（必须为 1-5）`));
  console.log('');
  process.exit(1);
}

const CATEGORY_NAMES = {
  1: '议题类',
  2: '人物类',
  3: '曝光类',
  4: '商业分析·困境',
  5: '商业分析·成功',
};

// ──────────────────────────────────────────────
// 2. 路径常量
// ──────────────────────────────────────────────
const PROJECT_ROOT = path.resolve(__dirname, '..');
const SCRIPTS_DIR  = path.join(PROJECT_ROOT, 'scripts');
const RANKINGS_DIR = path.join(PROJECT_ROOT, 'rankings');

// ──────────────────────────────────────────────
// 3. 工具函数
// ──────────────────────────────────────────────
function runStep(stepNum, label, scriptArgs) {
  const scriptName = path.join(SCRIPTS_DIR, scriptArgs[0]);
  const args = scriptArgs.slice(1);

  console.log('');
  console.log(`  ${cyan(`[${stepNum}/3]`)} ── ${bold(label)} ──`);
  console.log(`         ▸ 执行: node ${path.basename(scriptName)} ${args.join(' ')}`);

  const startTime = Date.now();
  const result = spawnSync('node', [scriptName, ...args], {
    cwd: PROJECT_ROOT,
    stdio: 'inherit',
    shell: false,
  });
  const elapsed = Date.now() - startTime;

  if (result.status !== 0) {
    console.log('');
    console.log(`  ${red(`[${stepNum}/3]`)} ✗ 步骤失败！退出码：${result.status}（耗时 ${elapsed}ms）`);
    if (result.error) {
      console.log(`         错误：${result.error.message}`);
    }
    console.log('');
    console.log('  ══════════════════════════════════════════════');
    console.log(`  ${red('✗ [auto_evolve_loop] 闭环流程在第 ' + stepNum + ' 步中断.')}`);
    console.log('  ══════════════════════════════════════════════');
    console.log('');
    process.exit(result.status || 1);
  }

  console.log(`         ${green('✓ 成功')}（${elapsed}ms）`);
  return elapsed;
}

// ──────────────────────────────────────────────
// 4. 主流程
// ──────────────────────────────────────────────
function main() {
  const totalStart = Date.now();

  console.log('');
  console.log('╔══════════════════════════════════════════════╗');
  console.log('║     ' + bold(cyan('⚡ AUTO EVOLVE LOOP ⚡')) + '              ║');
  console.log('║     全自动自进化闭环 · 抓取→降噪→归档       ║');
  console.log('╚══════════════════════════════════════════════╝');
  console.log('');
  console.log(`  ${dim('目标 URL')}　：${yellow(featuredUrl)}`);
  console.log(`  ${dim('分类编号')}　：${cyan(String(catNum))} — ${CATEGORY_NAMES[catNum]}`);
  console.log(`  ${dim('输出目录')}　：rankings/${CATEGORY_NAMES[catNum]}/`);
  console.log('');
  console.log('──────────────────────────────────────────────');

  // Step 1: 抓取
  const t1 = runStep(1, '网页抓取 & DOM 提取', [
    'agent_browser_featured.js',
    featuredUrl,
  ]);

  // Step 2: 降噪
  const t2 = runStep(2, 'HTML 降噪 & Markdown 清洗', [
    'clean_featured_raw.js',
  ]);

  // Step 3: 归档（无感模式，传入分类编号跳过交互）
  const t3 = runStep(3, '分类归档 + YAML 写入 + 清理', [
    'archive_featured.js',
    String(catNum),
  ]);

  // 总结
  const totalElapsed = Date.now() - totalStart;

  // 验证输出文件
  const today = new Date();
  const datePrefix = `${today.getFullYear()}${(today.getMonth() + 1).toString().padStart(2, '0')}${today.getDate().toString().padStart(2, '0')}_`;
  const targetDir = path.join(RANKINGS_DIR, CATEGORY_NAMES[catNum]);
  let archivedFile = null;
  if (fs.existsSync(targetDir)) {
    const files = fs.readdirSync(targetDir).filter(f => f.startsWith(datePrefix.replace('_', '')) || f.startsWith(datePrefix));
    if (files.length > 0) {
      archivedFile = files[files.length - 1];
    }
  }

  // 检查临时文件是否被清理
  const analysesDir = path.join(PROJECT_ROOT, 'analyses');
  const tempFiles = ['temp_featured_raw.html', 'clean_featured_article.md'];
  const remainingTemps = tempFiles.filter(f => fs.existsSync(path.join(analysesDir, f)));

  console.log('');
  console.log('──────────────────────────────────────────────');
  console.log('');
  console.log('  ╔══════════════════════════════════════════════╗');
  console.log(`  ║  ${green('✓ 全闭环流程执行成功！')}                       ║`);
  console.log('  ╚══════════════════════════════════════════════╝');
  console.log('');
  console.log(`  ${dim('总耗时')}　：${green(totalElapsed + 'ms')}`);
  console.log(`  ${dim('Step 1')}　：抓取 ${green(t1 + 'ms')}`);
  console.log(`  ${dim('Step 2')}　：降噪 ${green(t2 + 'ms')}`);
  console.log(`  ${dim('Step 3')}　：归档 ${green(t3 + 'ms')}`);
  console.log('');
  if (archivedFile) {
    console.log(`  ${dim('归档文件')}：${green('rankings/' + CATEGORY_NAMES[catNum] + '/' + archivedFile)}`);
  } else {
    console.log(`  ${dim('归档文件')}：${yellow('（请在 rankings/' + CATEGORY_NAMES[catNum] + '/ 下确认')}`);
  }

  if (remainingTemps.length === 0) {
    console.log(`  ${dim('临时文件')}：${green('已清理 ✓')}`);
  } else {
    console.log(`  ${dim('临时文件')}：${yellow('残留: ' + remainingTemps.join(', '))}`);
  }

  console.log('');
  console.log('══════════════════════════════════════════════');
  console.log('');
}

// ──────────────────────────────────────────────
// 5. 启动
// ──────────────────────────────────────────────
main();
