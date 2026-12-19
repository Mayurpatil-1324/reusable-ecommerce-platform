import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatMoney } from '@platform/ecommerce-core';
import type { ProductPublicationStatus, ProductStatus } from '@platform/shared-types';
import { Badge, Button, Card, Input } from '@platform/ui';
import { PageHeader } from '../components/PageHeader.js';
import { BannerNotice, EmptyState, ErrorState, LoadingState } from '../components/StateViews.js';
import { useAuth } from '../context/AuthContext.js';
import { useStoreConfig } from '../context/StoreContext.js';
import { adminApi } from '../lib/admin-api.js';
import type { AdminProduct } from '../lib/admin-api.js';
import styles from './AdminPages.module.css';

export function ProductsPage() {
  const { can } = useAuth();
  const { storeConfig } = useStoreConfig();
  const locale = storeConfig?.locale ?? 'en-IN';

  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [search, setSearch] = useState('');
  const [publicationFilter, setPublicationFilter] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listProducts({
        ...(search.trim() ? { search: search.trim() } : {}),
        ...(publicationFilter
          ? { publicationStatus: publicationFilter as ProductPublicationStatus }
          : {}),
        limit: 50,
      });
      setProducts(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load products');
    } finally {
      setLoading(false);
    }
  }, [search, publicationFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const togglePublish = async (product: AdminProduct) => {
    setActionMsg(null);
    const nextPub: ProductPublicationStatus =
      product.publicationStatus === 'published' ? 'draft' : 'published';
    const nextStatus: ProductStatus = nextPub === 'published' ? 'active' : 'draft';
    try {
      await adminApi.updateProductStatus(product.id, {
        publicationStatus: nextPub,
        status: nextStatus,
      });
      setActionMsg(`Updated "${product.name}" to ${nextPub}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed');
    }
  };

  return (
    <div>
      <PageHeader
        title="Products"
        subtitle="Manage generic catalog products, publication state, and category attributes."
        actions={
          can('catalog:write') ? (
            <Link to="/products/new">
              <Button>New Product</Button>
            </Link>
          ) : undefined
        }
      />

      {actionMsg ? <BannerNotice variant="success" message={actionMsg} /> : null}

      <div className={styles.filterBar}>
        <div style={{ minWidth: 240, flex: 1 }}>
          <Input
            label="Search"
            placeholder="Search products…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className={styles.selectField}>
          <label htmlFor="pub-filter" className={styles.selectLabel}>
            Publication
          </label>
          <select
            id="pub-filter"
            className={styles.select}
            value={publicationFilter}
            onChange={(e) => setPublicationFilter(e.target.value)}
          >
            <option value="">All</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
            <option value="archived">Archived</option>
          </select>
        </div>
        <Button variant="outline" onClick={() => void load()}>
          Refresh
        </Button>
      </div>

      {loading ? (
        <LoadingState label="Loading products…" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : products.length === 0 ? (
        <EmptyState
          title="No products found"
          description="Create your first product or adjust your filters."
          action={
            can('catalog:write') ? (
              <Link to="/products/new">
                <Button size="sm">Create Product</Button>
              </Link>
            ) : undefined
          }
        />
      ) : (
        <Card variant="bordered" padding="none">
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>SKU</th>
                  <th>Category</th>
                  <th>Price</th>
                  <th>Publication</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {products.map((product) => (
                  <tr key={product.id}>
                    <td>
                      <Link className={styles.link} to={`/products/${product.id}`}>
                        {product.name}
                      </Link>
                    </td>
                    <td>{product.sku}</td>
                    <td>{product.categorySlug}</td>
                    <td>{formatMoney(product.basePrice, locale)}</td>
                    <td>
                      <Badge variant={product.publicationStatus === 'published' ? 'success' : 'neutral'}>
                        {product.publicationStatus}
                      </Badge>
                    </td>
                    <td>{product.status}</td>
                    <td>
                      <div className={styles.row}>
                        {can('catalog:write') ? (
                          <>
                            <Link to={`/products/${product.id}/edit`}>
                              <Button variant="outline" size="sm">
                                Edit
                              </Button>
                            </Link>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => void togglePublish(product)}
                            >
                              {product.publicationStatus === 'published' ? 'Unpublish' : 'Publish'}
                            </Button>
                          </>
                        ) : (
                          <Link to={`/products/${product.id}`}>
                            <Button variant="outline" size="sm">
                              View
                            </Button>
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
