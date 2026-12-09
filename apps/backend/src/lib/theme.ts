import {
  sanitizeColor,
  sanitizeOneOf,
  sanitizeUrl,
} from "./sanitize"

/** Fonts the shop may use. Anything else falls back to the system stack. */
export const FONT_KEYS = [
  "system",
  "serif",
  "playfair",
  "poppins",
  "nunito",
] as const
export type FontKey = (typeof FONT_KEYS)[number]

/** Button shapes offered in the theme screen. */
export const BUTTON_STYLES = ["rounded", "pill", "square"] as const

export const FONT_STACKS: Record<FontKey, string> = {
  system:
    'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  playfair: '"Playfair Display", Georgia, serif',
  poppins: 'Poppins, system-ui, sans-serif',
  nunito: 'Nunito, system-ui, sans-serif',
}

export const THEME_DEFAULTS = {
  id: "default",
  logo_url: null as string | null,
  favicon_url: null as string | null,
  primary_color: "#b3121b",
  secondary_color: "#d4a017",
  accent_color: "#0f5132",
  bg_color: "#fffaf3",
  text_color: "#241c17",
  font_key: "system" as FontKey,
  button_style: "rounded" as (typeof BUTTON_STYLES)[number],
  updated_by: null as string | null,
}

/** Validates one theme field; used by the admin theme route and on read. */
export function sanitizeThemePatch(
  body: Record<string, unknown>
): Record<string, unknown> {
  const patch: Record<string, unknown> = {}
  if (body.logo_url !== undefined) {
    patch.logo_url = sanitizeUrl(body.logo_url, "") || null
  }
  if (body.favicon_url !== undefined) {
    patch.favicon_url = sanitizeUrl(body.favicon_url, "") || null
  }
  for (const key of [
    "primary_color",
    "secondary_color",
    "accent_color",
    "bg_color",
    "text_color",
  ] as const) {
    if (body[key] !== undefined) {
      patch[key] = sanitizeColor(body[key], THEME_DEFAULTS[key])
    }
  }
  if (body.font_key !== undefined) {
    patch.font_key = sanitizeOneOf(body.font_key, FONT_KEYS, "system")
  }
  if (body.button_style !== undefined) {
    patch.button_style = sanitizeOneOf(
      body.button_style,
      BUTTON_STYLES,
      "rounded"
    )
  }
  return patch
}

/** The CSS custom properties the storefront applies to :root. */
export function themeToCssVariables(theme: {
  primary_color?: string | null
  secondary_color?: string | null
  accent_color?: string | null
  bg_color?: string | null
  text_color?: string | null
  font_key?: string | null
  button_style?: string | null
}): Record<string, string> {
  const fontKey = (FONT_KEYS as readonly string[]).includes(
    theme.font_key || ""
  )
    ? (theme.font_key as FontKey)
    : "system"
  const radius = theme.button_style === "pill" ? "999px" : theme.button_style === "square" ? "2px" : "8px"
  return {
    "--red": theme.primary_color || THEME_DEFAULTS.primary_color,
    "--gold": theme.secondary_color || THEME_DEFAULTS.secondary_color,
    "--green": theme.accent_color || THEME_DEFAULTS.accent_color,
    "--cream": theme.bg_color || THEME_DEFAULTS.bg_color,
    "--ink": theme.text_color || THEME_DEFAULTS.text_color,
    "--font-body": FONT_STACKS[fontKey],
    "--radius": radius,
  }
}
