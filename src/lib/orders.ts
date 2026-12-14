import type { OrderState } from "./store";

export const OPEN_STATUSES = ["queued", "running", "awaiting-signature", "sleeping", "ringing", "waking"];
export const WAKE_STATUSES = ["ringing", "waking", "done"];
export const STALE_AFTER_MS = 15 * 60 * 1000;

export const isOpen = (order: OrderState) => OPEN_STATUSES.includes(order.status);
export const isStale = (order: OrderState, now = Date.now()) => isOpen(order) && now - order.updatedAt > STALE_AFTER_MS;
