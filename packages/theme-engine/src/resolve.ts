import type { ThemeConfig, ThemeTokens } from '@platform/shared-types';
import { themeConfigSchema } from '@platform/validation';
import { THEME_PRESETS } from './presets.js';

export type CssVariableMap = Record<`--platform-${string}`, string>;

export function resolveTheme(config: ThemeConfig): ThemeTokens {
  const parsed = themeConfigSchema.parse(config);
  const base = THEME_PRESETS[parsed.preset];
  const overrides = parsed.tokens;

  return {
    colors: { ...base.colors, ...overrides?.colors },
    typography: { ...base.typography, ...overrides?.typography },
    spacing: { ...base.spacing, ...overrides?.spacing },
    borders: { ...base.borders, ...overrides?.borders },
    shadows: { ...base.shadows, ...overrides?.shadows },
    components: { ...base.components, ...overrides?.components },
  };
}

export function themeToCssVariables(tokens: ThemeTokens): CssVariableMap {
  return {
    '--platform-color-bg': tokens.colors.background,
    '--platform-color-surface': tokens.colors.surface,
    '--platform-color-surface-muted': tokens.colors.surfaceMuted,
    '--platform-color-text': tokens.colors.text,
    '--platform-color-text-muted': tokens.colors.textMuted,
    '--platform-color-primary': tokens.colors.primary,
    '--platform-color-primary-contrast': tokens.colors.primaryContrast,
    '--platform-color-secondary': tokens.colors.secondary,
    '--platform-color-secondary-contrast': tokens.colors.secondaryContrast,
    '--platform-color-accent': tokens.colors.accent,
    '--platform-color-border': tokens.colors.border,
    '--platform-color-success': tokens.colors.success,
    '--platform-color-warning': tokens.colors.warning,
    '--platform-color-danger': tokens.colors.danger,

    '--platform-font-sans': tokens.typography.fontSans,
    '--platform-font-display': tokens.typography.fontDisplay,
    '--platform-font-mono': tokens.typography.fontMono,
    '--platform-font-size-base': `${tokens.typography.baseSizePx}px`,
    '--platform-line-height-base': String(tokens.typography.lineHeightBase),
    '--platform-line-height-heading': String(tokens.typography.lineHeightHeading),
    '--platform-letter-spacing-wide': tokens.typography.letterSpacingWide,

    '--platform-space-xs': tokens.spacing.xs,
    '--platform-space-sm': tokens.spacing.sm,
    '--platform-space-md': tokens.spacing.md,
    '--platform-space-lg': tokens.spacing.lg,
    '--platform-space-xl': tokens.spacing.xl,
    '--platform-space-xxl': tokens.spacing.xxl,
    '--platform-space-container': tokens.spacing.containerMaxWidth,

    '--platform-radius-none': tokens.borders.radiusNone,
    '--platform-radius-sm': tokens.borders.radiusSm,
    '--platform-radius-md': tokens.borders.radiusMd,
    '--platform-radius-lg': tokens.borders.radiusLg,
    '--platform-radius-full': tokens.borders.radiusFull,
    '--platform-border-width': tokens.borders.widthThin,

    '--platform-shadow-none': tokens.shadows.none,
    '--platform-shadow-sm': tokens.shadows.sm,
    '--platform-shadow-md': tokens.shadows.md,
    '--platform-shadow-lg': tokens.shadows.lg,

    '--platform-button-radius': tokens.components.buttonRadius,
    '--platform-card-radius': tokens.components.cardRadius,
    '--platform-input-radius': tokens.components.inputRadius,
    '--platform-header-height': tokens.components.headerHeight,
  };
}

export function themeToCssString(tokens: ThemeTokens, selector = ':root'): string {
  const vars = themeToCssVariables(tokens);
  const declarations = Object.entries(vars)
    .map(([key, value]) => `  ${key}: ${value};`)
    .join('\n');
  return `${selector} {\n${declarations}\n}`;
}

export function applyThemeVariables(
  tokens: ThemeTokens,
  target: HTMLElement = document.documentElement,
): void {
  const vars = themeToCssVariables(tokens);
  for (const [key, value] of Object.entries(vars)) {
    target.style.setProperty(key, value);
  }
}
