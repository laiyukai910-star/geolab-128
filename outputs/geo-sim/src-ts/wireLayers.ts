/**
 * Reading a wire buffer.
 *
 * The layers that arrive from the Rust kernel and from the backend are flat numeric buffers plus a
 * separate claim about how long they are. `noUncheckedIndexedAccess` makes every indexed read
 * `number | undefined`, which is the truth: a truncated buffer is exactly the failure the validators
 * exist to catch, and an `undefined` that reaches a bounds comparison compares false against every
 * bound and passes validation.
 *
 * These readers turn that case into a diagnostic instead of a silent pass, and they name the contract
 * once for every module that consumes a wire result rather than repeating a guard at each access.
 */

/** Anything the wire format hands over as a flat numeric buffer. */
export type NumericBuffer = { readonly [index: number]: number | undefined; readonly length: number };

export function wireCell(values: NumericBuffer, index: number): number {
  const value = values[index];
  if (value === undefined) {
    throw new Error(`Wire layer is shorter than the grid at cell ${index}`);
  }
  return value;
}

/** The same read for a buffer whose claim about its own length is part of the message. */
export function wireCellNamed(values: NumericBuffer, index: number, name: string): number {
  const value = values[index];
  if (value === undefined) {
    throw new Error(`${name} is shorter than the grid at cell ${index}`);
  }
  return value;
}
