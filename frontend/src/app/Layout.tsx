import { useState, type ReactNode } from 'react';
import {
  Activity,
  BarChart3,
  CheckSquare,
  ChevronDown,
  Home,
  LogIn,
  MapPin,
  MessageSquare,
  User,
  Wind,
} from 'lucide-react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Toaster } from 'sonner';
import { LocationPicker } from '@/components/aqi/LocationPicker';
import { OfflineBanner } from '@/components/aqi/StateBanners';
import { getNAQIMeta } from '@/components/aqi/naqiMeta';
import { Badge } from '@/components/ui/Badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/Dialog';
import { useAuth } from '@/features/auth/AuthContext';
import { useLocationContext } from '@/features/location/LocationContext';
import type { NAQICategory } from '@/lib/types';

interface NavItem {
  to: string;
  label: string;
  icon: typeof Activity;
  end?: boolean;
}

const PRIMARY_NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Today', icon: Activity, end: true },
  { to: '/plan', label: 'Plan', icon: CheckSquare },
  { to: '/ask', label: 'Ask', icon: MessageSquare },
  { to: '/impact', label: 'Impact', icon: BarChart3 },
  { to: '/profile', label: 'Profile', icon: User },
];

interface LayoutProps {
  children: ReactNode;
  activeCategory?: NAQICategory;
}

export function Layout({
  children,
  activeCategory = 'Insufficient Data',
}: LayoutProps) {
  const { location, announcement } = useLocationContext();
  const { isAuthenticated, user } = useAuth();
  const routerLocation = useLocation();
  const [pickerOpen, setPickerOpen] = useState(false);

  const hazeClass = getNAQIMeta(activeCategory).hazeClass;
  const isHomeAirTab =
    routerLocation.pathname === '/plan' &&
    new URLSearchParams(routerLocation.search).get('tab') === 'home-air';

  return (
    <div className={`min-h-screen bg-[#F8FAFC] text-[#0F172A] ${hazeClass}`}>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[#0369A1] focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      {/* Desktop Fixed Left Sidebar (>= 1024px) */}
      <aside
        aria-label="Primary sidebar"
        className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-60 lg:flex-col lg:border-r lg:border-slate-200 lg:bg-white"
      >
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-200 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0369A1] text-white">
            <Wind className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <Link
              to="/"
              className="font-display text-base font-bold tracking-tight text-slate-900"
            >
              AirWise AI
            </Link>
            <p className="text-xs text-slate-600">Urban Air Intelligence</p>
          </div>
        </div>

        <nav aria-label="Primary" className="flex-1 space-y-1 p-3">
          {PRIMARY_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `flex min-h-[44px] items-center gap-3 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors duration-150 ${
                      isActive && !(item.to === '/plan' && isHomeAirTab)
                        ? 'bg-sky-50 text-[#0369A1] font-semibold'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                    }`
                  }
                >
                  <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>

                {item.to === '/plan' ? (
                  <Link
                    to="/plan?tab=home-air"
                    className={`mt-1 ml-6 flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 py-1.5 text-sm transition-colors duration-150 ${
                      isHomeAirTab
                        ? 'bg-sky-50 text-[#0369A1] font-semibold'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Home className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Home Air</span>
                  </Link>
                ) : null}
              </div>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4 text-xs text-slate-600 space-y-1">
          <p className="font-medium text-slate-800">CPCB NAQI Standards</p>
          <p>Modelled Copernicus CAMS telemetry — not a ground station reading.</p>
        </div>
      </aside>

      {/* Main Column */}
      <div className="lg:pl-60">
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
          <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-2 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-2.5 min-w-0">
              <Link
                to="/"
                className="flex items-center gap-2 lg:hidden font-display text-base font-bold text-slate-900 shrink-0"
              >
                <Wind className="h-5 w-5 text-[#0369A1]" aria-hidden="true" />
                <span>AirWise AI</span>
              </Link>

              <Dialog open={pickerOpen} onOpenChange={setPickerOpen}>
                <DialogTrigger asChild>
                  <button
                    type="button"
                    aria-label={
                      location
                        ? `${location.cityLabel} — change location`
                        : 'Choose city or location'
                    }
                    className="inline-flex min-h-[44px] max-w-[220px] sm:max-w-xs items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-900 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0369A1] cursor-pointer"
                  >
                    <MapPin
                      className="h-4 w-4 shrink-0 text-[#0369A1]"
                      aria-hidden="true"
                    />
                    <span className="truncate">
                      {location ? location.cityLabel : 'Choose city'}
                    </span>
                    <ChevronDown
                      className="h-4 w-4 shrink-0 text-slate-500"
                      aria-hidden="true"
                    />
                  </button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Select Location</DialogTitle>
                    <DialogDescription>
                      Search for an Indian city, use device geolocation, or pick a metro preset. Coordinates are rounded to 2 decimal places.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="mt-4">
                    <LocationPicker
                      compact
                      onSelected={() => setPickerOpen(false)}
                    />
                  </div>
                </DialogContent>
              </Dialog>

              <Badge variant="info" className="hidden sm:inline-flex shrink-0">
                Modelled (CAMS)
              </Badge>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {isAuthenticated ? (
                <Link
                  to="/profile"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-900 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0369A1]"
                >
                  <User className="h-4 w-4 text-[#0369A1]" aria-hidden="true" />
                  <span className="hidden sm:inline max-w-[140px] truncate">
                    {user?.email ?? 'Signed in'}
                  </span>
                  <span className="sm:hidden">Account</span>
                </Link>
              ) : (
                <Link
                  to="/auth"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#0369A1] px-3.5 py-2 text-xs sm:text-sm font-medium text-white hover:bg-[#075985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0369A1]"
                >
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  <span>Sign in</span>
                </Link>
              )}
            </div>
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto max-w-[1280px] px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:pb-10 focus:outline-none"
        >
          <OfflineBanner />
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (< 1024px) */}
      <nav
        aria-label="Primary mobile"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white lg:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {PRIMARY_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex min-h-[52px] min-w-[44px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-xs font-medium transition-colors duration-150 ${
                    isActive
                      ? 'text-[#0369A1] font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`
                }
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>

      <Toaster position="top-right" richColors />
    </div>
  );
}
