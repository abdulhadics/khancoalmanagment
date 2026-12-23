import { partyDispatchSlips } from "@/i18n/messages/dispatch-print-en";
import { getRequestContext, requireActor } from "@/server/auth/request-context";
import { getDatabase } from "@/server/db/client";
import { isPreview } from "@/server/documents/preview";
import { pdfResponse } from "@/server/documents/print-response";
import { renderDispatchSlip } from "@/server/orders/dispatch-pdf";
import { readDispatchSlip } from "@/server/orders/print";
import { printErrorResponse } from "@/server/orders/print-response";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const actor = await requireActor();
  const { id } = await params;
  const { searchParams } = new URL(request.url);
  const party = searchParams.get("party");
  const slip =
    party === "customer" || party === "supplier"
      ? partyDispatchSlips[party]
      : undefined;
  try {
    const data = await readDispatchSlip(
      getDatabase(),
      actor,
      id,
      await getRequestContext(),
    );
    return pdfResponse(
      await renderDispatchSlip(data, slip?.title),
      `${slip?.filename ?? "dispatch"}-${data.row.orderNo}`,
      isPreview(searchParams),
    );
  } catch (error) {
    return printErrorResponse(error);
  }
}
