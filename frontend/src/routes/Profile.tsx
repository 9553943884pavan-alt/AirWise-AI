import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LogOut, ShieldAlert, Trash2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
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
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Skeleton } from '@/components/ui/Skeleton';
import { Switch } from '@/components/ui/Switch';
import { useAuth } from '@/features/auth/AuthContext';
import {
  deleteMyAccount,
  deleteSavedRecommendation,
  getMyProfile,
  listSavedRecommendations,
  upsertMyProfile,
} from '@/lib/api';
import type {
  ActivityLevel,
  CommuteMode,
  CookingFuel,
  ProfileUpsertRequest,
  SensitiveGroup,
} from '@/lib/types';

const SENSITIVE_GROUPS: Array<{
  value: Exclude<SensitiveGroup, 'none'>;
  label: string;
}> = [
  { value: 'asthma', label: 'Asthma / Respiratory sensitivity' },
  { value: 'copd', label: 'COPD' },
  { value: 'heart', label: 'Heart / Cardiovascular condition' },
  { value: 'pregnancy', label: 'Pregnancy' },
];

const DEFAULT_FORM: ProfileUpsertRequest = {
  display_name: '',
  city_label: '',
  home_lat: null,
  home_lon: null,
  household_size: 2,
  has_children: false,
  has_elderly: false,
  sensitive_groups: ['none'],
  health_data_consent: false,
  commute_mode: 'metro',
  commute_minutes: 30,
  outdoor_activity: 'moderate',
  has_air_purifier: false,
  cooking_fuel: 'lpg',
  smoking_indoors: false,
};

export function Profile() {
  const navigate = useNavigate();
  const { isAuthenticated, accessToken, user, signOut } = useAuth();
  const qc = useQueryClient();

  const [form, setForm] = useState<ProfileUpsertRequest>(DEFAULT_FORM);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  const profileQuery = useQuery({
    queryKey: ['my-profile', accessToken],
    queryFn: () => getMyProfile(accessToken!),
    enabled: Boolean(isAuthenticated && accessToken),
  });

  const savedQuery = useQuery({
    queryKey: ['saved', accessToken],
    queryFn: () => listSavedRecommendations(accessToken!),
    enabled: Boolean(isAuthenticated && accessToken),
  });

  useEffect(() => {
    if (profileQuery.data) {
      setForm({
        display_name: profileQuery.data.display_name ?? '',
        city_label: profileQuery.data.city_label ?? '',
        home_lat: profileQuery.data.home_lat ?? null,
        home_lon: profileQuery.data.home_lon ?? null,
        household_size: profileQuery.data.household_size,
        has_children: profileQuery.data.has_children,
        has_elderly: profileQuery.data.has_elderly,
        sensitive_groups: profileQuery.data.sensitive_groups,
        health_data_consent: profileQuery.data.health_data_consent,
        commute_mode: profileQuery.data.commute_mode,
        commute_minutes: profileQuery.data.commute_minutes,
        outdoor_activity: profileQuery.data.outdoor_activity,
        has_air_purifier: profileQuery.data.has_air_purifier,
        cooking_fuel: profileQuery.data.cooking_fuel,
        smoking_indoors: profileQuery.data.smoking_indoors,
      });
    }
  }, [profileQuery.data]);

  const saveMutation = useMutation({
    mutationFn: (payload: ProfileUpsertRequest) =>
      upsertMyProfile(payload, accessToken!),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['my-profile'] });
      void qc.invalidateQueries({ queryKey: ['recommendations'] });
      toast.success('Profile and consent preferences saved.');
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Failed to save profile.');
    },
  });

  const removeSavedMutation = useMutation({
    mutationFn: (id: string) => deleteSavedRecommendation(id, accessToken!),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['saved'] });
      toast.success('Removed saved recommendation.');
    },
  });

  const deleteAccountMutation = useMutation({
    mutationFn: () => deleteMyAccount(accessToken!),
    onSuccess: async () => {
      setDeleteDialogOpen(false);
      await signOut();
      qc.clear();
      toast.success('Your account and saved data have been deleted.');
      navigate('/');
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : 'Could not delete account.',
      );
    },
  });

  function handleToggleGroup(
    group: Exclude<SensitiveGroup, 'none'>,
    checked: boolean,
  ) {
    setForm((prev) => {
      const current = prev.sensitive_groups.filter((g) => g !== 'none');
      const next = checked
        ? [...current, group]
        : current.filter((g) => g !== group);
      return {
        ...prev,
        sensitive_groups: next.length > 0 ? next : ['none'],
      };
    });
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    saveMutation.mutate({
      ...form,
      display_name: form.display_name?.trim() || null,
      city_label: form.city_label?.trim() || null,
      sensitive_groups: form.health_data_consent
        ? form.sensitive_groups
        : ['none'],
    });
  }

  if (!isAuthenticated) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Profile &amp; Privacy
        </h1>
        <Card>
          <CardHeader>
            <CardTitle>Sign in to personalize your household plan</CardTitle>
            <CardDescription>
              Guest Mode keeps your location locally in this browser. Create an account or sign in to save your household profile, daily checklists, and bookmarks.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <Link
              to="/auth"
              className="inline-flex min-h-[44px] items-center rounded-lg bg-[#0369A1] px-4 py-2 text-sm font-medium text-white hover:bg-[#075985]"
            >
              Sign in or Create Account
            </Link>
            <Link
              to="/onboarding"
              className="inline-flex min-h-[44px] items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-900 hover:bg-slate-50"
            >
              Change location &amp; setup
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Profile &amp; Privacy
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Signed in as <strong>{user?.email ?? 'Authenticated user'}</strong>
          </p>
        </div>

        <Button
          variant="outline"
          onClick={async () => {
            await signOut();
            toast.success('Signed out.');
            navigate('/');
          }}
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>Sign out</span>
        </Button>
      </div>

      {profileQuery.isLoading ? (
        <Skeleton className="h-96" />
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Household &amp; Commute Settings</CardTitle>
              <CardDescription>
                Used strictly for personalized recommendations and exposure comparisons.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="profile-display-name"
                  className="block text-sm font-medium text-slate-900"
                >
                  Display name (optional)
                </label>
                <Input
                  id="profile-display-name"
                  value={form.display_name ?? ''}
                  maxLength={60}
                  onChange={(e) =>
                    setForm({ ...form, display_name: e.target.value })
                  }
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="profile-city-label"
                  className="block text-sm font-medium text-slate-900"
                >
                  Default city label
                </label>
                <Input
                  id="profile-city-label"
                  value={form.city_label ?? ''}
                  maxLength={80}
                  onChange={(e) =>
                    setForm({ ...form, city_label: e.target.value })
                  }
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="profile-household-size"
                  className="block text-sm font-medium text-slate-900"
                >
                  Household size
                </label>
                <Input
                  id="profile-household-size"
                  type="number"
                  min={1}
                  max={20}
                  value={form.household_size}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      household_size: Math.max(
                        1,
                        Math.min(20, Number(e.target.value) || 1),
                      ),
                    })
                  }
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="profile-commute-mode"
                  className="block text-sm font-medium text-slate-900"
                >
                  Commute mode
                </label>
                <Select
                  id="profile-commute-mode"
                  value={form.commute_mode}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      commute_mode: e.target.value as CommuteMode,
                    })
                  }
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
                  htmlFor="profile-commute-minutes"
                  className="block text-sm font-medium text-slate-900"
                >
                  Daily commute minutes
                </label>
                <Input
                  id="profile-commute-minutes"
                  type="number"
                  min={0}
                  max={360}
                  value={form.commute_minutes}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      commute_minutes: Math.max(
                        0,
                        Math.min(360, Number(e.target.value) || 0),
                      ),
                    })
                  }
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="profile-activity"
                  className="block text-sm font-medium text-slate-900"
                >
                  Outdoor activity level
                </label>
                <Select
                  id="profile-activity"
                  value={form.outdoor_activity}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      outdoor_activity: e.target.value as ActivityLevel,
                    })
                  }
                >
                  <option value="low">Low</option>
                  <option value="moderate">Moderate</option>
                  <option value="high">High</option>
                </Select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="profile-cooking-fuel"
                  className="block text-sm font-medium text-slate-900"
                >
                  Primary cooking fuel
                </label>
                <Select
                  id="profile-cooking-fuel"
                  value={form.cooking_fuel}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      cooking_fuel: e.target.value as CookingFuel,
                    })
                  }
                >
                  <option value="lpg">LPG</option>
                  <option value="png">Piped Natural Gas (PNG)</option>
                  <option value="electric">Electric / Induction</option>
                  <option value="biomass">Biomass / Solid fuel</option>
                  <option value="other">Other</option>
                </Select>
              </div>

              <div className="sm:col-span-2 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4 pt-1">
                <div className="flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-200 px-2.5 text-sm">
                  <Checkbox
                    id="profile-has-purifier"
                    checked={form.has_air_purifier}
                    onCheckedChange={(v) =>
                      setForm({ ...form, has_air_purifier: v === true })
                    }
                  />
                  <label htmlFor="profile-has-purifier" className="flex-1 cursor-pointer py-2">
                    HEPA air purifier
                  </label>
                </div>

                <div className="flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-200 px-2.5 text-sm">
                  <Checkbox
                    id="profile-has-children"
                    checked={form.has_children}
                    onCheckedChange={(v) =>
                      setForm({ ...form, has_children: v === true })
                    }
                  />
                  <label htmlFor="profile-has-children" className="flex-1 cursor-pointer py-2">
                    Children (&lt;12)
                  </label>
                </div>

                <div className="flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-200 px-2.5 text-sm">
                  <Checkbox
                    id="profile-has-elderly"
                    checked={form.has_elderly}
                    onCheckedChange={(v) =>
                      setForm({ ...form, has_elderly: v === true })
                    }
                  />
                  <label htmlFor="profile-has-elderly" className="flex-1 cursor-pointer py-2">
                    Elderly (65+)
                  </label>
                </div>

                <div className="flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-200 px-2.5 text-sm">
                  <Checkbox
                    id="profile-smoking-indoors"
                    checked={form.smoking_indoors}
                    onCheckedChange={(v) =>
                      setForm({ ...form, smoking_indoors: v === true })
                    }
                  />
                  <label htmlFor="profile-smoking-indoors" className="flex-1 cursor-pointer py-2">
                    Indoor smoking
                  </label>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Privacy & Health-Data Consent */}
          <Card>
            <CardHeader>
              <CardTitle>Privacy &amp; Health-Data Consent</CardTitle>
              <CardDescription>
                Health sensitivity tags are strictly opt-in. Never sent with your name or email to AI models.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div>
                  <label
                    htmlFor="profile-health-consent"
                    className="text-sm font-semibold text-slate-900 cursor-pointer"
                  >
                    Allow storing sensitivity tags for personalized guidance
                  </label>
                  <p className="mt-1 text-xs text-slate-600">
                    When turned off, sensitivity tags clear to general-adult guidance.
                  </p>
                </div>
                <Switch
                  id="profile-health-consent"
                  checked={form.health_data_consent}
                  onCheckedChange={(checked) =>
                    setForm((prev) => ({
                      ...prev,
                      health_data_consent: checked,
                      sensitive_groups: checked
                        ? prev.sensitive_groups
                        : ['none'],
                    }))
                  }
                />
              </div>

              <fieldset
                disabled={!form.health_data_consent}
                className="space-y-2 disabled:opacity-60"
              >
                <legend className="text-sm font-medium text-slate-900">
                  Sensitive groups (enabled when consent is ON)
                </legend>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {SENSITIVE_GROUPS.map((grp) => {
                    const checkboxId = `profile-group-${grp.value}`;
                    return (
                      <div
                        key={grp.value}
                        className="flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-200 px-2.5 text-sm"
                      >
                        <Checkbox
                          id={checkboxId}
                          disabled={!form.health_data_consent}
                          checked={form.sensitive_groups.includes(grp.value)}
                          onCheckedChange={(v) =>
                            handleToggleGroup(grp.value, v === true)
                          }
                        />
                        <label htmlFor={checkboxId} className="flex-1 cursor-pointer py-2">
                          {grp.label}
                        </label>
                      </div>
                    );
                  })}
                </div>
              </fieldset>

              <Button type="submit" disabled={saveMutation.isPending}>
                {saveMutation.isPending ? 'Saving…' : 'Save Profile & Consent'}
              </Button>
            </CardContent>
          </Card>
        </form>
      )}

      {/* Saved Recommendations */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Saved Recommendations</CardTitle>
              <CardDescription>
                Bookmarked items from Plan or Ask.
              </CardDescription>
            </div>
            <Link
              to="/plan"
              className="inline-flex min-h-[44px] items-center text-sm font-medium text-[#0369A1] hover:underline"
            >
              Jump to Plan
            </Link>
          </div>
        </CardHeader>
        <CardContent>
          {(savedQuery.data?.items.length ?? 0) === 0 ? (
            <p className="text-sm text-slate-600">No saved recommendations yet.</p>
          ) : (
            <ul className="space-y-2">
              {savedQuery.data?.items.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-900">
                      {item.recommendation_id}
                    </p>
                    {item.note ? (
                      <p className="text-xs text-slate-600">{item.note}</p>
                    ) : null}
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => removeSavedMutation.mutate(item.id)}
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Danger Zone */}
      <Card className="border-red-200">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-red-900">
            <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            <span>Account Deletion</span>
          </CardTitle>
          <CardDescription>
            Permanently remove your profile, checklist items, saved recommendations, and authentication account.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="destructive">
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>Delete Account</span>
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Delete your AirWise AI account?</DialogTitle>
                <DialogDescription>
                  This permanently erases your household profile, health consent settings, daily checklists, and saved recommendations. This action cannot be undone.
                </DialogDescription>
              </DialogHeader>
              <Alert variant="destructive" className="mt-4">
                <AlertTitle>Permanent deletion</AlertTitle>
                <AlertDescription>
                  You will be signed out immediately once deletion completes.
                </AlertDescription>
              </Alert>
              <div className="mt-5 flex flex-wrap justify-end gap-3">
                <DialogClose asChild>
                  <Button variant="outline">Cancel</Button>
                </DialogClose>
                <Button
                  variant="destructive"
                  disabled={deleteAccountMutation.isPending}
                  onClick={() => deleteAccountMutation.mutate()}
                >
                  {deleteAccountMutation.isPending
                    ? 'Deleting…'
                    : 'Confirm Permanent Deletion'}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </CardContent>
      </Card>
    </div>
  );
}
