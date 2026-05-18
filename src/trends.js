function stripHtml(value) {
  return String(value || "")
    .replace(/<script[\s\S]*?<\/script>/giu, "")
    .replace(/<style[\s\S]*?<\/style>/giu, "")
    .replace(/<[^>]+>/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
}

function decodeXml(value) {
  return String(value || "")
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", "\"")
    .replaceAll("&#39;", "'");
}

function pickTag(item, tag) {
  const match = item.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "iu"));
  return decodeXml(stripHtml(match?.[1] || ""));
}

function parseRss(xml) {
  return [...String(xml || "").matchAll(/<item\b[\s\S]*?<\/item>/giu)]
    .map((match) => {
      const item = match[0];
      return {
        title: pickTag(item, "title"),
        source: pickTag(item, "source") || "Google News",
        publishedAt: pickTag(item, "pubDate"),
        summary: pickTag(item, "description")
      };
    })
    .filter((item) => item.title);
}

export async function fetchTrendBrief({ region, seed, limit = 8 }) {
  const queries = [
    [region, seed].filter(Boolean).join(" "),
    [region, "留学生 华人 生活"].filter(Boolean).join(" "),
    [region, "网购 快递 物流 海关"].filter(Boolean).join(" "),
    [region, "消费 生活 出行"].filter(Boolean).join(" ")
  ].filter(Boolean);
  const seen = new Set();
  const items = [];
  for (const query of queries) {
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(`${query} when:14d`)}&hl=zh-CN&gl=CN&ceid=CN:zh-Hans`;
    const response = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 XHS Workbench" },
      signal: AbortSignal.timeout(12000)
    });
    if (!response.ok) throw new Error(`热点资讯获取失败 HTTP ${response.status}`);
    for (const item of parseRss(await response.text())) {
      const key = item.title;
      if (seen.has(key)) continue;
      seen.add(key);
      items.push(item);
      if (items.length >= limit) break;
    }
    if (items.length >= limit) break;
  }
  return {
    region,
    query: queries.join(" | "),
    fetchedAt: new Date().toISOString(),
    items
  };
}
