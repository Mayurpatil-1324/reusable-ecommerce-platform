import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import type { PermissionKey } from '@platform/shared-types';
import { Badge, Button } from '@platform/ui';
import { useAuth } from '../context/AuthContext.js';
import { useStoreConfig } from '../context/StoreContext.js';
import styles from './AdminLayout.module.css';

interface NavEntry {
  to: string;
  label: string;
  permission?: PermissionKey;
  end?: boolean;
}

const NAV_ITEMS: NavEntry[] = [
  { to: '/', label: 'Dashboard', end: true },
  { to: '/products', label: 'Products', permission: 'catalog:read' },
  { to: '/categories', label: 'Categories', permission: 'catalog:read' },
  { to: '/inventory', label: 'Inventory', permission: 'inventory:write' },
  { to: '/orders', label: 'Orders', permission: 'orders:read' },
  { to: '/coupons', label: 'Coupons', permission: 'marketing:write' },
  { to: '/customers', label: 'Customers', permission: 'customers:read' },
  { to: '/reviews', label: 'Reviews', permission: 'reviews:moderate' },
  { to: '/settings', label: 'Store Settings' },
];

export function AdminLayout() {
  const { user, can, logout } = useAuth();
  const { storeConfig } = useStoreConfig();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const visibleItems = NAV_ITEMS.filter((item) => !item.permission || can(item.permission));

  const handleSignOut = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className={styles.shell}>
      <div className={styles.mobileBar}>
        <strong>{storeConfig?.storeName ?? 'Store Admin'}</strong>
        <Button
          variant="outline"
          size="sm"
          aria-expanded={menuOpen}
          aria-controls="admin-sidebar-nav"
          onClick={() => setMenuOpen((prev) => !prev)}
        >
          {menuOpen ? 'Close Menu' : 'Menu'}
        </Button>
      </div>

      <aside
        id="admin-sidebar-nav"
        className={`${styles.sidebar} ${menuOpen ? styles.sidebarOpen : ''}`}
        aria-label="Admin navigation"
      >
        <div className={styles.brandBlock}>
          <span className={styles.brandName}>{storeConfig?.storeName ?? 'Store Admin'}</span>
          <span className={styles.brandTag}>
            {storeConfig ? `${storeConfig.businessType} admin` : 'Admin Console'}
          </span>
        </div>

        <nav className={styles.nav}>
          {visibleItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setMenuOpen(false)}
              className={({ isActive }) =>
                `${styles.navLink} ${isActive ? styles.navLinkActive : ''}`
              }
            >
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className={styles.sidebarFooter}>
          {user ? (
            <>
              <span className={styles.userEmail}>{user.email}</span>
              <div>
                <Badge variant="neutral">{user.role}</Badge>
              </div>
              <Button variant="outline" size="sm" fullWidth onClick={() => void handleSignOut()}>
                Sign out
              </Button>
            </>
          ) : null}
        </div>
      </aside>

      <div className={styles.mainWrap}>
        <main className={styles.content}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
