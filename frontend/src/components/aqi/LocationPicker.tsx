import { useEffect, useState } from 'react';
import { Loader2, MapPin, Navigation, Search } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import {
  INDIAN_METROS,
  useLocationContext,
  type SelectedLocation,
} from '@/features/location/LocationContext';
import { roundCoord2dp, searchGeocode } from '@/lib/api';
import type { GeocodeResult } from '@/lib/types';

interface LocationPickerProps {
  onSelected?: (loc: SelectedLocation) => void;
  compact?: boolean;
}

export function LocationPicker({
  onSelected,
  compact = false,
}: LocationPickerProps) {
  const {
    location,
    isLocating,
    geoError,
    requestGeolocation,
    setLocation,
  } = useLocationContext();

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [attribution, setAttribution] = useState<string | null>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearchError(null);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsSearching(true);
      setSearchError(null);
      try {
        const res = await searchGeocode(trimmed, controller.signal);
        setResults(res.results);
        setAttribution(res.attribution);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setSearchError(
            'City search is temporarily unavailable. You can pick a metro below.',
          );
          setResults([]);
        }
      } finally {
        setIsSearching(false);
      }
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  async function handleGeolocate() {
    const picked = await requestGeolocation();
    if (picked) {
      onSelected?.(picked);
    }
  }

  function handleSelectCity(loc: SelectedLocation) {
    setLocation(loc);
    onSelected?.(loc);
  }

  function handleSelectGeocode(item: GeocodeResult) {
    const label = item.admin1 ? `${item.name}, ${item.admin1}` : item.name;
    handleSelectCity({
      lat: roundCoord2dp(item.lat),
      lon: roundCoord2dp(item.lon),
      cityLabel: label,
      admin1: item.admin1,
      country: item.country,
    });
    setQuery('');
    setResults([]);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="primary"
          onClick={handleGeolocate}
          disabled={isLocating}
        >
          {isLocating ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Navigation className="h-4 w-4" aria-hidden="true" />
          )}
          <span>
            {isLocating ? 'Detecting location…' : 'Use my current location'}
          </span>
        </Button>
        <span className="text-xs text-slate-600">
          Coordinates are rounded to 2 decimal places (~1.1 km) for privacy.
        </span>
      </div>

      {geoError ? (
        <Alert variant="warning" role="status">
          <AlertDescription>{geoError}</AlertDescription>
        </Alert>
      ) : null}

      <div className="space-y-2">
        <label
          htmlFor={compact ? 'city-search-compact' : 'city-search-input'}
          className="block text-sm font-medium text-slate-900"
        >
          Search Indian city or locality
        </label>
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
            aria-hidden="true"
          />
          <Input
            id={compact ? 'city-search-compact' : 'city-search-input'}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search e.g. Delhi, Bengaluru, Lucknow, Patna…"
            className="pl-9"
            autoComplete="off"
          />
        </div>

        {isSearching ? (
          <p className="text-xs text-slate-600" role="status">
            Searching cities…
          </p>
        ) : null}

        {searchError ? (
          <p className="text-xs text-red-700" role="alert">
            {searchError}
          </p>
        ) : null}

        {results.length > 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100 shadow-xs">
            <ul aria-label="Matching cities">
              {results.map((item) => (
                <li key={`${item.name}-${item.lat}-${item.lon}`}>
                  <button
                    type="button"
                    onClick={() => handleSelectGeocode(item)}
                    className="flex min-h-[44px] w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-sm text-slate-900 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#0369A1] cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <MapPin
                        className="h-4 w-4 shrink-0 text-[#0369A1]"
                        aria-hidden="true"
                      />
                      <span className="font-medium">{item.name}</span>
                      {item.admin1 ? (
                        <span className="text-slate-600">{item.admin1}</span>
                      ) : null}
                      <span className="text-slate-500">{item.country}</span>
                    </span>
                    <span className="tabular-nums text-xs text-slate-500">
                      {roundCoord2dp(item.lat).toFixed(2)},{' '}
                      {roundCoord2dp(item.lon).toFixed(2)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {attribution ? (
              <p className="px-3.5 py-1.5 text-xs text-slate-500">
                {attribution}
              </p>
            ) : null}
          </div>
        ) : query.trim().length >= 2 && !isSearching && !searchError ? (
          <p className="text-xs text-slate-600">
            No matching places found. Try another spelling or select a metro below.
          </p>
        ) : null}
      </div>

      <div className="space-y-2">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-600">
          Quick Indian Metro Presets
        </p>
        <div className="flex flex-wrap gap-2">
          {INDIAN_METROS.map((metro) => {
            const isSelected =
              location?.cityLabel === metro.cityLabel &&
              location?.lat === metro.lat &&
              location?.lon === metro.lon;
            return (
              <Button
                key={metro.cityLabel}
                variant={isSelected ? 'primary' : 'outline'}
                size="sm"
                onClick={() => handleSelectCity(metro)}
                aria-pressed={isSelected}
              >
                {metro.cityLabel}
              </Button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
