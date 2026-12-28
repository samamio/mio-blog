import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const config = JSON.parse(await fs.readFile(path.join(rootDir, 'blog.config.json'), 'utf8'));

const sourceDir = process.env.OBSIDIAN_BLOG_DIR || config.obsidianSourceDir;
const targetDir = path.join(rootDir, 'content');

async function copyMarkdownTree(src, dest) {
  await fs.mkdir(dest, { recursive: true });
  const entries = await fs.readdir(src, { withFileTypes: true });
  let copiedCount = 0;

  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);

    if (entry.isDirectory()) {
      copiedCount += await copyMarkdownTree(srcPath, destPath);
    } else if (entry.isFile() && /\.(md|png|jpe?g|gif|webp|svg)$/i.test(entry.name)) {
      await fs.copyFile(srcPath, destPath);
      copiedCount += 1;
    }
  }
  return copiedCount;
}

async function main() {
  try {
    await fs.access(sourceDir);
  } catch {
    console.error(`无法访问源目录: ${sourceDir}`);
    process.exit(1);
  }

  await fs.rm(targetDir, { recursive: true, force: true });
  const count = await copyMarkdownTree(sourceDir, targetDir);
  console.log(`✅ 已从 Obsidian 同步 ${count} 个文件到 content/`);
}

main();
