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

async function remove(
  kind: DeletableRecord,
  id: string,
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
    );
    return {};
  } catch (error) {
    if (error instanceof RecordDeleteError) return { error: error.code };
    if (error instanceof PermissionDenied) return { error: "denied" };
    return { error: "save" };
  }
}

export async function deleteCustomerAction(id: string) {
  const result = await remove("customer", id);
  if (result.error) return result;
  revalidatePath("/customers");
  redirect("/customers");
}

export async function deleteSupplierAction(id: string) {
  const result = await remove("supplier", id);
  if (result.error) return result;
  revalidatePath("/suppliers");
  redirect("/suppliers");
}

export async function deleteMineAction(supplierId: string, id: string) {
  const result = await remove("mine", id);
  if (!result.error) revalidatePath(`/suppliers/${supplierId}`);
  return result;
}
