import { PageHeader } from '../components/PageHeader.js';
import { UnavailableModuleState } from '../components/StateViews.js';

export function CustomersPage() {
  return (
    <div>
      <PageHeader
        title="Customers"
        subtitle="Customer directory and account details."
      />
      <UnavailableModuleState
        moduleName="Customer Listing & Details"
        description="No backend admin customer listing endpoint has been implemented yet."
        reason="Phases 3–5 expose /api/v1/users/me and /api/v1/users/access-check only. Per project rules, no fabricated customer records are displayed."
      />
    </div>
  );
}
