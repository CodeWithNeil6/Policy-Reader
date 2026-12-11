"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, ShieldCheck } from "lucide-react";
import { requestPasswordReset } from "@/lib/api";
import { Button } from "@/components/ui/button";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccessMessage("");

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Please enter a valid email address.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await requestPasswordReset(email.trim());
      setSuccessMessage(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send recovery email.");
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
          Back to sign in
        </Link>
      </header>

      <main className="max-w-md w-full mx-auto my-gutter-xl">
        <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl flex flex-col gap-gutter-lg">
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-mono text-mono-sm text-light-on-surface-variant uppercase">
              Password Recovery
            </span>
            <h1 className="font-headline text-headline-md text-light-on-surface">
              Reset your password
            </h1>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Enter the email address associated with your Policy Reader account and we will send recovery instructions.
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

          {successMessage ? (
            <div className="rounded-md bg-success-container border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm text-on-success-container">
                <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span className="font-title text-title-md">Recovery instructions sent</span>
              </div>
              <p className="font-body text-body-sm text-on-success-container">
                {successMessage}
              </p>
              <Link
                href="/login"
                className="inline-flex items-center gap-gutter-xs font-label text-label-md text-on-success-container underline pt-gutter-xs"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                Return to Sign in
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md" noValidate>
              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="reset-email" className="font-label text-label-md text-light-on-surface">
                  Email address
                </label>
                <input
                  id="reset-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  required
                  className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
                />
              </div>

              <Button type="submit" disabled={isSubmitting} className="w-full">
                {isSubmitting ? "Sending link..." : "Send reset link"}
              </Button>
            </form>
          )}
        </div>
      </main>

      <div />
    </div>
  );
}
