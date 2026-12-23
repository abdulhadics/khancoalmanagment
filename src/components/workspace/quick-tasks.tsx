import {
  Building2,
  HandCoins,
  PackageCheck,
  ReceiptText,
  ShoppingCart,
  Truck,
  UserPlus,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { can, type Permission } from "@/domain/permissions";
import { quickTasks as t } from "@/i18n/messages/quick-tasks-en";
import type { RoleCode } from "@/generated/prisma/enums";

const tasks = [
  { key: "truck", href: "/orders", icon: Truck, needs: "orders.create" },
  {
    key: "receive",
    href: "/account#customer-receipt",
    icon: HandCoins,
    needs: "account.manage",
  },
  {
    key: "pay",
    href: "/account#supplier-payment",
    icon: Wallet,
    needs: "account.manage",
  },
  {
    key: "purchases",
    href: "/details/buy",
    icon: ShoppingCart,
    needs: "details.view",
  },
  {
    key: "customer",
    href: "/customers/new",
    icon: UserPlus,
    needs: "parties.manage",
  },
  {
    key: "supplier",
    href: "/suppliers/new",
    icon: Building2,
    needs: "parties.manage",
  },
  {
    key: "expense",
    href: "/expenses",
    icon: ReceiptText,
    needs: "expenses.manage",
  },
  {
    key: "delivery",
    href: "/deliveries",
    icon: PackageCheck,
    needs: "deliveries.manage",
  },
] as const satisfies readonly {
  key: keyof typeof t.items;
  href: string;
  icon: typeof Truck;
  needs: Permission;
}[];

export function QuickTasks({ role }: { role: RoleCode }) {
  const allowed = tasks.filter(({ needs }) => can(role, needs));
  if (!allowed.length) return null;
  return (
    <section aria-labelledby="quick-tasks" className="grid gap-3">
      <h2 id="quick-tasks" className="text-lg font-semibold">
        {t.title}
      </h2>
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {allowed.map(({ key, href, icon: Icon }) => (
          <li key={key}>
            <Link
              href={href}
              className="flex h-full min-h-20 items-center gap-3 rounded-[var(--radius)] border border-border bg-card p-4 text-base font-semibold hover:border-primary hover:bg-primary/5"
            >
              <Icon
                aria-hidden="true"
                size={26}
                className="shrink-0 text-primary"
              />
              {t.items[key]}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
