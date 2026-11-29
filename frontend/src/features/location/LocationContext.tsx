import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { roundCoord2dp } from '@/lib/api';

export interface SelectedLocation {
  lat: number;
  lon: number;
  cityLabel: string;
  admin1?: string | null;
  country?: string;
}

export const INDIAN_METROS: SelectedLocation[] = [
  { lat: 28.61, lon: 77.21, cityLabel: 'Delhi', admin1: 'Delhi', country: 'India' },
  { lat: 19.08, lon: 72.88, cityLabel: 'Mumbai', admin1: 'Maharashtra', country: 'India' },
  { lat: 12.97, lon: 77.59, cityLabel: 'Bengaluru', admin1: 'Karnataka', country: 'India' },
  { lat: 22.57, lon: 88.36, cityLabel: 'Kolkata', admin1: 'West Bengal', country: 'India' },
  { lat: 13.08, lon: 80.27, cityLabel: 'Chennai', admin1: 'Tamil Nadu', country: 'India' },
  { lat: 17.39, lon: 78.49, cityLabel: 'Hyderabad', admin1: 'Telangana', country: 'India' },
];

const LOCATION_STORAGE_KEY = 'airwise_location_v1';
const ONBOARDING_STORAGE_KEY = 'airwise_onboarding_done_v1';

function readStoredLocation(): SelectedLocation | null {
  try {
    const raw = window.localStorage.getItem(LOCATION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SelectedLocation>;
    if (
      typeof parsed.lat === 'number' &&
      Number.isFinite(parsed.lat) &&
      typeof parsed.lon === 'number' &&
      Number.isFinite(parsed.lon) &&
      typeof parsed.cityLabel === 'string' &&
      parsed.cityLabel.length > 0
    ) {
      return {
        lat: roundCoord2dp(parsed.lat),
        lon: roundCoord2dp(parsed.lon),
        cityLabel: parsed.cityLabel,
        admin1: parsed.admin1 ?? null,
        country: parsed.country ?? 'India',
      };
    }
    return null;
  } catch {
    return null;
  }
}

function readOnboardingDone(): boolean {
  try {
    return window.localStorage.getItem(ONBOARDING_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export interface LocationContextValue {
  location: SelectedLocation | null;
  hasLocation: boolean;
  isOnboardingDone: boolean;
  isLocating: boolean;
  geoError: string | null;
  announcement: string;
  setLocation: (next: SelectedLocation) => void;
  clearLocation: () => void;
  clearGeoError: () => void;
  completeOnboarding: () => void;
  requestGeolocation: () => Promise<SelectedLocation | null>;
  announce: (message: string) => void;
}

const LocationContext = createContext<LocationContextValue | null>(null);

interface LocationProviderProps {
  children: ReactNode;
  initialLocation?: SelectedLocation | null;
}

export function LocationProvider({
  children,
  initialLocation,
}: LocationProviderProps) {
  const [location, setLocationState] = useState<SelectedLocation | null>(() => {
    if (initialLocation !== undefined) {
      return initialLocation
        ? {
            ...initialLocation,
            lat: roundCoord2dp(initialLocation.lat),
            lon: roundCoord2dp(initialLocation.lon),
          }
        : null;
    }
    return readStoredLocation();
  });
  const [isOnboardingDone, setIsOnboardingDone] = useState<boolean>(() => {
    if (initialLocation) return true;
    return readOnboardingDone();
  });
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState<string>('');

  const announce = useCallback((message: string) => {
    setAnnouncement(message);
  }, []);

  const setLocation = useCallback((next: SelectedLocation) => {
    const rounded: SelectedLocation = {
      ...next,
      lat: roundCoord2dp(next.lat),
      lon: roundCoord2dp(next.lon),
    };
    setLocationState(rounded);
    setGeoError(null);
    setIsOnboardingDone(true);
    try {
      window.localStorage.setItem(
        LOCATION_STORAGE_KEY,
        JSON.stringify(rounded),
      );
      window.localStorage.setItem(ONBOARDING_STORAGE_KEY, 'true');
    } catch {
      // Storage unavailable
    }
    setAnnouncement(
      `Location updated to ${rounded.cityLabel} (${rounded.lat.toFixed(2)}, ${rounded.lon.toFixed(2)}).`,
    );
  }, []);

  const clearLocation = useCallback(() => {
    setLocationState(null);
    try {
      window.localStorage.removeItem(LOCATION_STORAGE_KEY);
    } catch {
      // Storage unavailable
    }
  }, []);

  const clearGeoError = useCallback(() => {
    setGeoError(null);
  }, []);

  const completeOnboarding = useCallback(() => {
    setIsOnboardingDone(true);
    try {
      window.localStorage.setItem(ONBOARDING_STORAGE_KEY, 'true');
    } catch {
      // Storage unavailable
    }
  }, []);

  const requestGeolocation = useCallback(async (): Promise<SelectedLocation | null> => {
    setGeoError(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      const msg =
        'Browser geolocation is unavailable here. Please search for your Indian city below.';
      setGeoError(msg);
      setAnnouncement(msg);
      return null;
    }

    setIsLocating(true);
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = roundCoord2dp(pos.coords.latitude);
          const lon = roundCoord2dp(pos.coords.longitude);
          const next: SelectedLocation = {
            lat,
            lon,
            cityLabel: `Near ${lat.toFixed(2)}, ${lon.toFixed(2)}`,
            country: 'India',
          };
          setIsLocating(false);
          setLocation(next);
          resolve(next);
        },
        (err) => {
          setIsLocating(false);
          let message =
            'Unable to access your location. Please pick a city from search or quick presets.';
          if (err.code === err.PERMISSION_DENIED) {
            message =
              'Location permission was denied. No problem — search your city or pick an Indian metro below.';
          } else if (err.code === err.TIMEOUT) {
            message =
              'Location lookup timed out. Please search your city or select a preset below.';
          } else if (err.code === err.POSITION_UNAVAILABLE) {
            message =
              'Location signal is unavailable right now. Please select your city manually.';
          }
          setGeoError(message);
          setAnnouncement(message);
          resolve(null);
        },
        {
          enableHighAccuracy: false,
          timeout: 10_000,
          maximumAge: 300_000,
        },
      );
    });
  }, [setLocation]);

  const value = useMemo<LocationContextValue>(
    () => ({
      location,
      hasLocation: location !== null,
      isOnboardingDone,
      isLocating,
      geoError,
      announcement,
      setLocation,
      clearLocation,
      clearGeoError,
      completeOnboarding,
      requestGeolocation,
      announce,
    }),
    [
      location,
      isOnboardingDone,
      isLocating,
      geoError,
      announcement,
      setLocation,
      clearLocation,
      clearGeoError,
      completeOnboarding,
      requestGeolocation,
      announce,
    ],
  );

  return (
    <LocationContext.Provider value={value}>
      {children}
    </LocationContext.Provider>
  );
}

export function useLocationContext(): LocationContextValue {
  const ctx = useContext(LocationContext);
  if (!ctx) {
    throw new Error(
      'useLocationContext must be used within a LocationProvider',
    );
  }
  return ctx;
}
