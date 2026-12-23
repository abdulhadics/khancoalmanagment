"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { PermissionDenied } from "@/domain/permissions";
import type { DeleteResult } from "@/i18n/messages/delete-en";
import {
  createDeliveryRecord,
  recordDeliveryPickup,
  completeDeliveryRecord,
  deleteDeliveryPickup,
  deleteDeliveryRecord,
  updateDeliveryRecord,
  DeliveryCommandError,
  type DeliveryErrorCode,
} from "@/server/deliveries/mutations";
import {
  assertActionOrigin,
  getRequestContext,
  requireActor,
} from "@/server/auth/request-context";
import { getDatabase } from "@/server/db/client";
import { PeriodLockedError } from "@/server/repositories/periods";

export type DeliveryActionState = {
  success?: boolean;
  error?: DeliveryErrorCode | "unknown";
  field?: string;
};

function text(data: FormData, key: string) {
  const value = data.get(key);
  return typeof value === "string" ? value : "";
}

export async function createDeliveryAction(
  _: DeliveryActionState,
  form: FormData,
): Promise<DeliveryActionState> {
  await assertActionOrigin();
  const actor = await requireActor();

  try {
    const db = getDatabase();
    const context = await getRequestContext();

    const deliveryRecordId = text(form, "deliveryRecordId");
    if (deliveryRecordId) {
      await updateDeliveryRecord(db, actor, context, {
        deliveryRecordId,
        businessDate: text(form, "businessDate"),
        orderedWeight: text(form, "orderedWeight"),
        notes: text(form, "notes"),
      });
      revalidatePath("/deliveries", "layout");
      return { success: true };
    }

    await createDeliveryRecord(db, actor, context, {
      key: text(form, "key") || randomUUID(),
      customerId: text(form, "customerId"),
      businessDate: text(form, "businessDate"),
      orderedWeight: text(form, "orderedWeight"),
      notes: text(form, "notes"),
    });

    revalidatePath("/deliveries");
    return { success: true };
  } catch (err) {
    if (err instanceof DeliveryCommandError) {
      return { error: err.code, field: err.field };
    }
    if (err instanceof PermissionDenied) {
      return { error: "denied" };
    }
    if (err instanceof PeriodLockedError) {
      return { error: "closed" };
    }
    return { error: "save" };
  }
}

export async function recordPickupAction(
  _: DeliveryActionState,
  form: FormData,
): Promise<DeliveryActionState> {
  await assertActionOrigin();
  const actor = await requireActor();

  try {
    const db = getDatabase();
    const context = await getRequestContext();

    await recordDeliveryPickup(db, actor, context, {
      key: text(form, "key") || randomUUID(),
      deliveryRecordId: text(form, "deliveryRecordId"),
      businessDate: text(form, "businessDate"),
      weight: text(form, "weight"),
      vehicleNo: text(form, "vehicleNo"),
      notes: text(form, "notes"),
    });

    revalidatePath("/deliveries");
    return { success: true };
  } catch (err) {
    if (err instanceof DeliveryCommandError) {
      return { error: err.code, field: err.field };
    }
    if (err instanceof PermissionDenied) {
      return { error: "denied" };
    }
    if (err instanceof PeriodLockedError) {
      return { error: "closed" };
    }
    return { error: "save" };
  }
}

export async function completeDeliveryAction(
  _: DeliveryActionState,
  form: FormData,
): Promise<DeliveryActionState> {
  await assertActionOrigin();
  const actor = await requireActor();

  try {
    const db = getDatabase();
    const context = await getRequestContext();

    await completeDeliveryRecord(db, actor, context, {
      key: text(form, "key") || randomUUID(),
      deliveryRecordId: text(form, "deliveryRecordId"),
      notes: text(form, "notes"),
    });

    revalidatePath("/deliveries");
    return { success: true };
  } catch (err) {
    if (err instanceof DeliveryCommandError) {
      return { error: err.code, field: err.field };
    }
    if (err instanceof PermissionDenied) {
      return { error: "denied" };
    }
    return { error: "save" };
  }
}

function deleteFailure(error: unknown): DeleteResult {
  if (error instanceof DeliveryCommandError)
    return {
      error:
        error.code === "missing" || error.code === "closed"
          ? error.code
          : "save",
    };
  if (error instanceof PermissionDenied) return { error: "denied" };
  return { error: "save" };
}

export async function deleteDeliveryAction(id: string): Promise<DeleteResult> {
  await assertActionOrigin();
  const actor = await requireActor();
  try {
    await deleteDeliveryRecord(
      getDatabase(),
      actor,
      await getRequestContext(),
      id,
    );
  } catch (error) {
    return deleteFailure(error);
  }
  revalidatePath("/deliveries");
  redirect("/deliveries");
}

export async function deletePickupAction(id: string): Promise<DeleteResult> {
  await assertActionOrigin();
  const actor = await requireActor();
  try {
    await deleteDeliveryPickup(
      getDatabase(),
      actor,
      await getRequestContext(),
      id,
    );
  } catch (error) {
    return deleteFailure(error);
  }
  revalidatePath("/deliveries", "layout");
  return {};
}
