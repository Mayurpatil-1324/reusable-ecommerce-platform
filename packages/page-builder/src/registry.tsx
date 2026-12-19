import type { ComponentType } from 'react';
import type { PageSectionConfig, PageSectionType } from '@platform/shared-types';
import { pageSectionConfigSchema, ZodError } from '@platform/validation';

export type PageSectionRendererProps<TContent = Record<string, unknown>> = {
  section: PageSectionConfig<TContent>;
};

export type PageSectionComponent<TContent = Record<string, unknown>> = ComponentType<
  PageSectionRendererProps<TContent>
>;

export type PageSectionRegistry = Partial<Record<PageSectionType, PageSectionComponent>>;

export function createSectionRegistry(registry: PageSectionRegistry): Readonly<PageSectionRegistry> {
  return Object.freeze({ ...registry });
}

export function validatePageSections(sections: readonly unknown[]) {
  const validSections: PageSectionConfig[] = [];
  const errors: { index: number; issues: ZodError['issues'] }[] = [];
  const seenIds = new Set<string>();

  for (let index = 0; index < sections.length; index += 1) {
    const parsed = pageSectionConfigSchema.safeParse(sections[index]);
    if (!parsed.success) {
      errors.push({ index, issues: parsed.error.issues });
      continue;
    }

    if (seenIds.has(parsed.data.id)) {
      errors.push({
        index,
        issues: [
          {
            code: 'custom',
            path: ['id'],
            message: `Duplicate section id "${parsed.data.id}"`,
          },
        ],
      });
      continue;
    }

    seenIds.add(parsed.data.id);
    validSections.push(parsed.data as PageSectionConfig);
  }

  return {
    success: errors.length === 0,
    sections: validSections.sort((a, b) => a.order - b.order),
    errors,
  };
}

export function getOrderedVisibleSections(
  sections: readonly PageSectionConfig[],
): PageSectionConfig[] {
  return sections.filter((section) => section.visible).sort((a, b) => a.order - b.order);
}
