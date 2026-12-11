"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Lock, ShieldAlert, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useAuth } from "@/contexts/auth-context";
import { deleteUserAccount } from "@/lib/api";
import type { ExplanationLanguage } from "@/types/policy-reader";

export default function SettingsPage() {
  const router = useRouter();
  const { user, session, updateProfile, logout } = useAuth();
  const [preferredLanguage, setPreferredLanguage] = useState<ExplanationLanguage>("en");
  const [retentionDays, setRetentionDays] = useState<number>(90);
  const [themePreference, setThemePreference] = useState<"light" | "dark">("light");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsFeedback, setPrefsFeedback] = useState<{ type: "success" | "error"; msg: string } | null>(
    null
  );
  const [pwFeedback, setPwFeedback] = useState<{ type: "success" | "error"; msg: string } | null>(
    null
  );
  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);

  useEffect(() => {
    if (user) {
      setPreferredLanguage(user.preferredLanguage);
      setRetentionDays(user.retentionDays);
      setThemePreference(user.themePreference);
    }
  }, [user]);

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPrefs(true);
    setPrefsFeedback(null);
    try {
      await updateProfile({
        preferredLanguage,
        retentionDays,
        themePreference,
      });
      setPrefsFeedback({
        type: "success",
        msg: "Preferences confirmed and saved.",
      });
    } catch (err) {
      setPrefsFeedback({
        type: "error",
        msg: err instanceof Error ? err.message : "Could not save preferences.",
      });
    } finally {
      setSavingPrefs(false);
    }
  };

  const handlePasswordChange = (e: React.FormEvent) => {
    e.preventDefault();
    setPwFeedback(null);
    if (!currentPassword || newPassword.length < 8) {
      setPwFeedback({
        type: "error",
        msg: "Enter your current password and a new password of at least 8 characters.",
      });
      return;
    }
    setPwFeedback({
      type: "error",
      msg: "Password rotation requires a live Supabase Auth / FastAPI session.",
    });
  };

  const handleDeleteAccount = async () => {
    await deleteUserAccount(session?.accessToken);
    await logout();
    router.push("/");
  };

  return (
    <AppShell
      title="Application Settings"
      subtitle="Manage explanation language, document retention, security, and interface preferences."
      breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Settings" }]}
    >
      <main className="flex-1 p-gutter-md md:p-gutter-lg flex flex-col gap-gutter-lg max-w-4xl w-full">
        {/* Preferences & Privacy Retention Form */}
        <form
          onSubmit={handleSavePreferences}
          className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md"
        >
          <div className="border-b border-light-outline-variant pb-gutter-sm">
            <h2 className="font-title text-title-lg text-light-on-surface">
              Preferences &amp; Document Retention
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Control default clause explanation language, retention period, and interface theme.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="pref-lang" className="font-label text-label-md text-light-on-surface">
                Preferred explanation language
              </label>
              <select
                id="pref-lang"
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value as ExplanationLanguage)}
                className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-body-md text-light-on-surface"
              >
                <option value="en">Simple English</option>
                <option value="hi">Hindi (हिन्दी)</option>
                <option value="gu">Gujarati (ગુજરાતી)</option>
              </select>
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="pref-retention" className="font-label text-label-md text-light-on-surface">
                Document retention preference
              </label>
              <select
                id="pref-retention"
                value={retentionDays}
                onChange={(e) => setRetentionDays(Number(e.target.value))}
                className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-body-md text-light-on-surface"
              >
                <option value={30}>Auto-delete after 30 days</option>
                <option value={90}>Auto-delete after 90 days</option>
                <option value={365}>Retain for 1 year</option>
                <option value={0}>Keep until manually deleted</option>
              </select>
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="pref-theme" className="font-label text-label-md text-light-on-surface">
                Interface theme
              </label>
              <select
                id="pref-theme"
                value={themePreference}
                onChange={(e) => setThemePreference(e.target.value as "light" | "dark")}
                className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-body-md text-light-on-surface"
              >
                <option value="light">Alabaster Paper (Light)</option>
                <option value="dark">Deep Charcoal (Dark)</option>
              </select>
            </div>
          </div>

          {prefsFeedback && (
            <div
              role="status"
              className={`rounded-md px-gutter-md py-gutter-sm font-body text-body-sm flex items-center gap-gutter-xs ${
                prefsFeedback.type === "success"
                  ? "bg-success-container text-on-success-container"
                  : "bg-light-error-container text-light-on-error-container"
              }`}
            >
              {prefsFeedback.type === "success" && (
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>{prefsFeedback.msg}</span>
            </div>
          )}

          <div className="flex justify-end">
            <Button type="submit" disabled={savingPrefs}>
              {savingPrefs ? "Saving..." : "Save Preferences"}
            </Button>
          </div>
        </form>

        {/* Security & Password */}
        <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
          <div className="border-b border-light-outline-variant pb-gutter-sm flex items-center justify-between flex-wrap gap-gutter-sm">
            <div>
              <h2 className="font-title text-title-lg text-light-on-surface">
                Security &amp; Session
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Active session for {user?.email}
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={async () => {
                await logout();
                router.push("/login");
              }}
            >
              Sign out
            </Button>
          </div>

          <form onSubmit={handlePasswordChange} className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="sec-curr-pw" className="font-label text-label-md text-light-on-surface">
                Current password
              </label>
              <input
                id="sec-curr-pw"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-body-md"
              />
            </div>
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="sec-new-pw" className="font-label text-label-md text-light-on-surface">
                New password
              </label>
              <input
                id="sec-new-pw"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-body-md"
              />
            </div>
            <div className="md:col-span-2 flex items-center justify-between flex-wrap gap-gutter-sm">
              {pwFeedback ? (
                <span className="font-body text-body-sm text-light-error">{pwFeedback.msg}</span>
              ) : (
                <span className="font-body text-body-sm text-light-on-surface-variant flex items-center gap-gutter-xs">
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  Managed via Supabase Auth when connected
                </span>
              )}
              <Button type="submit" variant="outline" size="sm">
                Update Password
              </Button>
            </div>
          </form>
        </section>

        {/* Privacy & Account Deletion */}
        <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-start justify-between flex-wrap gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs max-w-xl">
              <h2 className="font-title text-title-lg text-light-on-surface">
                Data &amp; Account Deletion
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Manage individual files in{" "}
                <Link href="/documents" className="text-light-primary underline">
                  My Documents
                </Link>
                , or permanently delete your entire account and all associated files, embeddings, and chat records.
              </p>
            </div>
            <Button variant="softDanger" size="sm" onClick={() => setDeleteAccountOpen(true)}>
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              <span>Delete Account</span>
            </Button>
          </div>
        </section>
      </main>

      <Dialog
        open={deleteAccountOpen}
        onClose={() => setDeleteAccountOpen(false)}
        title="Delete Policy Reader Account"
        description="This permanently erases your workspace."
      >
        <div className="flex flex-col gap-gutter-md">
          <div className="rounded-md bg-light-error-container p-gutter-md flex items-start gap-gutter-sm">
            <ShieldAlert className="w-5 h-5 text-light-on-error-container shrink-0" aria-hidden="true" />
            <p className="font-body text-body-sm text-light-on-error-container">
              All uploaded documents, extracted text, analysis findings, and chat conversations will be permanently deleted.
            </p>
          </div>
          <div className="flex justify-end gap-gutter-sm">
            <Button variant="outline" onClick={() => setDeleteAccountOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDeleteAccount}>
              Confirm Account Deletion
            </Button>
          </div>
        </div>
      </Dialog>
    </AppShell>
  );
}
