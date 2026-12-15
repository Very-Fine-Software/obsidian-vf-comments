/**
 * The build lozenge shown on the settings tab:
 * `<version> · build <count> · <time> · <sha>`, `+` after the sha when the
 * tree was dirty. The version is the plugin's release version (manifest.json,
 * read at runtime); the rest is baked by esbuild. Any part that is not known
 * is omitted rather than faked.
 */

export interface BuildInfo {
  /** Release version from manifest.json, e.g. `0.18.1`. */
  version?: string;
  count?: number;
  sha?: string;
  /** ISO timestamp of the build. */
  time?: string;
}

export const BUILD_SEPARATOR = " · ";

/** The lozenge's parts in order; the version, when known, is first. */
export function buildIdentityParts(info: BuildInfo): string[] {
  const parts: string[] = [];
  const version = info.version?.trim();
  if (version) parts.push(version);
  if (typeof info.count === "number" && Number.isFinite(info.count))
    parts.push(`build ${info.count}`);
  if (info.time) {
    const d = new Date(info.time);
    if (!Number.isNaN(d.getTime())) parts.push(localStamp(d));
  }
  if (info.sha) parts.push(info.sha);
  return parts;
}

export function formatBuildIdentity(info: BuildInfo): string {
  return buildIdentityParts(info).join(BUILD_SEPARATOR);
}

/** `YYYY-MM-DD HH:mm` in the viewer's zone. */
function localStamp(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
