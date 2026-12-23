export const pageSizes = [10, 25, 50, 100] as const;

export function readPageSize(value: string): number {
  const size = Number(value);
  return pageSizes.find((option) => option === size) ?? pageSizes[0];
}
