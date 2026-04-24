type MockOrderStatus = "pending" | "paid";

type MockOrder = {
  orderId: string;
  outTradeNo: string;
  userId: number;
  amountCents: number;
  creditsToAdd: number;
  provider: string;
  providerTradeNo: string | null;
  status: MockOrderStatus;
};

type MockBillingGlobal = typeof globalThis & {
  __mockWalletMap?: Map<number, number>;
  __mockChargedTaskSet?: Set<string>;
  __mockOrderMap?: Map<string, MockOrder>;
  __mockOrderByOutTradeNo?: Map<string, string>;
};

const g = globalThis as MockBillingGlobal;

const walletMap = g.__mockWalletMap ?? new Map<number, number>();
const chargedTaskSet = g.__mockChargedTaskSet ?? new Set<string>();
const orderMap = g.__mockOrderMap ?? new Map<string, MockOrder>();
const orderByOutTradeNo = g.__mockOrderByOutTradeNo ?? new Map<string, string>();

if (!g.__mockWalletMap) {
  g.__mockWalletMap = walletMap;
}
if (!g.__mockChargedTaskSet) {
  g.__mockChargedTaskSet = chargedTaskSet;
}
if (!g.__mockOrderMap) {
  g.__mockOrderMap = orderMap;
}
if (!g.__mockOrderByOutTradeNo) {
  g.__mockOrderByOutTradeNo = orderByOutTradeNo;
}

export function isMockBillingMode() {
  return process.env.BILLING_MOCK_MODE === "1";
}

export function getMockWallet(userId: number) {
  return walletMap.get(userId) ?? 0;
}

export function addMockWallet(userId: number, credits: number) {
  const next = getMockWallet(userId) + credits;
  walletMap.set(userId, next);
  return next;
}

export function consumeMockWallet(userId: number, credits: number) {
  const current = getMockWallet(userId);
  if (current < credits) {
    throw new Error("余额不足");
  }
  const next = current - credits;
  walletMap.set(userId, next);
  return next;
}

export function isTaskCharged(taskId: string) {
  return chargedTaskSet.has(taskId);
}

export function markTaskCharged(taskId: string) {
  chargedTaskSet.add(taskId);
}

export function createMockOrder(order: MockOrder) {
  orderMap.set(order.orderId, order);
  orderByOutTradeNo.set(order.outTradeNo, order.orderId);
}

export function getMockOrderById(orderId: string) {
  return orderMap.get(orderId) ?? null;
}

export function getMockOrderByOutTradeNo(outTradeNo: string) {
  const orderId = orderByOutTradeNo.get(outTradeNo);
  if (!orderId) {
    return null;
  }
  return getMockOrderById(orderId);
}

export function updateMockOrderPaid(orderId: string, providerTradeNo: string) {
  const existing = orderMap.get(orderId);
  if (!existing) {
    return null;
  }
  const next: MockOrder = {
    ...existing,
    status: "paid",
    providerTradeNo,
  };
  orderMap.set(orderId, next);
  return next;
}
