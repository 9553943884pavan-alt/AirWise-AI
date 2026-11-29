import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { axe } from 'vitest-axe';
import { AuthProvider } from '@/features/auth/AuthContext';
import { LocationProvider } from '@/features/location/LocationContext';
import { createAppQueryClient } from '@/lib/query';
import { Ask } from '@/routes/Ask';
import { EXAMPLE_CHAT_GEMINI, server } from '@/test/mswServer';

function renderAsk() {
  const qc = createAppQueryClient();
  return render(
    <QueryClientProvider client={qc}>
      <AuthProvider initialAccessToken="test-jwt" initialUserEmail="a@b.com">
        <LocationProvider
          initialLocation={{ lat: 28.61, lon: 77.21, cityLabel: 'Delhi' }}
        >
          <MemoryRouter>
            <Ask />
          </MemoryRouter>
        </LocationProvider>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('Ask Assistant Route', () => {
  it('renders medical disclaimer, displays Gemini badge, and renders text safely without HTML injection', async () => {
    server.use(
      http.post('/api/v1/assistant/chat', () =>
        HttpResponse.json({
          ...EXAMPLE_CHAT_GEMINI,
          summary: '<script>alert("xss")</script> Safe plain text summary.',
        }),
      ),
    );

    const user = userEvent.setup();
    const { container } = renderAsk();

    expect(screen.getByText('Medical Disclaimer')).toBeInTheDocument();

    const input = screen.getByLabelText(
      /Ask about outdoor timing, commute, masks, or indoor air/i,
    );
    await user.type(input, 'Should I go for a walk now?');
    await user.click(screen.getByRole('button', { name: 'Ask' }));

    await waitFor(() => {
      expect(screen.getByText('Gemini')).toBeInTheDocument();
    });

    expect(
      screen.getByText('<script>alert("xss")</script> Safe plain text summary.'),
    ).toBeInTheDocument();
    expect(container.querySelector('script')).toBeNull();

    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it('displays Rules Fallback badge when Gemini falls back to deterministic rules', async () => {
    server.use(
      http.post('/api/v1/assistant/chat', () =>
        HttpResponse.json({
          ...EXAMPLE_CHAT_GEMINI,
          source: 'rules_fallback',
        }),
      ),
    );

    const user = userEvent.setup();
    renderAsk();

    await user.click(
      screen.getByRole('button', {
        name: 'Is it safe for an outdoor walk right now?',
      }),
    );

    await waitFor(() => {
      expect(screen.getByText('Rules Fallback')).toBeInTheDocument();
    });
    expect(
      screen.getByText(/verified CPCB\/WHO deterministic rules/i),
    ).toBeInTheDocument();
  });
});
