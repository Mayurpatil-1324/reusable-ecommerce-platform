import { describe, expect, it } from 'vitest';
import {
  THEME_PRESETS,
  resolveTheme,
  themeToCssString,
  themeToCssVariables,
} from './index.js';

describe('@platform/theme-engine', () => {
  it('resolves all built-in presets without mutation', () => {
    for (const preset of ['luxury', 'editorial', 'minimal', 'bold'] as const) {
      const resolved = resolveTheme({ preset });
      expect(resolved.colors.primary).toBe(THEME_PRESETS[preset].colors.primary);
    }
  });

  it('merges partial token overrides onto the chosen preset', () => {
    const originalPrimary = THEME_PRESETS.luxury.colors.primary;
    const resolved = resolveTheme({
      preset: 'luxury',
      tokens: {
        colors: { primary: '#2D2A26', accent: '#C4A484' },
        components: { buttonRadius: '8px' },
      },
    });

    expect(resolved.colors.primary).toBe('#2D2A26');
    expect(resolved.colors.accent).toBe('#C4A484');
    expect(resolved.colors.background).toBe(THEME_PRESETS.luxury.colors.background);
    expect(resolved.components.buttonRadius).toBe('8px');
    expect(THEME_PRESETS.luxury.colors.primary).toBe(originalPrimary);
  });

  it('rejects invalid CSS colors and unsafe font declarations', () => {
    expect(() =>
      resolveTheme({
        preset: 'minimal',
        tokens: { colors: { primary: 'url(javascript:alert(1))' } },
      }),
    ).toThrow();

    expect(() =>
      resolveTheme({
        preset: 'minimal',
        tokens: { typography: { fontSans: 'Inter; background: red' } },
      }),
    ).toThrow();
  });

  it('serializes design tokens to CSS custom properties and stylesheet string', () => {
    const tokens = resolveTheme({ preset: 'editorial' });
    const vars = themeToCssVariables(tokens);
    expect(vars['--platform-color-primary']).toBe(tokens.colors.primary);
    expect(vars['--platform-font-size-base']).toBe(`${tokens.typography.baseSizePx}px`);

    const css = themeToCssString(tokens, '[data-theme="client"]');
    expect(css).toContain('[data-theme="client"] {');
    expect(css).toContain('--platform-color-accent:');
  });
});
