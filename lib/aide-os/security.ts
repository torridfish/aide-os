/**
 * Hosts allowed for model-provided image URLs. Empty = no remote images.
 * Extend deliberately; never derive from model output.
 */
export const IMAGE_HOST_ALLOWLIST: readonly string[] = [];

export function isAllowedImageSrc(src: unknown): src is string {
  if (typeof src !== "string") return false;
  try {
    const url = new URL(src);
    return url.protocol === "https:" && IMAGE_HOST_ALLOWLIST.includes(url.hostname);
  } catch {
    return false;
  }
}
