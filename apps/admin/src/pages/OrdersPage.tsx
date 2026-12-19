import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatMoney } from '@platform/ecommerce-core';
import type { OrderWithReservations } from '@platform/shared-types';
import { Badge, Button, Card } from '@platform/ui';
import { PageHeader } from '../components/PageHeader.js';
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews.js';
import { useStoreConfig } from '../context/StoreContext.js';
import { adminApi } from '../lib/admin-api.js';
import styles from './AdminPages.module.css';

export function OrdersPage() {
  const { storeConfig } = useStoreConfig();
  const locale = storeConfig?.locale ?? 'en-IN';
  const [orders, setOrders] = useState<OrderWithReservations[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setOrders(await adminApi.listOrders());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load orders');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = statusFilter ? orders.filter((o) => o.status === statusFilter) : orders;

  return (
    <div>
      <PageHeader
        title="Orders"
        subtitle="Track order lifecycle, payment status, and immutable purchase snapshots."
        actions={
          <Button variant="outline" onClick={() => void load()}>
            Refresh
          </Button>
        }
      />

      <div className={styles.filterBar}>
        <div className={styles.selectField}>
          <label htmlFor="order-status-filter" className={styles.selectLabel}>
            Status Filter
          </label>
          <select
            id="order-status-filter"
            className={styles.select}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All statuses</option>
            <option value="pending">Pending</option>
            <option value="confirmed">Confirmed</option>
            <option value="processing">Processing</option>
            <option value="packed">Packed</option>
            <option value="shipped">Shipped</option>
            <option value="delivered">Delivered</option>
            <option value="cancelled">Cancelled</option>
            <option value="payment_failed">Payment Failed</option>
          </select>
        </div>
      </div>

      {loading ? (
        <LoadingState label="Loading orders…" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No orders match"
          description="No orders have been placed yet for the selected filter."
        />
      ) : (
        <Card variant="bordered" padding="none">
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Order #</th>
                  <th>Provider</th>
                  <th>Order Status</th>
                  <th>Payment Status</th>
                  <th>Items</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((order) => (
                  <tr key={order.id}>
                    <td>
                      <Link className={styles.link} to={`/orders/${order.id}`}>
                        {order.orderNumber}
                      </Link>
                    </td>
                    <td>{order.paymentProvider}</td>
                    <td>
                      <Badge variant="neutral">{order.status}</Badge>
                    </td>
                    <td>{order.paymentStatus}</td>
                    <td>{order.pricing.itemCount}</td>
                    <td>{formatMoney(order.pricing.total, locale)}</td>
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
