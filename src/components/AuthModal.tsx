import React, { useState } from 'react';
import { X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { User } from '../types/shokh';

export const AuthModal: React.FC = () => {
  const { authModalOpen, setAuthModalOpen, authInitialMode, setSession, apiFetch, notify } = useStore();
  const [mode, setMode] = useState<'login' | 'register' | 'forgot' | 'reset'>(authInitialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [resetPreview, setResetPreview] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!authModalOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const res = await apiFetch<{ token: string; user: User }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setSession(res.token, res.user);
        setAuthModalOpen(false);
        notify(`Welcome back, ${res.user.name}`, 'success');
      } else if (mode === 'register') {
        const res = await apiFetch<{ token: string; user: User; verificationHint?: string }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({ name, email, phone, password }),
        });
        setSession(res.token, res.user);
        setAuthModalOpen(false);
        notify(
          res.verificationHint
            ? `Account created! Verification code: ${res.verificationHint}`
            : 'Account created on SHOKH',
          'success'
        );
      } else if (mode === 'forgot') {
        const res = await apiFetch<{ message: string; resetTokenPreview?: string }>('/api/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({ email }),
        });
        if (res.resetTokenPreview) setResetPreview(res.resetTokenPreview);
        setMode('reset');
        notify(res.message, 'info');
      } else if (mode === 'reset') {
        await apiFetch('/api/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({ email, token: resetToken, newPassword: password }),
        });
        setMode('login');
        notify('Password updated. Sign in with your new password.', 'success');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 no-print">
      <div className="fixed inset-0 bg-[#081C15]/50 backdrop-blur-[2px]" onClick={() => setAuthModalOpen(false)} />
      <div className="relative z-10 w-full max-w-md bg-white rounded-2xl border border-[#DFE4DF] shadow-2xl p-6 sm:p-8">
        <button
          type="button"
          onClick={() => setAuthModalOpen(false)}
          aria-label="Close modal"
          className="absolute top-4 right-4 p-1.5 text-[#5A6C64] hover:text-[#10201A]"
        >
          <X className="w-5 h-5" />
        </button>

        <p className="text-xs font-semibold tracking-[0.18em] text-[#C8102E] uppercase">SHOKH ACCOUNT</p>
        <h2 className="mt-1 text-2xl font-bold text-[#10201A]">
          {mode === 'login' && 'Sign in to your account'}
          {mode === 'register' && 'Create your SHOKH account'}
          {mode === 'forgot' && 'Reset your password'}
          {mode === 'reset' && 'Set a new password'}
        </h2>

        <div className="mt-4 flex gap-2 border-b border-[#DFE4DF] pb-3 text-xs">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
              mode === 'login' ? 'bg-[#006A4E] text-white' : 'text-[#5A6C64] hover:text-[#10201A]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError('');
            }}
            className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
              mode === 'register' ? 'bg-[#006A4E] text-white' : 'text-[#5A6C64] hover:text-[#10201A]'
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>}
          {resetPreview && mode === 'reset' && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
              Reset code generated: <span className="font-mono-num font-bold">{resetPreview}</span>
            </div>
          )}

          {mode === 'register' && (
            <div>
              <label className="block text-xs font-medium text-[#2D3F38] mb-1">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ariful Islam"
                className="w-full px-3.5 py-2.5 border border-[#DFE4DF] rounded-lg text-sm focus:outline-none focus:border-[#006A4E]"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#2D3F38] mb-1">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full px-3.5 py-2.5 border border-[#DFE4DF] rounded-lg text-sm focus:outline-none focus:border-[#006A4E]"
            />
          </div>

          {mode === 'register' && (
            <div>
              <label className="block text-xs font-medium text-[#2D3F38] mb-1">Bangladesh Phone</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+88016XXXXXXXX"
                className="w-full px-3.5 py-2.5 border border-[#DFE4DF] rounded-lg text-sm focus:outline-none focus:border-[#006A4E]"
              />
            </div>
          )}

          {mode === 'reset' && (
            <div>
              <label className="block text-xs font-medium text-[#2D3F38] mb-1">Reset Token</label>
              <input
                type="text"
                required
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
                placeholder="Enter reset token"
                className="w-full px-3.5 py-2.5 border border-[#DFE4DF] rounded-lg text-sm font-mono-num focus:outline-none focus:border-[#006A4E]"
              />
            </div>
          )}

          {mode !== 'forgot' && (
            <div>
              <label className="block text-xs font-medium text-[#2D3F38] mb-1">
                {mode === 'reset' ? 'New Password' : 'Password'}
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full px-3.5 py-2.5 border border-[#DFE4DF] rounded-lg text-sm focus:outline-none focus:border-[#006A4E]"
              />
            </div>
          )}

          {mode === 'login' && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setMode('forgot')}
                className="text-xs text-[#5A6C64] hover:text-[#006A4E]"
              >
                Forgot password?
              </button>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-lg bg-[#006A4E] text-white text-sm font-medium hover:bg-[#C8102E] transition-colors disabled:opacity-60"
          >
            {submitting
              ? 'Please wait...'
              : mode === 'login'
                ? 'Sign In'
                : mode === 'register'
                  ? 'Create Account'
                  : mode === 'forgot'
                    ? 'Send Reset Token'
                    : 'Update Password'}
          </button>
        </form>
      </div>
    </div>
  );
};
