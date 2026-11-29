import { Clock } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import type { ForecastPoint } from '@/lib/types';
import { formatIstHourTick } from './formatters';

interface ForecastSparklineProps {
  forecast: ForecastPoint[];
  bestOutdoorWindow?: string | null;
}

export function ForecastSparkline({
  forecast,
  bestOutdoorWindow,
}: ForecastSparklineProps) {
  const validPoints = forecast
    .map((pt, idx) => ({
      ...pt,
      idx,
      value: pt.naqi_estimate ?? 0,
      hasValue: pt.naqi_estimate !== null,
    }))
    .filter((pt) => pt.hasValue);

  const width = 420;
  const height = 140;
  const padX = 28;
  const padTop = 16;
  const padBottom = 26;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;

  const maxVal = Math.max(
    200,
    ...validPoints.map((p) => p.value),
  );
  const yMax = Math.ceil(maxVal / 50) * 50;

  const toX = (i: number, total: number) =>
    total <= 1 ? padX + plotW / 2 : padX + (i / (total - 1)) * plotW;
  const toY = (v: number) =>
    padTop + plotH - Math.min(1, Math.max(0, v / yMax)) * plotH;

  const polylinePoints = validPoints
    .map((pt, i) => `${toX(i, validPoints.length).toFixed(1)},${toY(pt.value).toFixed(1)}`)
    .join(' ');

  const areaPath =
    validPoints.length > 1
      ? `M ${toX(0, validPoints.length).toFixed(1)},${(padTop + plotH).toFixed(1)} ` +
        validPoints
          .map(
            (pt, i) =>
              `L ${toX(i, validPoints.length).toFixed(1)},${toY(pt.value).toFixed(1)}`,
          )
          .join(' ') +
        ` L ${toX(validPoints.length - 1, validPoints.length).toFixed(1)},${(
          padTop + plotH
        ).toFixed(1)} Z`
      : '';

  const tickIndices =
    validPoints.length >= 4
      ? [
          0,
          Math.floor(validPoints.length / 3),
          Math.floor((validPoints.length * 2) / 3),
          validPoints.length - 1,
        ]
      : validPoints.map((_, idx) => idx);

  const minForecast =
    validPoints.length > 0
      ? Math.min(...validPoints.map((p) => p.value))
      : null;
  const maxForecast =
    validPoints.length > 0
      ? Math.max(...validPoints.map((p) => p.value))
      : null;

  const summaryDesc =
    validPoints.length > 0
      ? `24-hour projected NAQI ranges from ${minForecast} to ${maxForecast}. ${
          bestOutdoorWindow
            ? `Lowest projected window: ${bestOutdoorWindow}.`
            : ''
        }`
      : '24-hour forecast data is currently unavailable.';

  return (
    <Card aria-labelledby="forecast-heading">
      <CardHeader>
        <CardTitle id="forecast-heading">24-Hour Projected NAQI Trend</CardTitle>
        <CardDescription>
          Modelled hourly trajectory (IST) to help time lower-pollution outdoor windows.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {validPoints.length > 1 ? (
          <svg
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-labelledby="forecast-svg-title forecast-svg-desc"
            className="w-full h-auto overflow-visible"
          >
            <title id="forecast-svg-title">24-hour NAQI forecast sparkline</title>
            <desc id="forecast-svg-desc">{summaryDesc}</desc>

            {/* Reference grid lines */}
            {[0, 100, 200, yMax]
              .filter((v, idx, arr) => v <= yMax && arr.indexOf(v) === idx)
              .map((tick) => {
                const y = toY(tick);
                return (
                  <g key={tick}>
                    <line
                      x1={padX}
                      y1={y}
                      x2={width - padX}
                      y2={y}
                      stroke="#E2E8F0"
                      strokeDasharray={tick === 100 ? '4 3' : undefined}
                      strokeWidth="1"
                    />
                    <text
                      x={padX - 4}
                      y={y + 3}
                      textAnchor="end"
                      fontSize="10"
                      fill="#475569"
                    >
                      {tick}
                    </text>
                  </g>
                );
              })}

            {areaPath ? (
              <path d={areaPath} fill="rgba(3, 105, 161, 0.10)" />
            ) : null}

            <polyline
              fill="none"
              stroke="#0369A1"
              strokeWidth="2.5"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={polylinePoints}
            />

            {tickIndices.map((idx) => {
              const pt = validPoints[idx];
              if (!pt) return null;
              const x = toX(idx, validPoints.length);
              return (
                <text
                  key={`${pt.time}-${idx}`}
                  x={x}
                  y={height - 6}
                  textAnchor="middle"
                  fontSize="10"
                  fill="#475569"
                >
                  {formatIstHourTick(pt.time)}
                </text>
              );
            })}
          </svg>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
            Hourly forecast trend is unavailable for this snapshot.
          </div>
        )}

        <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-800">
          <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#0369A1]" aria-hidden="true" />
          <div>
            <p className="font-medium text-slate-900">
              {bestOutdoorWindow
                ? `Best outdoor window: ${bestOutdoorWindow}`
                : 'No distinct low-pollution outdoor window projected'}
            </p>
            {minForecast !== null && maxForecast !== null ? (
              <p className="tabular-nums text-xs text-slate-600 mt-0.5">
                Projected 24h NAQI range: {minForecast}–{maxForecast} (modelled CAMS)
              </p>
            ) : null}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
