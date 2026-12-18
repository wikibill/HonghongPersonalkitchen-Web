import type { Dish, ExtraShoppingItem, PantryItem } from "../types";

const OPTIONAL_NOTE = /^(?:可选|可不放|可不加|可省略|备用)$/;
const PREP_NOTE =
  /^(?:洗净|沥干|擦干|焯水|解冻|切(?:成)?(?:薄片|厚片|片|丝|条|段|小块|块|小丁|丁|末|碎)|剁碎|拍碎)(?:备用)?$/;

function qualifierOf(text: string): string {
  return text
    .split(/[，,、；;]/)
    .map((part) => part.trim())
    .filter((part) => part && !OPTIONAL_NOTE.test(part) && !PREP_NOTE.test(part))
    .join("，");
}

export function baseIngredientName(name: string): string {
  let depth = 0;
  return String(name || "")
    .replace(/\(/g, "（")
    .replace(/\)/g, "）")
    .replace(/(\s*)（([^（）]*)）|[（）]|\s+/g, (match, spaces, text) => {
      if (text !== undefined) {
        if (depth > 0) return match;
        const q = qualifierOf(text);
        return q ? `（${q}）` : spaces;
      }
      if (match === "（") depth += 1;
      if (match === "）") depth = Math.max(0, depth - 1);
      return match;
    })
    .trim();
}

export function ingredientKey(name: string): string {
  const s = baseIngredientName(name);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  const prefix = /[（）]/.test(s) ? "i0" : "i";
  return prefix + (h >>> 0).toString(36);
}

function parseAmount(text: string): number | null {
  const s = String(text ?? "").trim();
  if (/^\d+(\.\d+)?$/.test(s)) return parseFloat(s);
  const m = /^(\d+)\/(\d+)$/.exec(s);
  if (m && Number(m[2]) > 0) return Number(m[1]) / Number(m[2]);
  return null;
}

function formatNum(n: number): string {
  const rounded = Math.round(n * 100) / 100;
  return String(rounded || Number(n.toPrecision(2)));
}

export interface ShoppingRow {
  key: string;
  name: string;
  amountText: string;
  dishesText: string;
  checked: boolean;
  outOfStock: boolean;
  buyAnyway: boolean;
  isExtra?: boolean;
}

export function buildShoppingList(
  planned: { dish: Dish; qty: number }[],
  checked: Record<string, unknown>,
  extras: Record<string, ExtraShoppingItem>,
  pantry: Record<string, PantryItem>,
  shoppingOverrides: Record<string, boolean>
) {
  const map = new Map<
    string,
    { name: string; seasoning: boolean; sums: Map<string, number>; texts: Set<string>; dishes: Set<string> }
  >();

  for (const { dish, qty } of planned) {
    for (const ing of dish.ingredients || []) {
      const name = ing.name.trim();
      if (!name) continue;
      const key = ingredientKey(name);
      let entry = map.get(key);
      if (!entry) {
        entry = { name, seasoning: true, sums: new Map(), texts: new Set(), dishes: new Set() };
        map.set(key, entry);
      } else if (entry.name !== name) {
        entry.name = baseIngredientName(entry.name) || entry.name;
      }
      if (ing.type !== "seasoning") entry.seasoning = false;
      const unit = ing.unit || "";
      const n = parseAmount(ing.amount);
      if (n !== null) {
        entry.sums.set(unit, (entry.sums.get(unit) || 0) + n * qty);
      } else {
        const text = `${ing.amount || ""}${unit}`.trim();
        if (text) entry.texts.add(text);
      }
      entry.dishes.add(dish.name);
    }
  }

  const buy: ShoppingRow[] = [];
  const unknown: ShoppingRow[] = [];
  const stocked: ShoppingRow[] = [];

  map.forEach((entry, key) => {
    const stockItem = pantry[key];
    const buyAnyway = Boolean(stockItem && stockItem.inStock && shoppingOverrides[key]);
    const amounts = Array.from(entry.sums, ([unit, amount]) => `${formatNum(amount)}${unit}`);
    const amountText = amounts.concat(Array.from(entry.texts)).join(" + ");
    const row: ShoppingRow = {
      key,
      name: entry.name,
      amountText,
      dishesText: Array.from(entry.dishes).join("、"),
      checked: Boolean(checked[key]),
      outOfStock: Boolean(stockItem && !stockItem.inStock),
      buyAnyway,
    };
    if (stockItem && stockItem.inStock && !buyAnyway) stocked.push(row);
    else if (!stockItem && entry.seasoning) unknown.push(row);
    else buy.push(row);
  });

  for (const [key, item] of Object.entries(extras || {})) {
    if (!item?.name) continue;
    buy.push({
      key,
      name: item.name,
      amountText: "",
      dishesText: "临时加买",
      checked: Boolean(checked[key]),
      outOfStock: false,
      buyAnyway: false,
      isExtra: true,
    });
  }

  return { buy, unknown, stocked };
}
