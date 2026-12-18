import { formatDotDate, toChineseCount } from "./format";

export interface OrderNoteData {
  kitchenName: string;
  date: string;
  meal: string;
  orderedBy: string;
  items: { name: string; qty: number }[];
  orderRemark: string;
  etaText: string;
}

/**
 * 使用 HTML5 Canvas 2D 绘制高清竖版宣纸「点菜笺」PNG，方便一键保存发给家人
 */
export function renderOrderNotePng(note: OrderNoteData): string {
  const dpr = 2;
  const W = 400;
  const lineH = 38;
  const baseH = 440 + Math.max(3, note.items.length) * lineH + (note.orderRemark ? 34 : 0);
  const H = Math.max(600, baseH);

  const canvas = document.createElement("canvas");
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.scale(dpr, dpr);

  const SERIF = '"Songti SC", "STSong", "Noto Serif SC", Georgia, serif';
  const SANS = '"PingFang SC", -apple-system, sans-serif';

  // 宣纸外底色
  ctx.fillStyle = "#F7F4EE";
  ctx.fillRect(0, 0, W, H);

  // 居中笺纸卡片
  const pad = 24;
  const cx = pad;
  const cy = pad;
  const cw = W - pad * 2;
  const ch = H - pad * 2;

  ctx.fillStyle = "#FCFBF8";
  ctx.fillRect(cx, cy, cw, ch);

  // 外细内极细双线边框
  ctx.strokeStyle = "#DCD5C7";
  ctx.lineWidth = 1;
  ctx.strokeRect(cx + 0.5, cy + 0.5, cw - 1, ch - 1);
  ctx.strokeStyle = "#EAE4D8";
  ctx.strokeRect(cx + 6.5, cy + 6.5, cw - 13, ch - 13);

  // 笺头
  ctx.textAlign = "center";
  ctx.fillStyle = "#24211E";
  ctx.font = `600 22px ${SERIF}`;
  ctx.fillText(note.kitchenName || "鸿鸿小私厨", W / 2, cy + 52);

  ctx.fillStyle = "#8C857B";
  ctx.font = `400 11px ${SERIF}`;
  ctx.fillText("今  日  膳  单", W / 2, cy + 76);

  const meta = `${formatDotDate(note.date)} · ${note.meal}${note.orderedBy ? ` · 点菜：${note.orderedBy}` : " · 家里餐桌"}`;
  ctx.font = `400 12px ${SANS}`;
  ctx.fillText(meta, W / 2, cy + 102);

  // 虚线分隔
  const left = cx + 28;
  const right = cx + cw - 28;
  ctx.save();
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = "#EAE4D8";
  ctx.beginPath();
  ctx.moveTo(left, cy + 122);
  ctx.lineTo(right, cy + 122);
  ctx.stroke();
  ctx.restore();

  // 菜品清单
  let y = cy + 160;
  for (const item of note.items) {
    ctx.textAlign = "left";
    ctx.fillStyle = "#24211E";
    ctx.font = `500 16px ${SERIF}`;
    ctx.fillText(item.name, left, y);

    const qtyText = `${toChineseCount(item.qty)}份`;
    ctx.textAlign = "right";
    ctx.fillStyle = "#8C857B";
    ctx.font = `400 13px ${SERIF}`;
    ctx.fillText(qtyText, right, y);

    const nameW = ctx.measureText(item.name).width;
    const qtyW = ctx.measureText(qtyText).width;
    const dotStart = left + Math.min(nameW + 18, right - left - qtyW - 24);
    const dotEnd = right - qtyW - 10;
    if (dotEnd > dotStart + 6) {
      ctx.save();
      ctx.setLineDash([2, 4]);
      ctx.strokeStyle = "#DDD6C8";
      ctx.beginPath();
      ctx.moveTo(dotStart, y - 4);
      ctx.lineTo(dotEnd, y - 4);
      ctx.stroke();
      ctx.restore();
    }
    y += lineH;
  }

  if (note.orderRemark) {
    ctx.textAlign = "left";
    ctx.fillStyle = "#8C857B";
    ctx.font = `400 12px ${SANS}`;
    ctx.fillText(`口味备注：${note.orderRemark}`, left, y + 4);
  }

  // 笺尾区（固定在底部上方，留出修长留白）
  const footTop = cy + ch - 178;
  ctx.strokeStyle = "#EAE4D8";
  ctx.beginPath();
  ctx.moveTo(left, footTop);
  ctx.lineTo(right, footTop);
  ctx.stroke();

  const totalCount = note.items.reduce((acc, it) => acc + it.qty, 0);
  const countText = `${toChineseCount(totalCount)}道`;

  ctx.textAlign = "left";
  ctx.fillStyle = "#8C857B";
  ctx.font = `400 14px ${SERIF}`;
  ctx.fillText("菜品总计", left, footTop + 36);
  ctx.fillText("合　　计", left, footTop + 72);
  ctx.fillText("预计出餐", left, footTop + 104);

  ctx.fillStyle = "#24211E";
  ctx.font = `500 14px ${SERIF}`;
  ctx.fillText("共计", left + 86, footTop + 36);
  ctx.font = `700 24px ${SERIF}`;
  ctx.fillText(countText, left + 122, footTop + 38);

  ctx.font = `500 14px ${SERIF}`;
  ctx.fillText("爱意结算", left + 86, footTop + 72);
  ctx.fillText(note.etaText || "洗完手就开饭", left + 86, footTop + 104);

  ctx.fillStyle = "#8C857B";
  ctx.font = `400 12px ${SERIF}`;
  ctx.fillText("灶火已起，静候佳肴", left, footTop + 144);

  // 右下角朱砂方印「大厨已接」
  ctx.save();
  const sealSize = 74;
  const sealX = right - sealSize / 2 - 4;
  const sealY = footTop + 98;
  ctx.translate(sealX, sealY);
  ctx.rotate((-12 * Math.PI) / 180);
  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = "#A8382B";
  ctx.lineWidth = 2.5;
  ctx.strokeRect(-sealSize / 2, -sealSize / 2, sealSize, sealSize);
  ctx.lineWidth = 1;
  ctx.strokeRect(-sealSize / 2 + 4, -sealSize / 2 + 4, sealSize - 8, sealSize - 8);

  ctx.fillStyle = "#A8382B";
  ctx.font = `700 22px ${SERIF}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("大", 15, -14);
  ctx.fillText("厨", 15, 16);
  ctx.fillText("已", -15, -14);
  ctx.fillText("接", -15, 16);
  ctx.restore();

  return canvas.toDataURL("image/png");
}
