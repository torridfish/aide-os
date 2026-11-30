export const ICON_STYLE_STORAGE_KEY = "aide-os-icon-style";

export const ICON_STYLES = ["line", "bold"] as const;

export type IconStyle = (typeof ICON_STYLES)[number];

export function resolveIconStyle(value: string | null | undefined): IconStyle {
  return ICON_STYLES.find((style) => style === value) ?? "line";
}
