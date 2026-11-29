import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import type { PollutantReading } from '@/lib/types';
import { formatPollutantName } from './formatters';

interface PollutantBarsProps {
  pollutants: PollutantReading[];
}

export function PollutantBars({ pollutants }: PollutantBarsProps) {
  return (
    <Card aria-labelledby="pollutant-breakdown-heading">
      <CardHeader>
        <CardTitle id="pollutant-breakdown-heading">
          Pollutant Breakdown vs CPCB Good Limits
        </CardTitle>
        <CardDescription>
          Averaged concentrations with CPCB NAQI Good-category reference limits shown alongside each bar.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {pollutants.length === 0 ? (
          <p className="text-sm text-slate-600">
            No pollutant concentration breakdown available for this snapshot.
          </p>
        ) : (
          <ul className="space-y-4">
            {pollutants.map((item) => {
              const value = item.value;
              const limit = item.cpcb_good_limit;
              const ratio =
                value !== null && limit > 0 ? value / limit : 0;
              // Scale bar so 1x CPCB limit sits at 50% width, capping at 100% (2x+ limit)
              const fillPct =
                value === null
                  ? 0
                  : Math.min(100, Math.max(4, Math.round(ratio * 50)));
              const exceedsLimit = value !== null && value > limit;

              return (
                <li key={item.code} className="space-y-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900">
                        {formatPollutantName(item.code)}
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-700">
                        {item.averaging} avg
                      </span>
                    </div>

                    <div className="tabular-nums text-right">
                      {value !== null ? (
                        <>
                          <span className="font-semibold text-slate-900">
                            {Number.isInteger(value) ? value : value.toFixed(1)}
                          </span>{' '}
                          <span className="text-slate-600">{item.unit}</span>
                          {exceedsLimit ? (
                            <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-950">
                              Above Good limit
                            </span>
                          ) : (
                            <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-950">
                              Within Good limit
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="text-slate-600">Unavailable</span>
                      )}
                    </div>
                  </div>

                  <div
                    className="relative h-3 w-full overflow-hidden rounded-full bg-slate-100 border border-slate-200"
                    role="img"
                    aria-label={`${formatPollutantName(item.code)} concentration ${
                      value !== null ? `${value} ${item.unit}` : 'unavailable'
                    }, CPCB ${item.averaging} Good limit ${limit} ${item.unit}`}
                  >
                    <div
                      className={`h-full rounded-full transition-all duration-150 ${
                        exceedsLimit ? 'bg-amber-600' : 'bg-[#0369A1]'
                      }`}
                      style={{ width: `${fillPct}%` }}
                    />
                    <div
                      aria-hidden="true"
                      className="absolute bottom-0 top-0 left-1/2 w-0.5 bg-slate-900"
                      title={`CPCB Good limit: ${limit} ${item.unit}`}
                    />
                  </div>

                  <p className="tabular-nums text-xs text-slate-600">
                    CPCB {item.averaging} Good limit: {limit} {item.unit}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
