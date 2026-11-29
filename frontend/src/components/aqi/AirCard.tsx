import { ArrowRight, RefreshCw, ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import type { AirQualityResponse } from '@/lib/types';
import { CategoryIcon } from './CategoryIcon';
import { formatIstDateTime, formatPollutantName } from './formatters';
import { getNAQIMeta } from './naqiMeta';

interface AirCardProps {
  data: AirQualityResponse;
  cityLabel: string;
  onRefresh?: () => void;
  isRefreshing?: boolean;
}

export function AirCard({
  data,
  cityLabel,
  onRefresh,
  isRefreshing = false,
}: AirCardProps) {
  const meta = getNAQIMeta(data.naqi.category);
  const isHighSeverity =
    data.naqi.category === 'Poor' ||
    data.naqi.category === 'Very Poor' ||
    data.naqi.category === 'Severe';

  return (
    <Card
      className="air-card-stripe rounded-2xl border-slate-200 p-5 sm:p-6"
      style={{ borderLeft: `4px solid ${meta.accentHex}` }}
      aria-labelledby="air-card-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-600">
            CPCB National AQI — {cityLabel}
          </p>
          <h2 id="air-card-heading" className="sr-only">
            Current Air Quality Estimate for {cityLabel}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="info">
            Modelled estimate (CAMS), not a station measurement
          </Badge>
          {data.stale ? (
            <Badge variant="warning">Cached / Stale</Badge>
          ) : null}
          {onRefresh ? (
            <Button
              variant="outline"
              size="sm"
              onClick={onRefresh}
              disabled={isRefreshing}
              aria-label="Refresh air quality estimate"
            >
              <RefreshCw
                className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{isRefreshing ? 'Refreshing' : 'Refresh'}</span>
            </Button>
          ) : null}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-5">
        <div className="font-display tabular-nums text-[clamp(2.5rem,5vw,3.5rem)] font-bold leading-none text-slate-900">
          <span className="sr-only">NAQI </span>
          <span>{data.naqi.display_value}</span>
        </div>

        <div className="flex flex-col gap-1.5">
          <span
            className="inline-flex w-fit items-center gap-2 rounded-full border px-3 py-1 text-sm font-semibold"
            style={{
              backgroundColor: meta.pillBg,
              borderColor: meta.pillBorder,
              color: meta.pillInk,
            }}
          >
            <CategoryIcon category={data.naqi.category} size={18} />
            <span>{data.naqi.category}</span>
            <span className="tabular-nums text-xs font-normal text-slate-700">
              ({meta.rangeLabel})
            </span>
          </span>

          <p className="text-sm text-slate-700">
            Dominant pollutant:{' '}
            <strong className="font-semibold text-slate-900">
              {formatPollutantName(data.naqi.dominant_pollutant)}
            </strong>
          </p>
        </div>
      </div>

      <p className="mt-3 text-sm leading-relaxed text-slate-700">
        {meta.guidanceHint}
      </p>

      {isHighSeverity ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5">
          <div className="flex items-center gap-2 text-sm text-slate-900">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-800" aria-hidden="true" />
            <span>Elevated particulate episode — review indoor air actions.</span>
          </div>
          <Link
            to="/plan?tab=home-air"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-[#0369A1] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0369A1]"
          >
            <span>Open Home Air Guide</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      ) : null}

      <dl className="mt-5 grid grid-cols-1 gap-2 border-t border-slate-200 pt-3.5 text-xs text-slate-600 sm:grid-cols-3">
        <div>
          <dt className="font-medium text-slate-700">Data timestamp</dt>
          <dd className="tabular-nums mt-0.5 text-slate-900">
            {formatIstDateTime(data.data_time)}
          </dd>
        </div>
        <div>
          <dt className="font-medium text-slate-700">Fetched at</dt>
          <dd className="tabular-nums mt-0.5 text-slate-900">
            {formatIstDateTime(data.fetched_at)}
          </dd>
        </div>
        <div>
          <dt className="font-medium text-slate-700">Resolution &amp; Source</dt>
          <dd className="mt-0.5 text-slate-900">
            {data.source.model} (~{data.source.resolution_km} km)
          </dd>
        </div>
      </dl>

      <p className="mt-2 text-xs text-slate-600">{data.naqi.method_note}</p>
    </Card>
  );
}
