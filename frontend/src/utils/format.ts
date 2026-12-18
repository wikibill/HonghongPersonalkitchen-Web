export function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function formatDotDate(iso: string): string {
  return String(iso || todayIso()).replace(/-/g, ".");
}

const CN_NUMS = ["零", "壹", "贰", "叁", "肆", "伍", "陆", "柒", "捌", "玖", "拾"];

export function toChineseCount(n: number): string {
  if (n <= 0) return "零";
  if (n <= 10) return CN_NUMS[n];
  if (n < 20) return `拾${CN_NUMS[n - 10]}`;
  if (n < 100) {
    const tens = Math.floor(n / 10);
    const rem = n % 10;
    return `${CN_NUMS[tens]}拾${rem ? CN_NUMS[rem] : ""}`;
  }
  return String(n);
}

export function formatSeconds(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

export function dishSummary(dish: {
  ingredients: { name: string }[];
  tips?: string;
  duration?: number;
  tags?: string[];
}): string {
  if (dish.ingredients && dish.ingredients.length) {
    const names = dish.ingredients
      .slice(0, 4)
      .map((i) => i.name)
      .filter(Boolean)
      .join(" · ");
    if (names) return names;
  }
  if (dish.tips) return dish.tips;
  if (dish.duration) return `约 ${dish.duration} 分钟`;
  if (dish.tags && dish.tags.length) return dish.tags.join(" · ");
  return "现点现做";
}
