/**
 * Small formatting helpers shared by the Settings dialog's sections (PLAN 4.13, 4.16).
 *
 * Talks to: nothing.
 */

/**
 * A size in bytes as KB, MB or GB, as Settings shows it.
 *
 * @param bytes - The size.
 * @returns The size with its unit, such as `4.2 MB`.
 */
export function byteSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}
