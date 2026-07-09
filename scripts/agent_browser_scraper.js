#!/usr/bin/env agent-browser wrapper
/**
 * scripts / agent_browser_scraper.js
 *
 * 深度定制的 agent-browser 自动化浏览器抓取器
 *
 * 用法：
 *   node scripts/agent_browser_scraper.js <url>
 *
 * 示例：
 *   node scripts/agent_browser_scraper.js https://www.toutiao.com/article/...
 *
 * 工作流：
 *   1. 启动 agent-browser --auto-connect（复用用户 Chrome 登录态）
 *   2. 通过 stdin 管道发送交互指令：
 *      open <url> → wait --load networkidle → 模拟滚动 → snapshot -i → get text body
 *   3. 成功 → 正文写入 analyses/scraped_source.txt，process.exit(0)
 *   4. 失败 → 清晰报错，process.exit(1)（供 Case 3 降级管道感知）
 */

'use strict';

const { spawn }          = require('child_process');
const fs                 = require('fs');
const path               = require('path');

// ──────────────────────────────────────────────
// 0. CLI 参数校验
// ──────────────────────────────────────────────
const url = process.argv[2];

if (!url) {
  console.error('✗ [agent_browser_scraper] 缺少必要参数：<url>');
  console.error('  用法：node scripts/agent_browser_scraper.js <url>');
  process.exit(1);
}

// 简单校验 URL 格式
try {
  new URL(url);
} catch {
  console.error(`✗ [agent_browser_scraper] 无效 URL：${url}`);
  process.exit(1);
}

// ──────────────────────────────────────────────
// 1. 路径常量
// ──────────────────────────────────────────────
const projectRoot = path.resolve(__dirname, '..');
const outputFile  = path.join(projectRoot, 'analyses', 'scraped_source.txt');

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
  console.log(`\n[agent_browser_scraper] 目标 URL：${url}`);
  console.log('[agent_browser_scraper] 启动 agent-browser --auto-connect …\n');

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
      console.error('✗ [agent_browser_scraper] 未找到 agent-browser 命令。');
      console.error('  请先安装：npm install -g agent-browser');
      console.error('  或参考：https://github.com/vercel-labs/agent-browser');
    } else {
      console.error(`✗ [agent_browser_scraper] 启动失败：${err.message}`);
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

  console.log('[agent_browser_scraper] agent-browser 已就绪，开始执行动作队列 …\n');

  try {
    // ── Step 1：打开网页 ──
    console.log(`  ▸ open ${url}`);
    await sendCommand(`open ${url}`, 30000, proc);
    console.log('    ✓ 页面已打开');

    // ── Step 2：等待网络完全空闲（Ajax 异步渲染） ──
    console.log('  ▸ wait --load networkidle');
    await sendCommand('wait --load networkidle', 30000, proc);
    console.log('    ✓ 网络已完全空闲');

    // ── Step 3：模拟物理滚动（触发懒加载） ──
    console.log('  ▸ 模拟滚动至页面底部（触发懒加载）');
    await sendCommand(
      'evaluate window.scrollTo(0, document.body.scrollHeight)',
      10000,
      proc
    );
    // 等待滚动后新内容渲染
    await new Promise((r) => setTimeout(r, 2000));
    // 再滚一次确保触底
    await sendCommand(
      'evaluate window.scrollTo(0, document.body.scrollHeight)',
      10000,
      proc
    );
    await new Promise((r) => setTimeout(r, 1000));
    console.log('    ✓ 懒加载内容已触发');

    // ── Step 4：截取快照 ──
    console.log('  ▸ snapshot -i');
    const snapshotOutput = await sendCommand('snapshot -i', 15000, proc);
    console.log('    ✓ 快照已截取');
    // 将快照信息写入日志（可选）
    const snapshotLog = path.join(projectRoot, 'analyses', 'last_snapshot.txt');
    fs.writeFileSync(snapshotLog, snapshotOutput, 'utf8');

    // ── Step 5：提取正文 ──
    console.log('  ▸ get text body');
    const bodyText = await sendCommand('get text body', 15000, proc);
    console.log(`    ✓ 正文已提取（${bodyText.length} 字符）`);

    // ── Step 6：退出 agent-browser ──
    proc.stdin.write('exit\n');
    await new Promise((resolve) => proc.on('close', resolve));

    // ── Step 7：结果写入缓存文件 ──
    // 清理 agent-browser 输出的提示符/回显噪音
    const cleaned = bodyText
      .replace(/^agent-browser>\s*/gm, '')   // 去除行首提示符
      .replace(/\n{3,}/g, '\n\n')           // 合并多余空行
      .trim();

    if (!cleaned || cleaned.length < 20) {
      console.error('\n✗ [agent_browser_scraper] 提取的正文为空或过短，可能页面未正常加载。');
      console.error('  原始输出：', bodyText.slice(0, 200));
      process.exit(1);
    }

    fs.writeFileSync(outputFile, cleaned, 'utf8');

    console.log('\n══════════════════════════════════════');
    console.log(`✓ [agent_browser_scraper] 抓取成功！`);
    console.log(`  正文长度：${cleaned.length} 字符`);
    console.log(`  缓存路径：analyses/scraped_source.txt`);
    console.log('══════════════════════════════════════\n');

    process.exit(0);

  } catch (err) {
    // 确保子进程被终止
    try { proc.kill(); } catch { /* ignore */ }

    console.error('\n✗ [agent_browser_scraper] 抓取过程中发生异常：');
    console.error(`  ${err.message}`);
    if (stderrBuf.trim()) {
      console.error(`  agent-browser stderr：${stderrBuf.trim()}`);
    }
    console.error('\n  → 请检查 Case 3 降级管道切换到备用链路。\n');
    process.exit(1);
  }
}

// ──────────────────────────────────────────────
// 4. 全局未捕获异常兜底
// ──────────────────────────────────────────────
process.on('uncaughtException', (err) => {
  console.error('\n✗ [agent_browser_scraper] 未捕获异常：', err.message);
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  console.error('\n✗ [agent_browser_scraper] 未处理的 Promise 拒绝：', reason);
  process.exit(1);
});

// ──────────────────────────────────────────────
// 5. 启动
// ──────────────────────────────────────────────
main();
