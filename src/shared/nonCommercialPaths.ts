/**
 * Normalizes a path prefix the user typed: no host, query or fragment,
 * lowercase, starting and ending with "/". Returns null when nothing is left.
 */
export function normalizeNonCommercialPrefix(input: string): string | null {
  let path = input.trim().toLowerCase();
  path = path.replace(/^[a-z][a-z0-9+.-]*:\/\/[^/]*/, "");
  path = path.split(/[?#]/)[0] ?? "";
  path = path.replace(/\/{2,}/g, "/").replace(/^\/|\/$/g, "");
  if (!path) return null;
  return `/${path}/`;
}

function pathOf(url: string) {
  try {
    return new URL(url, "https://placeholder.invalid").pathname.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * True when the URL's path starts with one of the prefixes, segment by segment.
 * "*" matches within a single segment, so "/cid-*\/" covers "/cid-10/m76" and
 * "/cid/" does not cover "/cidade/x".
 */
export function matchesNonCommercialPath(
  url: string | null,
  prefixes: readonly string[],
) {
  const path = url ? pathOf(url) : null;
  if (!path) return false;
  const segments = path.split("/").filter(Boolean);
  return prefixes.some((prefix) => {
    const wanted = prefix.split("/").filter(Boolean);
    return (
      wanted.length > 0 &&
      wanted.length <= segments.length &&
      wanted.every((part, i) => {
        const regex = new RegExp(
          `^${part.split("*").map(escapeRegex).join("[^/]*")}$`,
        );
        return regex.test(segments[i] ?? "");
      })
    );
  });
}

function escapeRegex(value: string) {
  return value.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
}
