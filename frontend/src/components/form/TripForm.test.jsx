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
