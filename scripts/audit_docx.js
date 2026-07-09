#!/usr/bin/env node

/**
 * audit_docx.js — .docx ZIP 媒体结构逆向审计脚本
 *
 * 用法：node audit_docx.js <docx_file>
 *
 * 使用 jszip 解压 .docx 文件，核验 Word 规范文件结构，
 * 输出审计报告至终端和 analyses/test-docx-audit-report.md。
 */

const JSZip = require('jszip');
const fs = require('fs');
const path = require('path');

// ─── CLI ──────────────────────────────────────────────────────────────────────

const [,, docxFile] = process.argv;

if (!docxFile) {
  console.error('❌ 用法：node audit_docx.js <docx_file>');
  process.exit(1);
}

const docxPath = path.resolve(docxFile);
if (!fs.existsSync(docxPath)) {
  console.error(`❌ 文件不存在：${docxPath}`);
  process.exit(1);
}

const fileSize = fs.statSync(docxPath).size;
const fileName = path.basename(docxPath);

// ─── 解压与审计 ───────────────────────────────────────────────────────────────

async function audit() {
  const buf = fs.readFileSync(docxPath);
  let zip;
  try {
    zip = await JSZip.loadAsync(buf);
  } catch (err) {
    console.error(`❌ ZIP 解压失败：${err.message}`);
    process.exit(1);
  }

  const allFiles = Object.keys(zip.files);

  // ── 核心结构检查 ──
  const hasContentTypes = allFiles.includes('[Content_Types].xml');
  const hasDocumentXml = allFiles.includes('word/document.xml');

  // ── 媒体文件统计 ──
  const mediaFiles = allFiles
    .filter((f) => f.startsWith('word/media/') && !zip.files[f].dir)
    .sort();

  // ── 其他关键结构 ──
  const relsFiles = allFiles.filter((f) => f.endsWith('.rels')).sort();
  const wordSubdirs = [...new Set(allFiles
    .filter((f) => f.startsWith('word/') && zip.files[f].dir)
    .map((f) => f.replace('word/', '').replace(/\/$/, '')))].sort();

  // ── 终端输出 ──
  console.log('');
  console.log('🔍 .docx ZIP 媒体结构逆向审计报告');
  console.log('════════════════════════════════════════════════════');
  console.log(`📄 文件：${fileName}`);
  console.log(`📦 大小：${(fileSize / 1024).toFixed(1)} KB`);
  console.log(`🗂  总条目：${allFiles.length}`);
  console.log('');

  console.log('── 核心结构校验 ──');
  console.log(`  ${hasContentTypes ? '✅' : '❌'} [Content_Types].xml`);
  console.log(`  ${hasDocumentXml ? '✅' : '❌'} word/document.xml`);
  console.log('');

  console.log('── 媒体资源 (word/media/) ──');
  if (mediaFiles.length === 0) {
    console.log('  ⚠️  未找到任何媒体文件');
  } else {
    console.log(`  🖼  共 ${mediaFiles.length} 张图片：`);
    for (const mf of mediaFiles) {
      const info = zip.files[mf];
      const sizeKB = (info._data.uncompressedSize / 1024).toFixed(1);
      console.log(`     • ${path.basename(mf)}  (${sizeKB} KB)`);
    }
  }
  console.log('');

  console.log('── 关系文件 (.rels) ──');
  for (const rf of relsFiles) {
    console.log(`  📎 ${rf}`);
  }
  console.log('');

  console.log('── word/ 子目录 ──');
  for (const d of wordSubdirs) {
    console.log(`  📁 word/${d}/`);
  }
  console.log('');

  // ── 完整文件树（缩进） ──
  console.log('── 完整 ZIP 文件树 ──');
  const tree = buildTree(allFiles);
  printTree(tree, '  ');
  console.log('');

  // ── 判定 ──
  const passed = hasContentTypes && hasDocumentXml;
  console.log('════════════════════════════════════════════════════');
  if (passed) {
    console.log('🎉 [PASS] 核心 Word 规范结构完整');
  } else {
    console.log('❌ [FAIL] 核心结构缺失，文档可能损坏');
  }
  if (mediaFiles.length > 0) {
    console.log(`🖼  媒体资源：${mediaFiles.length} 张图片已正确打包`);
  }
  console.log('');

  // ── 生成 Markdown 报告 ──
  const report = generateReport({
    fileName,
    fileSize,
    totalEntries: allFiles.length,
    hasContentTypes,
    hasDocumentXml,
    mediaFiles,
    relsFiles,
    wordSubdirs,
    tree,
    passed,
    zip,
  });

  const reportDir = path.join(__dirname, '..', 'analyses');
  const reportPath = path.join(reportDir, 'test-docx-audit-report.md');
  const fallbackDir = path.join(__dirname, '..', 'output');
  const fallbackPath = path.join(fallbackDir, 'test-docx-audit-report.md');
  try {
    if (!fs.existsSync(reportDir)) fs.mkdirSync(reportDir, { recursive: true });
    fs.writeFileSync(reportPath, report, 'utf8');
    console.log(`📝 审计报告已保存：${reportPath}`);
  } catch (err) {
    console.warn(`\x1b[33m⚠️  无法写入主路径 ${reportPath}（${err.message}），降级到本地 output/ 目录...\x1b[0m`);
    if (!fs.existsSync(fallbackDir)) fs.mkdirSync(fallbackDir, { recursive: true });
    fs.writeFileSync(fallbackPath, report, 'utf8');
    console.log(`📝 审计报告已降级保存：${fallbackPath}`);
  }
}

// ─── 树状结构构建 ─────────────────────────────────────────────────────────────

function buildTree(files) {
  const root = {};
  for (const f of files) {
    const parts = f.split('/');
    let node = root;
    for (const part of parts) {
      if (!node[part]) node[part] = {};
      node = node[part];
    }
  }
  return root;
}

function printTree(node, prefix = '') {
  const keys = Object.keys(node).sort();
  keys.forEach((key, i) => {
    const isLast = i === keys.length - 1;
    const childCount = Object.keys(node[key]).length;
    const isDir = childCount > 0;
    const icon = isDir ? '📁' : '📄';
    const suffix = isDir ? ` (${childCount} 项)` : '';
    console.log(`${prefix}${isLast ? '└─' : '├─'} ${icon} ${key}${suffix}`);
    if (isDir) {
      printTree(node[key], prefix + (isLast ? '   ' : '│  '));
    }
  });
}

// ─── Markdown 报告生成 ────────────────────────────────────────────────────────

function generateReport({
  fileName, fileSize, totalEntries,
  hasContentTypes, hasDocumentXml,
  mediaFiles, relsFiles, wordSubdirs,
  tree, passed, zip,
}) {
  const now = new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' });
  const sizeKB = (fileSize / 1024).toFixed(1);

  let md = `# .docx ZIP 媒体结构逆向审计报告\n\n`;
  md += `> 生成时间：${now}\n\n`;
  md += `## 基本信息\n\n`;
  md += `| 属性 | 值 |\n|------|----|\n`;
  md += `| 文件名 | \`${fileName}\` |\n`;
  md += `| 文件大小 | ${sizeKB} KB |\n`;
  md += `| ZIP 总条目 | ${totalEntries} |\n`;
  md += `| 核心结构 | ${passed ? '✅ 通过' : '❌ 失败'} |\n\n`;

  md += `## 核心结构校验\n\n`;
  md += `| 文件 | 状态 |\n|------|------|\n`;
  md += `| \`[Content_Types].xml\` | ${hasContentTypes ? '✅ 存在' : '❌ 缺失'} |\n`;
  md += `| \`word/document.xml\` | ${hasDocumentXml ? '✅ 存在' : '❌ 缺失'} |\n\n`;

  md += `## 媒体资源 (\`word/media/\`)\n\n`;
  if (mediaFiles.length === 0) {
    md += `> ⚠️ 未找到任何媒体文件。\n\n`;
  } else {
    md += `共 **${mediaFiles.length}** 张图片：\n\n`;
    md += `| # | 文件名 | 解压后大小 |\n|---|--------|-----------|\n`;
    mediaFiles.forEach((mf, i) => {
      const info = zip.files[mf];
      const sizeKB = (info._data.uncompressedSize / 1024).toFixed(1);
      md += `| ${i + 1} | \`${path.basename(mf)}\` | ${sizeKB} KB |\n`;
    });
    md += '\n';
  }

  md += `## 关系文件 (.rels)\n\n`;
  md += `| 文件 |\n|------|\n`;
  relsFiles.forEach((rf) => { md += `| \`${rf}\` |\n`; });
  md += '\n';

  md += `## word/ 子目录\n\n`;
  md += `| 目录 |\n|------|\n`;
  wordSubdirs.forEach((d) => { md += `| \`word/${d}/\` |\n`; });
  md += '\n';

  md += `## 完整 ZIP 文件树\n\n`;
  md += '```\n';
  md += treeToText(tree, '');
  md += '```\n\n';

  md += `## 审计结论\n\n`;
  if (passed) {
    md += `🎉 **[PASS]** 核心 Word 规范结构完整。\n\n`;
    if (mediaFiles.length > 0) {
      md += `🖼 媒体资源：**${mediaFiles.length}** 张图片已正确打包至 \`word/media/\` 目录。\n`;
    }
  } else {
    md += `❌ **[FAIL]** 核心结构缺失，文档可能损坏。\n`;
  }
  md += '\n';

  return md;
}

function treeToText(node, prefix = '') {
  let text = '';
  const keys = Object.keys(node).sort();
  keys.forEach((key, i) => {
    const isLast = i === keys.length - 1;
    const childCount = Object.keys(node[key]).length;
    const isDir = childCount > 0;
    const icon = isDir ? '📁' : '📄';
    const suffix = isDir ? ` (${childCount} 项)` : '';
    text += `${prefix}${isLast ? '└─' : '├─'} ${icon} ${key}${suffix}\n`;
    if (isDir) {
      text += treeToText(node[key], prefix + (isLast ? '   ' : '│  '));
    }
  });
  return text;
}

audit();
