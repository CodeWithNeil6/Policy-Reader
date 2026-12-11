"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, LogOut, ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/auth-context";
import { formatDateShort, getInitials } from "@/lib/utils";

export default function ProfilePage() {
  const router = useRouter();
  const { user, updateProfile, logout } = useAuth();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; msg: string } | null>(null);

  useEffect(() => {
    if (user) {
      setFullName(user.fullName);
      setEmail(user.email);
      setAvatarUrl(user.avatarUrl ?? "");
    }
  }, [user]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (fullName.trim().length < 2) {
      setFeedback({ type: "error", msg: "Full name must be at least 2 characters." });
      return;
    }
    setSaving(true);
    try {
      await updateProfile({
        fullName: fullName.trim(),
        avatarUrl: avatarUrl.trim() || undefined,
      });
      setFeedback({ type: "success", msg: "Profile changes confirmed and saved." });
    } catch (err) {
      setFeedback({
        type: "error",
        msg: err instanceof Error ? err.message : "Failed to save profile.",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      title="User Profile"
      subtitle="Manage your Policy Reader identity and workspace details."
      breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Profile" }]}
    >
      <main className="flex-1 p-gutter-md md:p-gutter-lg flex flex-col gap-gutter-lg max-w-3xl w-full">
        <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-md">
            <div className="w-14 h-14 rounded-full bg-light-primary text-light-on-primary inline-flex items-center justify-center font-headline text-headline-md shrink-0 overflow-hidden">
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={avatarUrl} alt={fullName} className="w-full h-full object-cover" />
              ) : (
                getInitials(fullName || user?.fullName || "PR")
              )}
            </div>
            <div className="flex flex-col gap-gutter-xs">
              <div className="flex items-center gap-gutter-sm flex-wrap">
                <h2 className="font-title text-title-lg text-light-on-surface">
                  {user?.fullName}
                </h2>
                <Badge variant={user?.emailVerified ? "success" : "warning"}>
                  <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{user?.emailVerified ? "Verified Email" : "Unverified"}</span>
                </Badge>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant">{user?.email}</p>
              <span className="font-mono text-mono-sm text-light-on-surface-variant">
                MEMBER SINCE {formatDateShort(user?.createdAt)}
              </span>
            </div>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              await logout();
              router.push("/login");
            }}
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>Sign out</span>
          </Button>
        </section>

        <form
          onSubmit={handleSave}
          className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md"
        >
          <h3 className="font-title text-title-md text-light-on-surface border-b border-light-outline-variant pb-gutter-sm">
            Profile Details
          </h3>

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="profile-name" className="font-label text-label-md text-light-on-surface">
              Full name
            </label>
            <input
              id="profile-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-body-md text-light-on-surface"
            />
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="profile-email" className="font-label text-label-md text-light-on-surface">
              Email address
            </label>
            <input
              id="profile-email"
              type="email"
              value={email}
              disabled
              className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-md text-light-on-surface-variant cursor-not-allowed"
            />
            <span className="font-body text-body-sm text-light-on-surface-variant">
              Email changes are verified through Supabase Auth.
            </span>
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="profile-avatar" className="font-label text-label-md text-light-on-surface">
              Profile picture URL (optional)
            </label>
            <input
              id="profile-avatar"
              type="url"
              value={avatarUrl}
              onChange={(e) => setAvatarUrl(e.target.value)}
              placeholder="https://..."
              className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-body-md text-light-on-surface"
            />
          </div>

          {feedback && (
            <div
              role="status"
              className={`rounded-md px-gutter-md py-gutter-sm font-body text-body-sm flex items-center gap-gutter-xs ${
                feedback.type === "success"
                  ? "bg-success-container text-on-success-container"
                  : "bg-light-error-container text-light-on-error-container"
              }`}
            >
              {feedback.type === "success" && (
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>{feedback.msg}</span>
            </div>
          )}

          <div className="flex justify-end">
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        </form>
      </main>
    </AppShell>
  );
}
