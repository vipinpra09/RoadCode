import { UpcomingPlansSection } from '../components/plans/UpcomingPlansSection';

export function PlansPage() {
  return (
    <div className="mx-auto max-w-5xl py-2">
      <UpcomingPlansSection id="upcoming-plans" compact />
    </div>
  );
}
