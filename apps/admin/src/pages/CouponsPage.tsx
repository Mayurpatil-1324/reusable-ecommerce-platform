import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { couponCreateInputSchema } from '@platform/validation';
import { Badge, Button, Card, Input } from '@platform/ui';
import { PageHeader } from '../components/PageHeader.js';
import { BannerNotice, EmptyState, ErrorState, LoadingState } from '../components/StateViews.js';
import { adminApi } from '../lib/admin-api.js';
import type { StoredCoupon } from '../lib/admin-api.js';
import styles from './AdminPages.module.css';

export function CouponsPage() {
  const [coupons, setCoupons] = useState<StoredCoupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ variant: 'success' | 'error'; message: string } | null>(null);

  const [code, setCode] = useState('');
  const [type, setType] = useState<'percentage' | 'fixed'>('percentage');
  const [value, setValue] = useState('');
  const [minOrderMinor, setMinOrderMinor] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setCoupons(await adminApi.listCoupons());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load coupons');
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

    const payload = {
      code: code.trim(),
      type,
      value: Number(value),
      ...(minOrderMinor.trim() ? { minOrderMinor: Number(minOrderMinor) } : {}),
    };

    const parsed = couponCreateInputSchema.safeParse(payload);
    if (!parsed.success) {
      setFeedback({
        variant: 'error',
        message: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(' • '),
      });
      return;
    }

    setSaving(true);
    try {
      await adminApi.createCoupon(parsed.data);
      setCode('');
      setValue('');
      setMinOrderMinor('');
      setFeedback({ variant: 'success', message: 'Coupon created.' });
      await load();
    } catch (err) {
      setFeedback({
        variant: 'error',
        message: err instanceof Error ? err.message : 'Failed to create coupon',
      });
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (coupon: StoredCoupon) => {
    setFeedback(null);
    try {
      await adminApi.updateCoupon(coupon.code, { active: !coupon.active });
      setFeedback({ variant: 'success', message: `Updated coupon ${coupon.code}.` });
      await load();
    } catch (err) {
      setFeedback({
        variant: 'error',
        message: err instanceof Error ? err.message : 'Failed to update coupon',
      });
    }
  };

  return (
    <div className={styles.stack}>
      <PageHeader title="Coupons" subtitle="Create and manage discount rules validated server-side." />

      {feedback ? <BannerNotice variant={feedback.variant} message={feedback.message} /> : null}

      <Card variant="bordered">
        <h2 className={styles.sectionTitle}>Create Coupon</h2>
        <form className={styles.stack} onSubmit={(e) => void handleCreate(e)} noValidate>
          <div className={styles.formGrid}>
            <Input
              label="Code"
              placeholder="GLOW10"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
            <div className={styles.selectField}>
              <label htmlFor="coupon-type" className={styles.selectLabel}>
                Discount Type
              </label>
              <select
                id="coupon-type"
                className={styles.select}
                value={type}
                onChange={(e) => setType(e.target.value as 'percentage' | 'fixed')}
              >
                <option value="percentage">Percentage (%)</option>
                <option value="fixed">Fixed (minor units)</option>
              </select>
            </div>
            <Input
              label={type === 'percentage' ? 'Percent (1–100)' : 'Fixed Amount (minor units)'}
              type="number"
              required
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
            <Input
              label="Min Order (minor units, optional)"
              type="number"
              value={minOrderMinor}
              onChange={(e) => setMinOrderMinor(e.target.value)}
            />
          </div>
          <div>
            <Button type="submit" loading={saving}>
              {saving ? 'Creating…' : 'Create Coupon'}
            </Button>
          </div>
        </form>
      </Card>

      {loading ? (
        <LoadingState label="Loading coupons…" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : coupons.length === 0 ? (
        <EmptyState title="No coupons created" description="Add a coupon rule above." />
      ) : (
        <Card variant="bordered" padding="none">
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Type</th>
                  <th>Value</th>
                  <th>Used</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {coupons.map((coupon) => (
                  <tr key={coupon.id}>
                    <td>
                      <strong>{coupon.code}</strong>
                    </td>
                    <td>{coupon.type}</td>
                    <td>{coupon.type === 'percentage' ? `${coupon.value}%` : coupon.value}</td>
                    <td>{coupon.usedCount ?? 0}</td>
                    <td>
                      <Badge variant={coupon.active ? 'success' : 'neutral'}>
                        {coupon.active ? 'active' : 'inactive'}
                      </Badge>
                    </td>
                    <td>
                      <Button variant="outline" size="sm" onClick={() => void toggleActive(coupon)}>
                        {coupon.active ? 'Disable' : 'Enable'}
                      </Button>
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
