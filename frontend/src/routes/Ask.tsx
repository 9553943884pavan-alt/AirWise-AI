import { useState, type FormEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  Bookmark,
  Send,
  Sparkles,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { formatIstDateTime } from '@/components/aqi/formatters';
import { LocationPicker } from '@/components/aqi/LocationPicker';
import {
  MedicalDisclaimerBanner,
  useOnlineStatus,
} from '@/components/aqi/StateBanners';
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
import { Skeleton } from '@/components/ui/Skeleton';
import { useAuth } from '@/features/auth/AuthContext';
import { useLocationContext } from '@/features/location/LocationContext';
import {
  fetchAirQuality,
  postAssistantChat,
  ProblemError,
  saveRecommendation,
} from '@/lib/api';
import type { AssistantChatResponse } from '@/lib/types';

interface Exchange {
  id: string;
  question: string;
  response: AssistantChatResponse;
}

const SUGGESTED_PROMPTS = [
  'Is it safe for an outdoor walk right now?',
  'What mask works best for a two-wheeler commute?',
  'When should I ventilate my home today?',
];

export function Ask() {
  const { location, announce } = useLocationContext();
  const { isAuthenticated, accessToken } = useAuth();
  const isOnline = useOnlineStatus();

  const [question, setQuestion] = useState('');
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [errorState, setErrorState] = useState<{
    message: string;
    needsAuth: boolean;
  } | null>(null);

  const airQuery = useQuery({
    queryKey: ['air-quality', location?.lat, location?.lon],
    queryFn: ({ signal }) =>
      fetchAirQuality(location!.lat, location!.lon, signal),
    enabled: Boolean(location),
  });

  const chatMutation = useMutation({
    mutationFn: (msg: string) =>
      postAssistantChat(
        {
          message: msg,
          lat: location!.lat,
          lon: location!.lon,
        },
        accessToken,
      ),
    onSuccess: (response, msg) => {
      setErrorState(null);
      setExchanges((prev) => [
        {
          id: `${Date.now()}`,
          question: msg,
          response,
        },
        ...prev,
      ]);
      setQuestion('');
      announce(
        `Assistant answered via ${
          response.source === 'gemini' ? 'Gemini' : 'Rules Fallback'
        }.`,
      );
    },
    onError: (err) => {
      if (err instanceof ProblemError && err.status === 401) {
        setErrorState({
          message:
            'Please sign in to query the grounded AI assistant with your local air telemetry.',
          needsAuth: true,
        });
      } else {
        setErrorState({
          message:
            err instanceof Error
              ? err.message
              : 'Unable to fetch an answer right now. Please try again.',
          needsAuth: false,
        });
      }
      announce('Assistant request could not be completed.');
    },
  });

  const saveMutation = useMutation({
    mutationFn: (recId: string) =>
      saveRecommendation({ recommendation_id: recId }, accessToken!),
    onSuccess: () => {
      toast.success('Recommendation saved to Plan.');
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Could not save item.');
    },
  });

  function submitQuery(rawText: string) {
    const trimmed = rawText.trim();
    if (trimmed.length < 2 || !location || !isOnline) return;
    announce('Sending question to AirWise assistant.');
    chatMutation.mutate(trimmed);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    submitQuery(question);
  }

  if (!location) {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Ask AirWise Assistant
        </h1>
        <MedicalDisclaimerBanner />
        <Card>
          <CardHeader>
            <CardTitle>Choose a city first</CardTitle>
            <CardDescription>
              Ask answers are grounded in your selected city&apos;s current CPCB NAQI and 24-hour forecast.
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
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Ask AirWise Assistant
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Grounded strictly in {location.cityLabel}&apos;s air quality telemetry and verified CPCB/WHO guidance.
          </p>
        </div>

        {airQuery.data ? (
          <Badge variant="info" className="tabular-nums">
            {location.cityLabel}: NAQI {airQuery.data.naqi.display_value} (
            {airQuery.data.naqi.category})
          </Badge>
        ) : null}
      </div>

      <MedicalDisclaimerBanner />

      {!isAuthenticated ? (
        <Alert variant="info">
          <div>
            <AlertTitle>Sign in required for live AI queries</AlertTitle>
            <AlertDescription className="mt-1">
              Sign in to ask custom questions powered by Gemini + deterministic fallback.{' '}
              <Link to="/auth" className="font-semibold text-[#0369A1] underline">
                Sign in
              </Link>
              .
            </AlertDescription>
          </div>
        </Alert>
      ) : null}

      {/* Suggested Prompt Chips */}
      <section aria-label="Suggested prompts" className="space-y-2">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-600">
          Suggested questions for {location.cityLabel}
        </p>
        <div className="flex flex-wrap gap-2">
          {SUGGESTED_PROMPTS.map((prompt) => (
            <Button
              key={prompt}
              variant="outline"
              size="sm"
              className="rounded-full"
              disabled={!isOnline || chatMutation.isPending}
              onClick={() => {
                setQuestion(prompt);
                submitQuery(prompt);
              }}
            >
              {prompt}
            </Button>
          ))}
        </div>
      </section>

      {/* Ask Input Form */}
      <Card>
        <CardContent className="p-4">
          <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
            <div className="flex-1">
              <label htmlFor="ask-question-input" className="sr-only">
                Ask about outdoor timing, commute, masks, or indoor air
              </label>
              <Input
                id="ask-question-input"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask about outdoor timing, commute, masks, or home air…"
                minLength={2}
                maxLength={500}
                disabled={!isOnline || chatMutation.isPending}
              />
            </div>
            <Button
              type="submit"
              disabled={
                !isOnline ||
                chatMutation.isPending ||
                question.trim().length < 2
              }
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>{chatMutation.isPending ? 'Thinking…' : 'Ask'}</span>
            </Button>
          </form>
        </CardContent>
      </Card>

      {errorState ? (
        <Alert variant="destructive" role="alert">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-800" aria-hidden="true" />
          <div className="flex flex-wrap items-center justify-between gap-3 flex-1">
            <AlertDescription>{errorState.message}</AlertDescription>
            {errorState.needsAuth ? (
              <Link
                to="/auth"
                className="inline-flex min-h-[44px] items-center rounded-lg border border-red-300 bg-white px-3 py-1.5 text-sm font-semibold text-red-900 hover:bg-red-50"
              >
                Go to Sign In
              </Link>
            ) : null}
          </div>
        </Alert>
      ) : null}

      {chatMutation.isPending ? (
        <Card role="status" aria-busy="true" aria-label="Loading assistant answer">
          <CardContent className="p-5 space-y-3">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-24 w-full" />
          </CardContent>
        </Card>
      ) : null}

      {/* Structured Response Cards */}
      <div className="space-y-5" aria-live="polite">
        {exchanges.map((entry) => {
          const { response } = entry;
          const isGemini = response.source === 'gemini';
          return (
            <Card key={entry.id}>
              <CardHeader className="border-b border-slate-100 pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium text-slate-700">
                    Q: {entry.question}
                  </p>
                  <Badge variant={isGemini ? 'info' : 'warning'}>
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isGemini ? 'Gemini' : 'Rules Fallback'}</span>
                  </Badge>
                </div>
                {!isGemini ? (
                  <p className="text-xs text-slate-600">
                    Answered using verified CPCB/WHO deterministic rules while Gemini is unavailable.
                  </p>
                ) : null}
              </CardHeader>

              <CardContent className="space-y-4 pt-4">
                {response.out_of_scope ? (
                  <Alert variant="warning">
                    <div>
                      <AlertTitle>Outside AirWise scope</AlertTitle>
                      <AlertDescription>{response.summary}</AlertDescription>
                    </div>
                  </Alert>
                ) : (
                  <p className="text-sm leading-relaxed text-slate-900">
                    {response.summary}
                  </p>
                )}

                {response.actions.length > 0 ? (
                  <div className="space-y-3">
                    <h2 className="font-display text-sm font-semibold uppercase tracking-wide text-slate-700">
                      Grounded Actions
                    </h2>
                    <ul className="space-y-3">
                      {response.actions.map((action) => (
                        <li
                          key={action.recommendation.id}
                          className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <Badge variant="outline">
                                {action.recommendation.id}
                              </Badge>
                              <h3 className="mt-1 font-display text-base font-semibold text-slate-900">
                                {action.recommendation.title}
                              </h3>
                            </div>
                            {isAuthenticated && accessToken ? (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  saveMutation.mutate(action.recommendation.id)
                                }
                              >
                                <Bookmark
                                  className="h-4 w-4"
                                  aria-hidden="true"
                                />
                                <span>Save to Plan</span>
                              </Button>
                            ) : null}
                          </div>

                          <p className="text-sm text-slate-700">
                            <strong>Why now:</strong> {action.why_now}
                          </p>
                          <p className="text-sm text-slate-700">
                            {action.recommendation.body}
                          </p>

                          <div className="grid grid-cols-1 gap-2 pt-1 text-xs text-slate-700 sm:grid-cols-2">
                            <p className="rounded-lg bg-white border border-slate-200 p-2">
                              <strong>Exposure effect:</strong>{' '}
                              {action.recommendation.exposure_effect}
                            </p>
                            <p className="rounded-lg bg-white border border-slate-200 p-2">
                              <strong>Emission effect:</strong>{' '}
                              {action.recommendation.emission_effect}
                            </p>
                          </div>

                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {action.recommendation.source_ids.map((srcId) => (
                              <Badge key={srcId} variant="secondary">
                                {srcId}
                              </Badge>
                            ))}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {response.caveats.length > 0 ? (
                  <Accordion type="single" collapsible>
                    <AccordionItem value="caveats">
                      <AccordionTrigger>
                        Caveats &amp; Telemetry Snapshot (
                        {formatIstDateTime(response.data_time)})
                      </AccordionTrigger>
                      <AccordionContent className="space-y-2">
                        <ul className="list-disc pl-5 space-y-1 text-xs text-slate-700">
                          {response.caveats.map((caveat, idx) => (
                            <li key={idx}>{caveat}</li>
                          ))}
                        </ul>
                        <p className="text-xs text-slate-600">
                          {response.disclaimer}
                        </p>
                      </AccordionContent>
                    </AccordionItem>
                  </Accordion>
                ) : (
                  <p className="text-xs text-slate-600">
                    {response.disclaimer} (Data:{' '}
                    {formatIstDateTime(response.data_time)})
                  </p>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
