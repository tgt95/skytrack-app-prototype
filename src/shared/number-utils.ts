/** Round a number to the requested decimal places. Defaults to a whole number. */
export function roundTo(value: number, decimalPlaces = 0): number {
  const scale = 10 ** decimalPlaces;
  const roundedValue =
    Math.round((Math.abs(value) + Number.EPSILON) * scale) / scale;
  return Math.sign(value) * roundedValue;
}
