export const phoneLength = 40;

// Accepts mobiles, landlines, international numbers, and several numbers in
// one box. Older records often hold "0" where no number is known.
export function isPhone(value: string) {
  return (
    value.length <= phoneLength &&
    (value === "" || (/^[\d\s()+\-/,.]+$/.test(value) && /\d/.test(value)))
  );
}

export function normalizePhone(value: string) {
  const digits = value.replace(/\D/g, "");
  if (/^0*$/.test(digits)) return null;
  if (/^03\d{9}$/.test(digits) && !/[/,]/.test(value))
    return `${digits.slice(0, 4)}-${digits.slice(4)}`;
  return value.replace(/\s+/g, " ");
}
