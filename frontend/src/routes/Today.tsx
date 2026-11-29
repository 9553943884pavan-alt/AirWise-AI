import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Droplets,
  Home,
  Thermometer,
  Wind,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { AirCard } from '@/components/aqi/AirCard';
import { ForecastSparkline } from '@/components/aqi/ForecastSparkline';
import { LocationPicker } from '@/components/aqi/LocationPicker';
import { PollutantBars } from '@/components/aqi/PollutantBars';
import { ErrorRetryCard, StaleDataBanner } from '@/components/aqi/StateBanners';
import { Badge } from '@/components/ui/Badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAuth } from '@/features/auth/AuthContext';
import { useLocationContext } from '@/features/location/LocationContext';
import { fetchAirQuality, fetchRecommendations } from '@/lib/api';

function TodaySkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading air quality dashboard"
      className="space-y-6"
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Skeleton className="h-72 rounded-2xl lg:col-span-7" />
        <Skeleton className="h-72 rounded-xl lg:col-span-5" />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Skeleton className="h-80 rounded-xl lg:col-span-7" />
        <div className="space-y-6 lg:col-span-5">
          <Skeleton className="h-36 rounded-xl" />
          <Skeleton className="h-44 rounded-xl" />
        </div>
      </div>
    </div>
  );
}

export function Today() {
  const { location, announce } = useLocationContext();
  const { accessToken } = useAuth();

  const airQuery = useQuery({
    queryKey: ['air-quality', location?.lat, location?.lon],
    queryFn: ({ signal }) =>
      fetchAirQuality(location!.lat, location!.lon, signal),
    enabled: Boolean(location),
  });

  const recsQuery = useQuery({
    queryKey: [
      'recommendations',
      location?.lat,
      location?.lon,
      Boolean(accessToken),
    ],
    queryFn: ({ signal }) =>
      fetchRecommendations(location!.lat, location!.lon, accessToken, signal),
    enabled: Boolean(location),
  });

  useEffect(() => {
    if (airQuery.data && location) {
      announce(
        `${location.cityLabel} air quality estimate updated: NAQI ${airQuery.data.naqi.display_value}, ${airQuery.data.naqi.category}.`,
      );
    }
  }, [airQuery.data, location, announce]);

  if (!location) {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              Today&apos;s Air Intelligence
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Choose an Indian city or share your approximate location to see modelled CPCB NAQI estimates and your daily plan.
            </p>
          </div>
          <Link
            to="/onboarding"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-900 hover:bg-slate-50"
          >
            <span>Guided setup</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Select your city to get started</CardTitle>
            <CardDescription>
              Coordinates are rounded to 2 decimal places (~1.1 km) before leaving your browser.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <LocationPicker />
          </CardContent>
        </Card>
      </div>
    );
  }

  const airData = airQuery.data;
  const recsData = recsQuery.data;

  const previewItems = recsData
    ? [...recsData.routine, ...recsData.indoor].slice(0, 3)
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Today in {location.cityLabel}
          </h1>
          <p className="tabular-nums text-xs text-slate-600">
            Rounded grid coordinates: {location.lat.toFixed(2)},{' '}
            {location.lon.toFixed(2)}
          </p>
        </div>

        <Link
          to="/plan?tab=home-air"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-900 hover:bg-slate-50"
        >
          <Home className="h-4 w-4 text-[#0369A1]" aria-hidden="true" />
          <span>Home Air Guide</span>
        </Link>
      </div>

      {airData?.stale ? (
        <StaleDataBanner
          fetchedAt={airData.fetched_at}
          onRefresh={() => void airQuery.refetch()}
          isRefreshing={airQuery.isFetching}
        />
      ) : null}

      {airQuery.isError ? (
        <ErrorRetryCard
          message={
            airQuery.error instanceof Error
              ? airQuery.error.message
              : 'Could not reach the air quality service.'
          }
          onRetry={() => void airQuery.refetch()}
        />
      ) : null}

      {airQuery.isLoading && !airData ? (
        <TodaySkeleton />
      ) : airData ? (
        <>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <AirCard
                data={airData}
                cityLabel={location.cityLabel}
                onRefresh={() => void airQuery.refetch()}
                isRefreshing={airQuery.isFetching}
              />
            </div>

            <div className="lg:col-span-5">
              <ForecastSparkline
                forecast={airData.forecast_24h}
                bestOutdoorWindow={airData.best_outdoor_window}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <PollutantBars pollutants={airData.pollutants} />
            </div>

            <aside
              aria-label="Weather dispersion and daily plan summary"
              className="space-y-6 lg:col-span-5"
            >
              <Card aria-labelledby="weather-dispersion-heading">
                <CardHeader>
                  <CardTitle id="weather-dispersion-heading">
                    Weather &amp; Dispersion Context
                  </CardTitle>
                  <CardDescription>
                    Wind and humidity influence how quickly ground-level particulates disperse.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <dl className="grid grid-cols-3 gap-3">
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <dt className="flex items-center gap-1 text-xs text-slate-600">
                        <Thermometer className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Temp</span>
                      </dt>
                      <dd className="tabular-nums mt-1 text-base font-semibold text-slate-900">
                        {airData.weather.temperature_c !== null
                          ? `${airData.weather.temperature_c.toFixed(1)}°C`
                          : '—'}
                      </dd>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <dt className="flex items-center gap-1 text-xs text-slate-600">
                        <Droplets className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Humidity</span>
                      </dt>
                      <dd className="tabular-nums mt-1 text-base font-semibold text-slate-900">
                        {airData.weather.relative_humidity_pct !== null
                          ? `${Math.round(airData.weather.relative_humidity_pct)}%`
                          : '—'}
                      </dd>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <dt className="flex items-center gap-1 text-xs text-slate-600">
                        <Wind className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Wind</span>
                      </dt>
                      <dd className="tabular-nums mt-1 text-base font-semibold text-slate-900">
                        {airData.weather.wind_speed_kmh !== null
                          ? `${airData.weather.wind_speed_kmh.toFixed(1)} km/h`
                          : '—'}
                      </dd>
                    </div>
                  </dl>
                  <p className="text-sm leading-relaxed text-slate-700">
                    {airData.weather.dispersion_note}
                  </p>
                </CardContent>
              </Card>

              <Card aria-labelledby="plan-today-heading">
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle id="plan-today-heading">Your Plan Today</CardTitle>
                    {recsData?.basis.personalized ? (
                      <Badge variant="success">Personalized</Badge>
                    ) : (
                      <Badge variant="secondary">General guidance</Badge>
                    )}
                  </div>
                  <CardDescription>
                    Deterministic time-blocked actions matched to current NAQI.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {recsQuery.isLoading ? (
                    <div className="space-y-2">
                      <Skeleton className="h-14" />
                      <Skeleton className="h-14" />
                    </div>
                  ) : previewItems.length > 0 ? (
                    <ul className="space-y-2.5">
                      {previewItems.map((rec) => (
                        <li
                          key={rec.id}
                          className="rounded-xl border border-slate-200 bg-slate-50 p-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold uppercase tracking-wide text-[#0369A1]">
                              {rec.time_block ?? rec.category}
                            </span>
                            <span className="text-xs text-slate-500">
                              {rec.id}
                            </span>
                          </div>
                          <p className="mt-1 text-sm font-medium text-slate-900">
                            {rec.title}
                          </p>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-slate-600">
                      Open Plan to view indoor and daily routine recommendations.
                    </p>
                  )}

                  <div className="flex flex-wrap gap-2 pt-1">
                    <Link
                      to="/plan"
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#0369A1] px-4 py-2 text-sm font-medium text-white hover:bg-[#075985]"
                    >
                      <span>Open Daily Plan</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                    <Link
                      to="/plan?tab=home-air"
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-900 hover:bg-slate-50"
                    >
                      <span>Home Air</span>
                    </Link>
                  </div>
                </CardContent>
              </Card>
            </aside>
          </div>

          <p className="text-xs text-slate-600">
            Attribution: {airData.source.attribution}
          </p>
        </>
      ) : null}
    </div>
  );
}
