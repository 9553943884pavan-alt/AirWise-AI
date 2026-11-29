import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import { useAuth } from '@/features/auth/AuthContext';

type AuthMode = 'signin' | 'signup' | 'reset';

export function Auth() {
  const navigate = useNavigate();
  const { authConfigured, signIn, signUp, resetPassword } = useAuth();

  const [mode, setMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (!email.trim()) {
      setErrorMsg('Please enter your email address.');
      return;
    }

    if (mode !== 'reset' && password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'signin') {
        const res = await signIn(email, password);
        if (res.error) {
          setErrorMsg(res.error);
          return;
        }
        toast.success('Signed in to AirWise AI.');
        navigate('/');
      } else if (mode === 'signup') {
        const res = await signUp(email, password);
        if (res.error) {
          setErrorMsg(res.error);
          return;
        }
        if (res.needsEmailConfirmation) {
          setInfoMsg(
            'Account created! Please check your email inbox and click the confirmation link before signing in.',
          );
        } else {
          toast.success('Account created and signed in.');
          navigate('/');
        }
      } else {
        const res = await resetPassword(email);
        if (res.error) {
          setErrorMsg(res.error);
          return;
        }
        setInfoMsg(
          'If an account matches that email, a password reset link has been sent.',
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Account Access
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Sign in to sync your household profile, daily checklist, saved guidance, and Ask assistant queries.
        </p>
      </div>

      {!authConfigured ? (
        <Alert variant="warning">
          <div>
            <AlertTitle>Supabase auth not configured in this environment</AlertTitle>
            <AlertDescription className="mt-1">
              You can still explore all telemetry, routine plans, and Home Air guidance in Guest Mode.
            </AlertDescription>
          </div>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <Tabs
            value={mode}
            onValueChange={(val) => {
              setMode(val as AuthMode);
              setErrorMsg(null);
              setInfoMsg(null);
            }}
          >
            <TabsList className="w-full grid grid-cols-3">
              <TabsTrigger value="signin">Sign In</TabsTrigger>
              <TabsTrigger value="signup">Sign Up</TabsTrigger>
              <TabsTrigger value="reset">Reset</TabsTrigger>
            </TabsList>
          </Tabs>
          <CardTitle className="pt-2">
            {mode === 'signin'
              ? 'Sign in with email'
              : mode === 'signup'
                ? 'Create an AirWise AI account'
                : 'Reset your password'}
          </CardTitle>
          <CardDescription>
            {mode === 'signin'
              ? 'Enter your registered email and password.'
              : mode === 'signup'
                ? 'We will send a confirmation link if email verification is enabled.'
                : 'Receive a password recovery email.'}
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <label
                htmlFor="auth-email"
                className="block text-sm font-medium text-slate-900"
              >
                Email address
              </label>
              <Input
                id="auth-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                aria-invalid={errorMsg !== null && !email.trim()}
              />
            </div>

            {mode !== 'reset' ? (
              <div className="space-y-1.5">
                <label
                  htmlFor="auth-password"
                  className="block text-sm font-medium text-slate-900"
                >
                  Password
                </label>
                <Input
                  id="auth-password"
                  type="password"
                  autoComplete={
                    mode === 'signin' ? 'current-password' : 'new-password'
                  }
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                />
              </div>
            ) : null}

            {errorMsg ? (
              <Alert variant="destructive" role="alert">
                <AlertDescription>{errorMsg}</AlertDescription>
              </Alert>
            ) : null}

            {infoMsg ? (
              <Alert variant="success" role="status">
                <AlertDescription>{infoMsg}</AlertDescription>
              </Alert>
            ) : null}

            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting
                ? 'Please wait…'
                : mode === 'signin'
                  ? 'Sign In'
                  : mode === 'signup'
                    ? 'Create Account'
                    : 'Send Reset Link'}
            </Button>
          </form>

          <div className="mt-4 border-t border-slate-200 pt-4 text-center">
            <Link
              to="/"
              className="inline-flex min-h-[44px] items-center justify-center text-sm font-medium text-[#0369A1] hover:underline"
            >
              Continue as Guest to Today&apos;s Air
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
