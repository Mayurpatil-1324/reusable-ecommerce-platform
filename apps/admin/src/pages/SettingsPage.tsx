import { Badge, Card } from '@platform/ui';
import { PageHeader } from '../components/PageHeader.js';
import { ErrorState, LoadingState } from '../components/StateViews.js';
import { useStoreConfig } from '../context/StoreContext.js';
import styles from './AdminPages.module.css';

export function SettingsPage() {
  const { storeConfig, loading, error, reload } = useStoreConfig();

  if (loading) return <LoadingState label="Loading store configuration…" />;
  if (error || !storeConfig) {
    return <ErrorState message={error ?? 'Unable to load store config'} onRetry={() => void reload()} />;
  }

  return (
    <div className={styles.stack}>
      <PageHeader
        title="Store Settings"
        subtitle="Read-only public configuration loaded from /api/v1/store-config (zero secrets exposed)."
      />

      <Card variant="bordered">
        <dl className={styles.kvList}>
          <div className={styles.kvItem}>
            <dt>Store ID</dt>
            <dd>{storeConfig.storeId}</dd>
          </div>
          <div className={styles.kvItem}>
            <dt>Store Name</dt>
            <dd>{storeConfig.storeName}</dd>
          </div>
          <div className={styles.kvItem}>
            <dt>Business Type</dt>
            <dd>{storeConfig.businessType}</dd>
          </div>
          <div className={styles.kvItem}>
            <dt>Theme Preset</dt>
            <dd>{storeConfig.theme.preset}</dd>
          </div>
          <div className={styles.kvItem}>
            <dt>Currency / Locale</dt>
            <dd>
              {storeConfig.currency} / {storeConfig.locale}
            </dd>
          </div>
          <div className={styles.kvItem}>
            <dt>Contact Email</dt>
            <dd>{storeConfig.contact.email}</dd>
          </div>
          <div className={styles.kvItem}>
            <dt>Payment Providers</dt>
            <dd>{storeConfig.integrations.paymentProviders.join(', ')}</dd>
          </div>
          <div className={styles.kvItem}>
            <dt>Shipping / Media</dt>
            <dd>
              {storeConfig.integrations.shippingProvider} / {storeConfig.integrations.mediaProvider}
            </dd>
          </div>
        </dl>
      </Card>

      <Card variant="bordered">
        <h2 className={styles.sectionTitle}>Feature Flags (Server-Enforced)</h2>
        <div className={styles.row}>
          {Object.entries(storeConfig.features).map(([key, enabled]) => (
            <Badge key={key} variant={enabled ? 'success' : 'neutral'}>
              {key}: {enabled ? 'on' : 'off'}
            </Badge>
          ))}
        </div>
      </Card>

      <Card variant="muted">
        <p className={styles.muted}>
          Store configuration updates are version-controlled under{' '}
          <code>store-configs/&lt;client&gt;/store.config.json</code> and validated via Zod before
          deployment. Runtime mutations are intentionally disabled in Phase 6.
        </p>
      </Card>
    </div>
  );
}
