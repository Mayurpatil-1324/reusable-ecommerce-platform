import { z } from 'zod';

const CSS_COLOR_PATTERN =
  /^(#[0-9a-fA-F]{3,8}|rgba?\(\s*[\d.\s,%]+\)|hsla?\(\s*[\d.\s,%deg]+\)|transparent|currentColor)$/;

export const cssColorSchema = z
  .string()
  .trim()
  .regex(CSS_COLOR_PATTERN, 'Invalid CSS color value');

export const cssDimensionSchema = z
  .string()
  .trim()
  .regex(/^(0|\d+(\.\d+)?(px|rem|em|%|vw|vh))$/, 'Invalid CSS dimension value');

export const cssFontFamilySchema = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .refine((val) => !/[;{}<>]/.test(val), 'Invalid characters in font family declaration');

export const cssShadowSchema = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .refine((val) => !/[;{}<>]/.test(val), 'Invalid characters in shadow declaration');

export const themePresetSchema = z.enum(['luxury', 'editorial', 'minimal', 'bold']);

export const themeColorTokensSchema = z.object({
  background: cssColorSchema,
  surface: cssColorSchema,
  surfaceMuted: cssColorSchema,
  text: cssColorSchema,
  textMuted: cssColorSchema,
  primary: cssColorSchema,
  primaryContrast: cssColorSchema,
  secondary: cssColorSchema,
  secondaryContrast: cssColorSchema,
  accent: cssColorSchema,
  border: cssColorSchema,
  success: cssColorSchema,
  warning: cssColorSchema,
  danger: cssColorSchema,
});

export const themeTypographyTokensSchema = z.object({
  fontSans: cssFontFamilySchema,
  fontDisplay: cssFontFamilySchema,
  fontMono: cssFontFamilySchema,
  baseSizePx: z.number().min(12).max(22),
  lineHeightBase: z.number().min(1.1).max(2.2),
  lineHeightHeading: z.number().min(1).max(1.8),
  letterSpacingWide: z
    .string()
    .trim()
    .regex(/^-?\d+(\.\d+)?(em|rem|px)$/),
});

export const themeSpacingTokensSchema = z.object({
  xs: cssDimensionSchema,
  sm: cssDimensionSchema,
  md: cssDimensionSchema,
  lg: cssDimensionSchema,
  xl: cssDimensionSchema,
  xxl: cssDimensionSchema,
  containerMaxWidth: cssDimensionSchema,
});

export const themeBorderTokensSchema = z.object({
  radiusNone: cssDimensionSchema,
  radiusSm: cssDimensionSchema,
  radiusMd: cssDimensionSchema,
  radiusLg: cssDimensionSchema,
  radiusFull: cssDimensionSchema,
  widthThin: cssDimensionSchema,
});

export const themeShadowTokensSchema = z.object({
  none: cssShadowSchema,
  sm: cssShadowSchema,
  md: cssShadowSchema,
  lg: cssShadowSchema,
});

export const themeComponentTokensSchema = z.object({
  buttonRadius: cssDimensionSchema,
  cardRadius: cssDimensionSchema,
  inputRadius: cssDimensionSchema,
  headerHeight: cssDimensionSchema,
});

export const themeTokensSchema = z.object({
  colors: themeColorTokensSchema,
  typography: themeTypographyTokensSchema,
  spacing: themeSpacingTokensSchema,
  borders: themeBorderTokensSchema,
  shadows: themeShadowTokensSchema,
  components: themeComponentTokensSchema,
});

export const partialThemeTokensSchema = z.object({
  colors: themeColorTokensSchema.partial().optional(),
  typography: themeTypographyTokensSchema.partial().optional(),
  spacing: themeSpacingTokensSchema.partial().optional(),
  borders: themeBorderTokensSchema.partial().optional(),
  shadows: themeShadowTokensSchema.partial().optional(),
  components: themeComponentTokensSchema.partial().optional(),
});

export const themeConfigSchema = z.object({
  preset: themePresetSchema,
  tokens: partialThemeTokensSchema.optional(),
});

export type ValidatedThemeConfig = z.infer<typeof themeConfigSchema>;
