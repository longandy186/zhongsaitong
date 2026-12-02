import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const ITEMS_DIR = path.join(ROOT, 'src/content/items');

// 与 scraper/run.js 的 TTL_DAYS 保持一致
const TTL_DAYS = { news: 7, guide: 365, rentals: 30, secondhand: 30, jobs: 30, supply: 30 };

/**
 * 算出「已归档」的详情页路径集合。
 *
 * 过期条目仍然会有详情页（URL 永久保留，避免收录变 404），
 * 但不该出现在 sitemap 里 —— sitemap 只放「当前在列表中可见」的内容，
 * 否则搜索引擎会被 5000+ 条旧稿稀释。
 *
 * 这里直接读 .md 的 frontmatter，因为 astro.config 在 content 解析之前执行。
 */
function collectArchivedPaths() {
  const archived = new Set();
  if (!fs.existsSync(ITEMS_DIR)) return archived;

  const today = new Date();
  const dayStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

  for (const file of fs.readdirSync(ITEMS_DIR)) {
    if (!file.endsWith('.md')) continue;

    let head = '';
    try {
      head = fs.readFileSync(path.join(ITEMS_DIR, file), 'utf8').split('\n---')[0];
    } catch {
      continue;
    }

    const pick = (key) => {
      const m = head.match(new RegExp(`^${key}:\\s*"?([^"\\n]+)"?\\s*$`, 'm'));
      return m ? m[1].trim() : '';
    };

    // 只有 active 才会有详情页，其余（expired 废弃稿）本来就没有 URL
    if (pick('status') !== 'active') continue;

    const category = pick('category');
    if (!category) continue;

    const dateStr = pick('date');
    if (!dateStr) continue;

    const expStr = pick('expireAt');
    let expireAt;
    if (expStr) {
      expireAt = new Date(`${expStr}T00:00:00`);
    } else {
      // 历史数据没有 expireAt：按 date + TTL 推（与 run.js 规则一致）
      expireAt = new Date(`${dateStr}T00:00:00`);
      expireAt.setDate(expireAt.getDate() + (TTL_DAYS[category] ?? 7));
    }

    if (dayStart(expireAt) < dayStart(today)) {
      archived.add(`/${category}/${file.replace(/\.md$/, '')}/`);
    }
  }

  return archived;
}

const ARCHIVED = collectArchivedPaths();

export default defineConfig({
  site: 'https://zhongsaitong.com',
  output: 'static',
  build: {
    assets: '_assets',
  },
  integrations: [
    sitemap({
      filter: (page) => {
        // 旧 /post/ 兼容路由不进 sitemap，AI 只抓 GEO 友好 URL
        if (page.includes('/post/')) return false;

        // 归档页（过期但保留 URL）不进 sitemap
        let p = '';
        try {
          p = decodeURIComponent(new URL(page).pathname);
        } catch {
          p = page;
        }
        return !ARCHIVED.has(p);
      },
    }),
  ],
});
