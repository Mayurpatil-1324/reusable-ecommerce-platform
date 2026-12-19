import type { Category, CategoryNode } from '@platform/shared-types';

export interface CategoryHierarchyValidationResult {
  valid: boolean;
  errors: string[];
}

/**
 * Validates parent references and detects self-parenting or circular cycles
 * across a list of categories using DFS coloring.
 */
export function validateCategoryHierarchy(
  categories: readonly Pick<Category, 'id' | 'slug' | 'parentId'>[],
): CategoryHierarchyValidationResult {
  const errors: string[] = [];
  const byId = new Map(categories.map((c) => [c.id, c]));
  const seenSlugs = new Set<string>();

  for (const cat of categories) {
    if (seenSlugs.has(cat.slug)) {
      errors.push(`Duplicate category slug "${cat.slug}"`);
    }
    seenSlugs.add(cat.slug);

    if (cat.parentId) {
      if (cat.parentId === cat.id) {
        errors.push(`Category "${cat.slug}" cannot be its own parent`);
      } else if (!byId.has(cat.parentId)) {
        errors.push(`Category "${cat.slug}" references missing parentId "${cat.parentId}"`);
      }
    }
  }

  // Detect cycles: 0 = unvisited, 1 = visiting, 2 = visited
  const state = new Map<string, 0 | 1 | 2>();
  const detectCycle = (id: string, trail: string[]) => {
    const current = state.get(id) ?? 0;
    if (current === 1) {
      errors.push(`Circular category hierarchy detected: ${[...trail, id].join(' -> ')}`);
      return;
    }
    if (current === 2) return;

    state.set(id, 1);
    const cat = byId.get(id);
    if (cat?.parentId && byId.has(cat.parentId) && cat.parentId !== cat.id) {
      detectCycle(cat.parentId, [...trail, id]);
    }
    state.set(id, 2);
  };

  for (const cat of categories) {
    if ((state.get(cat.id) ?? 0) === 0) {
      detectCycle(cat.id, []);
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Checks whether setting candidateParentId on categoryId introduces a cycle.
 */
export function wouldCreateCategoryCycle(
  categories: readonly Pick<Category, 'id' | 'parentId'>[],
  categoryId: string,
  candidateParentId: string,
): boolean {
  if (categoryId === candidateParentId) return true;

  const byId = new Map(categories.map((c) => [c.id, c]));
  const visited = new Set<string>();
  let cursor: string | undefined = candidateParentId;

  while (cursor) {
    if (cursor === categoryId) return true;
    if (visited.has(cursor)) return true;
    visited.add(cursor);
    cursor = byId.get(cursor)?.parentId;
  }

  return false;
}

export function buildCategoryTree(categories: readonly Category[]): CategoryNode[] {
  const validation = validateCategoryHierarchy(categories);
  if (!validation.valid) {
    throw new Error(`Invalid category hierarchy: ${validation.errors.join('; ')}`);
  }

  const nodeMap = new Map<string, CategoryNode>();
  for (const cat of categories) {
    nodeMap.set(cat.id, { ...cat, children: [] });
  }

  const roots: CategoryNode[] = [];
  for (const node of nodeMap.values()) {
    if (node.parentId && nodeMap.has(node.parentId)) {
      nodeMap.get(node.parentId)!.children.push(node);
    } else {
      roots.push(node);
    }
  }

  const sortNodes = (nodes: CategoryNode[]) => {
    nodes.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
    for (const n of nodes) sortNodes(n.children);
  };
  sortNodes(roots);

  return roots;
}
