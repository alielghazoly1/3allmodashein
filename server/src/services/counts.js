/**
 * How many documents are in each status — one count per status through the { status, … } index
 * (MongoDB counts the index entries without opening a single document), instead of grouping the whole
 * collection. The order and support counters are refreshed every 30 s on every open dashboard,
 * so this matters with hundreds of thousands of orders.
 *   await countByStatus(Order, ORDER_STATUS_LIST) → { counts: { pending: 12, … }, total: 340 }
 *   await countByStatus(Batch, BATCH_STAGE_LIST, 'stage') — the same for another field
 */
export async function countByStatus(Model, statuses, field = 'status') {
  const values = await Promise.all(statuses.map((status) => Model.countDocuments({ [field]: status })));
  const counts = Object.fromEntries(statuses.map((status, index) => [status, values[index]]));
  return { counts, total: values.reduce((sum, value) => sum + value, 0) };
}
