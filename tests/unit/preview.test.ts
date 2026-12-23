import { describe, expect, it } from "vitest";
import { allowsPreviewFrame } from "@/server/documents/preview";
import { pdfResponse } from "@/server/documents/print-response";

const id = "0b8f6f0e-5a0b-4d1e-9f57-0d5f3f0f7f11";
const view = new URLSearchParams("view=1");

describe("document preview", () => {
  it.each([
    "/orders/print",
    `/orders/${id}/slip`,
    `/account/vouchers/${id}`,
    "/details/buy/export",
    "/details/sell/export",
    "/reports/sales/export",
  ])("lets the application frame %s only as a preview", (path) => {
    expect(allowsPreviewFrame(path, view)).toBe(true);
    expect(allowsPreviewFrame(path, new URLSearchParams())).toBe(false);
  });

  it.each(["/", "/account", "/login", `/orders/${id}/edit`, "/settings"])(
    "never lets %s be framed",
    (path) => expect(allowsPreviewFrame(path, view)).toBe(false),
  );

  it("shows a preview in the page and downloads otherwise", () => {
    const body = new Uint8Array([1]);
    expect(
      pdfResponse(body, "slip", true).headers.get("Content-Disposition"),
    ).toBe('inline; filename="slip.pdf"');
    expect(pdfResponse(body, "slip").headers.get("Content-Disposition")).toBe(
      'attachment; filename="slip.pdf"',
    );
  });
});
