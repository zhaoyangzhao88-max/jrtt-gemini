#!/usr/bin/env node
/**
 * run_grill.js — Generic Dynamic Self-Evolution Injector
 * ----------------------------------------------------
 * Reads an analysis report (or auto-discovers the latest in analyses/),
 * extracts technique suggestions via dynamic `<!-- Target: Chapter X -->`
 * tags, and merges them into writing-template.md, auto-incrementing the
 * knowledge-base version.
 *
 * Usage:
 *   node scripts/run_grill.js                          # auto-discover latest report
 *   node scripts/run_grill.js <report_markdown_file>    # explicit report path
 *
 * Version: v2.1 — adds Rules Database evolution path
 * Created: 2026-06-25
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const ANALYSIS_DIR = path.join(ROOT, 'analyses');
const TEMPLATE_PATH = path.join(ROOT, 'writing-template.md');
const RULES_DB_PATH = path.join(ROOT, 'rules-database.md');

// ── Step 1: Resolve the analysis report ───────────────────────────────────
function resolveReportFile(explicitPath) {
  if (explicitPath) {
    const abs = path.isAbsolute(explicitPath)
      ? explicitPath
      : path.resolve(ROOT, explicitPath);
    if (!fs.existsSync(abs)) {
      console.error(`[ERROR] 报告文件不存在：${abs}`);
      process.exit(1);
    }
    return abs;
  }
  return findLatestAnalysis();
}

function findLatestAnalysis() {
  const files = fs.readdirSync(ANALYSIS_DIR)
    .filter(f => f.startsWith('test-agent-grill-output') && f.endsWith('.md'))
    .sort()
    .reverse();
  if (files.length === 0) {
    console.error('[ERROR] analyses/ 目录下未找到任何分析报告。');
    console.error('        Expected: analyses/test-agent-grill-output-<name>.md');
    process.exit(1);
  }
  return path.join(ANALYSIS_DIR, files[0]);
}

// ── Step 2: Parse dynamic injection tags ──────────────────────────────────
// Two target types:
//   <!-- Target: Chapter N -->  → inject into writing-template.md
//   <!-- Target: Rules Database --> → append to rules-database.md
function parseInjections(content) {
  const chapterInjections = [];
  const rulesDbInjections = [];

  // Unified regex capturing both tag types.
  // Group 1 = chapter number (when matching "Chapter N"), undefined otherwise
  // Group 2 = "Rules Database" string (when matching "Rules Database"), undefined otherwise
  const unifiedRegex = /<!-- Target: (?:Chapter (\d+)|(Rules Database)) -->/g;
  const matches = [];
  let m;
  while ((m = unifiedRegex.exec(content)) !== null) {
    matches.push({
      index: m.index,
      length: m[0].length,
      chapter: m[1] ? parseInt(m[1], 10) : null,
      isRulesDb: m[2] !== undefined,
    });
  }

  for (let i = 0; i < matches.length; i++) {
    const start = matches[i].index + matches[i].length;
    const end = i + 1 < matches.length ? matches[i + 1].index : content.length;
    const raw = content.slice(start, end).trim();
    if (raw.length === 0) continue;
    // First non-empty line is treated as the heading (e.g., `### …`)
    const heading = raw.split('\n')[0].trim();
    const entry = { heading, body: raw };
    if (matches[i].isRulesDb) {
      rulesDbInjections.push(entry);
    } else {
      chapterInjections.push({ chapter: matches[i].chapter, ...entry });
    }
  }

  // Fallback: if no Target tags found, parse legacy "### 建议 N：" blocks
  if (chapterInjections.length === 0 && rulesDbInjections.length === 0) {
    return parseLegacySuggestions(content);
  }

  return { chapterInjections, rulesDbInjections };
}

// ── Step 2b: Legacy "### 建议 N：" parser ──────────────────────────────────
// Maps 建议 1 → Chapter 4, 建议 2 → Chapter 5, 建议 3 → Chapter 6
const LEGACY_CHAPTER_MAP = { 1: 4, 2: 5, 3: 6 };

function parseLegacySuggestions(content) {
  const chapterInjections = [];
  const rulesDbInjections = [];

  const suggestionRegex = /### 建议 \d+：([\s\S]*?)(?=(?:### 建议 \d+：)|(?:## 📈)|$)/g;
  let match;
  while ((match = suggestionRegex.exec(content)) !== null) {
    const fullBlock = match[0].trim();
    if (fullBlock.length === 0) continue;

    // Extract the heading text (first line)
    const headingLine = fullBlock.split('\n')[0].trim();
    // Extract suggestion number
    const numMatch = headingLine.match(/建议\s+(\d+)/);
    const suggNum = numMatch ? parseInt(numMatch[1], 10) : null;

    // Build clean heading: "### 建议 N：…" → "### …"
    const headingText = headingLine.replace(/^###\s+建议\s+\d+：\s*/, '### ');
    const body = fullBlock.slice(headingLine.length).trimStart();

    const entry = { heading: headingText, body };

    if (suggNum && LEGACY_CHAPTER_MAP[suggNum]) {
      chapterInjections.push({ chapter: LEGACY_CHAPTER_MAP[suggNum], ...entry });
    }
  }

  return { chapterInjections, rulesDbInjections };
}

// ── Step 3: Version auto-increment ────────────────────────────────────────
function detectVersion(content) {
  // Look for a Version header near the top, e.g. "Version: v2.7" or "v2.7" anywhere
  const versionLineRegex = /Version:\s*v(\d+)\.(\d+)/i;
  const m = versionLineRegex.exec(content);
  if (!m) {
    // Fallback: first occurrence of v\d+\.\d+
    const fallback = /v(\d+)\.(\d+)/.exec(content);
    if (!fallback) return null;
    return { major: parseInt(fallback[1], 10), minor: parseInt(fallback[2], 10), from: fallback[0] };
  }
  return { major: parseInt(m[1], 10), minor: parseInt(m[2], 10), from: m[0] };
}

function bumpVersion(content) {
  const v = detectVersion(content);
  if (!v) {
    console.warn('[WARN] 未找到版本号标记，跳过版本递增');
    return { modified: content, changed: 0, oldVersion: null, newVersion: null };
  }
  const newMinor = v.minor + 1;
  const newVersion = `v${v.major}.${newMinor}`;
  // Replace ALL occurrences of the detected pattern (literal "v2.7" etc.)
  const escaped = v.from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const modified = content.replace(new RegExp(escaped, 'g'), newVersion);
  const changes = (content.match(new RegExp(escaped, 'g')) || []).length;
  return { modified, changes, oldVersion: v.from, newVersion };
}

// ── Step 4: Inject at end of target chapter ────────────────────────────────
// Locate `## 第X章：…` (Chinese numerals or Arabic) and insert before the
// next sibling `##` heading or EOF.
function arabicToChinese(num) {
  const table = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十',
                '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十'];
  return table[num] || String(num);
}

function buildChapterRegex(chapterNum) {
  const cn = arabicToChinese(chapterNum);
  // Match either "## 第X章" (Chinese) or "## Chapter X" 第X章"
  // We anchor the regex to the literal chapter heading line.
  // Strategy: match "## 第N章" where N is the Chinese numeral OR a direct Chapter N pattern
  const patterns = [
    `第${cn}章[：:]?\\s*`,
    `第${chapterNum}章[：:]?\\s*`,
    `Chapter\\s+${chapterNum}[：:]?\\s*`,
  ];
  // Combine into a single alternation. Useine+global to find the FIRST heading.
  return new RegExp(`(##\\s+(?:${patterns.join('|')}))`, 'i');
}

function insertAtChapterEnd(template, chapterNum, injectionBlock) {
  const headRe = buildChapterRegex(chapterNum);
  const headMatch = headRe.exec(template);
  if (!headMatch) {
    return { modified: false };
  }
  const headingIndex = headMatch.index;
  // Find the next `## ` or `##` heading after this one (i.e., next chapter)
  // Also treat `---\n\n## ` as a valid next chapter boundary.
  const afterHeading = template.slice(headingIndex + headMatch[0].length);
  // Look for the next `## ` at column 0 (i.e., start of line)
  const nextHeadingRe = /^##\s+/gm;
  nextHeadingRe.lastIndex = 0;
  const nextMatch = nextHeadingRe.exec(afterHeading);
  let insertIndex;
  if (nextMatch) {
    // Insert right before the next `## ` heading
    insertIndex = headingIndex + headMatch[0].length + nextMatch.index;
  } else {
    // No following chapter — append at end of file
    insertIndex = template.length;
  }
  const prefix = template.slice(0, insertIndex);
  const suffix = template.slice(insertIndex);
  // Ensure clean preceding newline so `###` heading is separated by a blank line
  let pad = '';
  if (prefix.endsWith('\n\n')) pad = '';
  else if (prefix.endsWith('\n')) pad = '\n';
  else pad = '\n\n';
  const modified = prefix + pad + injectionBlock + '\n\n' + suffix;
  return { modified: true, modifiedContent: modified };
}

function injectAll(template, injections) {
  let current = template;
  const report = [];
  for (const inj of injections) {
    const block = `${inj.heading}\n${inj.body.slice(inj.heading.length).trimStart()}`
      .trim();
    const result = insertAtChapterEnd(current, inj.chapter, block);
    if (result.modified) {
      current = result.modifiedContent;
      const preview = inj.heading.slice(0, 40);
      report.push(`✅ Chapter ${inj.chapter} 末尾注入：${preview}${preview.length < inj.heading.length ? '…' : ''}`);
    } else {
      console.warn(`[WARN] 无法定位第 ${inj.chapter} 章，跳过该注入`);
    }
  }
  return { modified: current, report };
}

// ── Step 4b: Append rules to rules-database.md ────────────────────────────
function injectRulesDatabase(rulesDbInjections) {
  if (rulesDbInjections.length === 0) return { modified: false, count: 0 };
  const dbContent = fs.readFileSync(RULES_DB_PATH, 'utf8');
  let appended = '';
  for (const inj of rulesDbInjections) {
    const block = `${inj.heading}\n${inj.body.slice(inj.heading.length).trimStart()}`.trim();
    appended += '\n\n' + block;
  }
  // Trim trailing whitespace from existing content, then append + final newline
  const trimmed = dbContent.replace(/\s+$/, '');
  const modified = trimmed + appended + '\n';
  fs.writeFileSync(RULES_DB_PATH, modified, 'utf8');
  return { modified: true, count: rulesDbInjections.length };
}

// ── Step 5: CHANGELOG.md builder ─────────────────────────────────────────
const CHANGELOG_PATH = path.join(ROOT, 'CHANGELOG.md');
const CHANGELOG_HEADER = '# 今日头条爆文工厂自进化发布日志 (CHANGELOG.md)';

function buildChangelog(chapterInjections, rulesDbInjections, newVersion) {
  const date = new Date().toISOString().slice(0, 10);
  // newVersion already includes the "v" prefix (e.g., "v2.8")
  const cleanVersion = newVersion.startsWith('v') ? newVersion : `v${newVersion}`;
  const versionTag = `[${cleanVersion}]`;

  // Regex-match headings from injection bodies
  const items = [];
  for (const inj of [...chapterInjections, ...rulesDbInjections]) {
    const headingMatch = inj.heading.match(/^###\s+(.+)$/);
    const name = headingMatch ? headingMatch[1].trim() : inj.heading;
    const target = inj.isRulesDb ? 'Rules Database' : `Chapter ${inj.chapter}`;
    items.push({ name, target });
  }

  // Build markdown block
  let block = `\n## ${versionTag} - ${date}\n\n`;
  block += `### 📚 知识库升级技巧\n\n`;
  const chapterItems = items.filter(i => i.target !== 'Rules Database');
  if (chapterItems.length === 0) {
    block += `- 本次无知识库变更\n`;
  } else {
    for (const item of chapterItems) {
      block += `- **${item.name}** → 注入${item.target}\n`;
    }
  }
  block += `\n### 📐 规则库升级公式\n\n`;
  const rulesItems = items.filter(i => i.target === 'Rules Database');
  if (rulesItems.length === 0) {
    block += `- 本次无规则库变更\n`;
  } else {
    for (const item of rulesItems) {
      block += `- **${item.name}**\n`;
    }
  }
  block += `\n---\n`;

  // Read existing or initialize
  let existing = '';
  if (fs.existsSync(CHANGELOG_PATH)) {
    existing = fs.readFileSync(CHANGELOG_PATH, 'utf8');
  } else {
    existing = CHANGELOG_HEADER + '\n';
  }

  // Prepend new block after header line
  const lines = existing.split('\n');
  if (lines[0].startsWith('#')) {
    const modified = [...lines.slice(0, 1), ...block.split('\n'), ...lines.slice(1)].join('\n');
    fs.writeFileSync(CHANGELOG_PATH, modified, 'utf8');
  } else {
    fs.writeFileSync(CHANGELOG_PATH, CHANGELOG_HEADER + '\n' + block + '\n' + existing, 'utf8');
  }

  return items.length;
}

// ── Main ───────────────────────────────────────────────────────────────────
function main() {
  const inputPath = process.argv[2] || null;

  console.log('');
  console.log('═══════════════════════════════════════════════');
  console.log('  🧬 run_grill.js — Dynamic Self-Evolution v2.0');
  console.log('═══════════════════════════════════════════════');
  console.log('');

  // 1. Resolve report
  const analysisPath = resolveReportFile(inputPath);
  console.log(`📄 读取分析报告：${path.relative(ROOT, analysisPath)}`);
  const analysisContent = fs.readFileSync(analysisPath, 'utf8');

  // 2. Parse dynamic injection tags
  const { chapterInjections, rulesDbInjections } = parseInjections(analysisContent);
  const totalInjections = chapterInjections.length + rulesDbInjections.length;
  console.log(`🔍 解析注入标签：${totalInjections} 条`);
  console.log(`   ├─ Chapter 注入：${chapterInjections.length} 条`);
  console.log(`   └─ 规则库注入：${rulesDbInjections.length} 条`);
  if (totalInjections === 0) {
    console.error('[ERROR] 分析报告中未找到任何 <!-- Target: Chapter N /> 或 <!-- Target: Rules Database --> 标签。');
    process.exit(1);
  }
  console.log('');

  // 3. Read template
  console.log(`📖 读取知识库：${path.relative(ROOT, TEMPLATE_PATH)}`);
  let templateContent = fs.readFileSync(TEMPLATE_PATH, 'utf8');

  // 4. Version bump (auto-increment)
  console.log('');
  const { modified: versionBumped, changes, oldVersion, newVersion } = bumpVersion(templateContent);
  if (oldVersion && newVersion) {
    console.log(`🔢 版本升级：${oldVersion} → ${newVersion}`);
    console.log(`   版本号替换：${changes} 处`);
    if (changes === 0) {
      console.warn('[WARN] 未找到任何版本号标记，请确认格式是否正确');
    }
  }

  // 5. Inject suggestions into writing-template.md
  console.log('');
  console.log('💉 注入技巧建议：');
  const { modified: finalContent, report } = injectAll(versionBumped, chapterInjections);
  for (const line of report) {
    console.log(`   ${line}`);
  }

  // 5b. Inject rules into rules-database.md
  const rulesResult = injectRulesDatabase(rulesDbInjections);
  if (rulesResult.modified) {
    console.log('');
    console.log(`🎉 [EVOLUTION] 成功将全新规则/公式注入公共规则数据库 (rules-database.md)！`);
    console.log(`   共追加 ${rulesResult.count} 条规则/公式`);
  }

  // 6. Write back template
  fs.writeFileSync(TEMPLATE_PATH, finalContent, 'utf8');
  console.log('');
  console.log(`💾 知识库已回写：${path.relative(ROOT, TEMPLATE_PATH)}`);

  // 7. Build CHANGELOG.md
  console.log('');
  console.log('📝 构建 CHANGELOG.md…');
  const changelogItems = buildChangelog(chapterInjections, rulesDbInjections, newVersion);
  console.log(`   追加 ${changelogItems} 条进化记录 → CHANGELOG.md`);

  console.log('');
  console.log('═══════════════════════════════════════════════');
  console.log(`🎉 自进化完成：writing-template.md → ${newVersion || '版本未变'}`);
  if (rulesResult.modified) {
    console.log(`   规则库已升级：rules-database.md (+${rulesResult.count} 条)`);
  }
  console.log(`   发布日志已更新：CHANGELOG.md (+${changelogItems} 条)`);
  console.log('═══════════════════════════════════════════════');
  console.log('');
}

main();
