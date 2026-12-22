import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import TripForm from './TripForm.jsx';

describe('TripForm', () => {
  it('shows required-location validation and focuses the first invalid field', () => {
    render(<TripForm />);
    fireEvent.click(screen.getByRole('button', { name: 'Plan routes' }));
    expect(screen.getByText('Search and select a start location.')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText('Origin'));
  });

  it('fills a verified preset and submits coordinates in longitude, latitude order with UTC departure', () => {
    const onSubmit = vi.fn();
    render(<TripForm onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole('button', { name: /DFW → Downtown Dallas/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Plan routes' }));

    expect(onSubmit).toHaveBeenCalledOnce();
    const trip = onSubmit.mock.calls[0][0];
    expect(trip.origin).toEqual([-97.0403, 32.8998]);
    expect(trip.destination).toEqual([-96.797, 32.7767]);
    expect(trip.loadLb).toBe(35_000);
    expect(trip.departureIso).toMatch(/^\d{4}-\d{2}-\d{2}T.*\.\d{3}Z$/);
  });

  it('converts an explicit Asia/Calcutta local departure to the correct UTC instant', () => {
    vi.stubEnv('TZ', 'Asia/Calcutta');
    try {
      const onSubmit = vi.fn();
      const departureDate = new Date(Date.now() + 60 * 60 * 1000);
      departureDate.setSeconds(0, 0);
      const pad = (value) => String(value).padStart(2, '0');
      const departureLocal = `${departureDate.getFullYear()}-${pad(departureDate.getMonth() + 1)}-${pad(departureDate.getDate())}T${pad(departureDate.getHours())}:${pad(departureDate.getMinutes())}`;
      const expectedUtc = new Date(Date.UTC(
        departureDate.getFullYear(),
        departureDate.getMonth(),
        departureDate.getDate(),
        departureDate.getHours(),
        departureDate.getMinutes(),
      ) - 330 * 60 * 1000).toISOString();
      render(<TripForm onSubmit={onSubmit} />);
      fireEvent.click(screen.getByRole('button', { name: /^DFW/ }));
      const departure = screen.getByLabelText(/Departure \(browser local · Asia\/Calcutta\)/);
      fireEvent.change(departure, { target: { value: departureLocal } });
      fireEvent.click(screen.getByRole('button', { name: 'Plan routes' }));

      expect(onSubmit.mock.calls[0][0].departureIso).toBe(expectedUtc);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('maps known server field errors and sends unknown fields to the form banner', () => {
    render(<TripForm serverErrors={{ origin: 'Backend rejected origin.', 'routes[0].geometry': 'Geometry error.' }} />);
    expect(screen.getByText('Backend rejected origin.')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toBe('Geometry error.');
  });

  it('shows Cancel instead of submit while busy', () => {
    const onCancel = vi.fn();
    render(<TripForm busy onCancel={onCancel} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: 'Plan routes' })).toBeNull();
  });
});
