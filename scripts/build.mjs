import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const contentDir = path.join(rootDir, 'content');
const srcDir = path.join(rootDir, 'src');
const distDir = path.join(rootDir, 'dist');
const config = JSON.parse(await fs.readFile(path.join(rootDir, 'blog.config.json'), 'utf8'));

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function stripMarkdown(md) {
  return md
    .replace(/^---[\s\S]*?---\n?/, '')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/^[-*_]{3,}\s*$/gm, '')
    .replace(/[*_~]/g, '')
    .replace(/\|/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseFrontmatter(raw) {
  const normalized = raw.replace(/\r\n/g, '\n');
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) {
    return { meta: {}, body: normalized };
  }
  const meta = {};
  const lines = match[1].split('\n');
  for (const line of lines) {
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    let val = line.slice(idx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1).replace(/\\"/g, '"').replace(/\\'/g, "'");
    } else if (val.startsWith('[') && val.endsWith(']')) {
      val = val
        .slice(1, -1)
        .split(',')
        .map((s) => s.trim().replace(/^['"]|['"]$/g, ''))
        .filter(Boolean);
    }
    meta[key] = val;
  }
  return { meta, body: match[2] };
}

function formatInline(text) {
  // Preserve <br> tags temporarily
  const BR_TOKEN = '___BR_TOKEN___';
  let s = text.replace(/<br\s*\/?>/gi, BR_TOKEN);

  // Extract inline code first so markdown inside code is untouched
  const codes = [];
  s = s.replace(/`([^`]+)`/g, (_, code) => {
    const idx = codes.length;
    codes.push(`<code>${escapeHtml(code)}</code>`);
    return `___CODE_${idx}___`;
  });

  // Escape HTML
  s = escapeHtml(s);

  // Images: ![alt](url "title")
  s = s.replace(/!\[([^\]]*)\]\((\S+?)(?:\s+&quot;([^&]*)&quot;)?\)/g, (_, alt, url, title) => {
    const caption = title || alt || '';
    const captionHtml = caption ? `<figcaption>${caption}</figcaption>` : '';
    return `<figure class="md-figure"><img src="${url}" alt="${alt || caption}" loading="lazy" data-lightbox="true" />${captionHtml}</figure>`;
  });

  // Links: [text](url "title")
  s = s.replace(/\[([^\]]+)\]\((\S+?)(?:\s+&quot;([^&]*)&quot;)?\)/g, (_, label, url, title) => {
    const titleAttr = title ? ` title="${title}"` : '';
    const isExternal = /^https?:\/\//i.test(url);
    const extAttrs = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
    return `<a href="${url}"${titleAttr}${extAttrs}>${label}</a>`;
  });

  // Bold + Italic: ***text*** or _**text**_ or **_text_**
  s = s.replace(/\*\*\*([^\n*]+?)\*\*\*/g, '<strong><em>$1</em></strong>');
  s = s.replace(/_\*\*([^\n*]+?)\*\*_/g, '<strong><em>$1</em></strong>');
  s = s.replace(/\*\*_([^\n_]+?)_\*\*/g, '<strong><em>$1</em></strong>');

  // Bold: **text** (also gracefully close unclosed leading ** in short quote headings)
  s = s.replace(/\*\*([^\n*]+?)\*\*/g, '<strong>$1</strong>');
  if (/^\*\*[^*]+$/.test(s.trim())) {
    s = `<strong>${s.trim().slice(2)}</strong>`;
  }

  // Italic: *text* (avoid matching mid-word or lone asterisks)
  s = s.replace(/(^|[\s（(「《])\*([^\s*][^*\n]*?[^\s*]|[^\s*])\*(?=[\s.,;:!?。，；：！？）)」》]|$)/g, '$1<em>$2</em>');

  // Strikethrough: ~~text~~
  s = s.replace(/~~([^~]+)~~/g, '<del>$1</del>');

  // Restore <br> and inline code
  s = s.replaceAll(BR_TOKEN, '<br />');
  s = s.replace(/___CODE_(\d+)___/g, (_, idx) => codes[Number(idx)]);

  return s;
}

function isTableSeparator(line) {
  return /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line);
}

function splitTableRow(line) {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
  return trimmed.split('|').map((cell) => cell.trim());
}

function renderMarkdown(md) {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const html = [];
  const toc = [];
  let headingIdx = 0;
  let i = 0;

  const isSpecialBlockStart = (line, nextLine) => {
    const t = line.trim();
    if (!t) return true;
    if (/^```/.test(t)) return true;
    if (/^#{1,6}\s+/.test(t)) return true;
    if (/^([-*_])\1{2,}\s*$/.test(t)) return true;
    if (/^>\s?/.test(t)) return true;
    if (/^[-*+]\s+/.test(t)) return true;
    if (/^\d+\.\s+/.test(t)) return true;
    if (t.includes('|') && nextLine && isTableSeparator(nextLine)) return true;
    if (/^!\[[^\]]*\]\([^)]+\)$/.test(t)) return true;
    return false;
  };

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (/^```/.test(trimmed)) {
      const lang = trimmed.slice(3).trim();
      const codeLines = [];
      i += 1;
      while (i < lines.length && !/^```/.test(lines[i].trim())) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1; // skip closing ```
      if (lang.toLowerCase() === 'mermaid') {
        html.push(`<div class="mermaid">${escapeHtml(codeLines.join('\n'))}</div>`);
      } else {
        const langClass = lang ? ` class="language-${escapeHtml(lang)}"` : '';
        html.push(`<pre><code${langClass}>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
      }
      continue;
    }

    // Horizontal rule
    if (/^([-*_])\1{2,}\s*$/.test(trimmed)) {
      html.push('<hr />');
      i += 1;
      continue;
    }

    // Headings
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const rawTitle = headingMatch[2].trim();
      const cleanTitle = stripMarkdown(rawTitle);
      headingIdx += 1;
      const id = `section-${headingIdx}`;
      toc.push({ id, level, text: cleanTitle });
      html.push(`<h${level} id="${id}">${formatInline(rawTitle)}</h${level}>`);
      i += 1;
      continue;
    }

    // Standalone image
    if (/^!\[[^\]]*\]\([^)]+\)$/.test(trimmed)) {
      html.push(formatInline(trimmed));
      i += 1;
      continue;
    }

    // Table
    if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(lines[i]);
      i += 2; // skip header & separator
      const rows = [];
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
        rows.push(splitTableRow(lines[i]));
        i += 1;
      }
      const thead = `<thead><tr>${headers.map((h) => `<th>${formatInline(h)}</th>`).join('')}</tr></thead>`;
      const tbody = `<tbody>${rows
        .map((r) => `<tr>${headers.map((_, colIdx) => `<td>${formatInline(r[colIdx] || '')}</td>`).join('')}</tr>`)
        .join('')}</tbody>`;
      html.push(`<div class="table-wrap"><table>${thead}${tbody}</table></div>`);
      continue;
    }

    // Blockquote
    if (/^>\s?/.test(trimmed)) {
      const quoteLines = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      const quoteHtml = quoteLines
        .map((ql) => (ql ? `<p>${formatInline(ql)}</p>` : ''))
        .join('');
      html.push(`<blockquote>${quoteHtml}</blockquote>`);
      continue;
    }

    // Unordered list
    if (/^[-*+]\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        const itemText = lines[i].trim().replace(/^[-*+]\s+/, '');
        items.push(`<li>${formatInline(itemText)}</li>`);
        i += 1;
      }
      html.push(`<ul>${items.join('')}</ul>`);
      continue;
    }

    // Ordered list (supports continuation indented lines)
    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        const parts = [lines[i].trim().replace(/^\d+\.\s+/, '')];
        i += 1;
        while (
          i < lines.length &&
          lines[i].trim() &&
          /^(?:\t|  +)/.test(lines[i]) &&
          !/^\d+\.\s+/.test(lines[i].trim()) &&
          !/^[-*+]\s+/.test(lines[i].trim())
        ) {
          parts.push(lines[i].trim());
          i += 1;
        }
        items.push(`<li>${parts.map((p) => formatInline(p)).join('<br />')}</li>`);
      }
      html.push(`<ol>${items.join('')}</ol>`);
      continue;
    }

    // Paragraph (stop before special blocks like tables, headings, lists, images)
    const paraLines = [];
    while (i < lines.length && !isSpecialBlockStart(lines[i], lines[i + 1])) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    if (paraLines.length > 0) {
      html.push(`<p>${formatInline(paraLines.join(' '))}</p>`);
    } else {
      i += 1;
    }
  }

  return { html: html.join('\n'), toc };
}

function inferTags(title, plainText) {
  const haystack = `${title} ${plainText.slice(0, 600)}`.toLowerCase();
  const matched = [];
  for (const rule of config.tagRules || []) {
    const score = rule.keywords.reduce(
      (acc, kw) => acc + (haystack.includes(kw.toLowerCase()) ? 1 : 0),
      0
    );
    if (score > 0) {
      matched.push({ tag: rule.tag, score });
    }
  }
  matched.sort((a, b) => b.score - a.score);
  const topTags = matched.slice(0, 2).map((m) => m.tag);
  return topTags.length > 0 ? topTags : ['随笔思考'];
}

function extractFirstImage(md) {
  const m = md.match(/!\[([^\]]*)\]\((\S+?)(?:\s+"[^"]*")?\)/);
  return m ? m[2] : null;
}

function countWords(plainText) {
  const cjk = (plainText.match(/[\u4e00-\u9fff]/g) || []).length;
  const latin = (plainText.replace(/[\u4e00-\u9fff]/g, ' ').match(/[A-Za-z0-9]+/g) || []).length;
  return cjk + latin;
}

function makeSlug(relPath) {
  const hash = crypto.createHash('sha1').update(relPath).digest('hex').slice(0, 8);
  return `post-${hash}`;
}

async function collectMarkdownFiles(dir, baseDir = dir) {
  const results = [];
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await collectMarkdownFiles(fullPath, baseDir)));
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      results.push(path.relative(baseDir, fullPath));
    }
  }
  return results;
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function generateRss(posts) {
  const siteUrl = (config.site.siteUrl || 'https://example.com').replace(/\/$/, '');
  const items = posts
    .map(
      (p) => `    <item>
      <title>${escapeXml(p.title)}</title>
      <link>${siteUrl}/#/post/${p.slug}</link>
      <guid>${siteUrl}/#/post/${p.slug}</guid>
      <description>${escapeXml(p.summary)}</description>
      <category>${escapeXml(p.tags.join(', '))}</category>
    </item>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${escapeXml(config.site.title)}</title>
    <link>${siteUrl}</link>
    <description>${escapeXml(config.site.subtitle)}</description>
    <language>zh-CN</language>
${items}
  </channel>
</rss>
`;
}

async function copyDir(src, dest) {
  await fs.mkdir(dest, { recursive: true });
  const entries = await fs.readdir(src, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      await copyDir(s, d);
    } else {
      await fs.copyFile(s, d);
    }
  }
}

async function main() {
  await fs.mkdir(distDir, { recursive: true });
  await fs.mkdir(path.join(distDir, 'data'), { recursive: true });

  const relFiles = await collectMarkdownFiles(contentDir);
  const posts = [];
  const drafts = [];

  const yearOrder = config.yearOrder || ['2026', '2025', '2024', '2023', '2022', '2021', '更早'];
  const getYearRank = (y) => {
    const idx = yearOrder.indexOf(y);
    return idx === -1 ? 999 : idx;
  };

  for (const relPath of relFiles) {
    const fullPath = path.join(contentDir, relPath);
    const raw = await fs.readFile(fullPath, 'utf8');
    const stat = await fs.stat(fullPath);
    const parts = relPath.split(path.sep);
    const yearFolder = parts.length > 1 ? parts[0] : '未分类';
    const fileName = path.basename(relPath, '.md');
    const { meta, body } = parseFrontmatter(raw);
    const trimmedBody = body.trim();

    if (!trimmedBody || meta.draft === 'true') {
      drafts.push({
        title: meta.title || fileName,
        year: String(meta.year || yearFolder),
        sourcePath: relPath,
      });
      continue;
    }

    const title = meta.title || fileName;
    const plainText = stripMarkdown(trimmedBody);
    const wordCount = countWords(plainText);
    const readingMinutes = Math.max(1, Math.ceil(wordCount / 380));
    const summary =
      meta.summary ||
      meta.description ||
      (plainText.length > 135 ? `${plainText.slice(0, 135).trim()}…` : plainText);
    const cover = meta.cover || extractFirstImage(trimmedBody);
    const tags = Array.isArray(meta.tags) && meta.tags.length > 0
      ? meta.tags
      : inferTags(title, plainText);
    const { html, toc } = renderMarkdown(trimmedBody);

    posts.push({
      slug: meta.slug || makeSlug(relPath),
      title,
      year: String(meta.year || yearFolder),
      date: meta.date || yearFolder,
      tags,
      summary,
      cover,
      wordCount,
      readingMinutes,
      toc,
      html,
      searchText: `${title} ${tags.join(' ')} ${plainText}`.slice(0, 4000),
      sourcePath: relPath,
      mtimeMs: stat.mtimeMs,
    });
  }

  // Sort posts: by year rank ascending, then date descending, then richer first
  posts.sort((a, b) => {
    const diff = getYearRank(a.year) - getYearRank(b.year);
    if (diff !== 0) return diff;
    const dateDiff = String(b.date).localeCompare(String(a.date));
    if (dateDiff !== 0) return dateDiff;
    return b.wordCount - a.wordCount;
  });

  drafts.sort((a, b) => getYearRank(a.year) - getYearRank(b.year));

  const payload = {
    generatedAt: new Date().toISOString(),
    site: config.site,
    showDraftsInArchive: config.showDraftsInArchive !== false,
    stats: {
      totalPosts: posts.length,
      totalDrafts: drafts.length,
      totalWords: posts.reduce((sum, p) => sum + p.wordCount, 0),
      years: [...new Set(posts.map((p) => p.year))],
      tags: Object.entries(
        posts.reduce((acc, p) => {
          for (const t of p.tags) acc[t] = (acc[t] || 0) + 1;
          return acc;
        }, {})
      )
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count),
    },
    posts,
    drafts,
  };

  await fs.writeFile(
    path.join(distDir, 'data', 'blog.json'),
    JSON.stringify(payload, null, 2),
    'utf8'
  );
  await fs.writeFile(path.join(distDir, 'rss.xml'), generateRss(posts), 'utf8');
  await fs.writeFile(path.join(distDir, '.nojekyll'), '', 'utf8');
  if (config.site?.siteUrl && !config.site.siteUrl.includes('example.com')) {
    const hostname = new URL(config.site.siteUrl).hostname;
    await fs.writeFile(path.join(distDir, 'CNAME'), `${hostname}\n`, 'utf8');
  }
  await copyDir(srcDir, distDir);

  console.log(
    `✨ 构建完成：${posts.length} 篇正式文章（共 ${payload.stats.totalWords.toLocaleString()} 字），${drafts.length} 篇草稿灵感 -> dist/`
  );
}

main();
