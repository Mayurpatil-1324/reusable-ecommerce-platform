import { PageHeader } from '../components/PageHeader.js';
import { UnavailableModuleState } from '../components/StateViews.js';

export function ReviewsPage() {
  return (
    <div>
      <PageHeader
        title="Reviews"
        subtitle="Customer product review moderation queue."
      />
      <UnavailableModuleState
        moduleName="Reviews Moderation"
        description="The backend Reviews API has not been implemented yet."
        reason="Per project rules, this screen intentionally displays an unavailable state rather than mock reviews or non-functional buttons."
      />
    </div>
  );
}
