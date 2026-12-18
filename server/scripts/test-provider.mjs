import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { createUpstream } from "../src/upstream.js";

async function readSecret(name) {
  if (!process.stdin.isTTY) throw new Error("需要在交互式终端中运行。");
  // Use terminal editing, but discard all input echoes, including pasted text.
  const output = new Writable({ write(_chunk, _encoding, done) { done(); } });
  const rl = createInterface({ input: process.stdin, output, terminal: true, historySize: 0 });
  const controller = new AbortController();
  rl.once("SIGINT", () => controller.abort());
  process.stdout.write(`请粘贴 ${name} 并按回车（输入隐藏，Ctrl+C 取消） `);
  try {
    return (await rl.question("", { signal: controller.signal })).trim();
  } finally {
    rl.close();
    process.stdout.write("\n");
  }
}

async function main() {
  const vendor = process.argv[2];
  if (process.argv.length !== 3 || !["deepseek", "caiyun"].includes(vendor)) {
    throw new Error("用法  node server/scripts/test-provider.mjs deepseek 或 caiyun");
  }
  const name = vendor === "deepseek" ? "DEEPSEEK_API_KEY" : "CAIYUN_TOKEN";
  const secret = await readSecret(name);
  if (!secret) throw new Error("密钥为空，未发送请求。");
  const relay = createUpstream({ CLOUD_CHOICES: vendor, [name]: secret });
  const result = await relay.translate({ vendor, text: "Good morning.", from: "en", to: "zh-CN" });
  if (!result.ok || result.vendor !== vendor) {
    console.error(vendor, result.code || "unexpected_provider");
    process.exitCode = 1;
    return;
  }
  console.log(vendor, result.translation);
}

try {
  await main();
} catch (error) {
  console.error(error.name === "AbortError" ? "已取消。" : error.message);
  process.exitCode = 1;
}
// A Windows console can keep stdin alive even after readline closes.
await Promise.all([process.stdout, process.stderr].map(stream =>
  new Promise(resolve => stream.write("", resolve))));
process.exit(process.exitCode ?? 0);
