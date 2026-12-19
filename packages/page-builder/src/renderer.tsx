import type { ReactNode } from 'react';
import type { PageSectionConfig } from '@platform/shared-types';
import { getOrderedVisibleSections } from './registry.js';
import type { PageSectionRegistry } from './registry.js';

export interface PageBuilderRendererProps {
  sections: readonly PageSectionConfig[];
  registry: Readonly<PageSectionRegistry>;
  renderUnknownSection?: (section: PageSectionConfig) => ReactNode;
}

/**
 * Safely renders allowlisted, config-driven sections from a typed registry.
 * Never executes arbitrary HTML or JavaScript from store configuration.
 */
export function PageBuilderRenderer({
  sections,
  registry,
  renderUnknownSection,
}: PageBuilderRendererProps) {
  const ordered = getOrderedVisibleSections(sections);

  return (
    <>
      {ordered.map((section) => {
        const Component = registry[section.type];
        if (!Component) {
          return renderUnknownSection ? (
            <div key={section.id} data-section-id={section.id} data-section-type={section.type}>
              {renderUnknownSection(section)}
            </div>
          ) : null;
        }

        return <Component key={section.id} section={section} />;
      })}
    </>
  );
}
