import type {
  Category,
  CategoryNode,
  CouponRule,
  InventoryMovementRecord,
  InventorySummary,
  OrderStatus,
  OrderWithReservations,
  PaginatedResult,
  PaymentRecord,
  Product,
  ProductPublicationStatus,
  ProductStatus,
  ShipmentRecord,
  StoreConfig,
} from '@platform/shared-types';
import { apiClient } from './api.js';
import type { AdminSessionUser } from './auth-helpers.js';

export interface AdminProduct extends Product {
  publicationStatus: ProductPublicationStatus;
}

export interface StoredCoupon extends CouponRule {
  id: string;
}

export interface OrderDetailPayload {
  order: OrderWithReservations;
  payment: PaymentRecord | null;
  shipment: ShipmentRecord | null;
}

export interface InventoryLookupPayload {
  inventory: InventorySummary;
  movements: InventoryMovementRecord[];
}

export const adminApi = {
  getStoreConfig: () => apiClient.get<StoreConfig>('/store-config'),

  getSession: () => apiClient.get<AdminSessionUser>('/auth/me'),

  login: (email: string, password: string) =>
    apiClient.post<{
      user: {
        id: string;
        email: string;
        role: AdminSessionUser['role'];
        permissions: AdminSessionUser['permissions'];
      };
      csrfToken: string;
    }>('/auth/login', { email, password }),

  logout: () => apiClient.post<{ loggedOut: boolean }>('/auth/logout'),

  listProducts: (query: {
    search?: string;
    categorySlug?: string;
    status?: ProductStatus;
    publicationStatus?: ProductPublicationStatus;
    page?: number;
    limit?: number;
  } = {}) => apiClient.get<PaginatedResult<AdminProduct>>('/products/admin', { query }),

  getProduct: (id: string) => apiClient.get<AdminProduct>(`/products/admin/${id}`),

  createProduct: (payload: Record<string, unknown>) =>
    apiClient.post<AdminProduct>('/products', payload),

  updateProduct: (id: string, payload: Record<string, unknown>) =>
    apiClient.patch<AdminProduct>(`/products/${id}`, payload),

  updateProductStatus: (
    id: string,
    payload: { status?: ProductStatus; publicationStatus?: ProductPublicationStatus },
  ) => apiClient.patch<AdminProduct>(`/products/${id}/status`, payload),

  listCategories: () => apiClient.get<Category[]>('/categories/admin'),

  getCategoryHierarchy: () => apiClient.get<CategoryNode[]>('/categories/hierarchy'),

  createCategory: (payload: Record<string, unknown>) =>
    apiClient.post<Category>('/categories', payload),

  updateCategory: (id: string, payload: Record<string, unknown>) =>
    apiClient.patch<Category>(`/categories/${id}`, payload),

  getInventory: (sku: string) =>
    apiClient.get<InventoryLookupPayload>(`/inventory/${encodeURIComponent(sku)}`),

  adjustInventory: (payload: {
    sku: string;
    productId?: string;
    deltaOnHand: number;
    type: 'initial_stock' | 'restock' | 'manual_adjustment' | 'return_restock' | 'damage_writeoff';
    reason: string;
    referenceId?: string;
    lowStockThreshold?: number;
  }) =>
    apiClient.post<{ inventory: InventorySummary; movement: InventoryMovementRecord }>(
      '/inventory/adjust',
      payload,
    ),

  listOrders: () => apiClient.get<OrderWithReservations[]>('/orders/admin'),

  getOrder: (id: string) => apiClient.get<OrderDetailPayload>(`/orders/${id}`),

  updateOrderStatus: (id: string, status: OrderStatus, reason?: string) =>
    apiClient.patch<{ order: OrderWithReservations; shipment: ShipmentRecord | null }>(
      `/orders/${id}/status`,
      { status, reason },
    ),

  listCoupons: () => apiClient.get<StoredCoupon[]>('/coupons'),

  createCoupon: (payload: Record<string, unknown>) =>
    apiClient.post<StoredCoupon>('/coupons', payload),

  updateCoupon: (code: string, payload: Record<string, unknown>) =>
    apiClient.patch<StoredCoupon>(`/coupons/${encodeURIComponent(code)}`, payload),
};
