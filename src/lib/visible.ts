import type { CollectionEntry } from 'astro:content';

type Item = CollectionEntry<'items'>;

const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/**
 * 条目是否应该出现在「列表类」位置（首页、分类列表、搜索、推荐位、sitemap）。
 *
 * 规则：status 必须是 active；设了 expireAt 的，过期日之后不再展示（过期当天仍算可见）。
 *
 * 背景：2026-11-28 取消了「草稿 + 人工审核」那条线，抓取即发布（写入就是 active），
 * 所以 expireAt 成了唯一的「从列表下线」机制 —— 新闻 7 天、交易类 30 天、指南 365 天，
 * 由 scraper/run.js 写入。
 */
export function isVisible(item: Item, now: Date = new Date()): boolean {
  if (item.data.status !== 'active') return false;

  const exp = item.data.expireAt as Date | undefined;
  if (!exp) return true;

  return dayStart(exp) >= dayStart(now);
}

/**
 * 条目是否要有自己的详情页。
 *
 * 与 isVisible 的差别只有一个：**忽略 expireAt**。
 * 过期只是「从列表撤下」，不等于删除 —— 页面永久保留、URL 不变，
 * 外部链接和搜索引擎收录都不会变成 404（2026-12-02 老板拍板）。
 *
 * 注意：status 为 expired 的条目（AI 判低相关、从未上线）依然不建页面，
 * 否则 5000+ 条废弃稿会重新占满 URL 和构建时间。
 */
export function isPublished(item: Item): boolean {
  return item.data.status === 'active';
}

/** 是否属于「已归档」：发布过，但已过展示期。 */
export function isArchived(item: Item, now: Date = new Date()): boolean {
  return isPublished(item) && !isVisible(item, now);
}
