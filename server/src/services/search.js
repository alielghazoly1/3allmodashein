import { escapeRegex, normalizeEgyptianPhone, normalizeGshNumber, normalizeOrderCode, toLatinDigits } from '@3allmoda/shared';
import { Customer } from '../models/Customer.js';
import { Batch } from '../models/Batch.js';

/**
 * Search customers by name or (part of) phone number.
 * User input is always escaped before being used in a RegExp.
 */
export function customerSearchFilter(q) {
  const phone = normalizeEgyptianPhone(q);
  if (phone) return { phone };

  const or = [{ name: { $regex: escapeRegex(q), $options: 'i' } }];
  const digits = toLatinDigits(q).replace(/\D/g, '').replace(/^0+/, '');
  if (digits.length >= 3) or.push({ phone: { $regex: escapeRegex(digits) } });
  return { $or: or };
}

/** Search orders by order code, a GSH number (→ its orders), customer name or customer phone. */
export async function orderSearchFilter(q) {
  const code = normalizeOrderCode(q);
  if (code) return { code };

  const gsh = normalizeGshNumber(q);
  const batch = gsh ? await Batch.findOne({ $or: [{ numbers: gsh }, { number: gsh }] }).select('_id').lean() : null;
  if (batch) return { batch: batch._id };

  const customers = await Customer.find(customerSearchFilter(q)).select('_id').limit(500).lean();
  return {
    $or: [
      { code: { $regex: escapeRegex(q.toUpperCase()) } },
      { customer: { $in: customers.map((customer) => customer._id) } },
    ],
  };
}
