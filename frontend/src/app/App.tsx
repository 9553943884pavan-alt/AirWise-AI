import { Suspense, lazy } from 'react';
import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from '@/app/Layout';
import { AuthProvider } from '@/features/auth/AuthContext';
import {
  LocationProvider,
  useLocationContext,
} from '@/features/location/LocationContext';
import { fetchAirQuality } from '@/lib/api';
import { queryClient } from '@/lib/query';
import { Today } from '@/routes/Today';

const Ask = lazy(() =>
  import('@/routes/Ask').then((m) => ({ default: m.Ask })),
);
const Auth = lazy(() =>
  import('@/routes/Auth').then((m) => ({ default: m.Auth })),
);
const Impact = lazy(() =>
  import('@/routes/Impact').then((m) => ({ default: m.Impact })),
);
const LandingOnboarding = lazy(() =>
  import('@/routes/LandingOnboarding').then((m) => ({
    default: m.LandingOnboarding,
  })),
);
const Plan = lazy(() =>
  import('@/routes/Plan').then((m) => ({ default: m.Plan })),
);
const Profile = lazy(() =>
  import('@/routes/Profile').then((m) => ({ default: m.Profile })),
);

function AppShell() {
  const { location } = useLocationContext();

  const airQuery = useQuery({
    queryKey: ['air-quality', location?.lat, location?.lon],
    queryFn: ({ signal }) =>
      fetchAirQuality(location!.lat, location!.lon, signal),
    enabled: Boolean(location),
  });

  return (
    <Layout activeCategory={airQuery.data?.naqi.category}>
      <Suspense
        fallback={
          <div className="p-8 text-sm text-muted-foreground" role="status">
            Loading view...
          </div>
        }
      >
        <Routes>
          <Route path="/" element={<Today />} />
          <Route path="/onboarding" element={<LandingOnboarding />} />
          <Route path="/auth" element={<Auth />} />
          <Route path="/plan" element={<Plan />} />
          <Route path="/ask" element={<Ask />} />
          <Route path="/impact" element={<Impact />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </Layout>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <LocationProvider>
          <BrowserRouter>
            <AppShell />
          </BrowserRouter>
        </LocationProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
