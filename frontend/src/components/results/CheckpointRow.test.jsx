import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import CheckpointRow from './CheckpointRow.jsx';

describe('CheckpointRow', () => {
  it('scrolls a checkpoint selected from the map into view when supported', () => {
    const scrollIntoView = vi.fn();
    const original = HTMLElement.prototype.scrollIntoView;
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      value: scrollIntoView,
    });

    try {
      render(
        <CheckpointRow
          checkpoint={{ index: 2, mile: 25, eta: null, risk_level: 'Unknown', weather: null }}
          selected
          onSelect={() => {}}
        />,
      );

      expect(screen.getByRole('button', { name: /Mile 25/ })).toBeTruthy();
      expect(screen.getByText(/ETA \(browser local\)/)).toBeTruthy();
      expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', behavior: 'smooth' });
    } finally {
      if (original) {
        Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: original });
      } else {
        delete HTMLElement.prototype.scrollIntoView;
      }
    }
  });
});
