export type Role = "admin" | "worker";
export type Params = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

export type Category = {
  id: number;
  name: string;
  icon: string;
  color: string;
  section: string;
  position: number;
  displayType: string;
  trackingType: string;
  defaultUnit: string;
  defaultMin: number;
  locked: boolean;
};

export type Item = {
  id: number;
  categoryId: number;
  parentId: number | null;
  kind: "item" | "variant" | "roll" | "offcut";
  name: string;
  code: string;
  description: string;
  unit: string;
  qty: number;
  minReserve: number;
  notes: string;
  supplierUrl: string;
  qrEnabled: boolean;
  qrMode: "check" | "adjust";
  qrStep: number;
  params: Params;
  version: number;
  updatedAt: string;
};

export type Order = {
  id: number;
  type: "item" | "general";
  itemId: number | null;
  categoryId: number;
  title: string;
  comment: string;
  qty: number | null;
  status: "active" | "received" | "done" | "cancelled";
  createdBy: number | null;
  createdAt: string;
  updatedAt: string;
  receivedQty: number | null;
  receivedBy: number | null;
  receivedAt: string | null;
};

export type UserLite = {
  id: number;
  name: string;
  email?: string;
  role: Role;
  active: boolean;
  emoji: string;
  lastSeen: string | null;
};

export type Prefs = {
  theme: "violet" | "ocean" | "emerald";
  mode: "light" | "dark" | "auto";
  darkFrom: string;
  darkTo: string;
  view?: "cards" | "table";
  performanceMode?: boolean;
};

export type LabDay = { closed: boolean; open: string; close: string };

export type Me = {
  id: number;
  name: string;
  email: string;
  role: Role;
  emoji: string;
  prefs: Partial<Prefs>;
};

export type LogEntry = {
  id: number;
  itemId: number;
  userId: number | null;
  kind: string;
  delta: number;
  qtyAfter: number;
  historyQtyAfter: number;
  historyUnit: string;
  createdAt: string;
  categoryId: number;
  itemName: string;
  itemKind: Item["kind"];
  itemUnit: string;
  categoryDisplayType: string;
  categorySection: string;
  userName: string | null;
  userEmoji: string | null;
};

export type Snapshot = {
  rev: number;
  me: Me;
  categories: Category[];
  items: Item[];
  orders: Order[];
  users: UserLite[];
  log: LogEntry[];
  settings: { units: string[]; labHours: LabDay[] };
};
