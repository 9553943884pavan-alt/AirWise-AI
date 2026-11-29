import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { LocationPicker } from '@/components/aqi/LocationPicker';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/Card';
import { Checkbox } from '@/components/ui/Checkbox';
import { Select } from '@/components/ui/Select';
import { Switch } from '@/components/ui/Switch';
import { useAuth } from '@/features/auth/AuthContext';
import { useLocationContext } from '@/features/location/LocationContext';
import { upsertMyProfile } from '@/lib/api';
import type { CommuteMode, SensitiveGroup } from '@/lib/types';

const SENSITIVE_OPTIONS: Array<{ value: Exclude<SensitiveGroup, 'none'>; label: string }> = [
  { value: 'asthma', label: 'Asthma or respiratory condition' },
  { value: 'copd', label: 'COPD / chronic bronchitis' },
  { value: 'heart', label: 'Cardiovascular sensitivity' },
  { value: 'pregnancy', label: 'Pregnancy' },
];

export function LandingOnboarding() {
  const navigate = useNavigate();
  const { location, completeOnboarding } = useLocationContext();
  const { isAuthenticated, accessToken } = useAuth();

  const [commuteMode, setCommuteMode] = useState<CommuteMode>('metro');
  const [commuteMinutes, setCommuteMinutes] = useState<number>(30);
  const [hasPurifier, setHasPurifier] = useState<boolean>(false);
  const [hasChildren, setHasChildren] = useState<boolean>(false);
  const [hasElderly, setHasElderly] = useState<boolean>(false);
  const [selectedGroups, setSelectedGroups] = useState<
    Array<Exclude<SensitiveGroup, 'none'>>
  >([]);
  const [healthConsent, setHealthConsent] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  function toggleGroup(group: Exclude<SensitiveGroup, 'none'>, checked: boolean) {
    setSelectedGroups((prev) =>
      checked ? [...prev, group] : prev.filter((item) => item !== group),
    );
  }

  function handleGuestContinue() {
    completeOnboarding();
    navigate('/');
  }

  async function handleSaveAndView() {
    setErrorMsg(null);
    if (!location) {
      setErrorMsg('Please choose a city or detect your location first.');
      return;
    }

    if (selectedGroups.length > 0 && !healthConsent) {
      setErrorMsg(
        'Please toggle Health-Data Consent ON to store sensitivity tags, or uncheck them to continue without storing health attributes.',
      );
      return;
    }

    if (isAuthenticated && accessToken) {
      setIsSaving(true);
      try {
        await upsertMyProfile(
          {
            city_label: location.cityLabel,
            home_lat: location.lat,
            home_lon: location.lon,
            household_size: 2,
            has_children: hasChildren,
            has_elderly: hasElderly,
            sensitive_groups:
              healthConsent && selectedGroups.length > 0
                ? selectedGroups
                : ['none'],
            health_data_consent: healthConsent,
            commute_mode: commuteMode,
            commute_minutes: commuteMinutes,
            outdoor_activity: 'moderate',
            has_air_purifier: hasPurifier,
            cooking_fuel: 'lpg',
            smoking_indoors: false,
          },
          accessToken,
        );
        toast.success('Profile preferences saved.');
      } catch (err) {
        setErrorMsg((err as Error).message);
        setIsSaving(false);
        return;
      } finally {
        setIsSaving(false);
      }
    }

    completeOnboarding();
    navigate('/');
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 sm:text-3xl">
            Welcome to AirWise AI
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Calm, transparent CPCB air quality intelligence and daily protection plans for Indian cities.
          </p>
        </div>
        <Button variant="ghost" onClick={handleGuestContinue}>
          Skip for now (Continue as Guest)
        </Button>
      </div>

      {/* Step 1: Location */}
      <Card>
        <CardHeader>
          <CardTitle>Step 1 of 3 — Where are you breathing today?</CardTitle>
          <CardDescription>
            Use browser geolocation or search an Indian city. Only coordinates rounded to 2 decimal places (~1.1 km) leave your browser.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <LocationPicker />
          {location ? (
            <Alert variant="success" className="mt-4">
              <AlertDescription>
                Selected city: <strong>{location.cityLabel}</strong> ({location.lat.toFixed(2)},{' '}
                {location.lon.toFixed(2)})
              </AlertDescription>
            </Alert>
          ) : null}
        </CardContent>
      </Card>

      {/* Step 2: Optional Quick Profile */}
      <Card>
        <CardHeader>
          <CardTitle>Step 2 of 3 (Optional) — Tailor your daily plan</CardTitle>
          <CardDescription>
            Helps tailor commute masks, indoor ventilation, and exposure estimates. You can update or skip this anytime.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="onboarding-commute-mode"
                className="block text-sm font-medium text-slate-900"
              >
                Primary commute mode
              </label>
              <Select
                id="onboarding-commute-mode"
                value={commuteMode}
                onChange={(e) => setCommuteMode(e.target.value as CommuteMode)}
              >
                <option value="metro">Metro</option>
                <option value="bus">Bus</option>
                <option value="two_wheeler">Two-wheeler</option>
                <option value="auto_rickshaw">Auto-rickshaw</option>
                <option value="car">Car</option>
                <option value="walk">Walk</option>
                <option value="cycle">Cycle</option>
                <option value="wfh">Work from home</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="onboarding-commute-minutes"
                className="block text-sm font-medium text-slate-900"
              >
                Daily outdoor commute duration
              </label>
              <Select
                id="onboarding-commute-minutes"
                value={String(commuteMinutes)}
                onChange={(e) => setCommuteMinutes(Number(e.target.value))}
              >
                <option value="0">0 min (WFH)</option>
                <option value="20">20 min/day</option>
                <option value="45">45 min/day</option>
                <option value="60">60 min/day</option>
                <option value="90">90 min/day</option>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div className="flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-200 px-2.5 text-sm text-slate-900">
              <Checkbox
                id="onboarding-has-purifier"
                checked={hasPurifier}
                onCheckedChange={(v) => setHasPurifier(v === true)}
              />
              <label htmlFor="onboarding-has-purifier" className="flex-1 cursor-pointer py-2">
                Home HEPA purifier
              </label>
            </div>

            <div className="flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-200 px-2.5 text-sm text-slate-900">
              <Checkbox
                id="onboarding-has-children"
                checked={hasChildren}
                onCheckedChange={(v) => setHasChildren(v === true)}
              />
              <label htmlFor="onboarding-has-children" className="flex-1 cursor-pointer py-2">
                Children (&lt;12 yrs)
              </label>
            </div>

            <div className="flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-200 px-2.5 text-sm text-slate-900">
              <Checkbox
                id="onboarding-has-elderly"
                checked={hasElderly}
                onCheckedChange={(v) => setHasElderly(v === true)}
              />
              <label htmlFor="onboarding-has-elderly" className="flex-1 cursor-pointer py-2">
                Elderly (65+)
              </label>
            </div>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-slate-900">
              Sensitivity tags (optional — requires consent in Step 3)
            </legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {SENSITIVE_OPTIONS.map((opt) => {
                const checked = selectedGroups.includes(opt.value);
                const checkboxId = `onboarding-group-${opt.value}`;
                return (
                  <div
                    key={opt.value}
                    className="flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-200 px-2.5 text-sm text-slate-800"
                  >
                    <Checkbox
                      id={checkboxId}
                      checked={checked}
                      onCheckedChange={(v) => toggleGroup(opt.value, v === true)}
                    />
                    <label htmlFor={checkboxId} className="flex-1 cursor-pointer py-2">
                      {opt.label}
                    </label>
                  </div>
                );
              })}
            </div>
          </fieldset>
        </CardContent>
      </Card>

      {/* Step 3: Health-Data Consent */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#0369A1]" aria-hidden="true" />
            <span>Step 3 of 3 — Health-Data Consent</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="space-y-1">
              <label
                htmlFor="onboarding-health-consent"
                className="text-sm font-semibold text-slate-900 cursor-pointer"
              >
                Store sensitivity tags to personalize air protection tips
              </label>
              <p className="text-xs leading-relaxed text-slate-600">
                Plain-language note: Only used for your daily plan and Ask context. Turning this OFF defaults cleanly to general-adult guidance. You can revoke or delete your account anytime.
              </p>
            </div>
            <Switch
              id="onboarding-health-consent"
              checked={healthConsent}
              onCheckedChange={(checked) => {
                setHealthConsent(checked);
                if (!checked) {
                  setSelectedGroups([]);
                }
              }}
            />
          </div>

          {errorMsg ? (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{errorMsg}</AlertDescription>
            </Alert>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <Button variant="outline" onClick={handleGuestContinue}>
              Continue as Guest
            </Button>
            <Button
              variant="primary"
              onClick={handleSaveAndView}
              disabled={isSaving}
            >
              {isSaving ? 'Saving…' : "Save & View Today's Air"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {!isAuthenticated ? (
        <Alert variant="info">
          <AlertTitle>Guest Mode active</AlertTitle>
          <AlertDescription>
            You can browse live CPCB NAQI estimates, daily guidance, and Home Air tips without an account. Sign in anytime from the top bar to sync your profile and daily checklist.
          </AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}
