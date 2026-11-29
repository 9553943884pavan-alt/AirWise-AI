import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { axe } from 'vitest-axe';
import { AuthProvider } from '@/features/auth/AuthContext';
import { LocationProvider } from '@/features/location/LocationContext';
import { createAppQueryClient } from '@/lib/query';
import { Impact } from '@/routes/Impact';

describe('Impact Route', () => {
  it('separates Personal Exposure from Environmental Emissions and renders Estimate badge with 0 axe violations', async () => {
    const qc = createAppQueryClient();
    const { container } = render(
      <QueryClientProvider client={qc}>
        <AuthProvider initialAccessToken="test-jwt">
          <LocationProvider
            initialLocation={{ lat: 28.61, lon: 77.21, cityLabel: 'Delhi' }}
          >
            <MemoryRouter>
              <Impact />
            </MemoryRouter>
          </LocationProvider>
        </AuthProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Your Personal Exposure')).toBeInTheDocument();
    });

    expect(
      screen.getByText('Environmental Emissions You Avoid'),
    ).toBeInTheDocument();
    expect(screen.getByText('Estimate — assumptions shown')).toBeInTheDocument();
    expect(screen.getByText(/-79% inhaled PM2\.5/i)).toBeInTheDocument();
    expect(screen.getByText(/0\.35 kg CO₂e avoided/i)).toBeInTheDocument();

    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });
});
