import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { getSupabaseClient, safeSignOut } from '@/lib/supabase';

export interface AuthResult {
  error: string | null;
}

export interface SignUpResult {
  needsEmailConfirmation: boolean;
  error: string | null;
}

export interface AuthContextValue {
  user: User | null;
  session: Session | null;
  accessToken: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  authConfigured: boolean;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signUp: (email: string, password: string) => Promise<SignUpResult>;
  resetPassword: (email: string) => Promise<AuthResult>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

interface AuthProviderProps {
  children: ReactNode;
  initialAccessToken?: string | null;
  initialUserEmail?: string | null;
}

export function AuthProvider({
  children,
  initialAccessToken = null,
  initialUserEmail = null,
}: AuthProviderProps) {
  const [session, setSession] = useState<Session | null>(() => {
    if (!initialAccessToken) return null;
    return {
      access_token: initialAccessToken,
      refresh_token: '',
      expires_in: 3600,
      token_type: 'bearer',
      user: {
        id: 'test-user-id',
        aud: 'authenticated',
        role: 'authenticated',
        email: initialUserEmail ?? 'user@example.com',
        app_metadata: {},
        user_metadata: {},
        created_at: new Date().toISOString(),
      },
    } as Session;
  });
  const [isLoading, setIsLoading] = useState<boolean>(!initialAccessToken);
  const [authConfigured, setAuthConfigured] = useState<boolean>(
    Boolean(initialAccessToken),
  );

  useEffect(() => {
    if (initialAccessToken) {
      setIsLoading(false);
      setAuthConfigured(true);
      return;
    }

    let mounted = true;
    let unsubscribe: (() => void) | undefined;

    async function initAuth() {
      const client = await getSupabaseClient();
      if (!mounted) return;

      if (!client) {
        setAuthConfigured(false);
        setIsLoading(false);
        return;
      }

      setAuthConfigured(true);
      try {
        const { data } = await client.auth.getSession();
        if (mounted) {
          setSession(data.session ?? null);
        }
      } catch {
        if (mounted) {
          setSession(null);
        }
      } finally {
        if (mounted) {
          setIsLoading(false);
        }
      }

      const { data: subscriptionData } = client.auth.onAuthStateChange(
        (_event, nextSession) => {
          if (mounted) {
            setSession(nextSession ?? null);
          }
        },
      );
      unsubscribe = () => subscriptionData.subscription.unsubscribe();
    }

    void initAuth();

    return () => {
      mounted = false;
      unsubscribe?.();
    };
  }, [initialAccessToken]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<AuthResult> => {
      const client = await getSupabaseClient();
      if (!client) {
        return {
          error:
            'Authentication service is not configured yet. You can continue using AirWise AI in Guest Mode.',
        };
      }
      const { error } = await client.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      return { error: error ? error.message : null };
    },
    [],
  );

  const signUp = useCallback(
    async (email: string, password: string): Promise<SignUpResult> => {
      const client = await getSupabaseClient();
      if (!client) {
        return {
          needsEmailConfirmation: false,
          error:
            'Authentication service is not configured yet. You can continue using AirWise AI in Guest Mode.',
        };
      }
      const { data, error } = await client.auth.signUp({
        email: email.trim(),
        password,
      });
      if (error) {
        return { needsEmailConfirmation: false, error: error.message };
      }
      return {
        needsEmailConfirmation: data.session === null,
        error: null,
      };
    },
    [],
  );

  const resetPassword = useCallback(
    async (email: string): Promise<AuthResult> => {
      const client = await getSupabaseClient();
      if (!client) {
        return {
          error: 'Authentication service is not configured yet.',
        };
      }
      const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/auth`,
      });
      return { error: error ? error.message : null };
    },
    [],
  );

  const signOut = useCallback(async (): Promise<void> => {
    await safeSignOut();
    setSession(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      session,
      accessToken: session?.access_token ?? null,
      isAuthenticated: Boolean(session?.access_token),
      isLoading,
      authConfigured,
      signIn,
      signUp,
      resetPassword,
      signOut,
    }),
    [session, isLoading, authConfigured, signIn, signUp, resetPassword, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
