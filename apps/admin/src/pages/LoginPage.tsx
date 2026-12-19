import { useState } from 'react';
import type { FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { Button, Card, Input } from '@platform/ui';
import { BannerNotice } from '../components/StateViews.js';
import { useAuth } from '../context/AuthContext.js';
import { useStoreConfig } from '../context/StoreContext.js';
import styles from './AdminPages.module.css';

const loginFormSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export function LoginPage() {
  const { user, isAuthorizedAdmin, login } = useAuth();
  const { storeConfig } = useStoreConfig();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (user && isAuthorizedAdmin) {
    const dest = (location.state as { from?: string } | null)?.from ?? '/';
    return <Navigate to={dest} replace />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    setSubmitError(null);

    const parsed = loginFormSchema.safeParse({ email, password });
    if (!parsed.success) {
      const nextErrors: { email?: string; password?: string } = {};
      for (const issue of parsed.error.issues) {
        if (issue.path[0] === 'email') nextErrors.email = issue.message;
        if (issue.path[0] === 'password') nextErrors.password = issue.message;
      }
      setFieldErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    try {
      await login(parsed.data.email, parsed.data.password);
      const dest = (location.state as { from?: string } | null)?.from ?? '/';
      navigate(dest, { replace: true });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={styles.loginScreen}>
      <div className={styles.loginCard}>
        <Card variant="elevated" padding="lg">
          <form className={styles.loginForm} onSubmit={(e) => void handleSubmit(e)} noValidate>
            <div>
              <p className={styles.eyebrow}>Admin Console</p>
              <h1>{storeConfig?.storeName ?? 'Store Admin'}</h1>
              <p className={styles.muted}>Sign in with an authorized administrator account.</p>
            </div>

            {submitError ? <BannerNotice variant="error" message={submitError} /> : null}

            <Input
              label="Email Address"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={fieldErrors.email}
            />

            <Input
              label="Password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={fieldErrors.password}
            />

            <Button type="submit" fullWidth loading={submitting}>
              {submitting ? 'Signing in…' : 'Sign in'}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
