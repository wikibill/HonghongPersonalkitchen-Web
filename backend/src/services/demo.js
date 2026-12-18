import { newId, withTransaction } from "../db.js";

const SAMPLE_CATEGORIES = ["招牌热菜", "家常小炒", "汤羹", "凉拌小菜"];

const SAMPLE_DISHES = [
  {
    category: "招牌热菜",
    name: "红烧肉",
    status: "mastered",
    difficulty: 3,
    duration: 55,
    servings: 2,
    tags: ["招牌", "下饭"],
    ingredients: [
      { name: "五花肉", amount: "500", unit: "g", type: "main" },
      { name: "姜", amount: "4", unit: "片", type: "side" },
      { name: "小葱", amount: "2", unit: "根", type: "side" },
      { name: "冰糖", amount: "20", unit: "g", type: "seasoning" },
      { name: "生抽", amount: "2", unit: "勺", type: "seasoning" },
      { name: "老抽", amount: "1", unit: "勺", type: "seasoning" },
      { name: "料酒", amount: "2", unit: "勺", type: "seasoning" },
    ],
    steps: [
      { text: "五花肉切麻将块，冷水下锅加姜片料酒焯水，撇净浮沫后捞出沥干。", image: "", timer: 300 },
      { text: "热锅冷油小火慢炒冰糖至枣红色，下五花肉翻炒上色，淋生抽老抽提香。", image: "", timer: 180 },
      { text: "倒入没过肉块的开水，加葱结小火加盖慢炖 40 分钟，最后大火收汁即可。", image: "", timer: 2400 },
    ],
    tips: "一定要加开水炖煮，肉质更软糯不发柴。",
  },
  {
    category: "家常小炒",
    name: "番茄炒蛋",
    status: "mastered",
    difficulty: 1,
    duration: 10,
    servings: 2,
    tags: ["快手", "家常"],
    ingredients: [
      { name: "番茄", amount: "2", unit: "个", type: "main" },
      { name: "鸡蛋", amount: "3", unit: "个", type: "main" },
      { name: "小葱", amount: "1", unit: "根", type: "side" },
      { name: "盐", amount: "适量", unit: "", type: "seasoning" },
      { name: "白糖", amount: "1", unit: "小勺", type: "seasoning" },
    ],
    steps: [
      { text: "番茄切滚刀块；鸡蛋打散加少许盐搅匀。", image: "", timer: 0 },
      { text: "热油滑炒鸡蛋至刚凝固即盛出备用。", image: "", timer: 60 },
      { text: "另起油锅把番茄炒出沙，放鸡蛋回锅加盐与少许白糖翻匀撒葱花。", image: "", timer: 180 },
    ],
    tips: "番茄去皮后更容易炒出浓稠茄汁。",
  },
  {
    category: "家常小炒",
    name: "清炒时蔬",
    status: "mastered",
    difficulty: 1,
    duration: 8,
    servings: 2,
    tags: ["时令", "清爽"],
    ingredients: [
      { name: "当季青菜", amount: "300", unit: "g", type: "main" },
      { name: "大蒜", amount: "3", unit: "瓣", type: "side" },
      { name: "盐", amount: "适量", unit: "", type: "seasoning" },
    ],
    steps: [
      { text: "青菜洗净沥干，大蒜拍碎切末。", image: "", timer: 0 },
      { text: "热油爆香蒜末，大火快炒青菜至断生，起锅前调盐。", image: "", timer: 120 },
    ],
    tips: "全程大火快炒，保持翠绿爽脆。",
  },
  {
    category: "汤羹",
    name: "紫菜蛋花汤",
    status: "mastered",
    difficulty: 1,
    duration: 8,
    servings: 2,
    tags: ["暖胃", "快手"],
    ingredients: [
      { name: "免洗紫菜", amount: "10", unit: "g", type: "main" },
      { name: "鸡蛋", amount: "2", unit: "个", type: "main" },
      { name: "虾皮", amount: "1", unit: "小撮", type: "side" },
      { name: "香油", amount: "几滴", unit: "", type: "seasoning" },
    ],
    steps: [
      { text: "水开下紫菜和虾皮煮 1 分钟，转小火淋入蛋液成细花。", image: "", timer: 90 },
      { text: "关火调盐、撒葱花并滴入几滴香油。", image: "", timer: 0 },
    ],
    tips: "淋蛋液时保持水微沸，蛋花更轻柔。",
  },
  {
    category: "凉拌小菜",
    name: "拍黄瓜",
    status: "mastered",
    difficulty: 1,
    duration: 6,
    servings: 2,
    tags: ["爽口", "微辣"],
    ingredients: [
      { name: "黄瓜", amount: "2", unit: "根", type: "main" },
      { name: "大蒜", amount: "3", unit: "瓣", type: "side" },
      { name: "小米辣", amount: "1", unit: "个", type: "side" },
      { name: "陈醋", amount: "2", unit: "勺", type: "seasoning" },
      { name: "生抽", amount: "1", unit: "勺", type: "seasoning" },
    ],
    steps: [
      { text: "黄瓜拍扁切块，加少许盐腌 3 分钟倒出多余水分。", image: "", timer: 180 },
      { text: "拌入蒜末、小米辣、陈醋、生抽与香油即可上桌。", image: "", timer: 0 },
    ],
    tips: "提前冷藏片刻口感更脆。",
  },
];

export function seedSampleDishes(bookId) {
  return withTransaction((db) => {
    const now = Date.now();
    const existingCats = db
      .prepare("SELECT id, name, sort FROM categories WHERE book_id = ?")
      .all(bookId);
    const catByName = new Map(existingCats.map((c) => [c.name, c.id]));
    let maxSort = existingCats.reduce((m, c) => Math.max(m, c.sort || 0), 0);

    for (const name of SAMPLE_CATEGORIES) {
      if (!catByName.has(name)) {
        const id = newId("cat");
        maxSort += 1;
        db.prepare(
          "INSERT INTO categories (id, book_id, name, sort, created_at) VALUES (?, ?, ?, ?, ?)"
        ).run(id, bookId, name, maxSort, now);
        catByName.set(name, id);
      }
    }

    const existingNames = new Set(
      db.prepare("SELECT name FROM dishes WHERE book_id = ?").all(bookId).map((d) => d.name)
    );

    let added = 0;
    for (const dish of SAMPLE_DISHES) {
      if (existingNames.has(dish.name)) continue;
      db.prepare(
        `INSERT INTO dishes (
          id, book_id, category_id, name, cover, status, difficulty, duration, servings,
          tags_json, ingredients_json, steps_json, tips, is_sample, cooked_count, created_at, updated_at
        ) VALUES (?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?, ?)`
      ).run(
        newId("dish"),
        bookId,
        catByName.get(dish.category) || "",
        dish.name,
        dish.status,
        dish.difficulty,
        dish.duration,
        dish.servings,
        JSON.stringify(dish.tags),
        JSON.stringify(dish.ingredients),
        JSON.stringify(dish.steps),
        dish.tips,
        now + added,
        now + added
      );
      added += 1;
    }
    return { added };
  });
}

export function clearSampleDishes(bookId) {
  return withTransaction((db) => {
    const info = db
      .prepare("DELETE FROM dishes WHERE book_id = ? AND is_sample = 1")
      .run(bookId);
    return { removed: Number(info.changes || 0) };
  });
}
