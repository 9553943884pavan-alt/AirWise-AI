import { useEffect, useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Leaf, Shield, SlidersHorizontal } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatIstDateTime } from '@/components/aqi/formatters';
import { LocationPicker } from '@/components/aqi/LocationPicker';
import { ErrorRetryCard } from '@/components/aqi/StateBanners';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/Accordion';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAuth } from '@/features/auth/AuthContext';
import { useLocationContext } from '@/features/location/LocationContext';
import { postImpactEstimate, ProblemError } from '@/lib/api';
import type {
  ImpactActivity,
  ImpactScenarioInput,
  ImpactSetting,
  ImpactTransportMode,
} from '@/lib/types';

export function Impact() {
  const { location } = useLocationContext();
  const { accessToken, isAuthenticated } = useAuth();

  const [baseline, setBaseline] = useState<ImpactScenarioInput>({
    activity: 'commute',
    minutes: 40,
    setting: 'outdoor',
    mode: 'two_wheeler',
    km: 12,
  });

  const [alternative, setAlternative] = useState<ImpactScenarioInput>({
    activity: 'commute',
    minutes: 40,
    setting: 'mask_n95',
    mode: 'metro',
    km: 12,
  });

  const mutation = useMutation({
    mutationFn: (scenarios: ImpactScenarioInput[]) =>
      postImpactEstimate(
        {
          scenarios,
          lat: location!.lat,
          lon: location!.lon,
        },
        accessToken,
      ),
  });

  useEffect(() => {
    if (location && isAuthenticated && accessToken) {
      mutation.mutate([baseline, alternative]);
    }
    // Run initial calculation once authenticated session and location are ready
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location?.lat, location?.lon, isAuthenticated, accessToken]);

  function handleCompare(e: FormEvent) {
    e.preventDefault();
    if (!location) return;
    mutation.mutate([baseline, alternative]);
  }

  function applyPreset(preset: 'commute' | 'exercise') {
    if (preset === 'commute') {
      const nextBase: ImpactScenarioInput = {
        activity: 'commute',
        minutes: 40,
        setting: 'outdoor',
        mode: 'two_wheeler',
        km: 12,
      };
      const nextAlt: ImpactScenarioInput = {
        activity: 'commute',
        minutes: 40,
        setting: 'mask_n95',
        mode: 'metro',
        km: 12,
      };
      setBaseline(nextBase);
      setAlternative(nextAlt);
      if (location) mutation.mutate([nextBase, nextAlt]);
    } else {
      const nextBase: ImpactScenarioInput = {
        activity: 'brisk_exercise',
        minutes: 45,
        setting: 'outdoor',
        mode: null,
        km: null,
      };
      const nextAlt: ImpactScenarioInput = {
        activity: 'brisk_exercise',
        minutes: 45,
        setting: 'indoor_purifier',
        mode: null,
        km: null,
      };
      setBaseline(nextBase);
      setAlternative(nextAlt);
      if (location) mutation.mutate([nextBase, nextAlt]);
    }
  }

  if (!location) {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Exposure vs Emissions Impact
        </h1>
        <Card>
          <CardHeader>
            <CardTitle>Choose a city first</CardTitle>
            <CardDescription>
              Personal inhaled dose estimates use your selected city&apos;s current PM2.5 concentration.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <LocationPicker />
          </CardContent>
        </Card>
      </div>
    );
  }

  const data = mutation.data;
  const isAuthError =
    mutation.error instanceof ProblemError && mutation.error.status === 401;

  const baseExp = data?.exposure[0];
  const altExp = data?.exposure[1];
  const doseReductionPct =
    baseExp && altExp && baseExp.dose_ug_estimate > 0
      ? Math.round(
          ((baseExp.dose_ug_estimate - altExp.dose_ug_estimate) /
            baseExp.dose_ug_estimate) *
            100,
        )
      : null;

  const baseEm = data?.emissions[0];
  const altEm = data?.emissions[1];
  const co2SavedKg =
    baseEm && altEm
      ? Number((baseEm.co2_kg_estimate - altEm.co2_kg_estimate).toFixed(2))
      : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Personal Exposure vs Environmental Emissions
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Compare daily choices in {location.cityLabel} without conflating personal lung dose with community tailpipe emissions.
          </p>
        </div>

        <Badge variant="warning" className="text-xs sm:text-sm px-3 py-1">
          {data?.labels.estimate_badge ?? 'Estimate — assumptions shown'}
        </Badge>
      </div>

      {!isAuthenticated && isAuthError ? (
        <Alert variant="info">
          <div>
            <AlertTitle>Sign in to run live impact calculations</AlertTitle>
            <AlertDescription className="mt-1">
              Personalized exposure and emission estimates require an authenticated session.{' '}
              <Link to="/auth" className="font-semibold text-[#0369A1] underline">
                Sign in
              </Link>
              .
            </AlertDescription>
          </div>
        </Alert>
      ) : null}

      {/* Scenario Comparator Form */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <SlidersHorizontal className="h-5 w-5 text-[#0369A1]" aria-hidden="true" />
                <span>Scenario Comparator</span>
              </CardTitle>
              <CardDescription>
                Adjust your baseline and alternative routines, or try a preset.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => applyPreset('commute')}
              >
                Two-wheeler vs Metro + N95
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => applyPreset('exercise')}
              >
                Outdoor Run vs Indoor HEPA
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleCompare} className="space-y-5">
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <ScenarioFields
                title="Current / Baseline Scenario"
                prefix="baseline"
                value={baseline}
                onChange={setBaseline}
              />
              <ScenarioFields
                title="Alternative Scenario"
                prefix="alternative"
                value={alternative}
                onChange={setAlternative}
              />
            </div>

            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? 'Calculating…' : 'Compare Scenarios'}
            </Button>
          </form>
        </CardContent>
      </Card>

      {mutation.isError && !isAuthError ? (
        <ErrorRetryCard
          title="Could not calculate impact estimate"
          message={
            mutation.error instanceof Error
              ? mutation.error.message
              : 'Please try again.'
          }
          onRetry={() => mutation.mutate([baseline, alternative])}
        />
      ) : null}

      {mutation.isPending && !data ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
      ) : data ? (
        <>
          <Alert variant="info" role="note">
            <AlertDescription>{data.labels.separation_note}</AlertDescription>
          </Alert>

          {/* Two Visually Separated Panels */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {/* Panel A: Personal Exposure */}
            <section aria-labelledby="personal-exposure-heading">
              <Card className="h-full border-t-4 border-t-[#0369A1]">
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle
                      id="personal-exposure-heading"
                      className="flex items-center gap-2"
                    >
                      <Shield
                        className="h-5 w-5 text-[#0369A1]"
                        aria-hidden="true"
                      />
                      <span>Your Personal Exposure</span>
                    </CardTitle>
                    <Badge variant="info">Inhaled PM2.5 Dose</Badge>
                  </div>
                  <CardDescription>
                    Estimated particulate mass inhaled into your lungs — driven by air concentration, breathing rate, mask fit, and indoor filtration.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {doseReductionPct !== null ? (
                    <div className="rounded-xl border border-sky-200 bg-sky-50 p-4">
                      <p className="text-xs font-medium uppercase tracking-wide text-sky-900">
                        Estimated Dose Change
                      </p>
                      <p className="font-display tabular-nums mt-1 text-2xl font-bold text-slate-900">
                        {doseReductionPct >= 0
                          ? `-${doseReductionPct}% inhaled PM2.5`
                          : `+${Math.abs(doseReductionPct)}% inhaled PM2.5`}
                      </p>
                    </div>
                  ) : null}

                  <ul className="space-y-3">
                    {data.exposure.map((item, idx) => (
                      <li
                        key={`${item.scenario_label}-${idx}`}
                        className="rounded-xl border border-slate-200 bg-slate-50 p-3.5"
                      >
                        <p className="text-sm font-semibold text-slate-900">
                          {item.scenario_label}
                        </p>
                        <p className="tabular-nums mt-1 text-lg font-bold text-slate-900">
                          ~{item.dose_ug_estimate.toFixed(1)} µg PM2.5
                        </p>
                        <p className="tabular-nums text-xs text-slate-600">
                          Uncertainty range: {item.range_ug.low.toFixed(1)}–
                          {item.range_ug.high.toFixed(1)} µg
                        </p>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            </section>

            {/* Panel B: Environmental Emissions */}
            <section aria-labelledby="environmental-emissions-heading">
              <Card className="h-full border-t-4 border-t-emerald-700">
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle
                      id="environmental-emissions-heading"
                      className="flex items-center gap-2"
                    >
                      <Leaf
                        className="h-5 w-5 text-emerald-700"
                        aria-hidden="true"
                      />
                      <span>Environmental Emissions You Avoid</span>
                    </CardTitle>
                    <Badge variant="success">Community &amp; Climate</Badge>
                  </div>
                  <CardDescription>
                    Estimated tailpipe CO₂e and local exhaust impact — driven by transport mode shift, not masks or indoor purifiers.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {co2SavedKg !== null ? (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                      <p className="text-xs font-medium uppercase tracking-wide text-emerald-900">
                        Net CO₂e Difference
                      </p>
                      <p className="font-display tabular-nums mt-1 text-2xl font-bold text-slate-900">
                        {co2SavedKg >= 0
                          ? `${co2SavedKg.toFixed(2)} kg CO₂e avoided`
                          : `+${Math.abs(co2SavedKg).toFixed(2)} kg CO₂e added`}
                      </p>
                    </div>
                  ) : null}

                  {data.emissions.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-600">
                      Select a transport mode and distance (km) in the comparator above to estimate avoided tailpipe emissions.
                    </p>
                  ) : (
                    <ul className="space-y-3">
                      {data.emissions.map((em, idx) => (
                        <li
                          key={`${em.mode}-${idx}`}
                          className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-semibold capitalize text-slate-900">
                              {em.mode.replace('_', ' ')} ({em.km} km)
                            </p>
                            <span className="tabular-nums text-sm font-bold text-slate-900">
                              {em.co2_kg_estimate.toFixed(2)} kg CO₂e
                            </span>
                          </div>
                          <p className="text-xs text-slate-700">
                            {em.pm_nox_note}
                          </p>
                          <p className="text-xs text-slate-500">
                            Factor source: {em.factor_source}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </section>
          </div>

          {/* Visible Assumptions Accordion */}
          <Card>
            <CardContent className="p-4">
              <Accordion type="single" collapsible defaultValue="assumptions">
                <AccordionItem value="assumptions">
                  <AccordionTrigger>
                    Assumptions &amp; Methodology (Estimate — assumptions shown)
                  </AccordionTrigger>
                  <AccordionContent className="space-y-3">
                    {data.exposure.map((item, idx) => (
                      <div key={idx} className="space-y-1">
                        <p className="text-xs font-semibold text-slate-900">
                          {item.scenario_label}
                        </p>
                        <ul className="list-disc pl-5 text-xs text-slate-700 space-y-0.5">
                          {item.assumptions.map((a, i) => (
                            <li key={i}>{a}</li>
                          ))}
                        </ul>
                        <p className="text-xs text-slate-500">
                          Sources: {item.source_ids.join(', ')}
                        </p>
                      </div>
                    ))}
                    <p className="text-xs text-slate-500">
                      Telemetry timestamp: {formatIstDateTime(data.data_time)}
                    </p>
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}

interface ScenarioFieldsProps {
  title: string;
  prefix: string;
  value: ImpactScenarioInput;
  onChange: (next: ImpactScenarioInput) => void;
}

function ScenarioFields({
  title,
  prefix,
  value,
  onChange,
}: ScenarioFieldsProps) {
  const isCommute = value.activity === 'commute';

  return (
    <fieldset className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
      <legend className="px-1 font-display text-sm font-semibold text-slate-900">
        {title}
      </legend>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <label
            htmlFor={`${prefix}-activity`}
            className="block text-xs font-medium text-slate-800"
          >
            Activity
          </label>
          <Select
            id={`${prefix}-activity`}
            value={value.activity}
            onChange={(e) => {
              const nextAct = e.target.value as ImpactActivity;
              onChange({
                ...value,
                activity: nextAct,
                mode: nextAct === 'commute' ? value.mode ?? 'metro' : null,
                km: nextAct === 'commute' ? value.km ?? 10 : null,
              });
            }}
          >
            <option value="commute">Commute</option>
            <option value="light_walk">Light walk</option>
            <option value="brisk_exercise">Brisk exercise</option>
            <option value="rest">Rest</option>
          </Select>
        </div>

        <div className="space-y-1">
          <label
            htmlFor={`${prefix}-setting`}
            className="block text-xs font-medium text-slate-800"
          >
            Protection / Setting
          </label>
          <Select
            id={`${prefix}-setting`}
            value={value.setting}
            onChange={(e) =>
              onChange({ ...value, setting: e.target.value as ImpactSetting })
            }
          >
            <option value="outdoor">Outdoor (unmasked)</option>
            <option value="mask_n95">Outdoor with snug N95 mask</option>
            <option value="indoor_standard">Indoor (standard)</option>
            <option value="indoor_purifier">Indoor with HEPA purifier</option>
          </Select>
        </div>

        <div className="space-y-1">
          <label
            htmlFor={`${prefix}-minutes`}
            className="block text-xs font-medium text-slate-800"
          >
            Duration (minutes)
          </label>
          <Input
            id={`${prefix}-minutes`}
            type="number"
            min={1}
            max={720}
            value={value.minutes}
            onChange={(e) =>
              onChange({
                ...value,
                minutes: Math.max(1, Math.min(720, Number(e.target.value) || 1)),
              })
            }
          />
        </div>

        {isCommute ? (
          <>
            <div className="space-y-1">
              <label
                htmlFor={`${prefix}-mode`}
                className="block text-xs font-medium text-slate-800"
              >
                Transport mode
              </label>
              <Select
                id={`${prefix}-mode`}
                value={value.mode ?? 'metro'}
                onChange={(e) =>
                  onChange({
                    ...value,
                    mode: e.target.value as ImpactTransportMode,
                  })
                }
              >
                <option value="two_wheeler">Two-wheeler</option>
                <option value="car">Car</option>
                <option value="auto_rickshaw">Auto-rickshaw</option>
                <option value="bus">Bus</option>
                <option value="metro">Metro</option>
                <option value="cycle">Cycle</option>
                <option value="walk">Walk</option>
              </Select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor={`${prefix}-km`}
                className="block text-xs font-medium text-slate-800"
              >
                Distance (km)
              </label>
              <Input
                id={`${prefix}-km`}
                type="number"
                min={0}
                max={500}
                step="0.5"
                value={value.km ?? 10}
                onChange={(e) =>
                  onChange({
                    ...value,
                    km: Math.max(0, Math.min(500, Number(e.target.value) || 0)),
                  })
                }
              />
            </div>
          </>
        ) : null}
      </div>
    </fieldset>
  );
}
