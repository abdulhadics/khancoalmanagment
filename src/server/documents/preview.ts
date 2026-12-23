export const previewParameter = "view";

const previewPaths =
  /^\/(?:orders\/print|orders\/[^/]+\/slip|account\/vouchers\/[^/]+|(?:details|reports)\/[^/]+\/export)$/;

export function isPreview(params: URLSearchParams) {
  return params.get(previewParameter) === "1";
}

// Only the generated documents may be framed, and only by this application.
export function allowsPreviewFrame(pathname: string, params: URLSearchParams) {
  return isPreview(params) && previewPaths.test(pathname);
}
