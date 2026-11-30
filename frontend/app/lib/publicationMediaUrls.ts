export function publicationMediaUrls<T extends { id: string; updatedAt?: unknown }>(item: T, base: string): T {
  function visit(value: unknown, path: (string | number)[]): unknown {
    if (typeof value === "string" && /^data:image\/(png|jpe?g|webp|gif|avif);base64,/i.test(value)) {
      const params = new URLSearchParams({ path: JSON.stringify(path), v: String(item.updatedAt ?? "") });
      return `${base}/api/publications/${encodeURIComponent(item.id)}/media?${params}`;
    }
    if (Array.isArray(value)) return value.map((v, i) => visit(v, [...path, i]));
    if (value && typeof value === "object" && !(value instanceof Date)) {
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, visit(v, [...path, k])]));
    }
    return value;
  }
  return visit(item, []) as T;
}
