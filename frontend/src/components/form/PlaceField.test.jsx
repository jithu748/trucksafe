import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import PlaceField from './PlaceField.jsx';

describe('PlaceField', () => {
  it('searches only after explicit action and resolves selected results', async () => {
    const searchPlaces = vi.fn().mockResolvedValue([
      { label: 'Downtown Dallas, Texas', lng: -96.797, lat: 32.7767 },
    ]);
    const onChange = vi.fn();
    const onResolve = vi.fn();
    const view = render(
      <PlaceField id="origin-test" label="Origin" value="" place={null} onChange={onChange} onResolve={onResolve} onBlur={() => {}} searchPlaces={searchPlaces} />,
    );

    fireEvent.change(screen.getByLabelText('Origin'), { target: { value: 'Dallas, Texas' } });
    expect(searchPlaces).not.toHaveBeenCalled();
    view.rerender(
      <PlaceField id="origin-test" label="Origin" value="Dallas, Texas" place={null} onChange={onChange} onResolve={onResolve} onBlur={() => {}} searchPlaces={searchPlaces} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(searchPlaces).toHaveBeenCalledWith('Dallas, Texas', expect.objectContaining({ signal: expect.any(AbortSignal) })));
    fireEvent.click(await screen.findByRole('button', { name: 'Downtown Dallas, Texas' }));

    expect(onChange).toHaveBeenLastCalledWith('Downtown Dallas, Texas');
    expect(onResolve).toHaveBeenCalledWith({ label: 'Downtown Dallas, Texas', lng: -96.797, lat: 32.7767 });
  });

  it('accepts pasted latitude, longitude without a geocoder call', () => {
    const searchPlaces = vi.fn();
    const onResolve = vi.fn();
    render(
      <PlaceField id="origin-test" label="Origin" value="32.78, -96.80" place={null} onChange={() => {}} onResolve={onResolve} onBlur={() => {}} searchPlaces={searchPlaces} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Use coordinates' }));
    expect(onResolve).toHaveBeenCalledWith({ label: 'Custom point', lng: -96.8, lat: 32.78 });
    expect(searchPlaces).not.toHaveBeenCalled();
  });

  it('shows the specified no-results and unavailable states', async () => {
    const searchPlaces = vi.fn().mockResolvedValueOnce([]).mockRejectedValueOnce(new Error('offline'));
    const props = { id: 'origin-test', label: 'Origin', value: 'Dallas', place: null, onChange: () => {}, onResolve: () => {}, onBlur: () => {}, searchPlaces };
    const view = render(<PlaceField {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByText('No matches. Try a city and state, or paste coordinates.')).toBeTruthy();

    view.rerender(<PlaceField {...props} value="Houston" />);
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByText('Search unavailable. Paste coordinates instead.')).toBeTruthy();
  });
});
