import { Badge, Button, Card } from '@platform/ui';
import styles from './StateViews.module.css';

export function LoadingState({ label = 'Loading data…' }: { label?: string }) {
  return (
    <Card variant="bordered">
      <div className={styles.box} role="status" aria-live="polite">
        <p className={styles.desc}>{label}</p>
      </div>
    </Card>
  );
}

export function ErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <Card variant="bordered">
      <div className={styles.box} role="alert">
        <h3 className={styles.title}>{title}</h3>
        <p className={styles.desc}>{message}</p>
        {onRetry ? (
          <Button variant="outline" size="sm" onClick={onRetry}>
            Try again
          </Button>
        ) : null}
      </div>
    </Card>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <Card variant="bordered">
      <div className={styles.box}>
        <h3 className={styles.title}>{title}</h3>
        <p className={styles.desc}>{description}</p>
        {action}
      </div>
    </Card>
  );
}

export function UnavailableModuleState({
  moduleName,
  description,
  reason,
}: {
  moduleName: string;
  description: string;
  reason: string;
}) {
  return (
    <Card variant="muted">
      <div className={styles.box}>
        <Badge variant="warning">Backend Endpoint Unavailable</Badge>
        <h3 className={styles.title}>{moduleName}</h3>
        <p className={styles.desc}>{description}</p>
        <p className={styles.desc}>{reason}</p>
      </div>
    </Card>
  );
}

export function BannerNotice({
  variant,
  message,
}: {
  variant: 'error' | 'success' | 'info';
  message: string;
}) {
  const role = variant === 'error' ? 'alert' : 'status';
  return (
    <div className={`${styles.banner} ${styles[variant]}`} role={role}>
      {message}
    </div>
  );
}
