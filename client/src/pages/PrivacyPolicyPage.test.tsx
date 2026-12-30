// @vitest-environment jsdom
import { PRIVACY_CONTACT } from '@roadcode/shared';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PrivacyPolicyPage } from './PrivacyPolicyPage';

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({ user: null }),
}));

describe('PrivacyPolicyPage TinyFish disclosures and centralized privacy contact', () => {
  afterEach(() => {
    cleanup();
  });

  it('discloses TinyFish Search API and uses centralized verified contact in English and Hindi', () => {
    render(
      <MemoryRouter>
        <PrivacyPolicyPage />
      </MemoryRouter>,
    );

    const englishText = document.body.textContent ?? '';
    expect(englishText).toContain('TinyFish Search API');
    expect(englishText).toContain('preferred resource types');
    expect(englishText).toContain(PRIVACY_CONTACT.email);
    expect(englishText).not.toContain('privacy@roadcode.app');

    const mailtoLinks = screen.getAllByRole('link', { name: PRIVACY_CONTACT.email });
    expect(mailtoLinks.length).toBeGreaterThanOrEqual(1);
    expect(mailtoLinks[0].getAttribute('href')).toBe(`mailto:${PRIVACY_CONTACT.email}`);

    fireEvent.click(screen.getByRole('button', { name: 'हिन्दी' }));
    const hindiText = document.body.textContent ?? '';
    expect(hindiText).toContain('TinyFish Search API');
    expect(hindiText).toContain(PRIVACY_CONTACT.email);
    expect(hindiText).not.toContain('privacy@roadcode.app');
  });
});
