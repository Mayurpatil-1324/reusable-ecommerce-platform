import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import type { PermissionKey } from '@platform/shared-types';
import { useAuth } from '../context/AuthContext.js';
import { ErrorState, LoadingState } from './StateViews.js';

export function ProtectedRoute({
  permission,
  children,
}: {
  permission?: PermissionKey;
  children: ReactNode;
}) {
  const { user, loading, isAuthorizedAdmin, can } = useAuth();
  const location = useLocation();

  if (loading) {
    return <LoadingState label="Verifying session…" />;
  }

  if (!user || !isAuthorizedAdmin) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (permission && !can(permission)) {
    return (
      <ErrorState
        title="Access Restricted"
        message={`Your role (${user.role}) does not include the "${permission}" permission required for this section.`}
      />
    );
  }

  return <>{children}</>;
}
