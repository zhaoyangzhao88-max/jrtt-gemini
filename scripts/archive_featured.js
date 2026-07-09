#!/usr/bin/env node

/**
 * scripts / archive_featured.js
 *
 * 精选范文分类归档与样本库构建器
 *
 * 用法：node scripts/archive_featured.js
 *
 * 工作流：
 *   1. 读取上一阶段生成的纯净版 Markdown 范文：
 *      analyses/clean_featured_article.md
 *   2. 提取文章主标题（H1）
 *   3. 交互式提示用户选择头条标准分类
 *   4. 生成 YAML 元数据 + 写入 rankings/[分类]/YYYYMMDD_[标题].md
 *   5. 清理 analyses/ 下的临时垃圾文件
 */

'use strict';

const fs = require('fs');
const path = require('path');
const readline = require('readline');

// ──────────────────────────────────────────────
// 0. 路径常量
// ──────────────────────────────────────────────
const PROJECT_ROOT = path.resolve(__dirname, '..');
const INPUT_FILE  = path.join(PROJECT_ROOT, 'analyses', 'clean_featured_article.md');
const TEMP_FILE   = path.join(PROJECT_ROOT, 'analyses', 'temp_featured_raw.html');
const RANKINGS_DIR = path.join(PROJECT_ROOT, 'rankings');

// ──────────────────────────────────────────────
// 0.1 CLI 分类参数检测（无感归档模式）
// ──────────────────────────────────────────────
const CLI_CATEGORY = parseInt(process.argv[2], 10);
const SILENT_MODE = !isNaN(CLI_CATEGORY) && CLI_CATEGORY >= 1 && CLI_CATEGORY <= 5;

// ──────────────────────────────────────────────
// 1. 分类映射
// ──────────────────────────────────────────────
const CATEGORIES = {
  1: '议题类',
  2: '人物类',
  3: '曝光类',
  4: '商业分析·困境',
  5: '商业分析·成功',
};

// ──────────────────────────────────────────────
// 2. ANSI 颜色工具
// ──────────────────────────────────────────────
const yellow = (text) => `\x1b[33m${text}\x1b[0m`;
const green  = (text) => `\x1b[32m${text}\x1b[0m`;
const red    = (text) => `\x1b[31m${text}\x1b[0m`;
const cyan   = (text) => `\x1b[36m${text}\x1b[0m`;
const dim    = (text) => `\x1b[2m${text}\x1b[0m`;

// ──────────────────────────────────────────────
// 3. 模式日志打印（在文件校验之前，让用户立即看到模式）
// ──────────────────────────────────────────────
if (SILENT_MODE) {
  console.log('');
  console.log(green(`  ▸ [archive_featured] 检测到 CLI 分类参数: ${CLI_CATEGORY} — 跳过交互，进入无感归档模式`));
} else {
  console.log('');
  console.log(yellow('  ▸ [archive_featured] 未检测到分类参数 — 进入交互模式'));
}

// ──────────────────────────────────────────────
// 4. 输入读取与校验
// ──────────────────────────────────────────────
if (!fs.existsSync(INPUT_FILE)) {
  console.log('');
  console.log(yellow('  ⚠ [archive_featured] 输入文件不存在。'));
  console.log(`  期望路径：${INPUT_FILE}`);
  console.log('  请先运行：node scripts/clean_featured_raw.js');
  console.log('');
  process.exit(0);
}

const rawContent = fs.readFileSync(INPUT_FILE, 'utf8');

if (!rawContent || rawContent.trim().length === 0) {
  console.log('');
  console.log(yellow('  ⚠ [archive_featured] 输入文件为空。'));
  console.log(`  文件路径：${INPUT_FILE}`);
  console.log('  请先运行上游脚本生成纯净范文。');
  console.log('');
  process.exit(0);
}

// ──────────────────────────────────────────────
// 5. 提取文章主标题（H1）
// ──────────────────────────────────────────────
function extractH1(content) {
  const match = content.match(/^#\s+(.+)$/m);
  if (match && match[1].trim().length > 0) {
    return match[1].trim();
  }
  return null;
}

const title = extractH1(rawContent);

// ──────────────────────────────────────────────
// 6. 提取正文（H1 之后的内容）
// ──────────────────────────────────────────────
function extractBody(content) {
  const lines = content.split('\n');
  let h1Index = -1;
  for (let i = 0; i < lines.length; i++) {
    if (/^#\s+/.test(lines[i])) {
      h1Index = i;
      break;
    }
  }
  if (h1Index === -1) {
    return content;
  }
  // 跳过 H1 行及其后的空行
  let start = h1Index + 1;
  while (start < lines.length && lines[start].trim() === '') {
    start++;
  }
  return lines.slice(start).join('\n').trim();
}

const body = extractBody(rawContent);

// ──────────────────────────────────────────────
// 7. 获取当前日期（YYYYMMDD 格式）
// ──────────────────────────────────────────────
function getFormattedDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}${month}${day}`;
}

function getFormattedDateDash() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// ──────────────────────────────────────────────
// 8. 文件名安全化
// ──────────────────────────────────────────────
function sanitizeFilename(title) {
  return title
    .replace(/[\\/:*?"<>|]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// ──────────────────────────────────────────────
// 9. 交互式分类选择
// ──────────────────────────────────────────────
function askCategory() {
  return new Promise((resolve, reject) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    console.log('');
    console.log('══════════════════════════════════════════════');
    console.log('  [archive_featured] 精选范文分类归档');
    console.log(`  标题：${cyan(title || '（未提取到标题）')}`);
    console.log('══════════════════════════════════════════════');
    console.log('');
    console.log('  请选择该范文所属的头条标准分类：');
    console.log('');
    console.log(`    ${cyan('1')}：议题类`);
    console.log(`    ${cyan('2')}：人物类`);
    console.log(`    ${cyan('3')}：曝光类`);
    console.log(`    ${cyan('4')}：商业分析·困境`);
    console.log(`    ${cyan('5')}：商业分析·成功`);
    console.log('');

    rl.question('  请选择分类 [1-5]: ', (answer) => {
      rl.close();
      const num = parseInt(answer.trim(), 10);
      if (isNaN(num) || num < 1 || num > 5) {
        console.log('');
        console.log(red('  ✗ 无效输入，请输入 1 到 5 之间的数字。'));
        console.log('');
        process.exit(1);
      }
      resolve(num);
    });
  });
}

// ──────────────────────────────────────────────
// 10. 主流程
// ──────────────────────────────────────────────
async function main() {
  // ── 10.1 选择分类 ──
  let categoryNum;
  if (SILENT_MODE) {
    categoryNum = CLI_CATEGORY;
  } else {
    categoryNum = await askCategory();
  }
  const categoryName = CATEGORIES[categoryNum];

  console.log('');
  console.log(`  ▸ 已选择：${green(categoryName)}`);

  // ── 10.2 确定目标目录 ──
  const targetDir = path.join(RANKINGS_DIR, categoryName);
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
    console.log(`  ▸ 创建目录：${targetDir}`);
  }

  // ── 10.3 生成文件名 ──
  const dateStr = getFormattedDate();
  const dateDash = getFormattedDateDash();
  const safeTitle = sanitizeFilename(title || '未命名范文');
  const filename = `${dateStr}_${safeTitle}.md`;
  const targetPath = path.join(targetDir, filename);

  // ── 10.4 组装 YAML 元数据 + 正文 ──
  const frontMatter = [
    '---',
    `title: "${safeTitle}"`,
    `category: "${categoryName}"`,
    `scraped_date: "${dateDash}"`,
    'source_status: "Verified Toutiao Featured"',
    '---',
    '',
  ].join('\n');

  const fullContent = frontMatter + body + '\n';

  // ── 10.5 写入目标文件 ──
  fs.writeFileSync(targetPath, fullContent, 'utf8');

  console.log(`  ▸ 写入文件：${targetPath}`);
  console.log(`  ▸ 大小：${fullContent.length} 字符`);

  // ── 10.6 清理临时垃圾文件 ──
  const cleanupFiles = [TEMP_FILE, INPUT_FILE];
  for (const file of cleanupFiles) {
    if (fs.existsSync(file)) {
      try {
        fs.unlinkSync(file);
        console.log(`  ▸ 已清理：${path.relative(PROJECT_ROOT, file)}`);
      } catch (err) {
        console.log(`  ⚠ 清理失败：${path.relative(PROJECT_ROOT, file)} — ${err.message}`);
      }
    }
  }

  // ── 10.7 完成日志 ──
  console.log('');
  console.log('══════════════════════════════════════════════');
  console.log('  [archive_featured] 归档完成 ✓');
  console.log(`  标题：${safeTitle}`);
  console.log(`  分类：${categoryName}`);
  console.log(`  输出：${path.relative(PROJECT_ROOT, targetPath)}`);
  console.log('══════════════════════════════════════════════');
  console.log('');
}

// ──────────────────────────────────────────────
// 11. 全局异常兜底
// ──────────────────────────────────────────────
process.on('uncaughtException', (err) => {
  console.error('');
  console.error(red('  ✗ [archive_featured] 未捕获异常：'), err.message);
  console.error(err.stack);
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  console.error('');
  console.error(red('  ✗ [archive_featured] 未处理的 Promise 拒绝：'), reason);
  process.exit(1);
});

// ──────────────────────────────────────────────
// 12. 启动
// ──────────────────────────────────────────────
main();
