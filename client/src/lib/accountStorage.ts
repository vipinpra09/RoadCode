import { removeBambooRunAccountData } from '../components/bamboo-run/types';
import { clearOnboardingAccountData } from '../components/onboarding/OnboardingGuideModal';
import { PANDA_SEEN_EVENTS_STORAGE_KEY } from '../components/panda/types';
import { removeGardenSave } from '../garden/persistence/gardenSave';
import { savePendingChallengeMeta } from './clerkConfig';

export function clearAccountBrowserData(accountId: string): void {
  if (!accountId) return;
  removeGardenSave(accountId);
  removeBambooRunAccountData(accountId);
  clearOnboardingAccountData(accountId);
  savePendingChallengeMeta(null);
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.removeItem(PANDA_SEEN_EVENTS_STORAGE_KEY);
    } catch {
      // ignore storage unavailability
    }
  }
}
