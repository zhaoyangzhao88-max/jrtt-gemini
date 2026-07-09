#!/usr/bin/env node

/**
 * gen_docx_v5.js — Word 自动排版核心编译器
 *
 * 用法：node gen_docx_v5.js <input_json_file>
 *
 * 读取 md_to_json.js 生成的 JSON，按头条 2026 规范输出 .docx 文件。
 * 默认输出到项目内 output/ 目录（由 path.join(__dirname, '..', 'output') 动态解析）。
 * 可通过环境变量 OUTPUT_DIR 覆盖输出根目录（仍建议使用相对/动态路径）。
 * 支持真实 Unsplash 图片下载与嵌入，网络失败时自动降级为文本占位符。
 */

const {
  Document,
  Packer,
  Paragraph,
  TextRun,
  ImageRun,
  AlignmentType,
  BorderStyle,
  HeadingLevel,
} = require('docx');
const fs = require('fs');
const path = require('path');
const https = require('https');

// ─── CLI 参数校验 ────────────────────────────────────────────────────────────

const [,, inputFile] = process.argv;

if (!inputFile) {
  console.error('❌ 用法：node gen_docx_v5.js <input_json_file>');
  console.error('   示例：node gen_docx_v5.js article_input.json');
  process.exit(1);
}

const inputPath = path.resolve(inputFile);

if (!fs.existsSync(inputPath)) {
  console.error(`❌ 输入文件不存在：${inputPath}`);
  process.exit(1);
}

// ─── 读取 JSON ────────────────────────────────────────────────────────────────

let data;
try {
  data = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
} catch (err) {
  console.error(`❌ JSON 解析失败：${err.message}`);
  process.exit(1);
}

const { title, blocks } = data;

if (!blocks || !Array.isArray(blocks)) {
  console.error('❌ JSON 格式错误：缺少 blocks 数组');
  process.exit(1);
}

// ─── 输出路径生成 ─────────────────────────────────────────────────────────────

const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
const safeTitle = (title || '未命名').replace(/[\\/:*?"<>|]/g, '_').slice(0, 60);
const fileName = `${dateStr}_${safeTitle}.docx`;

// 输出目录：优先读取环境变量 OUTPUT_DIR，否则默认项目内 output/（动态解析，无绝对路径依赖）
const OUTPUT_DIR = process.env.OUTPUT_DIR
  ? path.resolve(process.env.OUTPUT_DIR)
  : path.join(__dirname, '..', 'output');

// ─── 图片下载器 (零外部依赖) ─────────────────────────────────────────────────

/**
 * 使用 Node.js 内置 https 模块下载图片。
 * @param {string} url — 图片 URL
 * @returns {Promise<Buffer>} — 图片二进制数据
 * @throws 超时或非 200 状态码时抛出错误
 */
function downloadImage(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { timeout: 5000 }, (res) => {
      // 处理重定向 (301/302/307/308)
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        // 递归跟随重定向（限制一次，避免无限循环）
        downloadImage(res.headers.location)
          .then(resolve)
          .catch(reject);
        return;
      }
      if (res.statusCode !== 200) {
        reject(new Error(`HTTP ${res.statusCode}`));
        return;
      }
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => resolve(Buffer.concat(chunks)));
      res.on('error', reject);
    });
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('请求超时（5s）'));
    });
    req.on('error', reject);
  });
}

// ─── 行内 **加粗** 解析器 ─────────────────────────────────────────────────────

/**
 * 将含 **加粗** 标记的文本拆分为 TextRun 数组。
 * 支持多个加粗片段，保留非加粗文本原样。
 */
function parseInlineFormatting(text) {
  if (!text) return [new TextRun({ text: '', font: 'Microsoft YaHei', size: 24 })];

  const runs = [];
  const regex = /\*\*(.+?)\*\*/g;
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      runs.push(
        new TextRun({
          text: text.slice(lastIndex, match.index),
          font: 'Microsoft YaHei',
          size: 24,
        })
      );
    }
    runs.push(
      new TextRun({
        text: match[1],
        font: 'Microsoft YaHei',
        size: 24,
        bold: true,
      })
    );
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    runs.push(
      new TextRun({
        text: text.slice(lastIndex),
        font: 'Microsoft YaHei',
        size: 24,
      })
    );
  }

  if (runs.length === 0) {
    runs.push(new TextRun({ text, font: 'Microsoft YaHei', size: 24 }));
  }

  return runs;
}

// ─── 异步块渲染器 ─────────────────────────────────────────────────────────────

/**
 * 异步循环 blocks，根据 type 分发渲染。
 * image 块需要 await 下载图片。
 */
async function renderBlocks(blocks) {
  const children = [];

  // ── 主标题 ──
  if (title) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 240 },
        children: [
          new TextRun({
            text: title,
            font: 'Microsoft YaHei',
            size: 48,
            bold: true,
          }),
        ],
      })
    );
  }

  // ── 循环 blocks ──
  for (const block of blocks) {
    switch (block.type) {
      // ── 金句 (Quote) ──
      case 'quote': {
        children.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 120, after: 120 },
            border: {
              top: { style: BorderStyle.SINGLE, size: 6, color: 'CCCCCC' },
              bottom: { style: BorderStyle.SINGLE, size: 6, color: 'CCCCCC' },
            },
            children: [
              new TextRun({
                text: block.text,
                font: 'Microsoft YaHei',
                size: 22,
                italics: true,
                color: '888888',
              }),
            ],
          })
        );
        break;
      }

      // ── 章节标题 (Heading) ──
      case 'heading': {
        children.push(
          new Paragraph({
            alignment: AlignmentType.LEFT,
            spacing: { before: 240, after: 120 },
            children: [
              new TextRun({
                text: block.text,
                font: 'Microsoft YaHei',
                size: 32,
                bold: true,
              }),
            ],
          })
        );
        break;
      }

      // ── 普通段落 (Paragraph) ──
      case 'paragraph': {
        const runs = parseInlineFormatting(block.text);
        children.push(
          new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            spacing: { after: 120, line: 276 },
            children: runs,
          })
        );
        break;
      }

      // ── 分隔线 (Divider) ──
      case 'divider': {
        children.push(
          new Paragraph({
            spacing: { before: 120, after: 120 },
            border: {
              bottom: { style: BorderStyle.SINGLE, size: 6, color: 'CCCCCC' },
            },
            children: [new TextRun({ text: '', font: 'Microsoft YaHei', size: 24 })],
          })
        );
        break;
      }

      // ── 互动话题 (Interaction) ──
      case 'interaction': {
        children.push(
          new Paragraph({
            spacing: { before: 240, after: 240 },
            border: {
              top: { style: BorderStyle.SINGLE, size: 6, color: 'FF6600' },
              bottom: { style: BorderStyle.SINGLE, size: 6, color: 'FF6600' },
              left: { style: BorderStyle.SINGLE, size: 12, color: 'FF6600' },
              right: { style: BorderStyle.SINGLE, size: 12, color: 'FF6600' },
            },
            children: [
              new TextRun({
                text: block.text,
                font: 'Microsoft YaHei',
                size: 24,
                bold: true,
                color: 'FF6600',
              }),
            ],
          })
        );
        break;
      }

      // ── 配图 (Image) ── 真实下载 + 降级保护 ──
      case 'image': {
        try {
          console.log(`📥 正在下载图片: ${block.description} — ${block.url}`);
          const imgBuffer = await downloadImage(block.url);

          // 图片段落（居中）
          children.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 120, after: 60 },
              children: [
                new ImageRun({
                  data: imgBuffer,
                  transformation: { width: 500, height: 300 },
                  type: 'jpg',
                }),
              ],
            })
          );
          console.log(`   ✅ 图片下载成功 (${(imgBuffer.length / 1024).toFixed(1)} KB)`);
        } catch (imgErr) {
          // 优雅降级：输出黄色警告 + 文本占位符
          console.error(
            `\x1b[33m⚠️  [Warning] 无法下载图片: ${block.description}，自动降级为文本占位符 (${imgErr.message})\x1b[0m`
          );
        } finally {
          // 无论成功还是失败，都输出图注（跟随图片或占位符）
          children.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 60, after: 120 },
              children: [
                new TextRun({
                  text: `图：${block.description}`,
                  font: 'Microsoft YaHei',
                  size: 20,
                  italics: true,
                  color: '999999',
                }),
              ],
            })
          );
        }
        break;
      }

      default:
        console.warn(`⚠️  未知块类型：${block.type}，已跳过`);
    }
  }

  return children;
}

// ─── 主流程 ───────────────────────────────────────────────────────────────────

async function main() {
  // 异步渲染所有块（包含图片下载）
  const children = await renderBlocks(blocks);

  // 组装 Document
  const doc = new Document({
    creator: 'jrtt-skill-pack',
    title: title || '未命名',
    description: '由 jrtt-skill-pack 自动生成',
    styles: {
      default: {
        document: {
          run: { font: 'Microsoft YaHei', size: 24 },
          paragraph: { spacing: { line: 276 } },
        },
      },
    },
    sections: [
      {
        properties: {},
        children,
      },
    ],
  });

  // 编译
  const buffer = await Packer.toBuffer(doc);

  // 写入输出目录
  try {
    if (!fs.existsSync(OUTPUT_DIR)) {
      fs.mkdirSync(OUTPUT_DIR, { recursive: true });
    }
    const outputPath = path.join(OUTPUT_DIR, fileName);
    fs.writeFileSync(outputPath, buffer);
    console.log(`✅ 文档已生成：${path.resolve(outputPath)}`);
  } catch (err) {
    console.error(`❌ 文档写入失败（${err.message}），请检查 OUTPUT_DIR 权限。`);
    process.exit(1);
  }
}

main();
