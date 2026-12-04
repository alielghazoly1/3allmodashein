import { supportDelay } from '@3allmoda/shared';
import { orderRowDelay } from '../orders/lateness';

/**
 * What needs the team on a customer's page: late orders and messages waiting for a reply.
 * The rules (how long is «late») are shared: LATE_AFTER_HOURS and SUPPORT_LATE_AFTER_HOURS in @3allmoda/shared.
 */

/** formatCount(n, LATE_ORDERS) → "طلب متأخر", "طلبين متأخرين", "3 طلبات متأخرة" */
export const LATE_ORDERS = { one: 'طلب متأخر', two: 'طلبين متأخرين', few: 'طلبات متأخرة', many: 'طلب متأخر' };
/** formatCount(n, WAITING_MESSAGES) → "رسالة مستنية رد", "رسالتين مستنيين رد", "3 رسايل مستنية رد" */
export const WAITING_MESSAGES = { one: 'رسالة مستنية رد', two: 'رسالتين مستنيين رد', few: 'رسايل مستنية رد', many: 'رسالة مستنية رد' };
/** formatCount(n, LATE_MESSAGES) → "رسالة متأخرة", "رسالتين متأخرين", "3 رسايل متأخرة" */
export const LATE_MESSAGES = { one: 'رسالة متأخرة', two: 'رسالتين متأخرين', few: 'رسايل متأخرة', many: 'رسالة متأخرة' };

/** How many of these order rows stayed too long in their stage. */
export const countLateOrders = (orders = [], now = Date.now()) => orders.filter((order) => orderRowDelay(order, now).late).length;

/**
 * The customer's conversations waiting for the team (`support` of the presence read) →
 * { waiting, late, longestMs }: how many wait, how many of them waited too long, and the longest wait.
 */
export function supportAttention(support, now = Date.now()) {
  const delays = (support?.waitingSince ?? []).map((waitingSince) => supportDelay({ status: 'open', waitingSince }, now));
  return {
    waiting: delays.length,
    late: delays.filter((delay) => delay.late).length,
    longestMs: delays.reduce((longest, delay) => Math.max(longest, delay.waitingMs), 0),
  };
}
