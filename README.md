# 拾光与思考 · 个人博客

基于 Obsidian `PKM/博客` 目录自动构建的极简现代个人博客，零外部依赖、构建极快、支持直接部署到任意静态托管平台。

## 核心特性

- **Obsidian 原生工作流**：按年份目录自动归档，自动跳过空草稿并在归档页展示为「写作灵感」，支持可选 YAML Frontmatter（`title`、`date`、`tags`、`summary`、`cover`、`draft`）。
- **出版级阅读体验**：暖纸白 / 深暖炭双主题切换、标准 / 大字号切换、顶部阅读进度条、自动提取文章目录（TOC）与滚动高亮、图片全屏灯箱、GFM 表格优雅排版。
- **高效检索与筛选**：支持按主题标签与年份快速筛选，内置 `⌘K` / `/` 全局快捷键全文搜索（支持键盘上下选择与关键词高亮）。
- **RSS 订阅**：每次构建自动生成 `dist/rss.xml`。

## 常用命令

```bash
# 从 Obsidian 目录同步最新文章到 content/
npm run sync

# 构建静态博客到 dist/
npm run build

# 一键同步并重新构建
npm run sync-and-build

# 构建并启动本地预览（默认 http://localhost:4321）
npm run dev
```

## 个性化配置

编辑项目根目录的 `blog.config.json`，可自由修改博客标题、副标题、个人简介、页脚文案、Obsidian 源目录路径以及自动标签归类规则。

## 部署

`dist/` 目录为纯静态网站文件，可直接上传或关联部署至：
- GitHub Pages
- Vercel / Netlify / Cloudflare Pages
- 任意对象存储或静态 Web 服务器
