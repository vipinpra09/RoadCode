import { DPDP_NOTICE_VERSION } from '@roadcode/shared';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { ConsentBanner } from './ConsentBanner';

const scriptId = 'roadcode-simple-analytics';

function renderBanner() {
  return render(
    <MemoryRouter>
      <ConsentBanner />
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  document.getElementById(scriptId)?.remove();
  localStorage.clear();
});

describe('ConsentBanner analytics choice', () => {
  it('keeps analytics disabled before a choice and after choosing Essential Only', () => {
    renderBanner();
    expect(document.getElementById(scriptId)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Essential Only' }));
    expect(document.getElementById(scriptId)).toBeNull();

    cleanup();
    renderBanner();
    expect(document.getElementById(scriptId)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Allow analytics' })).toBeNull();
  });

  it('starts analytics once and remembers an explicit opt-in', () => {
    renderBanner();
    fireEvent.click(screen.getByRole('button', { name: 'Allow analytics' }));
    expect(document.getElementById(scriptId)).toBeInstanceOf(HTMLScriptElement);

    cleanup();
    renderBanner();
    expect(document.querySelectorAll(`#${scriptId}`)).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Allow analytics' })).toBeNull();
  });

  it('requires a new choice after a notice version change', () => {
    localStorage.setItem(
      'roadcode_dpdp_banner_2025.1',
      JSON.stringify({ choice: 'acknowledged' }),
    );
    renderBanner();
    expect(DPDP_NOTICE_VERSION).not.toBe('2025.1');
    expect(screen.getByRole('button', { name: 'Allow analytics' })).toBeTruthy();
    expect(document.getElementById(scriptId)).toBeNull();
  });
});
