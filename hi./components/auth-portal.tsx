"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BrandLogo } from "@/components/brand-logo";

export interface AuthUser {
  id: string;
  username: string | null;
  name: string;
  email: string;
  phoneNumber: string;
  avatarUrl?: string | null;
}

type AuthMode = "login" | "signup" | "reset";
type AuthStep = "details" | "otp";

interface AuthPortalProps {
  initialMode?: AuthMode;
  initialUser?: AuthUser | null;
  onModeChange?: (mode: AuthMode) => void;
}

function PasswordInput({
  id,
  name,
  value,
  onChange,
  placeholder,
  autoComplete,
  minLength,
}: {
  id: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoComplete?: string;
  minLength?: number;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <input
        id={id}
        name={name}
        type={visible ? "text" : "password"}
        required
        minLength={minLength}
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder ?? "••••••••"}
        className="w-full rounded-xl border border-[#D2D4E8] bg-white px-4 py-3 pr-16 text-sm text-[#231F54] outline-none transition placeholder:text-[#8E90A8] focus:border-[#433E9E] focus:ring-2 focus:ring-[#433E9E]/15"
      />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        className="absolute top-1/2 right-3 -translate-y-1/2 text-xs font-medium text-[#6B6E8A] transition hover:text-[#433E9E]"
      >
        {visible ? "Hide" : "Show"}
      </button>
    </div>
  );
}

export function AuthPortal({
  initialMode = "login",
  initialUser = null,
  onModeChange,
}: AuthPortalProps) {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [step, setStep] = useState<AuthStep>("details");
  const [user, setUser] = useState<AuthUser | null>(initialUser);

  // Form fields
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [number, setNumber] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [otp, setOtp] = useState("");
  const [otpTargetHint, setOtpTargetHint] = useState<string | null>(null);

  // UI feedback
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode);
    onModeChange?.(nextMode);
    setStep("details");
    setOtp("");
    setOtpTargetHint(null);
    setPassword("");
    setNewPassword("");
    setConfirmNewPassword("");
    setError(null);
    setNotice(null);
  }

  async function postJson<T>(url: string, body: Record<string, unknown>) {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await response.json().catch(() => ({}))) as T & {
      error?: string;
      message?: string;
    };

    if (!response.ok) {
      throw new Error(data.error || "Request failed. Please try again.");
    }

    return data;
  }

  async function handleRequestOtp(event?: React.FormEvent) {
    event?.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);

    try {
      if (mode === "signup") {
        const res = await postJson<{ message?: string }>(
          "/api/auth/signup/request-otp",
          { name, username, email, number, password }
        );
        setOtpTargetHint(email);
        setNotice(res.message || "Verification OTP sent to your email.");
      } else if (mode === "login") {
        const res = await postJson<{ message?: string; emailHint?: string }>(
          "/api/auth/login/request-otp",
          { identifier, password }
        );
        setOtpTargetHint(res.emailHint ?? null);
        setNotice(
          res.message || "Password verified. Login OTP sent to your email."
        );
      } else {
        const res = await postJson<{ message?: string; emailHint?: string }>(
          "/api/auth/reset-password/request-otp",
          { identifier }
        );
        setOtpTargetHint(res.emailHint ?? null);
        setNotice(res.message || "Password reset OTP sent to your email.");
      }
      setStep("otp");
      setOtp("");
      setCooldown(30);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send OTP.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);

    try {
      if (mode === "reset") {
        if (newPassword !== confirmNewPassword) {
          setError("New passwords do not match.");
          setLoading(false);
          return;
        }
        const res = await postJson<{ message?: string }>(
          "/api/auth/reset-password/confirm",
          { identifier, otp, newPassword }
        );
        setMode("login");
        onModeChange?.("login");
        setStep("details");
        setOtp("");
        setOtpTargetHint(null);
        setPassword("");
        setNewPassword("");
        setConfirmNewPassword("");
        setNotice(
          res.message || "Password updated. You can now log in with your password."
        );
        return;
      }

      if (mode === "signup") {
        const res = await postJson<{ user: AuthUser }>(
          "/api/auth/signup/verify-otp",
          { email, otp }
        );
        setUser(res.user);
      } else {
        const res = await postJson<{ user: AuthUser }>(
          "/api/auth/login/verify-otp",
          { identifier, otp, rememberMe }
        );
        setUser(res.user);
      }

      setStep("details");
      setOtp("");
      setOtpTargetHint(null);
      setPassword("");
      router.push("/chat");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "OTP verification failed.");
    } finally {
      setLoading(false);
    }
  }

  async function handleLogout() {
    setError(null);
    setNotice(null);
    setLoading(true);

    try {
      await postJson("/api/auth/logout", {});
      setUser(null);
      setMode("login");
      onModeChange?.("login");
      setStep("details");
      setOtp("");
      setOtpTargetHint(null);
      setPassword("");
      router.push("/chat");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to sign out.");
    } finally {
      setLoading(false);
    }
  }

  if (user) {
    return (
      <div className="mx-auto w-full max-w-[380px]">
        <div className="mb-4 flex justify-center">
          <BrandLogo size="md" surface="plain" />
        </div>

        <div className="mb-5 flex flex-col items-center justify-between gap-2.5 text-center sm:flex-row sm:text-left">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#231F54]">
              Welcome, {user.name}
            </h1>
            <p className="mt-1 text-sm text-[#55587A]">
              Signed in with password and email OTP
            </p>
          </div>
          <span className="inline-flex items-center rounded-full bg-[#EEF0FB] px-3 py-1 text-xs font-semibold text-[#231F54]">
            Verified
          </span>
        </div>

        <dl className="space-y-3 rounded-2xl border border-[#DDE0F2] bg-[#F6F7FD] p-4 text-sm">
          <div className="flex items-center justify-between gap-4">
            <dt className="text-[#6B6E8A]">Name</dt>
            <dd className="font-medium text-[#231F54]">{user.name}</dd>
          </div>
          {user.username && (
            <div className="flex items-center justify-between gap-4">
              <dt className="text-[#6B6E8A]">Username</dt>
              <dd className="font-medium text-[#433E9E]">@{user.username}</dd>
            </div>
          )}
          <div className="flex items-center justify-between gap-4">
            <dt className="text-[#6B6E8A]">Email</dt>
            <dd className="font-medium text-[#231F54]">{user.email}</dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-[#6B6E8A]">Phone</dt>
            <dd className="font-medium text-[#231F54]">{user.phoneNumber}</dd>
          </div>
        </dl>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        <div className="mt-6 flex flex-col gap-2.5">
          <Link
            href="/chat"
            className="w-full rounded-full bg-[#433E9E] px-4 py-2.5 text-center text-sm font-semibold text-white transition hover:bg-[#343082]"
          >
            Open Hiee! Chat
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            disabled={loading}
            className="w-full rounded-full bg-[#EEF0FB] px-4 py-2.5 text-sm font-semibold text-[#231F54] transition hover:bg-[#E1E4F7] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? "Signing out..." : "Sign out"}
          </button>
        </div>
      </div>
    );
  }

  const heading =
    step === "otp"
      ? mode === "reset"
        ? "Reset your password"
        : "Verify your email"
      : mode === "login"
        ? "Login to your account"
        : mode === "signup"
          ? "Create your account"
          : "Forgot password";

  const subheading =
    step === "otp"
      ? "Enter the 6-digit verification code sent to your email"
      : mode === "login"
        ? "Jump back into your live chats and messages"
        : mode === "signup"
          ? "It only takes a minute."
          : "Enter your username or email to receive a password reset OTP";

  const passwordChecks = [
    { label: "8+ characters", passed: password.length >= 8 },
    { label: "Uppercase letter (A-Z)", passed: /[A-Z]/.test(password) },
    { label: "Lowercase letter (a-z)", passed: /[a-z]/.test(password) },
    { label: "Number added (0-9)", passed: /\d/.test(password) },
    {
      label: "Special character (!@#$...)",
      passed: /[^A-Za-z0-9\s]/.test(password),
    },
  ];
  const passedChecksCount = passwordChecks.filter((item) => item.passed).length;
  const isPasswordStrong = passedChecksCount === passwordChecks.length;

  return (
    <div
      key={`${mode}-${step}`}
      className="auth-fade-up mx-auto my-auto flex w-full flex-col justify-center"
    >
      <div>
        <div className="mb-5 text-left">
          <div className="mb-3 flex justify-start">
            <BrandLogo size="md" surface="plain" />
          </div>
          <h1 className="text-[28px] font-extrabold tracking-tight text-[#231F54]">
            {heading}
          </h1>
          <p className="mt-1.5 text-sm text-[#55587A]">{subheading}</p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {notice && (
          <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700">
            {notice}
          </div>
        )}

        {step === "details" ? (
          <form onSubmit={handleRequestOtp} className="space-y-4">
            {mode === "signup" ? (
              <>
                <div>
                  <label
                    htmlFor="auth-name"
                    className="mb-1.5 block text-xs font-semibold text-[#231F54]"
                  >
                    Full Name
                  </label>
                  <input
                    id="auth-name"
                    name="name"
                    type="text"
                    required
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                    className="w-full rounded-xl border border-[#D2D4E8] bg-white px-4 py-3 text-sm text-[#231F54] outline-none transition placeholder:text-[#8E90A8] focus:border-[#433E9E] focus:ring-2 focus:ring-[#433E9E]/15"
                  />
                </div>

                <div>
                  <label
                    htmlFor="auth-username"
                    className="mb-1.5 block text-xs font-semibold text-[#231F54]"
                  >
                    Username
                  </label>
                  <input
                    id="auth-username"
                    name="username"
                    type="text"
                    required
                    autoComplete="username"
                    value={username}
                    onChange={(e) =>
                      setUsername(
                        e.target.value.replace(/[^a-zA-Z0-9_.-]/g, "").slice(0, 24)
                      )
                    }
                    placeholder="papan_07"
                    className="w-full rounded-xl border border-[#D2D4E8] bg-white px-4 py-3 text-sm text-[#231F54] outline-none transition placeholder:text-[#8E90A8] focus:border-[#433E9E] focus:ring-2 focus:ring-[#433E9E]/15"
                  />
                </div>

                <div>
                  <label
                    htmlFor="auth-email"
                    className="mb-1.5 block text-xs font-semibold text-[#231F54]"
                  >
                    Email
                  </label>
                  <input
                    id="auth-email"
                    name="email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-[#D2D4E8] bg-white px-4 py-3 text-sm text-[#231F54] outline-none transition placeholder:text-[#8E90A8] focus:border-[#433E9E] focus:ring-2 focus:ring-[#433E9E]/15"
                  />
                </div>

                <div>
                  <label
                    htmlFor="auth-number"
                    className="mb-1.5 block text-xs font-semibold text-[#231F54]"
                  >
                    Phone Number
                  </label>
                  <input
                    id="auth-number"
                    name="number"
                    type="tel"
                    required
                    autoComplete="tel"
                    value={number}
                    onChange={(e) => setNumber(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full rounded-xl border border-[#D2D4E8] bg-white px-4 py-3 text-sm text-[#231F54] outline-none transition placeholder:text-[#8E90A8] focus:border-[#433E9E] focus:ring-2 focus:ring-[#433E9E]/15"
                  />
                </div>
              </>
            ) : (
              <div>
                <label
                  htmlFor="auth-identifier"
                  className="mb-1.5 block text-xs font-semibold text-[#231F54]"
                >
                  Username or Email
                </label>
                <input
                  id="auth-identifier"
                  name="identifier"
                  type="text"
                  required
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="username or you@example.com"
                  className="w-full rounded-xl border border-[#D2D4E8] bg-white px-4 py-3 text-sm text-[#231F54] outline-none transition placeholder:text-[#8E90A8] focus:border-[#433E9E] focus:ring-2 focus:ring-[#433E9E]/15"
                />
              </div>
            )}

            {mode !== "reset" && (
              <div>
                <label
                  htmlFor="auth-password"
                  className="mb-1.5 block text-xs font-semibold text-[#231F54]"
                >
                  Password
                </label>
                <PasswordInput
                  id="auth-password"
                  name="password"
                  value={password}
                  onChange={setPassword}
                  minLength={mode === "signup" ? 8 : undefined}
                  autoComplete={
                    mode === "signup" ? "new-password" : "current-password"
                  }
                  placeholder={
                    mode === "signup" ? "At least 8 characters" : "••••••••••••"
                  }
                />

                {mode === "signup" && (
                  <div className="mt-2.5 space-y-2 rounded-xl border border-[#E2E4F3] bg-[#F6F7FD] px-3 py-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                      <span
                        className={
                          password.length === 0
                            ? "text-[#6E747A]"
                            : isPasswordStrong
                              ? "text-emerald-600"
                              : "text-red-600"
                        }
                      >
                        {password.length === 0
                          ? "Password strength"
                          : isPasswordStrong
                            ? "Strong password — everything looks okay"
                            : passedChecksCount <= 2
                              ? "Weak password — add missing checks"
                              : "Not strong yet — complete all checks"}
                      </span>
                      <span
                        className={
                          password.length === 0
                            ? "text-[#6E747A]"
                            : isPasswordStrong
                              ? "text-emerald-600"
                              : "text-red-600"
                        }
                      >
                        {passedChecksCount}/{passwordChecks.length}
                      </span>
                    </div>

                    <div className="grid grid-cols-5 gap-1">
                      {passwordChecks.map((check, idx) => (
                        <span
                          key={check.label}
                          className={`h-1.5 rounded-full transition-colors ${
                            password.length === 0 || idx >= passedChecksCount
                              ? "bg-[#DDE0F2]"
                              : isPasswordStrong
                                ? "bg-emerald-500"
                                : "bg-red-500"
                          }`}
                        />
                      ))}
                    </div>

                    <ul className="grid grid-cols-1 gap-1 pt-0.5 text-[11px] font-medium sm:grid-cols-2">
                      {passwordChecks.map((check) => {
                        const stateColor =
                          password.length === 0
                            ? "text-[#6E747A]"
                            : check.passed
                              ? "text-emerald-600"
                              : "text-red-600";
                        const marker =
                          password.length === 0
                            ? "•"
                            : check.passed
                              ? "✓"
                              : "✕";
                        return (
                          <li
                            key={check.label}
                            className={`flex items-center gap-1.5 ${stateColor}`}
                          >
                            <span aria-hidden="true" className="font-bold">
                              {marker}
                            </span>
                            <span>{check.label}</span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {mode === "login" && (
              <div className="flex items-center justify-between pt-1 text-xs">
                <label className="inline-flex cursor-pointer items-center gap-2 text-[#5F5B68]">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-[#D2D4E8] accent-[#433E9E]"
                  />
                  Remember Me
                </label>

                <button
                  type="button"
                  onClick={() => switchMode("reset")}
                  className="font-medium text-[#433E9E] underline-offset-2 transition hover:underline"
                >
                  Forgot Password?
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="mt-3 w-full rounded-full bg-[#433E9E] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#343082] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading
                ? mode === "login"
                  ? "Verifying password & sending OTP..."
                  : "Sending OTP..."
                : mode === "login"
                  ? "Log in"
                  : mode === "signup"
                    ? "Sign up"
                    : "Send Reset OTP"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div className="rounded-xl border border-[#DDE0F2] bg-[#F6F7FD] px-3.5 py-2.5 text-center text-xs text-[#55587A] lg:text-left">
              OTP sent to your registered email{" "}
              {otpTargetHint && (
                <span className="font-semibold text-[#433E9E]">
                  {otpTargetHint}
                </span>
              )}
            </div>

            <div>
              <label
                htmlFor="auth-otp"
                className="mb-1.5 block text-xs font-semibold text-[#231F54]"
              >
                6-Digit Email OTP
              </label>
              <input
                id="auth-otp"
                name="otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                pattern="\d{6}"
                required
                value={otp}
                onChange={(e) =>
                  setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                placeholder="123456"
                className="w-full rounded-xl border border-[#D2D4E8] bg-white px-4 py-3 text-center font-mono text-lg font-semibold tracking-[0.4em] text-[#231F54] outline-none transition placeholder:text-[#B4B6CC] focus:border-[#433E9E] focus:ring-2 focus:ring-[#433E9E]/15"
              />
            </div>

            {mode === "reset" && (
              <>
                <div>
                  <label
                    htmlFor="auth-new-password"
                    className="mb-1.5 block text-xs font-semibold text-[#231F54]"
                  >
                    New Password
                  </label>
                  <PasswordInput
                    id="auth-new-password"
                    name="newPassword"
                    value={newPassword}
                    onChange={setNewPassword}
                    minLength={8}
                    autoComplete="new-password"
                    placeholder="At least 8 characters"
                  />
                </div>

                <div>
                  <label
                    htmlFor="auth-confirm-new-password"
                    className="mb-1.5 block text-xs font-semibold text-[#231F54]"
                  >
                    Confirm New Password
                  </label>
                  <PasswordInput
                    id="auth-confirm-new-password"
                    name="confirmNewPassword"
                    value={confirmNewPassword}
                    onChange={setConfirmNewPassword}
                    minLength={8}
                    autoComplete="new-password"
                    placeholder="Re-enter new password"
                  />
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={loading || otp.length !== 6}
              className="w-full rounded-full bg-[#433E9E] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#343082] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading
                ? "Verifying..."
                : mode === "signup"
                  ? "Verify OTP & Create Account"
                  : mode === "login"
                    ? "Verify OTP & Log in"
                    : "Update Password"}
            </button>

            <div className="flex items-center justify-between pt-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  setStep("details");
                  setOtp("");
                  setError(null);
                  setNotice(null);
                }}
                className="font-medium text-[#5F6282] transition hover:text-[#231F54]"
              >
                &larr; Back
              </button>

              <button
                type="button"
                onClick={() => handleRequestOtp()}
                disabled={loading || cooldown > 0}
                className="font-semibold text-[#433E9E] transition hover:underline disabled:cursor-not-allowed disabled:text-[#A3A6BF]"
              >
                {cooldown > 0 ? `Resend OTP in ${cooldown}s` : "Resend OTP"}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Footer mode switch */}
      <div className="mt-8 space-y-2.5 text-center text-xs text-[#55587A]">
        {mode === "login" ? (
          <p>
            Don&apos;t have an account?{" "}
            <button
              type="button"
              onClick={() => switchMode("signup")}
              className="font-medium text-[#433E9E] underline underline-offset-2 transition hover:text-[#343082]"
            >
              Sign up
            </button>
          </p>
        ) : (
          <p>
            {mode === "reset"
              ? "Remembered your password? "
              : "Have an account? "}
            <button
              type="button"
              onClick={() => switchMode("login")}
              className="font-medium text-[#433E9E] underline underline-offset-2 transition hover:text-[#343082]"
            >
              Log in
            </button>
          </p>
        )}

        <div>
          <Link
            href="/"
            className="inline-block font-medium text-[#433E9E] underline underline-offset-2 transition hover:text-[#343082]"
          >
            Back to home
          </Link>
        </div>
      </div>
    </div>
  );
}
