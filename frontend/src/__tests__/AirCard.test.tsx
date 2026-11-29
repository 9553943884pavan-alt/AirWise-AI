import { render } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { axe } from 'vitest-axe';
import { AirCard } from '@/components/aqi/AirCard';
import { ForecastSparkline } from '@/components/aqi/ForecastSparkline';
import { PollutantBars } from '@/components/aqi/PollutantBars';
import { StaleDataBanner } from '@/components/aqi/StateBanners';
import { fetchAirQuality } from '@/lib/api';
import { EXAMPLE_AIR_QUALITY, server } from '@/test/mswServer';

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

  it('falls back to direct browser Open-Meteo fetch when backend returns 503', async () => {
    const times = Array.from({ length: 24 }, (_, idx) => {
      const hour = String(idx).padStart(2, '0');
      return `2026-11-29T${hour}:00`;
    });
    const flat = (val: number) => Array.from({ length: 24 }, () => val);
    server.use(
      http.get('/api/v1/air-quality', () =>
        HttpResponse.json(
          {
            type: 'https://airwise.local/errors/upstream-rate-limited',
            title: 'Service Unavailable',
            status: 503,
            detail: 'Upstream Open-Meteo rate limit reached from server IP.',
            instance: '/api/v1/air-quality',
          },
          { status: 503 },
        ),
      ),
      http.get('https://air-quality-api.open-meteo.com/v1/air-quality', () =>
        HttpResponse.json({
          utc_offset_seconds: 19800,
          hourly: {
            time: times,
            pm2_5: flat(72.0),
            pm10: flat(120.0),
            nitrogen_dioxide: flat(45.0),
            sulphur_dioxide: flat(12.0),
            ozone: flat(38.0),
            carbon_monoxide: flat(800.0),
            us_aqi: flat(159),
          },
        }),
      ),
      http.get('https://api.open-meteo.com/v1/forecast', () =>
        HttpResponse.json({
          current: {
            temperature_2m: 22.0,
            relative_humidity_2m: 60.0,
            wind_speed_10m: 8.5,
          },
        }),
      ),
    );

    const data = await fetchAirQuality(17.39, 78.49);
    expect(data.location).toEqual({ lat: 17.39, lon: 78.49 });
    expect(data.is_modelled).toBe(true);
    expect(data.naqi.value).toBeGreaterThan(0);
    expect(data.naqi.category).toBe('Moderately Polluted');
  });
});
