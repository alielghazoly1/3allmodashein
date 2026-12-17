import { Activity } from '../../../models/Activity.js';
import { Batch } from '../../../models/Batch.js';
import { Customer } from '../../../models/Customer.js';
import { Order } from '../../../models/Order.js';
import { OrderUpload } from '../../../models/OrderUpload.js';
import { PhotoVector } from '../../../models/PhotoVector.js';
import { Session } from '../../../models/Session.js';
import { SheinCache } from '../../../models/SheinCache.js';
import { SupportTicket } from '../../../models/SupportTicket.js';
import { Visit } from '../../../models/Visit.js';
import { deleteFiles } from '../../../services/storage.js';

/**
 * What «تصفير بيانات التجربة» wipes. Kept: the team's accounts and sessions, the site's settings, «خطط الديبوزيت», the
 * provider keys, the authenticators and the record of the migrations.
 * Customers and their sessions go first: nobody places an order while the rest is being wiped.
 */
const WIPED = [[Session, { kind: 'customer' }], [Customer], [Order], [OrderUpload], [Batch], [SupportTicket], [Activity], [Visit], [PhotoVector], [SheinCache]];

/** Where files are named: receipts, photos, waybills, voice notes, what a team edit took out… */
const WITH_FILES = [Order, OrderUpload, SupportTicket];

function collectFiles(value, files) {
  if (Array.isArray(value)) value.forEach((item) => collectFiles(item, files));
  else if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    if (typeof value.publicId === 'string') files.add(value.publicId);
    Object.values(value).forEach((item) => collectFiles(item, files));
  }
}

/** Only the files this database names — never a whole folder another database may share. */
async function filesOf(Model, files) {
  for await (const doc of Model.collection.find({})) collectFiles(doc, files);
}

export async function countTestData() {
  const [orders, customers, batches, tickets] = await Promise.all([Order, Customer, Batch, SupportTicket].map((Model) => Model.countDocuments()));
  return { orders, customers, batches, tickets };
}

/** → { orders, customers, batches, tickets, files, filesFailed } (how many of each were deleted) */
export async function wipeTestData() {
  const files = new Set();
  for (const Model of WITH_FILES) await filesOf(Model, files);

  const deleted = new Map();
  for (const [Model, filter = {}] of WIPED) deleted.set(Model, (await Model.deleteMany(filter)).deletedCount);

  const failed = await deleteFiles([...files]);
  return {
    orders: deleted.get(Order),
    customers: deleted.get(Customer),
    batches: deleted.get(Batch),
    tickets: deleted.get(SupportTicket),
    files: files.size - failed,
    filesFailed: failed,
  };
}
