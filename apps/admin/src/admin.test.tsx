// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoreConfig } from '@platform/shared-types';
import { AdminRoutes } from './App.js';
import { BarChartSvg } from './components/BarChartSvg.js';
import { AuthProvider } from './context/AuthContext.js';
import { StoreProvider } from './context/StoreContext.js';
import { adminApi } from './lib/admin-api.js';
import { canAccessAdmin, hasPermission } from './lib/auth-helpers.js';

vi.mock('./lib/admin-api.js', () => ({
  adminApi: {
    getStoreConfig: vi.fn(),
    getSession: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
    listOrders: vi.fn(),
    listProducts: vi.fn(),
    listCategories: vi.fn(),
    getCategoryHierarchy: vi.fn(),
    listCoupons: vi.fn(),
    createCoupon: vi.fn(),
  },
}));

const mockStoreConfig = {
  schemaVersion: 1,
  storeId: 'cosmetics-001',
  storeName: 'Maison Test',
  businessType: 'cosmetics',
  theme: { preset: 'luxury' },
  currency: 'INR',
  locale: 'en-IN',
  contact: { email: 'admin@example.com' },
  integrations: { paymentProviders: ['cod', 'mock'], shippingProvider: 'mock', mediaProvider: 'cloudinary' },
  features: { wishlist: true, coupons: true },
} as unknown as StoreConfig;

function renderAdmin(initialPath = '/') {
  return render(
    <StoreProvider>
      <AuthProvider>
        <MemoryRouter initialEntries={[initialPath]}>
          <AdminRoutes />
        </MemoryRouter>
      </AuthProvider>
    </StoreProvider>,
  );
}

describe('Admin auth helpers & SVG chart', () => {
  it('enforces role/permission access helpers correctly', () => {
    expect(canAccessAdmin(null)).toBe(false);
    expect(canAccessAdmin({ userId: '1', email: 'c@x.com', role: 'customer', permissions: [] })).toBe(
      false,
    );
    expect(
      canAccessAdmin({ userId: '2', email: 's@x.com', role: 'staff', permissions: ['orders:read'] }),
    ).toBe(true);
    expect(
      hasPermission(
        { userId: '2', email: 's@x.com', role: 'staff', permissions: ['orders:read'] },
        'inventory:write',
      ),
    ).toBe(false);
  });

  it('renders BarChartSvg empty and populated accessible states', () => {
    const { rerender } = render(<BarChartSvg title="Orders" data={[]} />);
    expect(screen.getByText(/No data available yet/i)).toBeInTheDocument();

    rerender(
      <BarChartSvg
        title="Orders"
        data={[
          { label: 'confirmed', value: 4 },
          { label: 'pending', value: 2 },
        ]}
      />,
    );
    expect(screen.getByRole('img', { name: /Orders bar chart/i })).toBeInTheDocument();
    expect(screen.getByText('confirmed')).toBeInTheDocument();
  });
});

describe('Admin routing, RBAC, validation & API states', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(adminApi.getStoreConfig).mockResolvedValue(mockStoreConfig);
    vi.mocked(adminApi.getSession).mockRejectedValue(new Error('401'));
  });

  it('redirects unauthenticated users to /login and validates login form', async () => {
    renderAdmin('/');
    expect(await screen.findByRole('heading', { name: /Maison Test/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Sign in/i }));
    expect(await screen.findByText(/Enter a valid email address/i)).toBeInTheDocument();
    expect(screen.getByText(/Password is required/i)).toBeInTheDocument();
    expect(adminApi.login).not.toHaveBeenCalled();
  });

  it('renders real dashboard metrics computed from APIs and surfaces API errors', async () => {
    vi.mocked(adminApi.getSession).mockResolvedValue({
      userId: 'u-admin',
      email: 'admin@example.com',
      role: 'admin',
      permissions: ['catalog:read', 'catalog:write', 'inventory:write', 'orders:read', 'orders:write', 'marketing:write'],
    });
    vi.mocked(adminApi.listOrders).mockResolvedValue([
      {
        id: 'o1',
        orderNumber: 'ORD-001',
        status: 'confirmed',
        paymentStatus: 'captured',
        paymentProvider: 'mock',
        pricing: { total: { amountMinor: 200000, currency: 'INR' }, itemCount: 2 },
      } as never,
    ]);
    vi.mocked(adminApi.listProducts).mockResolvedValue({
      items: [
        {
          id: 'p1',
          name: 'Serum',
          sku: 'S-1',
          categorySlug: 'skin-care',
          stock: 3,
          status: 'active',
          publicationStatus: 'published',
        } as never,
      ],
      pagination: { page: 1, limit: 100, totalItems: 1, totalPages: 1, hasNextPage: false, hasPrevPage: false },
    });
    vi.mocked(adminApi.listCategories).mockResolvedValue([
      { id: 'c1', slug: 'skin-care', name: 'Skin Care', attributeKeys: [], order: 0, active: true },
    ]);

    renderAdmin('/');
    expect(await screen.findByText('ORD-001')).toBeInTheDocument();
    expect(screen.getByText('Published Active Products')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Orders by Status/i })).toBeInTheDocument();

    // Verify API error state renders cleanly on retry failure
    vi.mocked(adminApi.listOrders).mockRejectedValueOnce(new Error('Backend unreachable'));
    renderAdmin('/');
    expect(await screen.findByText(/Backend unreachable/i)).toBeInTheDocument();
  });

  it('blocks unauthorized staff routes and hides restricted navigation links', async () => {
    vi.mocked(adminApi.getSession).mockResolvedValue({
      userId: 'u-staff',
      email: 'staff@example.com',
      role: 'staff',
      permissions: ['orders:read'],
    });

    renderAdmin('/inventory');
    expect(await screen.findByText(/Access Restricted/i)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Inventory' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Coupons' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Orders' })).toBeInTheDocument();
  });

  it('shows honest unavailable states for Customers and Reviews modules', async () => {
    vi.mocked(adminApi.getSession).mockResolvedValue({
      userId: 'u-admin',
      email: 'admin@example.com',
      role: 'admin',
      permissions: ['customers:read', 'reviews:moderate'],
    });

    const { unmount } = renderAdmin('/customers');
    expect(await screen.findByText(/Backend Endpoint Unavailable/i)).toBeInTheDocument();
    expect(screen.getByText(/Customer Listing & Details/i)).toBeInTheDocument();
    unmount();

    renderAdmin('/reviews');
    expect(await screen.findByText(/Reviews Moderation/i)).toBeInTheDocument();
  });

  it('validates coupon percentage > 100 before calling backend API', async () => {
    vi.mocked(adminApi.getSession).mockResolvedValue({
      userId: 'u-admin',
      email: 'admin@example.com',
      role: 'admin',
      permissions: ['marketing:write'],
    });
    vi.mocked(adminApi.listCoupons).mockResolvedValue([]);

    renderAdmin('/coupons');
    await screen.findByText(/No coupons created/i);

    fireEvent.change(screen.getByLabelText(/Code/i), { target: { value: 'BAD150' } });
    fireEvent.change(screen.getByLabelText(/Percent/i), { target: { value: '150' } });
    fireEvent.click(screen.getByRole('button', { name: /Create Coupon/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/cannot exceed 100/i);
    });
    expect(adminApi.createCoupon).not.toHaveBeenCalled();
  });
});
