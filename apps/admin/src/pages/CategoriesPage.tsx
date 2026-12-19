import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { Category, CategoryNode } from '@platform/shared-types';
import { categoryCreateInputSchema } from '@platform/validation';
import { Badge, Button, Card, Input } from '@platform/ui';
import { PageHeader } from '../components/PageHeader.js';
import { BannerNotice, EmptyState, ErrorState, LoadingState } from '../components/StateViews.js';
import { useAuth } from '../context/AuthContext.js';
import { adminApi } from '../lib/admin-api.js';
import styles from './AdminPages.module.css';

function CategoryTreeNodes({ nodes }: { nodes: CategoryNode[] }) {
  return (
    <ul className={styles.treeList}>
      {nodes.map((node) => (
        <li key={node.id}>
          <strong>{node.name}</strong> <span className={styles.muted}>({node.slug})</span>
          {node.children.length > 0 ? <CategoryTreeNodes nodes={node.children} /> : null}
        </li>
      ))}
    </ul>
  );
}

export function CategoriesPage() {
  const { can } = useAuth();
  const [categories, setCategories] = useState<Category[]>([]);
  const [hierarchy, setHierarchy] = useState<CategoryNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ variant: 'success' | 'error'; message: string } | null>(null);

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [parentId, setParentId] = useState('');
  const [attrKeysRaw, setAttrKeysRaw] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [all, tree] = await Promise.all([
        adminApi.listCategories(),
        adminApi.getCategoryHierarchy(),
      ]);
      setCategories(all);
      setHierarchy(tree);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load categories');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const attributeKeys = attrKeysRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const payload = {
      name: name.trim(),
      slug: slug.trim(),
      ...(parentId ? { parentId } : {}),
      attributeKeys,
    };

    const parsed = categoryCreateInputSchema.safeParse(payload);
    if (!parsed.success) {
      setFeedback({
        variant: 'error',
        message: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(' • '),
      });
      return;
    }

    setSaving(true);
    try {
      await adminApi.createCategory(payload);
      setName('');
      setSlug('');
      setParentId('');
      setAttrKeysRaw('');
      setFeedback({ variant: 'success', message: 'Category created.' });
      await load();
    } catch (err) {
      setFeedback({
        variant: 'error',
        message: err instanceof Error ? err.message : 'Failed to create category',
      });
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (category: Category) => {
    setFeedback(null);
    try {
      await adminApi.updateCategory(category.id, { active: !category.active });
      setFeedback({
        variant: 'success',
        message: `Category "${category.name}" set to ${!category.active ? 'active' : 'inactive'}.`,
      });
      await load();
    } catch (err) {
      setFeedback({
        variant: 'error',
        message: err instanceof Error ? err.message : 'Update failed',
      });
    }
  };

  if (loading) return <LoadingState label="Loading categories…" />;
  if (error) return <ErrorState message={error} onRetry={() => void load()} />;

  return (
    <div className={styles.stack}>
      <PageHeader
        title="Categories"
        subtitle="Manage reusable parent-child category hierarchies and attribute bindings."
      />

      {feedback ? <BannerNotice variant={feedback.variant} message={feedback.message} /> : null}

      {can('catalog:write') ? (
        <Card variant="bordered">
          <h2 className={styles.sectionTitle}>Create Category</h2>
          <form className={styles.stack} onSubmit={(e) => void handleCreate(e)} noValidate>
            <div className={styles.formGrid}>
              <Input
                label="Name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <Input
                label="Slug (kebab-case)"
                required
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
              />
              <div className={styles.selectField}>
                <label htmlFor="cat-parent" className={styles.selectLabel}>
                  Parent Category (optional)
                </label>
                <select
                  id="cat-parent"
                  className={styles.select}
                  value={parentId}
                  onChange={(e) => setParentId(e.target.value)}
                >
                  <option value="">None (root)</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>
              <Input
                label="Attribute Keys (comma-separated)"
                placeholder="skinType, volume"
                value={attrKeysRaw}
                onChange={(e) => setAttrKeysRaw(e.target.value)}
              />
            </div>
            <div>
              <Button type="submit" loading={saving}>
                {saving ? 'Creating…' : 'Add Category'}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      <div className={styles.chartGrid}>
        <Card variant="bordered" padding="none">
          {categories.length === 0 ? (
            <EmptyState title="No categories" description="Add your first category above." />
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Slug</th>
                    <th>Status</th>
                    {can('catalog:write') ? <th>Action</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {categories.map((cat) => (
                    <tr key={cat.id}>
                      <td>{cat.name}</td>
                      <td>{cat.slug}</td>
                      <td>
                        <Badge variant={cat.active ? 'success' : 'neutral'}>
                          {cat.active ? 'active' : 'inactive'}
                        </Badge>
                      </td>
                      {can('catalog:write') ? (
                        <td>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => void toggleActive(cat)}
                          >
                            {cat.active ? 'Deactivate' : 'Activate'}
                          </Button>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card variant="bordered">
          <h2 className={styles.sectionTitle}>Active Hierarchy</h2>
          {hierarchy.length === 0 ? (
            <p className={styles.muted}>No active categories in hierarchy.</p>
          ) : (
            <ul className={styles.treeRoot}>
              {hierarchy.map((root) => (
                <li key={root.id}>
                  <strong>{root.name}</strong> <span className={styles.muted}>({root.slug})</span>
                  {root.children.length > 0 ? <CategoryTreeNodes nodes={root.children} /> : null}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
