import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { inventoryAdjustSchema } from '@platform/validation';
import { Badge, Button, Card, Input } from '@platform/ui';
import { PageHeader } from '../components/PageHeader.js';
import { BannerNotice, ErrorState, LoadingState } from '../components/StateViews.js';
import { adminApi } from '../lib/admin-api.js';
import type { InventoryLookupPayload } from '../lib/admin-api.js';
import styles from './AdminPages.module.css';

export function InventoryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialSku = searchParams.get('sku') ?? '';

  const [skuInput, setSkuInput] = useState(initialSku);
  const [data, setData] = useState<InventoryLookupPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ variant: 'success' | 'error'; message: string } | null>(null);

  const [delta, setDelta] = useState('');
  const [adjType, setAdjType] = useState<'restock' | 'manual_adjustment' | 'damage_writeoff' | 'return_restock'>('restock');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const lookup = useCallback(async (targetSku: string) => {
    const trimmed = targetSku.trim();
    if (!trimmed) return;
    setLoading(true);
    setError(null);
    setData(null);
    try {
      const result = await adminApi.getInventory(trimmed);
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch inventory for SKU');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialSku) {
      void lookup(initialSku);
    }
  }, [initialSku, lookup]);

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = skuInput.trim();
    if (!trimmed) return;
    setSearchParams({ sku: trimmed });
    void lookup(trimmed);
  };

  const handleAdjust = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!data) return;

    const payload = {
      sku: data.inventory.sku,
      deltaOnHand: Number(delta),
      type: adjType,
      reason: reason.trim(),
    };

    const parsed = inventoryAdjustSchema.safeParse(payload);
    if (!parsed.success) {
      setFeedback({
        variant: 'error',
        message: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(' • '),
      });
      return;
    }

    setSubmitting(true);
    try {
      await adminApi.adjustInventory(parsed.data);
      setDelta('');
      setReason('');
      setFeedback({ variant: 'success', message: 'Inventory adjusted and movement recorded.' });
      await lookup(data.inventory.sku);
    } catch (err) {
      setFeedback({
        variant: 'error',
        message: err instanceof Error ? err.message : 'Inventory adjustment failed',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={styles.stack}>
      <PageHeader
        title="Inventory"
        subtitle="Inspect SKU-level balances, record traceable adjustments, and audit stock movements."
      />

      <Card variant="bordered">
        <form className={styles.filterBar} onSubmit={handleSearch}>
          <div style={{ minWidth: 260, flex: 1 }}>
            <Input
              label="Lookup by SKU"
              placeholder="e.g. LNS-30"
              value={skuInput}
              onChange={(e) => setSkuInput(e.target.value)}
            />
          </div>
          <Button type="submit">Lookup SKU</Button>
        </form>
      </Card>

      {loading ? <LoadingState label="Looking up SKU inventory…" /> : null}
      {error ? <ErrorState message={error} onRetry={() => void lookup(skuInput)} /> : null}
      {feedback ? <BannerNotice variant={feedback.variant} message={feedback.message} /> : null}

      {data ? (
        <>
          <section className={styles.kpiGrid}>
            <Card variant="elevated">
              <div className={styles.kpiLabel}>On Hand</div>
              <div className={styles.kpiValue}>{data.inventory.onHand}</div>
            </Card>
            <Card variant="elevated">
              <div className={styles.kpiLabel}>Reserved</div>
              <div className={styles.kpiValue}>{data.inventory.reserved}</div>
            </Card>
            <Card variant="elevated">
              <div className={styles.kpiLabel}>Available</div>
              <div className={styles.kpiValue}>{data.inventory.available}</div>
            </Card>
            <Card variant="elevated">
              <div className={styles.kpiLabel}>Stock Status</div>
              <div style={{ marginTop: '0.6rem' }}>
                <Badge variant={data.inventory.isLowStock ? 'warning' : 'success'}>
                  {data.inventory.isLowStock ? 'Low Stock' : 'Healthy'}
                </Badge>
              </div>
            </Card>
          </section>

          <Card variant="bordered">
            <h2 className={styles.sectionTitle}>Adjust Stock ({data.inventory.sku})</h2>
            <form className={styles.stack} onSubmit={(e) => void handleAdjust(e)} noValidate>
              <div className={styles.formGrid}>
                <div className={styles.selectField}>
                  <label htmlFor="adj-type" className={styles.selectLabel}>
                    Movement Type
                  </label>
                  <select
                    id="adj-type"
                    className={styles.select}
                    value={adjType}
                    onChange={(e) => setAdjType(e.target.value as typeof adjType)}
                  >
                    <option value="restock">Restock (+)</option>
                    <option value="manual_adjustment">Manual Adjustment (+/-)</option>
                    <option value="return_restock">Return Restock (+)</option>
                    <option value="damage_writeoff">Damage Writeoff (-)</option>
                  </select>
                </div>
                <Input
                  label="Delta Quantity"
                  type="number"
                  required
                  value={delta}
                  onChange={(e) => setDelta(e.target.value)}
                  helperText="Use negative integer for deductions."
                />
                <Input
                  label="Reason (required for audit)"
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </div>
              <div>
                <Button type="submit" loading={submitting}>
                  {submitting ? 'Applying…' : 'Apply Adjustment'}
                </Button>
              </div>
            </form>
          </Card>

          <Card variant="bordered" padding="none">
            <div style={{ padding: '1rem 1rem 0.25rem' }}>
              <h2 className={styles.sectionTitle}>Movement History</h2>
            </div>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Type</th>
                    <th>Δ On Hand</th>
                    <th>Δ Reserved</th>
                    <th>Balances</th>
                    <th>Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {data.movements.map((mov) => (
                    <tr key={mov.id}>
                      <td>
                        <Badge variant="neutral">{mov.type}</Badge>
                      </td>
                      <td>{mov.deltaOnHand}</td>
                      <td>{mov.deltaReserved}</td>
                      <td>
                        {mov.balanceOnHand} / {mov.balanceReserved} res.
                      </td>
                      <td>{mov.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      ) : null}
    </div>
  );
}
