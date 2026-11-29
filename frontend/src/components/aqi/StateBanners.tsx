import { useEffect, useState } from 'react';
import { AlertTriangle, Info, RefreshCw, WifiOff } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { formatIstDateTime } from './formatters';

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

export function OfflineBanner() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <Alert variant="warning" role="status" className="mb-4">
      <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-900" aria-hidden="true" />
      <div>
        <AlertTitle>You are currently offline</AlertTitle>
        <AlertDescription>
          Showing last cached Air Card and Plan if available. Live Ask queries and refresh require an internet connection.
        </AlertDescription>
      </div>
    </Alert>
  );
}

interface StaleDataBannerProps {
  fetchedAt: string;
  onRefresh: () => void;
  isRefreshing?: boolean;
}

export function StaleDataBanner({
  fetchedAt,
  onRefresh,
  isRefreshing = false,
}: StaleDataBannerProps) {
  return (
    <Alert
      variant="warning"
      role="status"
      className="mb-4 items-center justify-between"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-900" aria-hidden="true" />
        <div>
          <AlertTitle>Showing cached reading (live update delayed)</AlertTitle>
          <AlertDescription className="tabular-nums">
            Last fetched at {formatIstDateTime(fetchedAt)}.
          </AlertDescription>
        </div>
      </div>
      <Button
        variant="outline"
        size="sm"
        onClick={onRefresh}
        disabled={isRefreshing}
      >
        <RefreshCw
          className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`}
          aria-hidden="true"
        />
        <span>Refresh</span>
      </Button>
    </Alert>
  );
}

interface ErrorRetryCardProps {
  title?: string;
  message: string;
  onRetry: () => void;
}

export function ErrorRetryCard({
  title = 'Unable to load air quality estimate',
  message,
  onRetry,
}: ErrorRetryCardProps) {
  return (
    <Alert
      variant="destructive"
      role="alert"
      className="items-center justify-between"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-800" aria-hidden="true" />
        <div>
          <AlertTitle>{title}</AlertTitle>
          <AlertDescription>{message}</AlertDescription>
        </div>
      </div>
      <Button variant="outline" size="sm" onClick={onRetry}>
        Retry
      </Button>
    </Alert>
  );
}

export function MedicalDisclaimerBanner({
  text = 'Informational environmental guidance only — not medical advice or diagnosis. Seek urgent medical care if you experience shortness of breath, chest pain, or wheezing.',
}: {
  text?: string;
}) {
  return (
    <Alert variant="info" role="note">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0369A1]" aria-hidden="true" />
      <div>
        <AlertTitle>Medical Disclaimer</AlertTitle>
        <AlertDescription>{text}</AlertDescription>
      </div>
    </Alert>
  );
}
