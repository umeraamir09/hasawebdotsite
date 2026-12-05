// The portfolio address label. This is format only. Availability and
// platform-reserved names are checked by the address service and, for
// visitors, by the site worker.
export const ADDRESS_NAME_MIN = 3;
export const ADDRESS_NAME_MAX = 30;
export const ADDRESS_NAME_PATTERN = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])$/;

/** True when `value` is a 3–30 character address label. */
export function isAddressName(value: string): boolean {
  return (
    value.length >= ADDRESS_NAME_MIN &&
    value.length <= ADDRESS_NAME_MAX &&
    ADDRESS_NAME_PATTERN.test(value)
  );
}
