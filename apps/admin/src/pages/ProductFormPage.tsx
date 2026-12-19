import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { Category, ProductPublicationStatus, ProductStatus } from '@platform/shared-types';
import { productCreateInputSchema } from '@platform/validation';
import { Button, Card, Input } from '@platform/ui';
import { PageHeader } from '../components/PageHeader.js';
import { BannerNotice, ErrorState, LoadingState } from '../components/StateViews.js';
import { useStoreConfig } from '../context/StoreContext.js';
import { adminApi } from '../lib/admin-api.js';
import styles from './AdminPages.module.css';

export function ProductFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { storeConfig } = useStoreConfig();

  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [brandId, setBrandId] = useState('default-brand');
  const [categoryId, setCategoryId] = useState('');
  const [sku, setSku] = useState('');
  const [priceMajor, setPriceMajor] = useState('');
  const [status, setStatus] = useState<ProductStatus>('draft');
  const [publicationStatus, setPublicationStatus] = useState<ProductPublicationStatus>('draft');
  const [attributesJson, setAttributesJson] = useState('{}');

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const cats = await adminApi.listCategories();
        if (cancelled) return;
        setCategories(cats);

        if (id) {
          const prod = await adminApi.getProduct(id);
          if (cancelled) return;
          setName(prod.name);
          setSlug(prod.slug);
          setDescription(prod.description);
          setBrandId(prod.brandId);
          setCategoryId(prod.categoryId);
          setSku(prod.sku);
          setPriceMajor((prod.basePrice.amountMinor / 100).toFixed(2));
          setStatus(prod.status);
          setPublicationStatus(prod.publicationStatus);
          setAttributesJson(JSON.stringify(prod.attributes ?? {}, null, 2));
        } else if (cats[0]) {
          setCategoryId(cats[0].id);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Unable to load form data');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const selectedCategory = categories.find((c) => c.id === categoryId);
    if (!selectedCategory) {
      setSubmitError('Select a valid category.');
      return;
    }

    let parsedAttributes: Record<string, unknown> = {};
    try {
      const candidate = JSON.parse(attributesJson);
      if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
        throw new Error('Attributes must be a JSON object');
      }
      parsedAttributes = candidate as Record<string, unknown>;
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Invalid attributes JSON');
      return;
    }

    const numericPrice = Number(priceMajor);
    if (!Number.isFinite(numericPrice) || numericPrice < 0) {
      setSubmitError('Enter a valid non-negative price.');
      return;
    }

    const payload = {
      name: name.trim(),
      slug: slug.trim(),
      description: description.trim(),
      brandId: brandId.trim(),
      categoryId: selectedCategory.id,
      categorySlug: selectedCategory.slug,
      sku: sku.trim(),
      basePrice: {
        amountMinor: Math.round(numericPrice * 100),
        currency: storeConfig?.currency ?? 'INR',
      },
      attributes: parsedAttributes,
      status,
      publicationStatus,
    };

    const validated = productCreateInputSchema.safeParse(payload);
    if (!validated.success) {
      setSubmitError(
        validated.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(' • '),
      );
      return;
    }

    setSaving(true);
    try {
      const saved = isEdit && id
        ? await adminApi.updateProduct(id, payload)
        : await adminApi.createProduct(payload);
      navigate(`/products/${saved.id}`, { replace: true });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to save product');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState label="Loading product form…" />;
  if (loadError) return <ErrorState message={loadError} />;

  return (
    <div>
      <PageHeader
        title={isEdit ? 'Edit Product' : 'New Product'}
        subtitle="Creating a product automatically initializes a 0-stock inventory record for its SKU."
        actions={
          <Link to="/products">
            <Button variant="outline">Back to Products</Button>
          </Link>
        }
      />

      <Card variant="bordered">
        <form className={styles.stack} onSubmit={(e) => void handleSubmit(e)} noValidate>
          {submitError ? <BannerNotice variant="error" message={submitError} /> : null}

          <div className={styles.formGrid}>
            <Input
              label="Product Name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Input
              label="Slug (kebab-case)"
              required
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              helperText="Example: hydrating-botanical-serum"
            />
            <Input
              label="Base SKU"
              required
              value={sku}
              onChange={(e) => setSku(e.target.value)}
            />
            <Input
              label="Brand ID"
              required
              value={brandId}
              onChange={(e) => setBrandId(e.target.value)}
            />
            <Input
              label={`Price (${storeConfig?.currency ?? 'INR'})`}
              type="number"
              step="0.01"
              min="0"
              required
              value={priceMajor}
              onChange={(e) => setPriceMajor(e.target.value)}
            />
            <div className={styles.selectField}>
              <label htmlFor="product-category" className={styles.selectLabel}>
                Category
              </label>
              <select
                id="product-category"
                className={styles.select}
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name} ({cat.slug})
                  </option>
                ))}
              </select>
            </div>
            <div className={styles.selectField}>
              <label htmlFor="product-status" className={styles.selectLabel}>
                Status
              </label>
              <select
                id="product-status"
                className={styles.select}
                value={status}
                onChange={(e) => setStatus(e.target.value as ProductStatus)}
              >
                <option value="draft">Draft</option>
                <option value="active">Active</option>
                <option value="out_of_stock">Out of stock</option>
                <option value="archived">Archived</option>
              </select>
            </div>
            <div className={styles.selectField}>
              <label htmlFor="product-publication" className={styles.selectLabel}>
                Publication Status
              </label>
              <select
                id="product-publication"
                className={styles.select}
                value={publicationStatus}
                onChange={(e) => setPublicationStatus(e.target.value as ProductPublicationStatus)}
              >
                <option value="draft">Draft</option>
                <option value="published">Published</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          </div>

          <div className={styles.selectField}>
            <label htmlFor="product-description" className={styles.selectLabel}>
              Description *
            </label>
            <textarea
              id="product-description"
              className={styles.textarea}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className={styles.selectField}>
            <label htmlFor="product-attrs" className={styles.selectLabel}>
              Category Attributes (JSON)
            </label>
            <textarea
              id="product-attrs"
              className={styles.textarea}
              value={attributesJson}
              onChange={(e) => setAttributesJson(e.target.value)}
            />
            <span className={styles.muted}>
              Validated strictly against the selected category&apos;s configured attributeKeys.
            </span>
          </div>

          <div className={styles.row}>
            <Button type="submit" loading={saving}>
              {saving ? 'Saving…' : isEdit ? 'Save Changes' : 'Create Product'}
            </Button>
            <Link to="/products">
              <Button variant="outline">Cancel</Button>
            </Link>
          </div>
        </form>
      </Card>
    </div>
  );
}
