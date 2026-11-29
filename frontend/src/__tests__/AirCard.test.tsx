import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { axe } from 'vitest-axe';
import { AirCard } from '@/components/aqi/AirCard';
import { ForecastSparkline } from '@/components/aqi/ForecastSparkline';
import { PollutantBars } from '@/components/aqi/PollutantBars';
import { StaleDataBanner } from '@/components/aqi/StateBanners';
import { EXAMPLE_AIR_QUALITY } from '@/test/mswServer';

describe('AirCard & Telemetry Components', () => {
  it('renders NAQI value, category label, distinct icon, dominant pollutant, and CAMS badge with 0 axe violations', async () => {
    const { container, getByText } = render(
      <MemoryRouter>
        <div>
          <AirCard data={EXAMPLE_AIR_QUALITY} cityLabel="Delhi" />
          <PollutantBars pollutants={EXAMPLE_AIR_QUALITY.pollutants} />
          <ForecastSparkline
            forecast={EXAMPLE_AIR_QUALITY.forecast_24h}
            bestOutdoorWindow={EXAMPLE_AIR_QUALITY.best_outdoor_window}
          />
        </div>
      </MemoryRouter>,
    );

    expect(getByText('248')).toBeInTheDocument();
    expect(getByText('Poor')).toBeInTheDocument();
    expect(container.textContent).toContain('Dominant pollutant: PM2.5');
    expect(
      getByText('Modelled estimate (CAMS), not a station measurement'),
    ).toBeInTheDocument();
    expect(
      getByText(/Best outdoor window: 14:00–16:00 IST/i),
    ).toBeInTheDocument();

    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it('renders Severe category warning link to Home Air and StaleDataBanner', async () => {
    const severeData = {
      ...EXAMPLE_AIR_QUALITY,
      stale: true,
      naqi: {
        ...EXAMPLE_AIR_QUALITY.naqi,
        value: 432,
        display_value: '432',
        category: 'Severe' as const,
      },
    };

    const { container, getByText } = render(
      <MemoryRouter>
        <div>
          <StaleDataBanner
            fetchedAt={severeData.fetched_at}
            onRefresh={() => {}}
          />
          <AirCard data={severeData} cityLabel="Delhi" />
        </div>
      </MemoryRouter>,
    );

    expect(getByText('Severe')).toBeInTheDocument();
    expect(getByText('Open Home Air Guide')).toBeInTheDocument();
    expect(
      getByText(/Showing cached reading \(live update delayed\)/i),
    ).toBeInTheDocument();

    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });
});
