import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { formatMoney } from '@platform/ecommerce-core';
import { Badge, Button, Card } from '@platform/ui';
import { PageHeader } from '../components/PageHeader.js';
import { ErrorState, LoadingState } from '../components/StateViews.js';
import { useAuth } from '../context/AuthContext.js';
import { useStoreConfig } from '../context/StoreContext.js';
import { adminApi } from '../lib/admin-api.js';
import type { AdminProduct } from '../lib/admin-api.js';
import styles from './AdminPages.module.css';

export function ProductDetailPage() {
  const { id } = useParams();
  const { can } = useAuth();
  const { storeConfig } = useStoreConfig();
  const locale = storeConfig?.locale ?? 'en-IN';

  const [product, setProduct] = useState<AdminProduct | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      setProduct(await adminApi.getProduct(id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load product');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <LoadingState label="Loading product details…" />;
  if (error || !product) return <ErrorState message={error ?? 'Product not found'} onRetry={() => void load()} />;

  return (
    <div className={styles.stack}>
      <PageHeader
        title={product.name}
        subtitle={`SKU: ${product.sku} • Slug: ${product.slug}`}
        actions={
          <>
            {can('inventory:write') ? (
              <Link to={`/inventory?sku=${encodeURIComponent(product.sku)}`}>
                <Button variant="outline">Inspect Inventory</Button>
              </Link>
            ) : null}
            {can('catalog:write') ? (
              <Link to={`/products/${product.id}/edit`}>
                <Button>Edit Product</Button>
              </Link>
            ) : null}
          </>
        }
      />

      <Card variant="bordered">
        <dl className={styles.kvList}>
          <div className={styles.kvItem}>
            <dt>Price</dt>
            <dd>{formatMoney(product.basePrice, locale)}</dd>
          </div>
          <div className={styles.kvItem}>
            <dt>Category</dt>
            <dd>{product.categorySlug}</dd>
          </div>
          <div className={styles.kvItem}>
            <dt>Status</dt>
            <dd>
              <Badge variant="neutral">{product.status}</Badge>
            </dd>
          </div>
          <div className={styles.kvItem}>
            <dt>Publication</dt>
            <dd>
              <Badge variant={product.publicationStatus === 'published' ? 'success' : 'neutral'}>
                {product.publicationStatus}
              </Badge>
            </dd>
          </div>
        </dl>
      </Card>

      <Card variant="bordered">
        <h2 className={styles.sectionTitle}>Description</h2>
        <p>{product.description}</p>
      </Card>

      <Card variant="bordered">
        <h2 className={styles.sectionTitle}>Attributes</h2>
        <pre className={styles.muted} style={{ whiteSpace: 'pre-wrap' }}>
          {JSON.stringify(product.attributes, null, 2)}
        </pre>
      </Card>
    </div>
  );
}
