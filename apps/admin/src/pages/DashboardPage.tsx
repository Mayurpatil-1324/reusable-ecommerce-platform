import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatMoney } from '@platform/ecommerce-core';
import type { Category, OrderWithReservations } from '@platform/shared-types';
import { Badge, Card } from '@platform/ui';
import { BarChartSvg } from '../components/BarChartSvg.js';
import { PageHeader } from '../components/PageHeader.js';
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews.js';
import { useAuth } from '../context/AuthContext.js';
import { useStoreConfig } from '../context/StoreContext.js';
import { adminApi } from '../lib/admin-api.js';
import type { AdminProduct } from '../lib/admin-api.js';
import styles from './AdminPages.module.css';

interface DashboardData {
  orders: OrderWithReservations[] | null;
  products: AdminProduct[] | null;
  categories: Category[] | null;
}

export function DashboardPage() {
  const { can } = useAuth();
  const { storeConfig } = useStoreConfig();
  const currency = storeConfig?.currency ?? 'INR';
  const locale = storeConfig?.locale ?? 'en-IN';

  const [data, setData] = useState<DashboardData>({ orders: null, products: null, categories: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ordersRes, productsRes, categoriesRes] = await Promise.all([
        can('orders:read') ? adminApi.listOrders() : Promise.resolve(null),
        can('catalog:read') ? adminApi.listProducts({ limit: 100 }) : Promise.resolve(null),
        can('catalog:read') ? adminApi.listCategories() : Promise.resolve(null),
      ]);
      setData({
        orders: ordersRes,
        products: productsRes ? productsRes.items : null,
        categories: categoriesRes,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard metrics');
    } finally {
      setLoading(false);
    }
  }, [can]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <LoadingState label="Loading live dashboard data…" />;
  if (error) return <ErrorState message={error} onRetry={() => void load()} />;

  const orders = data.orders ?? [];
  const products = data.products ?? [];
  const categories = data.categories ?? [];

  const revenueOrders = orders.filter((o) => o.status !== 'cancelled' && o.status !== 'payment_failed');
  const totalRevenueMinor = revenueOrders.reduce((acc, o) => acc + o.pricing.total.amountMinor, 0);
  const avgOrderMinor = revenueOrders.length > 0 ? Math.round(totalRevenueMinor / revenueOrders.length) : 0;
  const pendingOrders = orders.filter((o) => o.status === 'pending').length;
  const publishedProducts = products.filter(
    (p) => p.publicationStatus === 'published' && p.status === 'active',
  ).length;
  const lowStockProducts = products.filter((p) => p.stock <= 5).length;

  const orderStatusCounts = new Map<string, number>();
  for (const order of orders) {
    orderStatusCounts.set(order.status, (orderStatusCounts.get(order.status) ?? 0) + 1);
  }
  const orderStatusChart = [...orderStatusCounts.entries()].map(([label, value]) => ({
    label,
    value,
  }));

  const categoryCounts = new Map<string, number>();
  for (const product of products) {
    categoryCounts.set(product.categorySlug, (categoryCounts.get(product.categorySlug) ?? 0) + 1);
  }
  const categoryChart = [...categoryCounts.entries()].map(([label, value]) => ({
    label,
    value,
  }));

  return (
    <div>
      <PageHeader
        title="Dashboard"
        subtitle="Live summaries computed directly from your store API responses."
      />

      <section className={styles.kpiGrid} aria-label="Key store metrics">
        {data.orders !== null ? (
          <>
            <Card variant="elevated">
              <div className={styles.kpiLabel}>Gross Revenue (excl. cancelled)</div>
              <div className={styles.kpiValue}>
                {formatMoney({ amountMinor: totalRevenueMinor, currency }, locale)}
              </div>
            </Card>
            <Card variant="elevated">
              <div className={styles.kpiLabel}>Total Orders</div>
              <div className={styles.kpiValue}>{orders.length}</div>
            </Card>
            <Card variant="elevated">
              <div className={styles.kpiLabel}>Average Order Value</div>
              <div className={styles.kpiValue}>
                {formatMoney({ amountMinor: avgOrderMinor, currency }, locale)}
              </div>
            </Card>
            <Card variant="elevated">
              <div className={styles.kpiLabel}>Pending Orders</div>
              <div className={styles.kpiValue}>{pendingOrders}</div>
            </Card>
          </>
        ) : null}

        {data.products !== null ? (
          <>
            <Card variant="elevated">
              <div className={styles.kpiLabel}>Published Active Products</div>
              <div className={styles.kpiValue}>{publishedProducts}</div>
            </Card>
            <Card variant="elevated">
              <div className={styles.kpiLabel}>Low-Stock Products (≤ 5)</div>
              <div className={styles.kpiValue}>{lowStockProducts}</div>
            </Card>
          </>
        ) : null}

        {data.categories !== null ? (
          <Card variant="elevated">
            <div className={styles.kpiLabel}>Categories</div>
            <div className={styles.kpiValue}>{categories.length}</div>
          </Card>
        ) : null}
      </section>

      <section className={styles.chartGrid}>
        {data.orders !== null ? (
          <Card variant="bordered">
            <h2 className={styles.sectionTitle}>Orders by Status</h2>
            <BarChartSvg title="Orders by Status" data={orderStatusChart} />
          </Card>
        ) : null}

        {data.products !== null ? (
          <Card variant="bordered">
            <h2 className={styles.sectionTitle}>Products by Category</h2>
            <BarChartSvg title="Products by Category" data={categoryChart} />
          </Card>
        ) : null}
      </section>

      {data.orders !== null ? (
        <section>
          <Card variant="bordered">
            <h2 className={styles.sectionTitle}>Recent Orders</h2>
            {orders.length === 0 ? (
              <EmptyState
                title="No orders yet"
                description="Orders placed through checkout will appear here."
              />
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Order #</th>
                      <th>Status</th>
                      <th>Payment</th>
                      <th>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.slice(0, 8).map((order) => (
                      <tr key={order.id}>
                        <td>
                          <Link className={styles.link} to={`/orders/${order.id}`}>
                            {order.orderNumber}
                          </Link>
                        </td>
                        <td>
                          <Badge variant="neutral">{order.status}</Badge>
                        </td>
                        <td>{order.paymentStatus}</td>
                        <td>{formatMoney(order.pricing.total, locale)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </section>
      ) : null}
    </div>
  );
}
