import {
  BadgeCheck,
  CheckCheck,
  CircleX,
  House,
  KeyRound,
  MessageSquareReply,
  PackageCheck,
  RotateCcw,
  Settings2,
  Split,
  Truck,
  Undo2,
  UserCheck,
  UserCog,
  UserPlus,
  UserX,
  Wallet,
  Warehouse,
} from 'lucide-react';
import { ACTIVITY } from '@3allmoda/shared';

const A = ACTIVITY;

/** One icon per action (also used by the team member page). */
export const ACTIVITY_ICONS = {
  [A.PAYMENT_VERIFIED]: BadgeCheck,
  [A.PAYMENT_REJECTED]: CircleX,
  [A.PAYMENT_UPDATED]: Wallet,
  [A.LINK_SPLIT]: Split,
  [A.LINK_UNSPLIT]: Undo2,
  [A.ORDER_ARRIVED]: Warehouse,
  [A.ORDER_SORTED]: PackageCheck,
  [A.ORDER_SHIPPED]: Truck,
  [A.ORDER_DELIVERED]: House,
  [A.TICKET_REPLIED]: MessageSquareReply,
  [A.TICKET_CLOSED]: CheckCheck,
  [A.TICKET_REOPENED]: RotateCcw,
  [A.CUSTOMER_DISABLED]: UserX,
  [A.CUSTOMER_ENABLED]: UserCheck,
  [A.CUSTOMER_PASSWORD_RESET]: KeyRound,
  [A.MEMBER_CREATED]: UserPlus,
  [A.MEMBER_UPDATED]: UserCog,
  [A.MEMBER_DISABLED]: UserX,
  [A.MEMBER_ENABLED]: UserCheck,
  [A.SETTINGS_UPDATED]: Settings2,
};
