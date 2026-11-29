import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { axe } from 'vitest-axe';
import { Layout } from '@/app/Layout';
import { AuthProvider } from '@/features/auth/AuthContext';
import { LocationProvider } from '@/features/location/LocationContext';
import { createAppQueryClient } from '@/lib/query';
import { Today } from '@/routes/Today';

describe('Navigation, Landmarks & Offline Resilience', () => {
  it('renders skip link, semantic landmarks, primary 5-tab links, and passes axe check', async () => {
    const qc = createAppQueryClient();
    const { container } = render(
      <QueryClientProvider client={qc}>
        <AuthProvider>
          <LocationProvider
            initialLocation={{ lat: 28.61, lon: 77.21, cityLabel: 'Delhi' }}
          >
            <MemoryRouter>
              <Layout activeCategory="Poor">
                <Today />
              </Layout>
            </MemoryRouter>
          </LocationProvider>
        </AuthProvider>
      </QueryClientProvider>,
    );

    expect(
      screen.getByRole('link', { name: 'Skip to main content' }),
    ).toHaveAttribute('href', '#main-content');
    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main-content');
    expect(
      screen.getByRole('navigation', { name: 'Primary' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('navigation', { name: 'Primary mobile' }),
    ).toBeInTheDocument();

    await waitFor(
      () => {
        expect(screen.getByText('Today in Delhi')).toBeInTheDocument();
        expect(screen.getByText('248')).toBeInTheDocument();
      },
      { timeout: 4000 },
    );

    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it('displays offline banner when browser goes offline', async () => {
    const qc = createAppQueryClient();
    render(
      <QueryClientProvider client={qc}>
        <AuthProvider>
          <LocationProvider
            initialLocation={{ lat: 28.61, lon: 77.21, cityLabel: 'Delhi' }}
          >
            <MemoryRouter>
              <Layout>
                <Today />
              </Layout>
            </MemoryRouter>
          </LocationProvider>
        </AuthProvider>
      </QueryClientProvider>,
    );

    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: false,
    });
    fireEvent(window, new Event('offline'));

    await waitFor(() => {
      expect(screen.getByText('You are currently offline')).toBeInTheDocument();
    });

    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: true,
    });
    fireEvent(window, new Event('online'));
  });
});
