import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import WeatherFacts from './WeatherFacts.jsx';

describe('WeatherFacts', () => {
  it('shows missing weather as unavailable instead of a numeric value', () => {
    render(<WeatherFacts weather={{ wind_mph: null, rain_in_hr: undefined, snow_in_hr: 0 }} />);

    expect(screen.getAllByText('—')).toHaveLength(2);
    expect(screen.getByText('0.00 in/hr')).toBeTruthy();
    expect(screen.getAllByTitle('forecast unavailable')).toHaveLength(2);
  });

  it('handles a missing weather object', () => {
    render(<WeatherFacts weather={null} />);

    expect(screen.getAllByText('—')).toHaveLength(3);
    expect(screen.getAllByTitle('forecast unavailable')).toHaveLength(3);
  });
});
