// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { PageSectionConfig } from '@platform/shared-types';
import {
  PageBuilderRenderer,
  createSectionRegistry,
  validatePageSections,
} from './index.js';

describe('@platform/page-builder', () => {
  it('validates and orders sections safely', () => {
    const result = validatePageSections([
      {
        id: 'newsletter-1',
        type: 'newsletter',
        visible: true,
        order: 2,
        title: 'Stay Updated',
        content: { placeholder: 'Email', buttonLabel: 'Join' },
      },
      {
        id: 'hero-1',
        type: 'hero-banner',
        visible: true,
        order: 1,
        content: {
          heading: 'Welcome',
          image: { url: '/hero.jpg', alt: 'Hero image' },
          primaryCta: { label: 'Shop', href: '/shop' },
        },
      },
    ]);

    expect(result.success).toBe(true);
    expect(result.sections.map((s) => s.id)).toEqual(['hero-1', 'newsletter-1']);
  });

  it('rejects raw html/script keys and duplicate section ids', () => {
    const result = validatePageSections([
      {
        id: 'dup',
        type: 'promo-banner',
        visible: true,
        order: 0,
        content: { heading: 'Sale 1' },
      },
      {
        id: 'dup',
        type: 'promo-banner',
        visible: true,
        order: 1,
        content: { heading: 'Sale 2' },
      },
      {
        id: 'unsafe',
        type: 'promo-banner',
        visible: true,
        order: 2,
        content: { heading: 'Sale 3', rawHtml: '<script>alert(1)</script>' },
      },
    ]);

    expect(result.success).toBe(false);
    expect(result.errors.length).toBe(2);
    expect(result.errors[0]?.issues[0]?.message).toMatch(/Duplicate section id/i);
    expect(result.errors[1]?.issues[0]?.message).toMatch(/Raw HTML, script/i);
  });

  it('renders only visible registered sections in order', () => {
    const registry = createSectionRegistry({
      'promo-banner': ({ section }) => <section data-testid={section.id}>{section.title}</section>,
    });

    const sections: PageSectionConfig[] = [
      { id: 'hidden', type: 'promo-banner', visible: false, order: 0, title: 'Hidden', content: {} },
      { id: 'second', type: 'promo-banner', visible: true, order: 2, title: 'Second', content: {} },
      { id: 'first', type: 'promo-banner', visible: true, order: 1, title: 'First', content: {} },
      { id: 'unknown', type: 'editorial', visible: true, order: 3, title: 'Unregistered', content: {} },
    ];

    render(
      <PageBuilderRenderer
        sections={sections}
        registry={registry}
        renderUnknownSection={(s) => <span>fallback:{s.id}</span>}
      />,
    );

    expect(screen.queryByTestId('hidden')).not.toBeInTheDocument();
    const first = screen.getByTestId('first');
    const second = screen.getByTestId('second');
    expect(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText('fallback:unknown')).toBeInTheDocument();
  });
});
