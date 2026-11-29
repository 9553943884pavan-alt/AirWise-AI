import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  Flame,
  Home,
  Plus,
  ShieldAlert,
  Trash2,
  Wind,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { LocationPicker } from '@/components/aqi/LocationPicker';
import { ErrorRetryCard, MedicalDisclaimerBanner } from '@/components/aqi/StateBanners';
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
import { Checkbox } from '@/components/ui/Checkbox';
import { Input } from '@/components/ui/Input';
import { Skeleton } from '@/components/ui/Skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import { useAuth } from '@/features/auth/AuthContext';
import { useLocationContext } from '@/features/location/LocationContext';
import {
  createChecklistItem,
  deleteChecklistItem,
  deleteSavedRecommendation,
  fetchAirQuality,
  fetchRecommendations,
  listChecklist,
  listSavedRecommendations,
  saveRecommendation,
  updateChecklistItem,
} from '@/lib/api';
import type {
  ChecklistItem,
  RecommendationCategory,
  RecommendationItem,
} from '@/lib/types';

type PlanTab = 'routine' | 'home-air' | 'saved';

const TIME_BLOCK_ORDER = [
  'morning',
  'commute',
  'midday',
  'evening',
  'anytime',
] as const;

const TIME_BLOCK_LABELS: Record<string, string> = {
  morning: 'Morning (06:00–10:00 IST)',
  commute: 'Commute Windows',
  midday: 'Midday (12:00–16:00 IST)',
  evening: 'Evening & Night (18:00–23:00 IST)',
  anytime: 'Anytime Habits',
};

export function Plan() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const activeTab: PlanTab =
    rawTab === 'home-air' || rawTab === 'saved' ? rawTab : 'routine';

  const { location, announce } = useLocationContext();
  const { isAuthenticated, accessToken } = useAuth();
  const qc = useQueryClient();

  const [customTitle, setCustomTitle] = useState('');
  const [guestChecklist, setGuestChecklist] = useState<ChecklistItem[]>([]);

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

  const checklistQuery = useQuery({
    queryKey: ['checklist', accessToken],
    queryFn: () => listChecklist(accessToken!),
    enabled: Boolean(isAuthenticated && accessToken),
  });

  const savedQuery = useQuery({
    queryKey: ['saved', accessToken],
    queryFn: () => listSavedRecommendations(accessToken!),
    enabled: Boolean(isAuthenticated && accessToken),
  });

  const addChecklistMutation = useMutation({
    mutationFn: (payload: {
      recommendation_id: string;
      title: string;
      category: RecommendationCategory;
    }) => createChecklistItem(payload, accessToken!),
    onSuccess: (created) => {
      void qc.invalidateQueries({ queryKey: ['checklist'] });
      toast.success(`Added "${created.title}" to today's checklist.`);
      announce(`Added ${created.title} to checklist.`);
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Failed to add item.');
    },
  });

  const toggleChecklistMutation = useMutation({
    mutationFn: ({ id, completed }: { id: string; completed: boolean }) =>
      updateChecklistItem(id, completed, accessToken!),
    onSuccess: (updated) => {
      void qc.invalidateQueries({ queryKey: ['checklist'] });
      const done = updated.completed_at !== null;
      toast.success(
        done ? `Completed "${updated.title}"` : `Reopened "${updated.title}"`,
      );
      announce(
        done
          ? `Marked ${updated.title} completed.`
          : `Marked ${updated.title} incomplete.`,
      );
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : 'Failed to update item.',
      );
    },
  });

  const deleteChecklistMutation = useMutation({
    mutationFn: (id: string) => deleteChecklistItem(id, accessToken!),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['checklist'] });
      toast.success('Checklist item removed.');
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : 'Failed to remove item.',
      );
    },
  });

  const saveRecMutation = useMutation({
    mutationFn: (recommendationId: string) =>
      saveRecommendation({ recommendation_id: recommendationId }, accessToken!),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['saved'] });
      toast.success('Saved to your bookmarks.');
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : 'Could not save recommendation.',
      );
    },
  });

  const removeSavedMutation = useMutation({
    mutationFn: (id: string) => deleteSavedRecommendation(id, accessToken!),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['saved'] });
      toast.success('Removed from saved.');
    },
  });

  const savedByRecId = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of savedQuery.data?.items ?? []) {
      map.set(item.recommendation_id, item.id);
    }
    return map;
  }, [savedQuery.data]);

  const checklistItems: ChecklistItem[] = isAuthenticated
    ? checklistQuery.data?.items ?? []
    : guestChecklist;

  function handleTabChange(next: string) {
    setSearchParams({ tab: next });
  }

  function handleAddToChecklist(rec: RecommendationItem) {
    if (isAuthenticated && accessToken) {
      addChecklistMutation.mutate({
        recommendation_id: rec.id,
        title: rec.title,
        category: rec.category,
      });
    } else {
      const guestItem: ChecklistItem = {
        id: `guest-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        recommendation_id: rec.id,
        title: rec.title,
        category: rec.category,
        for_date: new Date().toISOString().slice(0, 10),
        completed_at: null,
        created_at: new Date().toISOString(),
      };
      setGuestChecklist((prev) => [guestItem, ...prev]);
      toast.success(`Added "${rec.title}" to guest checklist.`);
      announce(`Added ${rec.title} to checklist.`);
    }
  }

  function handleCustomAdd(e: FormEvent) {
    e.preventDefault();
    const title = customTitle.trim();
    if (!title) return;

    if (isAuthenticated && accessToken) {
      addChecklistMutation.mutate({
        recommendation_id: 'CUSTOM-USER-ACTION',
        title,
        category: 'routine',
      });
    } else {
      setGuestChecklist((prev) => [
        {
          id: `guest-${Date.now()}`,
          recommendation_id: 'CUSTOM-USER-ACTION',
          title,
          category: 'routine',
          for_date: new Date().toISOString().slice(0, 10),
          completed_at: null,
          created_at: new Date().toISOString(),
        },
        ...prev,
      ]);
      toast.success(`Added "${title}" to guest checklist.`);
    }
    setCustomTitle('');
  }

  function handleToggleChecklist(item: ChecklistItem, checked: boolean) {
    if (isAuthenticated && accessToken) {
      toggleChecklistMutation.mutate({ id: item.id, completed: checked });
    } else {
      setGuestChecklist((prev) =>
        prev.map((row) =>
          row.id === item.id
            ? {
                ...row,
                completed_at: checked ? new Date().toISOString() : null,
              }
            : row,
        ),
      );
      announce(
        checked
          ? `Marked ${item.title} completed.`
          : `Marked ${item.title} incomplete.`,
      );
    }
  }

  function handleDeleteChecklist(itemId: string) {
    if (isAuthenticated && accessToken) {
      deleteChecklistMutation.mutate(itemId);
    } else {
      setGuestChecklist((prev) => prev.filter((row) => row.id !== itemId));
      toast.success('Removed item from guest checklist.');
    }
  }

  function handleToggleSave(recId: string) {
    if (!isAuthenticated || !accessToken) {
      toast.info('Sign in to bookmark recommendations to your account.');
      return;
    }
    const existingSavedId = savedByRecId.get(recId);
    if (existingSavedId) {
      removeSavedMutation.mutate(existingSavedId);
    } else {
      saveRecMutation.mutate(recId);
    }
  }

  const allRoutineAndTransport = useMemo(() => {
    if (!recsQuery.data) return [];
    return [
      ...recsQuery.data.routine,
      ...recsQuery.data.transport,
      ...recsQuery.data.health,
    ];
  }, [recsQuery.data]);

  const groupedByTime = useMemo(() => {
    const groups = new Map<string, RecommendationItem[]>();
    for (const key of TIME_BLOCK_ORDER) {
      groups.set(key, []);
    }
    for (const item of allRoutineAndTransport) {
      const block = item.time_block ?? 'anytime';
      const bucket = groups.get(block) ?? groups.get('anytime')!;
      bucket.push(item);
    }
    return groups;
  }, [allRoutineAndTransport]);

  if (!location) {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Your Protection Plan
        </h1>
        <Card>
          <CardHeader>
            <CardTitle>Choose a city to tailor your plan</CardTitle>
            <CardDescription>
              Recommendations adapt to your city&apos;s current CPCB NAQI and forecast window.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <LocationPicker />
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Your Protection Plan
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Time-blocked daily actions and indoor Home Air protections for{' '}
            <strong>{location.cityLabel}</strong>.
          </p>
        </div>

        {airQuery.data ? (
          <Badge variant="info" className="tabular-nums text-sm px-3 py-1">
            NAQI {airQuery.data.naqi.display_value} — {airQuery.data.naqi.category}
          </Badge>
        ) : null}
      </div>

      <Tabs value={activeTab} onValueChange={handleTabChange}>
        <TabsList aria-label="Plan sections">
          <TabsTrigger value="routine">Daily Routine &amp; Checklist</TabsTrigger>
          <TabsTrigger value="home-air">Home Air</TabsTrigger>
          <TabsTrigger value="saved">
            Saved ({savedQuery.data?.items.length ?? 0})
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Daily Routine & Checklist */}
        <TabsContent value="routine" className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Checklist column */}
            <Card className="lg:col-span-5" aria-labelledby="daily-checklist-heading">
              <CardHeader>
                <CardTitle id="daily-checklist-heading">
                  Today&apos;s Checklist
                </CardTitle>
                <CardDescription>
                  {isAuthenticated
                    ? 'Synced to your account for today (IST).'
                    : 'Guest session checklist. Sign in to persist across devices.'}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <form onSubmit={handleCustomAdd} className="flex gap-2">
                  <label htmlFor="custom-checklist-input" className="sr-only">
                    Add custom checklist action
                  </label>
                  <Input
                    id="custom-checklist-input"
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder="Add action (e.g., Pack N95 mask)…"
                    maxLength={140}
                  />
                  <Button type="submit" aria-label="Add checklist action">
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Add</span>
                  </Button>
                </form>

                {isAuthenticated && checklistQuery.isLoading ? (
                  <div className="space-y-2">
                    <Skeleton className="h-12" />
                    <Skeleton className="h-12" />
                  </div>
                ) : checklistItems.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-600">
                    No checklist items yet. Add one above or click &ldquo;Add to checklist&rdquo; on any recommended action.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {checklistItems.map((item) => {
                      const checked = item.completed_at !== null;
                      const checkboxId = `checklist-${item.id}`;
                      return (
                        <li
                          key={item.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-2 py-1"
                        >
                          <div className="flex min-h-[44px] flex-1 items-center gap-2 text-sm text-slate-900">
                            <Checkbox
                              id={checkboxId}
                              checked={checked}
                              onCheckedChange={(v) =>
                                handleToggleChecklist(item, v === true)
                              }
                            />
                            <label
                              htmlFor={checkboxId}
                              className={`flex-1 cursor-pointer py-2 ${
                                checked ? 'line-through text-slate-500' : ''
                              }`}
                            >
                              {item.title}
                            </label>
                          </div>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleDeleteChecklist(item.id)}
                            aria-label={`Delete "${item.title}"`}
                          >
                            <Trash2
                              className="h-4 w-4 text-slate-500"
                              aria-hidden="true"
                            />
                          </Button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </CardContent>
            </Card>

            {/* Time-blocked recommendations */}
            <div className="space-y-5 lg:col-span-7">
              {recsQuery.isError ? (
                <ErrorRetryCard
                  title="Could not load personalized routine"
                  message={
                    recsQuery.error instanceof Error
                      ? recsQuery.error.message
                      : 'Please retry.'
                  }
                  onRetry={() => void recsQuery.refetch()}
                />
              ) : recsQuery.isLoading ? (
                <div className="space-y-4">
                  <Skeleton className="h-36" />
                  <Skeleton className="h-36" />
                </div>
              ) : (
                TIME_BLOCK_ORDER.map((block) => {
                  const items = groupedByTime.get(block) ?? [];
                  if (items.length === 0) return null;
                  return (
                    <section key={block} className="space-y-3">
                      <h2 className="font-display text-base font-semibold uppercase tracking-wide text-slate-700">
                        {TIME_BLOCK_LABELS[block]}
                      </h2>
                      <div className="space-y-3">
                        {items.map((rec) => (
                          <RecommendationCard
                            key={rec.id}
                            rec={rec}
                            isSaved={savedByRecId.has(rec.id)}
                            onAddToChecklist={() => handleAddToChecklist(rec)}
                            onToggleSave={() => handleToggleSave(rec.id)}
                          />
                        ))}
                      </div>
                    </section>
                  );
                })
              )}
            </div>
          </div>
        </TabsContent>

        {/* Tab 2: Home Air */}
        <TabsContent value="home-air" className="space-y-6">
          <MedicalDisclaimerBanner />

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Wind className="h-5 w-5 text-[#0369A1]" aria-hidden="true" />
                  <span>1. Ventilation Timing</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm text-slate-700">
                <p>
                  {airQuery.data?.best_outdoor_window
                    ? `Target cross-ventilation during today's lowest projected window (${airQuery.data.best_outdoor_window}) and keep balcony doors latched during morning/evening peaks.`
                    : 'Keep windows sealed during early-morning and late-evening inversion peaks; cross-ventilate briefly only when outdoor haze visibly clears mid-afternoon.'}
                </p>
                <p className="text-xs text-slate-600">
                  Note: Natural ventilation lowers indoor CO₂, but brings in outdoor PM2.5 when ambient NAQI is Poor or worse.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Home className="h-5 w-5 text-[#0369A1]" aria-hidden="true" />
                  <span>2. HEPA / DIY Filtration (Zero-Ozone Warning)</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm text-slate-700">
                <p>
                  Size a true-HEPA purifier (or budget Corsi-Rosenthal MERV-13 box fan) so CADR provides 4–5 air changes per hour for your closed bedroom.
                </p>
                <Alert variant="warning">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-900" aria-hidden="true" />
                  <AlertDescription>
                    <strong>Zero-ozone warning:</strong> Avoid ozone generators or uncertified ionizers — ground-level ozone irritates airways and worsens indoor air chemistry.
                  </AlertDescription>
                </Alert>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Flame className="h-5 w-5 text-[#0369A1]" aria-hidden="true" />
                  <span>3. Cooking Fuel &amp; Kitchen Exhaust</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm text-slate-700">
                <p>
                  Run your kitchen chimney or exhaust fan 5 minutes before high-heat frying/tadka and keep it on for 15 minutes afterward. Prioritize LPG, PNG, or induction over solid biomass/coal indoors.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <CheckCircle2 className="h-5 w-5 text-[#0369A1]" aria-hidden="true" />
                  <span>4. Zero Indoor Combustion</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm text-slate-700">
                <p>
                  Avoid indoor tobacco smoke, mosquito coils, and heavy incense/dhoop on Poor–Severe days — smoldering smoke can spike indoor PM2.5 above outdoor levels.
                </p>
              </CardContent>
            </Card>
          </div>

          {recsQuery.data && recsQuery.data.indoor.length > 0 ? (
            <section className="space-y-3">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Curated Indoor Actions for Current Conditions
              </h2>
              <div className="space-y-3">
                {recsQuery.data.indoor.map((rec) => (
                  <RecommendationCard
                    key={rec.id}
                    rec={rec}
                    isSaved={savedByRecId.has(rec.id)}
                    onAddToChecklist={() => handleAddToChecklist(rec)}
                    onToggleSave={() => handleToggleSave(rec.id)}
                  />
                ))}
              </div>
            </section>
          ) : null}
        </TabsContent>

        {/* Tab 3: Saved */}
        <TabsContent value="saved" className="space-y-4">
          {!isAuthenticated ? (
            <Alert variant="info">
              <div>
                <AlertTitle>Sign in to view saved recommendations</AlertTitle>
                <AlertDescription className="mt-1">
                  Saved bookmarks are stored securely per account.{' '}
                  <Link
                    to="/auth"
                    className="font-semibold text-[#0369A1] underline"
                  >
                    Sign in or create an account
                  </Link>
                  .
                </AlertDescription>
              </div>
            </Alert>
          ) : savedQuery.isLoading ? (
            <Skeleton className="h-32" />
          ) : (savedQuery.data?.items.length ?? 0) === 0 ? (
            <Card>
              <CardContent className="p-6 text-sm text-slate-600">
                No saved recommendations yet. Use the Save button on any guidance card to bookmark it here.
              </CardContent>
            </Card>
          ) : (
            <ul className="space-y-3">
              {savedQuery.data?.items.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {item.recommendation_id}
                    </p>
                    {item.note ? (
                      <p className="mt-0.5 text-sm text-slate-600">{item.note}</p>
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
        </TabsContent>
      </Tabs>
    </div>
  );
}

interface RecommendationCardProps {
  rec: RecommendationItem;
  isSaved: boolean;
  onAddToChecklist: () => void;
  onToggleSave: () => void;
}

function RecommendationCard({
  rec,
  isSaved,
  onAddToChecklist,
  onToggleSave,
}: RecommendationCardProps) {
  return (
    <Card>
      <CardContent className="p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">{rec.id}</Badge>
              <Badge variant="secondary">{rec.evidence_level}</Badge>
            </div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              {rec.title}
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={onToggleSave}
              aria-pressed={isSaved}
            >
              {isSaved ? (
                <BookmarkCheck className="h-4 w-4 text-[#0369A1]" aria-hidden="true" />
              ) : (
                <Bookmark className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{isSaved ? 'Saved' : 'Save'}</span>
            </Button>
            <Button variant="secondary" size="sm" onClick={onAddToChecklist}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add to checklist</span>
            </Button>
          </div>
        </div>

        <p className="text-sm leading-relaxed text-slate-700">{rec.body}</p>

        <Accordion type="single" collapsible>
          <AccordionItem value="details">
            <AccordionTrigger>Exposure vs emission effects &amp; citations</AccordionTrigger>
            <AccordionContent className="space-y-1.5 text-xs text-slate-700">
              <p>
                <strong>Personal exposure effect:</strong> {rec.exposure_effect}
              </p>
              <p>
                <strong>Environmental emission effect:</strong>{' '}
                {rec.emission_effect}
              </p>
              <p>
                <strong>Sources:</strong> {rec.source_ids.join(', ')}
              </p>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </CardContent>
    </Card>
  );
}
