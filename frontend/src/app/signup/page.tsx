"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Lock, ShieldCheck } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { Button } from "@/components/ui/button";

export default function SignupPage() {
  const router = useRouter();
  const { register } = useAuth();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [error, setError] = useState("");
  const [confirmationMessage, setConfirmationMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setConfirmationMessage("");

    if (fullName.trim().length < 2) {
      setError("Please enter your full name.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Please enter a valid email address.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (!acceptedTerms) {
      setError("Please accept the Terms and Informational Disclaimer to continue.");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await register(fullName.trim(), email.trim(), password);
      if (result.requiresEmailConfirmation) {
        setConfirmationMessage(
          `Account created for ${email.trim()}. Please check your inbox and click the verification link before signing in.`
        );
        return;
      }
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create account.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-light-surface flex flex-col justify-between p-gutter-md md:p-gutter-xl">
      <header className="max-w-md w-full mx-auto flex items-center justify-between">
        <Link href="/" className="flex items-center gap-gutter-sm text-light-on-surface">
          <span className="w-7 h-7 rounded-full bg-light-primary text-light-on-primary inline-flex items-center justify-center">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
          </span>
          <span className="font-title text-title-md">Policy Reader</span>
        </Link>
        <Link href="/login" className="font-label text-label-md text-light-primary hover:underline">
          Sign in
        </Link>
      </header>

      <main className="max-w-md w-full mx-auto my-gutter-xl">
        <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl flex flex-col gap-gutter-lg">
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-mono text-mono-sm text-light-on-surface-variant uppercase">
              Understand Before You Accept
            </span>
            <h1 className="font-headline text-headline-md text-light-on-surface">
              Create your account
            </h1>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Start reviewing contracts, leases, and policies in your private workspace.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-md bg-light-error-container border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-error-container"
            >
              {error}
            </div>
          )}

          {confirmationMessage && (
            <div
              role="status"
              className="rounded-md bg-light-secondary-container border border-light-primary-container px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-secondary-container"
            >
              {confirmationMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md" noValidate>
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="signup-name" className="font-label text-label-md text-light-on-surface">
                Full name
              </label>
              <input
                id="signup-name"
                type="text"
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ananya Sharma"
                required
                className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
              />
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="signup-email" className="font-label text-label-md text-light-on-surface">
                Email address
              </label>
              <input
                id="signup-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                required
                className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
              />
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="signup-password" className="font-label text-label-md text-light-on-surface">
                Password
              </label>
              <div className="relative">
                <input
                  id="signup-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  required
                  className="w-full pl-gutter-md pr-10 py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-light-on-surface-variant"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="signup-confirm" className="font-label text-label-md text-light-on-surface">
                Confirm password
              </label>
              <input
                id="signup-confirm"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your password"
                required
                className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
              />
            </div>

            <label className="inline-flex items-start gap-gutter-sm cursor-pointer">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                className="mt-1 rounded-sm border-light-outline text-light-primary focus:ring-light-primary"
              />
              <span className="font-body text-body-sm text-light-on-surface-variant">
                I agree to the Terms of Use and understand that Policy Reader is an informational document-understanding tool, not legal advice.
              </span>
            </label>

            <Button type="submit" disabled={isSubmitting} className="w-full">
              {isSubmitting ? "Creating account..." : "Create account"}
            </Button>
          </form>
        </div>
      </main>

      <footer className="max-w-md w-full mx-auto flex items-center justify-center gap-gutter-xs text-light-on-surface-variant">
        <Lock className="w-3.5 h-3.5" aria-hidden="true" />
        <span className="font-body text-body-sm">
          Private document storage · One-click deletion
        </span>
      </footer>
    </div>
  );
}
