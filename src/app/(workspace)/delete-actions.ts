"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { PermissionDenied } from "@/domain/permissions";
import type { DeleteResult } from "@/i18n/messages/delete-en";
import {
  assertActionOrigin,
  getRequestContext,
  requireActor,
} from "@/server/auth/request-context";
import { getDatabase } from "@/server/db/client";
import {
  deleteRecord,
  RecordDeleteError,
  type DeletableRecord,
} from "@/server/parties/delete";
import { PeriodLockedError } from "@/server/repositories/periods";

async function remove(
  kind: DeletableRecord,
  id: string,
  withEntries = false,
): Promise<DeleteResult> {
  await assertActionOrigin();
  const actor = await requireActor();
  try {
    await deleteRecord(
      getDatabase(),
      actor,
      await getRequestContext(),
      kind,
      id,
      { withEntries: withEntries === true },
    );
    return {};
  } catch (error) {
    if (error instanceof RecordDeleteError)
      return { error: error.code, entries: error.entries };
    if (error instanceof PeriodLockedError) return { error: "closed" };
    if (error instanceof PermissionDenied) return { error: "denied" };
    console.error("Delete failed:", error);
    return { error: "save" };
  }
}

export async function deleteCustomerAction(id: string, withEntries?: boolean) {
  const result = await remove("customer", id, withEntries);
  if (result.error) return result;
  revalidatePath("/", "layout");
  redirect("/customers");
}

export async function deleteSupplierAction(id: string, withEntries?: boolean) {
  const result = await remove("supplier", id, withEntries);
  if (result.error) return result;
  revalidatePath("/", "layout");
  redirect("/suppliers");
}

export async function deleteMineAction(supplierId: string, id: string) {
  const result = await remove("mine", id);
  if (!result.error) revalidatePath(`/suppliers/${supplierId}`);
  return result;
}
