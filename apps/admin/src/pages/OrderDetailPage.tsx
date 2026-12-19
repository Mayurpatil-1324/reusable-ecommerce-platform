import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ORDER_STATUS_TRANSITIONS, formatMoney } from '@platform/ecommerce-core';
import type { OrderStatus } from '@platform/shared-types';
import { Badge, Button, Card } from '@platform/ui';
import { PageHeader } from '../components/PageHeader.js';
import { BannerNotice, ErrorState, LoadingState } from '../components/StateViews.js';
import { useAuth } from '../context/AuthContext.js';
import { useStoreConfig } from '../context/StoreContext.js';
import { adminApi } from '../lib/admin-api.js';
import type { OrderDetailPayload } from '../lib/admin-api.js';
import styles from './AdminPages.module.css';

export function OrderDetailPage() {
  const { id } = useParams();
  const { can } = useAuth();
  const { storeConfig } = useStoreConfig();
  const locale = storeConfig?.locale ?? 'en-IN';

  const [data, setData] = useState<OrderDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ variant: 'success' | 'error'; message: string } | null>(null);
  const [updating, setUpdating] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      setData(await adminApi.getOrder(id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load order');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleTransition = async (nextStatus: OrderStatus) => {
    if (!data) return;
    setFeedback(null);
    setUpdating(true);
    try {
      await adminApi.updateOrderStatus(data.order.id, nextStatus);
      setFeedback({ variant: 'success', message: `Order transitioned to "${nextStatus}".` });
      await load();
    } catch (err) {
      setFeedback({
        variant: 'error',
        message: err instanceof Error ? err.message : 'Status update failed',
      });
    } finally {
      setUpdating(false);
    }
  };

  if (loading) return <LoadingState label="Loading order details…" />;
  if (error || !data) return <ErrorState message={error ?? 'Order not found'} onRetry={() => void load()} />;

  const { order, payment, shipment } = data;
  const nextStatuses = ORDER_STATUS_TRANSITIONS[order.status];

  return (
    <div className={styles.stack}>
      <PageHeader
        title={`Order ${order.orderNumber}`}
        subtitle={`Status: ${order.status} • Payment: ${order.paymentStatus}`}
        actions={
          <Link to="/orders">
            <Button variant="outline">Back to Orders</Button>
          </Link>
        }
      />

      {feedback ? <BannerNotice variant={feedback.variant} message={feedback.message} /> : null}

      <Card variant="bordered">
        <dl className={styles.kvList}>
          <div className={styles.kvItem}>
            <dt>Order Total</dt>
            <dd>{formatMoney(order.pricing.total, locale)}</dd>
          </div>
          <div className={styles.kvItem}>
            <dt>Payment Provider</dt>
            <dd>
              {order.paymentProvider}{' '}
              {payment?.isMock ? <Badge variant="warning">MOCK</Badge> : null}
            </dd>
          </div>
          <div className={styles.kvItem}>
            <dt>Shipping Address</dt>
            <dd>
              {order.shippingAddress.fullName}, {order.shippingAddress.line1},{' '}
              {order.shippingAddress.city} {order.shippingAddress.postalCode}
            </dd>
          </div>
          <div className={styles.kvItem}>
            <dt>Shipment</dt>
            <dd>
              {shipment ? (
                <>
                  {shipment.trackingNumber ?? shipment.status}{' '}
                  {shipment.isMock ? <Badge variant="warning">MOCK</Badge> : null}
                </>
              ) : (
                'Not shipped yet'
              )}
            </dd>
          </div>
        </dl>
      </Card>

      {can('orders:write') && nextStatuses.length > 0 ? (
        <Card variant="bordered">
          <h2 className={styles.sectionTitle}>Transition Status</h2>
          <div className={styles.row}>
            {nextStatuses.map((statusOption) => (
              <Button
                key={statusOption}
                variant="outline"
                size="sm"
                loading={updating}
                onClick={() => void handleTransition(statusOption)}
              >
                Mark {statusOption}
              </Button>
            ))}
          </div>
        </Card>
      ) : null}

      <Card variant="bordered" padding="none">
        <div style={{ padding: '1rem 1rem 0.25rem' }}>
          <h2 className={styles.sectionTitle}>Items (Immutable Snapshot)</h2>
        </div>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>SKU</th>
                <th>Qty</th>
                <th>Unit Price</th>
                <th>Line Total</th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((item) => (
                <tr key={`${item.sku}-${item.variantId ?? 'base'}`}>
                  <td>{item.name}</td>
                  <td>{item.sku}</td>
                  <td>{item.quantity}</td>
                  <td>{formatMoney(item.unitPrice, locale)}</td>
                  <td>{formatMoney(item.lineTotal, locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
