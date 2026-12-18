export interface User {
  id: string;
  username: string;
  nickname: string;
  role: "admin" | "member";
  created_at?: number;
}

export interface Book {
  id: string;
  name: string;
  type: "personal" | "family";
  family: boolean;
  ownerId: string;
  inviteCode: string;
  role: "owner" | "member";
  memberCount: number;
  dishCount: number;
  createdAt: number;
}

export interface BookMember {
  id: string;
  username: string;
  nickname: string;
  role: "owner" | "member";
  joined_at: number;
}

export interface Category {
  id: string;
  name: string;
  sort: number;
  created_at?: number;
}

export interface Ingredient {
  name: string;
  amount: string;
  unit: string;
  type: "main" | "side" | "seasoning";
}

export interface DishStep {
  text: string;
  image: string;
  timer: number; // seconds
}

export interface Dish {
  id: string;
  categoryId: string;
  name: string;
  cover: string;
  status: "mastered" | "learning" | "wish";
  difficulty: number;
  duration: number; // minutes
  servings: number;
  tags: string[];
  ingredients: Ingredient[];
  steps: DishStep[];
  tips: string;
  isSample: boolean;
  cookedCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface ActiveOrder {
  id: string;
  revision: number;
  no: number;
  date: string;
  meal: string;
  flavors: string[];
  note: string;
  orderedBy: string;
  cook: string;
  items: Record<string, number>;
  orderedAt: number;
}

export interface ExtraShoppingItem {
  name: string;
  createdAt: number;
}

export interface PlanState {
  items: Record<string, number>;
  orders: ActiveOrder[];
  order: ActiveOrder | null;
  checked: Record<string, unknown>;
  extras: Record<string, ExtraShoppingItem>;
  shoppingOverrides: Record<string, boolean>;
  lastMealNo: number;
}

export interface PantryItem {
  name: string;
  inStock: boolean;
  updatedAt?: number;
}

export interface WishItem {
  id: string;
  name: string;
  note: string;
  photo: string;
  createdAt: number;
}

export interface MealItem {
  dishId: string;
  name: string;
  qty: number;
}

export interface Meal {
  id: string;
  no: number;
  date: string;
  meal: string;
  flavors: string[];
  note: string;
  orderedBy: string;
  cook: string;
  photo: string;
  items: MealItem[];
  createdAt: number;
}

export interface CookLog {
  id: string;
  dishId: string;
  dishName: string;
  mealId: string;
  date: string;
  rating: number;
  note: string;
  photo: string;
  cook: string;
  createdAt: number;
}

export interface BookSnapshot {
  book: Book;
  members: BookMember[];
  categories: Category[];
  dishes: Dish[];
  plan: PlanState;
  pantry: Record<string, PantryItem>;
  wishes: WishItem[];
  meals: Meal[];
  logs: CookLog[];
}
