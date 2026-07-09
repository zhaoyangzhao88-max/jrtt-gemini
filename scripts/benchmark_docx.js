#!/usr/bin/env node

/**
 * benchmark_docx.js — Word 自动排版编译管道性能与极限压力测试
 *
 * 在内存中构建轻量、爆文、深度三档 Markdown 样本，串行调用：
 *   1. scripts/md_to_json.js：Markdown → JSON
 *   2. scripts/gen_docx_v5.js：JSON → DOCX
 *
 * 使用 performance.now() 记录转换与排版耗时，并用 JSZip 审计生成后的 DOCX
 * 内部结构、媒体文件数量与 XML 引用完整性。
 */

const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { performance } = require('perf_hooks');
const JSZip = require('jszip');

const SCRIPTS_DIR = __dirname;
const ROOT_DIR = path.resolve(SCRIPTS_DIR, '..');
const RUN_ID = new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14);
const PRIMARY_DOCX_DIR = path.join('E:', 'VSCODE', '文章');

const BOLD_TOKENS = [
  '认知差',
  '复利',
  '注意力',
  '稀缺性',
  '确定性',
  '杠杆',
  '情绪价值',
  '底层逻辑',
  '长期主义',
  '行动闭环',
];

const IMAGE_SAMPLES = [
  {
    description: '清晨城市天际线',
    url: 'https://images.unsplash.com/photo-1519501025264-65ba15a82390?auto=format&fit=crop&w=600&q=80',
  },
  {
    description: '咖啡馆里的创作桌面',
    url: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=600&q=80',
  },
  {
    description: '深夜阅读与笔记',
    url: 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=600&q=80',
  },
  {
    description: '团队协作白板',
    url: 'https://images.unsplash.com/photo-1552664730-d307ca884978?auto=format&fit=crop&w=600&q=80',
  },
  {
    description: '山间道路与远方',
    url: 'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=600&q=80',
  },
  {
    description: '数据屏幕与决策',
    url: 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=600&q=80',
  },
];

const green = (text) => `\x1b[32m${text}\x1b[0m`;
const red = (text) => `\x1b[31m${text}\x1b[0m`;
const yellow = (text) => `\x1b[33m${text}\x1b[0m`;
const cyan = (text) => `\x1b[36m${text}\x1b[0m`;
const bold = (text) => `\x1b[1m${text}\x1b[0m`;

function countWords(markdown) {
  const matches = markdown.match(/[一-龥A-Za-z0-9]/g);
  return matches ? matches.length : 0;
}

function countImages(markdown) {
  return markdown.split(/\r?\n/).filter((line) => /^\[img\]\s*\S/.test(line.trim())).length;
}

function boldSentence(index, topic) {
  const tokenA = BOLD_TOKENS[index % BOLD_TOKENS.length];
  const tokenB = BOLD_TOKENS[(index + 3) % BOLD_TOKENS.length];
  const tokenC = BOLD_TOKENS[(index + 5) % BOLD_TOKENS.length];
  return `真正的变化，往往不是突然发生的，而是**${topic}**、**${tokenA}**和**${tokenB}**叠加后，把**${tokenC}**推到临界点。`;
}

function paragraph(index, topic, density = 1) {
  const base = boldSentence(index, topic);
  const extra =
    density > 1
      ? ` 当一个人开始用**${BOLD_TOKENS[(index + 1) % BOLD_TOKENS.length]}**解释问题，就会看见以前忽略的细节：资源不是平均分配的，机会也不会等待没有准备的人，真正的高手只把时间押在**${BOLD_TOKENS[(index + 2) % BOLD_TOKENS.length]}**上。`
      : '';
  return base + extra;
}

function imageLine(index) {
  const image = IMAGE_SAMPLES[index % IMAGE_SAMPLES.length];
  return `[img] ${image.description} → ${image.url}`;
}

function buildSampleA() {
  const title = `样本A轻量级压测-${RUN_ID}`;
  const p1 = [
    paragraph(1, '轻量启动', 1),
    paragraph(2, '轻量启动', 1),
    paragraph(3, '轻量启动', 1),
    paragraph(4, '轻量启动', 1),
    paragraph(5, '轻量启动', 1),
    paragraph(6, '轻量启动', 1),
    paragraph(7, '轻量启动', 1),
    paragraph(8, '轻量启动', 1),
    paragraph(9, '轻量启动', 1),
    paragraph(10, '轻量启动', 1),
  ].join('');
  const p2 = [
    paragraph(11, '轻量启动', 1),
    paragraph(12, '轻量启动', 1),
    paragraph(13, '轻量启动', 1),
    paragraph(14, '轻量启动', 1),
    paragraph(15, '轻量启动', 1),
    paragraph(16, '轻量启动', 1),
    paragraph(17, '轻量启动', 1),
    paragraph(18, '轻量启动', 1),
    paragraph(19, '轻量启动', 1),
    paragraph(20, '轻量启动', 1),
  ].join('');

  return `# ${title}

> 小样本也要跑完整链路：标题、金句、段落、JSON、DOCX，一步都不能少。

${p1}

${p2}
`;
}

function buildSampleB() {
  const title = `样本B标准爆文级压测-${RUN_ID}`;
  const sections = [];
  const sectionTopics = ['流量结构', '内容复利', '商业闭环'];

  for (let s = 0; s < 3; s += 1) {
    sections.push(imageLine(s));
    sections.push(`## ${sectionTopics[s]}：为什么现在必须重新理解${sectionTopics[s]}`);
    for (let i = 0; i < 5; i += 1) {
      sections.push(paragraph(s * 10 + i + 1, sectionTopics[s], 2));
    }
  }

  return `# ${title}

> 爆文不是运气，而是**选题密度**、**情绪节奏**和**认知反差**共同作用的结果。

${sections.join('\n\n')}
`;
}

function buildSampleC() {
  const title = `样本C极限深度级压测-${RUN_ID}`;
  const sectionTopics = ['趋势判断', '用户洞察', '内容系统', '增长杠杆', '组织协同', '长期复利'];
  const sections = [];

  for (let s = 0; s < 6; s += 1) {
    if (s < 5) {
      sections.push(imageLine(s + 1));
    }
    sections.push(`## ${sectionTopics[s]}：从现象到机制的完整拆解`);
    for (let i = 0; i < 5; i += 1) {
      sections.push(paragraph(s * 10 + i + 1, sectionTopics[s], 3));
    }
  }

  return `# ${title}

> 深度内容的第一性原理，是把复杂问题拆成**可判断的信号**、**可执行的步骤**和**可复制的系统**。

${sections.join('\n\n')}

> 真正的高手不追逐短期热闹，而是在**趋势判断**、**用户洞察**和**长期复利**之间，建立稳定的决策框架。
`;
}

function createTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'docx-benchmark-'));
}

function cleanupPath(targetPath) {
  if (!targetPath || !fs.existsSync(targetPath)) return;

  const stat = fs.lstatSync(targetPath);
  if (stat.isDirectory()) {
    for (const entry of fs.readdirSync(targetPath)) {
      cleanupPath(path.join(targetPath, entry));
    }
    fs.rmdirSync(targetPath);
    return;
  }

  fs.unlinkSync(targetPath);
}

function runNodeScript(scriptName, args, options = {}) {
  return execFileSync(process.execPath, [path.join(SCRIPTS_DIR, scriptName), ...args], {
    cwd: ROOT_DIR,
    encoding: 'utf8',
    maxBuffer: 1024 * 1024 * 20,
    timeout: options.timeout ?? 120000,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function timeMs(fn) {
  const start = performance.now();
  const result = fn();
  return {
    result,
    elapsedMs: performance.now() - start,
  };
}

function parseDocxPath(output) {
  const match = output.match(/(?:文档已生成|文档已降级保存)：([^\r\n]+)/);
  if (!match) return null;
  return match[1].trim();
}

async function auditDocx(docxPath, expectedImageCount) {
  const sizeBytes = fs.statSync(docxPath).size;
  const buffer = fs.readFileSync(docxPath);
  const zip = await JSZip.loadAsync(buffer);
  const entries = Object.keys(zip.files).filter((name) => !zip.files[name].dir);
  const mediaFiles = entries.filter(
    (name) => name.startsWith('word/media/') && /\.(jpe?g|png|gif|webp)$/i.test(name)
  );
  const hasContentTypes = Boolean(zip.file('[Content_Types].xml'));
  const hasDocumentXml = Boolean(zip.file('word/document.xml'));

  let embedCount = 0;
  let drawingCount = 0;
  let inlineCount = 0;
  const documentXml = zip.file('word/document.xml');
  if (documentXml) {
    const xml = await documentXml.async('string');
    embedCount = (xml.match(/r:embed=/g) || []).length;
    drawingCount = (xml.match(/<w:drawing>/g) || []).length;
    inlineCount = (xml.match(/<wp:inline>/g) || []).length;
  }

  const mediaComplete = expectedImageCount === 0 || mediaFiles.length === expectedImageCount;
  const xmlComplete =
    hasContentTypes &&
    hasDocumentXml &&
    (expectedImageCount === 0 || (embedCount >= expectedImageCount && drawingCount >= expectedImageCount));

  return {
    sizeBytes,
    sizeKb: sizeBytes / 1024,
    entriesCount: entries.length,
    mediaCount: mediaFiles.length,
    embedCount,
    drawingCount,
    inlineCount,
    pass: hasContentTypes && hasDocumentXml && mediaComplete && xmlComplete,
  };
}

function formatMs(value) {
  return Number.isFinite(value) ? `${value.toFixed(2)} ms` : 'FAIL';
}

function formatKb(value) {
  return Number.isFinite(value) ? `${value.toFixed(1)} KB` : 'FAIL';
}

function formatStatus(pass) {
  return pass ? green('PASS') : red('FAIL');
}

function printReport(results) {
  const columns = [
    { key: 'name', title: '样本量级', width: 22 },
    { key: 'wordCount', title: '总字数', width: 10 },
    { key: 'imageCount', title: '配图数', width: 9 },
    { key: 'jsonMs', title: 'JSON转换耗时', width: 16 },
    { key: 'docxMs', title: 'Word编译耗时', width: 16 },
    { key: 'sizeKb', title: '输出Word体积', width: 16 },
    { key: 'audit', title: '结构审计', width: 12 },
  ];
  const rows = results.map((item) => ({
    name: item.name,
    wordCount: String(item.wordCount),
    imageCount: String(item.imageCount),
    jsonMs: formatMs(item.jsonTimeMs),
    docxMs: formatMs(item.docxTimeMs),
    sizeKb: formatKb(item.sizeKb),
    audit: formatStatus(item.auditPass),
  }));

  const widths = columns.map((column) =>
    Math.max(column.width, column.title.length, ...rows.map((row) => String(row[column.key]).length))
  );

  const border = `┌${widths.map((width) => '─'.repeat(width + 2)).join('┬')}┐`;
  const separator = `├${widths.map((width) => '─'.repeat(width + 2)).join('┼')}┤`;
  const footer = `└${widths.map((width) => '─'.repeat(width + 2)).join('┴')}┘`;

  function cell(text, index) {
    return ` ${String(text).padEnd(widths[index])} `;
  }

  function row(values) {
    return `│${values.map((value, index) => cell(value, index)).join('│')}│`;
  }

  console.log('');
  console.log(cyan('⚡ Microsoft Word 编译管道性能与完整性压测报告'));
  console.log(cyan('══════════════════════════════════════════════════════'));
  console.log(border);
  console.log(row(columns.map((column) => column.title)));
  console.log(separator);
  for (const rowItem of rows) {
    console.log(row(columns.map((column) => rowItem[column.key])));
  }
  console.log(footer);
}

function printRating(results) {
  const sampleB = results.find((item) => item.id === 'B');
  if (!sampleB || !Number.isFinite(sampleB.docxTimeMs)) {
    console.log(`\n${yellow('⚠️  评级：样本 B 未完成 Word 编译，无法评级')}`);
    return 'Normal';
  }

  let rating;
  if (sampleB.docxTimeMs < 1500) {
    rating = 'Excellent（顶尖级）';
  } else if (sampleB.docxTimeMs < 3000) {
    rating = 'Good（优秀级）';
  } else {
    rating = 'Normal';
  }

  const color = rating.startsWith('Excellent') ? green : rating.startsWith('Good') ? yellow : red;
  console.log(`\n🏆 样本 B（1500字三图爆文）Word 编译评级：${bold(color(rating))}`);
  return rating;
}

async function runSample(sample, tempDir) {
  const mdPath = path.join(tempDir, `${sample.id}.md`);
  const jsonPath = path.join(tempDir, `${sample.id}.json`);
  fs.writeFileSync(mdPath, sample.markdown, 'utf8');

  let jsonTimeMs = NaN;
  let docxTimeMs = NaN;
  let docxPath = null;
  let sizeKb = NaN;
  let auditResult = { pass: false };
  let error = null;

  try {
    const jsonTiming = timeMs(() => {
      runNodeScript('md_to_json.js', [mdPath, jsonPath]);
    });
    jsonTimeMs = jsonTiming.elapsedMs;

    const docxTiming = timeMs(() => {
      const output = runNodeScript('gen_docx_v5.js', [jsonPath]);
      docxPath = parseDocxPath(output);
      if (!docxPath || !fs.existsSync(docxPath)) {
        throw new Error('无法从 gen_docx_v5.js 输出中定位 DOCX 文件');
      }
    });
    docxTimeMs = docxTiming.elapsedMs;

    auditResult = await auditDocx(docxPath, sample.imageCount);
    sizeKb = auditResult.sizeKb;
  } catch (err) {
    error = err;
  } finally {
    if (docxPath && fs.existsSync(docxPath)) {
      fs.unlinkSync(docxPath);
    }
  }

  if (error) {
    console.error(`\n${red(`❌ ${sample.name} 压测失败：${error.message}`)}`);
  }

  return {
    id: sample.id,
    name: sample.name,
    wordCount: sample.wordCount,
    imageCount: sample.imageCount,
    jsonTimeMs,
    docxTimeMs,
    sizeKb,
    auditPass: auditResult.pass,
    audit: auditResult,
    error,
  };
}

async function main() {
  const samples = [
    {
      id: 'A',
      name: '样本A：轻量级 500字',
      markdown: buildSampleA(),
      imageCount: 0,
    },
    {
      id: 'B',
      name: '样本B：爆文级 1500字',
      markdown: buildSampleB(),
      imageCount: 3,
    },
    {
      id: 'C',
      name: '样本C：深度级 3000字',
      markdown: buildSampleC(),
      imageCount: 5,
    },
  ].map((sample) => ({
    ...sample,
    wordCount: countWords(sample.markdown),
    actualImageCount: countImages(sample.markdown),
  }));

  console.log('');
  console.log(bold('🧪 Word 自动排版编译管道性能与极限压力测试'));
  console.log(cyan('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━'));
  console.log(`📦 运行编号：${RUN_ID}`);
  console.log(`🧹 临时沙箱：${path.join(os.tmpdir(), 'docx-benchmark-*')}`);
  console.log(`🔒 清理策略：fs.unlinkSync 删除 DOCX，递归清理临时目录`);
  console.log('');

  const tempDir = createTempDir();
  const results = [];

  try {
    for (const sample of samples) {
      if (sample.actualImageCount !== sample.imageCount) {
        throw new Error(`${sample.name} 配图数量不符合预期：期望 ${sample.imageCount}，实际 ${sample.actualImageCount}`);
      }

      console.log(`⏭️  开始压测：${sample.name}（${sample.wordCount} 字 / ${sample.imageCount} 图）`);
      results.push(await runSample(sample, tempDir));
    }
  } finally {
    cleanupPath(tempDir);
  }

  printReport(results);
  const rating = printRating(results);

  const failed = results.filter((item) => item.error || !item.auditPass);
  if (failed.length > 0) {
    console.log(`\n${red(`⚠️  共有 ${failed.length} 个样本未达到 PASS，请检查网络、DOCX 输出或审计结果。评级：${rating}`)}`);
    process.exitCode = 1;
    return;
  }

  console.log(`\n${green('✅ 全部样本通过：临时 DOCX 与沙箱目录已物理清理，评级：' + rating)}`);
}

main().catch((error) => {
  console.error(red(`\n❌ benchmark_docx.js 执行失败：${error.message}`));
  process.exitCode = 1;
});
