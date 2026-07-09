#!/usr/bin/env agent-browser wrapper
/**
 * scripts / agent_browser_featured.js
 *
 * 精选范文深度定向抓取器
 *
 * 用法：
 *   node scripts/agent_browser_featured.js <featured_url>
 *
 * 示例：
 *   node scripts/agent_browser_featured.js https://www.toutiao.com/article/1234567890/
 *
 * 工作流：
 *   1. 启动 agent-browser --auto-connect（复用用户 Chrome 登录态）
 *   2. 通过 stdin 管道发送交互指令：
 *      open <url> → wait --load networkidle → 模拟阅读滑动（3×800px + 1s 停顿）
 *      → snapshot -i → evaluate document.documentElement.outerHTML
 *   3. 成功 → 原始 HTML 写入 analyses/temp_featured_raw.html，process.exit(0)
 *   4. 失败 → 清晰报错，process.exit(1)
 */

'use strict';

const { spawn }          = require('child_process');
const fs                 = require('fs');
const path               = require('path');

// ──────────────────────────────────────────────
// 0. CLI 参数校验
// ──────────────────────────────────────────────
const featuredUrl = process.argv[2] || 'https://www.toutiao.com/article/721234567890/';

try {
  new URL(featuredUrl);
} catch {
  console.error(`✗ [agent_browser_featured] 无效 URL：${featuredUrl}`);
  process.exit(1);
}

// ──────────────────────────────────────────────
// 1. 路径常量
// ──────────────────────────────────────────────
const projectRoot = path.resolve(__dirname, '..');
const analysesDir = path.join(projectRoot, 'analyses');
const outputFile  = path.join(analysesDir, 'temp_featured_raw.html');

// 确保 analyses 目录存在
fs.mkdirSync(analysesDir, { recursive: true });

// ──────────────────────────────────────────────
// 2. 工具函数：向 agent-browser 发送一行命令，等待回显后返回
// ──────────────────────────────────────────────
/**
 * @param {string}        cmd     - 要发送的命令行
 * @param {number}        timeout - 该步骤超时毫秒数
 * @param {import('child_process').ChildProcess} proc - agent-browser 子进程
 * @returns {Promise<string>}   - 命令执行期间的增量输出
 */
function sendCommand(cmd, timeout, proc) {
  return new Promise((resolve, reject) => {
    let output = '';
    let settled = false;

    const onData = (chunk) => {
      output += chunk.toString();
      // 当输出中出现 agent-browser 提示符（>）时，认为命令已完成
      if (output.trimEnd().endsWith('>')) {
        settle();
      }
    };

    const settle = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      proc.stdout.off('data', onData);
      proc.stderr.off('data', onErrData);
      resolve(output);
    };

    const onErrData = (chunk) => {
      output += chunk.toString();
    };

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        proc.stdout.off('data', onData);
        proc.stderr.off('data', onErrData);
        reject(new Error(`命令超时（${timeout}ms）：${cmd}`));
      }
    }, timeout);

    proc.stdout.on('data', onData);
    proc.stderr.on('data', onErrData);
    proc.stdin.write(cmd + '\n');
  });
}

// ──────────────────────────────────────────────
// 3. 主流程
// ──────────────────────────────────────────────
async function main() {
  console.log(`\n[agent_browser_featured] 目标精选范文 URL：${featuredUrl}`);
  console.log('[agent_browser_featured] 启动 agent-browser --auto-connect …\n');

  // ── 3.1 启动 agent-browser ──
  const proc = spawn('agent-browser', ['--auto-connect'], {
    cwd: projectRoot,
    stdio: ['pipe', 'pipe', 'pipe'],
    shell: true,          // Windows 下需要 shell 解析
  });

  let stderrBuf = '';

  proc.stderr.on('data', (chunk) => {
    stderrBuf += chunk.toString();
  });

  proc.on('error', (err) => {
    if (err.code === 'ENOENT') {
      console.error('✗ [agent_browser_featured] 未找到 agent-browser 命令。');
      console.error('  请先安装：npm install -g agent-browser');
      console.error('  或参考：https://github.com/vercel-labs/agent-browser');
    } else {
      console.error(`✗ [agent_browser_featured] 启动失败：${err.message}`);
    }
    process.exit(1);
  });

  // 等待 agent-browser 就绪（出现提示符 >）
  await new Promise((resolve, reject) => {
    let buf = '';
    const onData = (chunk) => {
      buf += chunk.toString();
      if (buf.includes('>')) {
        proc.stdout.off('data', onData);
        clearTimeout(timer);
        resolve();
      }
    };
    const timer = setTimeout(() => {
      proc.stdout.off('data', onData);
      reject(new Error('agent-browser 启动超时（10s），未检测到提示符'));
    }, 10000);
    proc.stdout.on('data', onData);
  });

  console.log('[agent_browser_featured] agent-browser 已就绪，开始执行深度加载动作序列 …\n');

  try {
    // ── Step 1：打开精选文章网页 ──
    console.log(`  ▸ open ${featuredUrl}`);
    await sendCommand(`open ${featuredUrl}`, 30000, proc);
    console.log('    ✓ 精选文章页面已打开');

    // ── Step 2：等待网络完全空闲（Ajax 异步渲染、评论加载） ──
    console.log('  ▸ wait --load networkidle');
    await sendCommand('wait --load networkidle', 30000, proc);
    console.log('    ✓ 网络已完全空闲（动态评论与 Ajax 数据加载完毕）');

    // ── Step 3：模拟阅读滑动（分三次，每次 800 像素 + 1 秒停顿） ──
    console.log('  ▸ 模拟阅读滑动（3 × 800px + 1s 停顿，触发懒加载）');
    for (let i = 1; i <= 3; i++) {
      await sendCommand(
        `evaluate window.scrollBy(0, 800)`,
        10000,
        proc
      );
      console.log(`    · 第 ${i} 次滚动 800px 完成，停顿 1s …`);
      await new Promise((r) => setTimeout(r, 1000));
    }
    console.log('    ✓ 懒加载段落与配图已全部触发');

    // ── Step 4：截取带 DOM 结构的快报 ──
    console.log('  ▸ snapshot -i');
    const snapshotOutput = await sendCommand('snapshot -i', 15000, proc);
    console.log('    ✓ DOM 快照已截取');

    // ── Step 5：提取完整原始 HTML ──
    console.log('  ▸ evaluate document.documentElement.outerHTML');
    const rawHtml = await sendCommand(
      'evaluate document.documentElement.outerHTML',
      15000,
      proc
    );
    console.log(`    ✓ 完整 HTML 已提取（${rawHtml.length} 字符）`);

    // ── Step 6：退出 agent-browser ──
    proc.stdin.write('exit\n');
    await new Promise((resolve) => proc.on('close', resolve));

    // ── Step 7：结果写入文件 ──
    // 清理 agent-browser 输出的提示符/回显噪音
    const cleaned = rawHtml
      .replace(/^agent-browser>\s*/gm, '')   // 去除行首提示符
      .replace(/\n{3,}/g, '\n\n')           // 合并多余空行
      .trim();

    if (!cleaned || cleaned.length < 100) {
      console.error('\n✗ [agent_browser_featured] 提取的 HTML 为空或过短，可能页面未正常加载。');
      console.error('  原始输出：', rawHtml.slice(0, 200));
      process.exit(1);
    }

    fs.writeFileSync(outputFile, cleaned, 'utf8');

    console.log('\n══════════════════════════════════════════════');
    console.log(`✓ [agent_browser_featured] 精选范文抓取成功！`);
    console.log(`  HTML 长度：${cleaned.length} 字符`);
    console.log(`  输出路径：analyses/temp_featured_raw.html`);
    console.log('══════════════════════════════════════════════\n');

    process.exit(0);

  } catch (err) {
    // 确保子进程被终止
    try { proc.kill(); } catch { /* ignore */ }

    console.error('\n✗ [agent_browser_featured] 抓取过程中发生异常：');
    console.error(`  ${err.message}`);
    if (stderrBuf.trim()) {
      console.error(`  agent-browser stderr：${stderrBuf.trim()}`);
    }
    console.error('\n  → agent-browser 可能未安装或执行超时，请检查环境。\n');
    process.exit(1);
  }
}

// ──────────────────────────────────────────────
// 4. 全局未捕获异常兜底
// ──────────────────────────────────────────────
process.on('uncaughtException', (err) => {
  console.error('\n✗ [agent_browser_featured] 未捕获异常：', err.message);
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  console.error('\n✗ [agent_browser_featured] 未处理的 Promise 拒绝：', reason);
  process.exit(1);
});

// ──────────────────────────────────────────────
// 5. 启动
// ──────────────────────────────────────────────
main();
