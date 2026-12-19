import { Link } from 'react-router-dom';
import { Button } from '@platform/ui';
import { EmptyState } from '../components/StateViews.js';

export function NotFoundPage() {
  return (
    <EmptyState
      title="Page not found"
      description="The requested admin route does not exist."
      action={
        <Link to="/">
          <Button size="sm">Return to Dashboard</Button>
        </Link>
      }
    />
  );
}
