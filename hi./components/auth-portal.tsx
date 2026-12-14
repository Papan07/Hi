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
}

type AuthMode = "login" | "signup" | "reset";
type AuthStep = "details" | "otp";

interface AuthPortalProps {
  initialMode?: AuthMode;
  initialUser?: AuthUser | null;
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
        className="w-full rounded-2xl border border-[#E2DCE4] bg-white px-4 py-3 pr-16 text-sm text-[#2D2A32] outline-none transition placeholder:text-[#B9B3BF] focus:border-[#78244C] focus:ring-2 focus:ring-[#78244C]/15 lg:rounded-md lg:px-3.5 lg:py-2.5"
      />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        className="absolute top-1/2 right-3 -translate-y-1/2 text-xs font-medium text-[#8C8594] transition hover:text-[#5A1C46]"
      >
        {visible ? "Hide" : "Show"}
      </button>
    </div>
  );
}

export function AuthPortal({
  initialMode = "login",
  initialUser = null,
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
      <div className="mx-auto w-full max-w-[400px]">
        <div className="mb-5 flex justify-center lg:mb-6 lg:justify-start">
          <BrandLogo size="md" />
        </div>

        <div className="mb-6 flex flex-col items-center justify-between gap-3 text-center lg:flex-row lg:text-left">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#3B3842]">
              Welcome, {user.name}
            </h1>
            <p className="mt-1 text-sm text-[#7C7785]">
              Signed in with password and email OTP
            </p>
          </div>
          <span className="inline-flex items-center rounded-full bg-[#FCE6CF] px-3 py-1 text-xs font-semibold text-[#5A1C46]">
            Verified
          </span>
        </div>

        <dl className="space-y-3 rounded-2xl border border-[#EAE4EC] bg-[#FCF9FB] p-4 text-sm lg:rounded-lg">
          <div className="flex items-center justify-between gap-4">
            <dt className="text-[#857E8D]">Name</dt>
            <dd className="font-medium text-[#2D2A32]">{user.name}</dd>
          </div>
          {user.username && (
            <div className="flex items-center justify-between gap-4">
              <dt className="text-[#857E8D]">Username</dt>
              <dd className="font-medium text-[#5A1C46]">@{user.username}</dd>
            </div>
          )}
          <div className="flex items-center justify-between gap-4">
            <dt className="text-[#857E8D]">Email</dt>
            <dd className="font-medium text-[#2D2A32]">{user.email}</dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-[#857E8D]">Phone</dt>
            <dd className="font-medium text-[#2D2A32]">{user.phoneNumber}</dd>
          </div>
        </dl>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 lg:rounded-md"
          >
            {error}
          </div>
        )}

        <div className="mt-6 flex flex-col gap-2.5">
          <Link
            href="/chat"
            className="w-full rounded-full bg-[#78244C] px-4 py-3 text-center text-sm font-semibold text-white transition hover:bg-[#611B3C] lg:rounded-md lg:py-2.5"
          >
            Open H!. Chat
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            disabled={loading}
            className="w-full rounded-full bg-[#F5F2F6] px-4 py-3 text-sm font-semibold text-[#5A1C46] transition hover:bg-[#ECE6EE] disabled:cursor-not-allowed disabled:opacity-60 lg:rounded-md lg:py-2.5"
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
        ? "Reset your Password"
        : "Verify your Email"
      : mode === "login"
        ? "Login to your Account"
        : mode === "signup"
          ? "Create your Account"
          : "Forgot Password";

  const subheading =
    step === "otp"
      ? "Enter the 6-digit verification code sent to your email"
      : mode === "login"
        ? "Jump back into your live chats and messages"
        : mode === "signup"
          ? "Create your H!. account and start chatting for free"
          : "Enter your username or email to receive a password reset OTP";

  return (
    <div
      key={`${mode}-${step}`}
      className="auth-fade-up mx-auto w-full max-w-[400px]"
    >
      <div className="mb-5 hidden lg:mb-6 lg:block">
        <BrandLogo size="sm" surface="plain" />
      </div>

      <div className="mb-6 text-center lg:text-left">
        <h1 className="text-2xl font-bold tracking-tight text-[#2E2B36] sm:text-[26px]">
          {heading}
        </h1>
        <p className="mt-1.5 text-sm text-[#827C8B]">{subheading}</p>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 lg:rounded-md"
        >
          {error}
        </div>
      )}

      {notice && (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700 lg:rounded-md">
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
                  className="mb-1.5 block text-xs font-medium text-[#6E6A75]"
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
                  placeholder="Your full name"
                  className="w-full rounded-2xl border border-[#E2DCE4] bg-white px-4 py-3 text-sm text-[#2D2A32] outline-none transition placeholder:text-[#B9B3BF] focus:border-[#78244C] focus:ring-2 focus:ring-[#78244C]/15 lg:rounded-md lg:px-3.5 lg:py-2.5"
                />
              </div>

              <div>
                <label
                  htmlFor="auth-username"
                  className="mb-1.5 block text-xs font-medium text-[#6E6A75]"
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
                  className="w-full rounded-2xl border border-[#E2DCE4] bg-white px-4 py-3 text-sm text-[#2D2A32] outline-none transition placeholder:text-[#B9B3BF] focus:border-[#78244C] focus:ring-2 focus:ring-[#78244C]/15 lg:rounded-md lg:px-3.5 lg:py-2.5"
                />
              </div>

              <div>
                <label
                  htmlFor="auth-email"
                  className="mb-1.5 block text-xs font-medium text-[#6E6A75]"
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
                  placeholder="mail@abc.com"
                  className="w-full rounded-2xl border border-[#E2DCE4] bg-white px-4 py-3 text-sm text-[#2D2A32] outline-none transition placeholder:text-[#B9B3BF] focus:border-[#78244C] focus:ring-2 focus:ring-[#78244C]/15 lg:rounded-md lg:px-3.5 lg:py-2.5"
                />
              </div>

              <div>
                <label
                  htmlFor="auth-number"
                  className="mb-1.5 block text-xs font-medium text-[#6E6A75]"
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
                  className="w-full rounded-2xl border border-[#E2DCE4] bg-white px-4 py-3 text-sm text-[#2D2A32] outline-none transition placeholder:text-[#B9B3BF] focus:border-[#78244C] focus:ring-2 focus:ring-[#78244C]/15 lg:rounded-md lg:px-3.5 lg:py-2.5"
                />
              </div>
            </>
          ) : (
            <div>
              <label
                htmlFor="auth-identifier"
                className="mb-1.5 block text-xs font-medium text-[#6E6A75]"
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
                placeholder="username or mail@abc.com"
                className="w-full rounded-2xl border border-[#E2DCE4] bg-white px-4 py-3 text-sm text-[#2D2A32] outline-none transition placeholder:text-[#B9B3BF] focus:border-[#78244C] focus:ring-2 focus:ring-[#78244C]/15 lg:rounded-md lg:px-3.5 lg:py-2.5"
              />
            </div>
          )}

          {mode !== "reset" && (
            <div>
              <label
                htmlFor="auth-password"
                className="mb-1.5 block text-xs font-medium text-[#6E6A75]"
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
                  mode === "signup" ? "Minimum 8 characters" : "••••••••••••"
                }
              />
            </div>
          )}

          {mode === "login" && (
            <div className="flex items-center justify-between pt-0.5 text-xs">
              <label className="inline-flex cursor-pointer items-center gap-2 text-[#8C8594]">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-[#D4CCD8] accent-[#78244C]"
                />
                Remember Me
              </label>

              <button
                type="button"
                onClick={() => switchMode("reset")}
                className="font-medium text-[#78244C] transition hover:underline"
              >
                Forgot Password?
              </button>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="mt-2 w-full rounded-full bg-[#78244C] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#611B3C] disabled:cursor-not-allowed disabled:opacity-60 lg:rounded-md lg:py-2.5"
          >
            {loading
              ? mode === "login"
                ? "Verifying password & sending OTP..."
                : "Sending OTP..."
              : mode === "login"
                ? "Login"
                : mode === "signup"
                  ? "Sign Up"
                  : "Send Reset OTP"}
          </button>
        </form>
      ) : (
        <form onSubmit={handleVerifyOtp} className="space-y-4">
          <div className="rounded-xl border border-[#EDE6EF] bg-[#FCF8FA] px-3.5 py-2.5 text-center text-xs text-[#6E6A75] lg:rounded-md lg:text-left">
            OTP sent to your registered email{" "}
            {otpTargetHint && (
              <span className="font-semibold text-[#5A1C46]">
                {otpTargetHint}
              </span>
            )}
          </div>

          <div>
            <label
              htmlFor="auth-otp"
              className="mb-1.5 block text-xs font-medium text-[#6E6A75]"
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
              className="w-full rounded-2xl border border-[#E2DCE4] bg-white px-4 py-3 text-center font-mono text-lg font-semibold tracking-[0.4em] text-[#2D2A32] outline-none transition placeholder:text-[#C9C3CE] focus:border-[#78244C] focus:ring-2 focus:ring-[#78244C]/15 lg:rounded-md lg:px-3.5 lg:py-2.5"
            />
          </div>

          {mode === "reset" && (
            <>
              <div>
                <label
                  htmlFor="auth-new-password"
                  className="mb-1.5 block text-xs font-medium text-[#6E6A75]"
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
                  placeholder="Minimum 8 characters"
                />
              </div>

              <div>
                <label
                  htmlFor="auth-confirm-new-password"
                  className="mb-1.5 block text-xs font-medium text-[#6E6A75]"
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
            className="w-full rounded-full bg-[#78244C] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#611B3C] disabled:cursor-not-allowed disabled:opacity-60 lg:rounded-md lg:py-2.5"
          >
            {loading
              ? "Verifying..."
              : mode === "signup"
                ? "Verify OTP & Create Account"
                : mode === "login"
                  ? "Verify OTP & Login"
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
              className="font-medium text-[#7C7785] transition hover:text-[#2D2A32]"
            >
              &larr; Back
            </button>

            <button
              type="button"
              onClick={() => handleRequestOtp()}
              disabled={loading || cooldown > 0}
              className="font-semibold text-[#78244C] transition hover:underline disabled:cursor-not-allowed disabled:text-[#B9B3BF]"
            >
              {cooldown > 0 ? `Resend OTP in ${cooldown}s` : "Resend OTP"}
            </button>
          </div>
        </form>
      )}

      {/* Footer mode switch */}
      <div className="mt-7 lg:mt-10">
        {mode === "login" ? (
          <div className="space-y-3 text-center">
            <button
              type="button"
              onClick={() => switchMode("signup")}
              className="w-full rounded-full bg-[#F5F2F6] px-4 py-3 text-sm font-semibold text-[#5A1C46] transition hover:bg-[#ECE6EE] lg:hidden"
            >
              Create an account
            </button>
            <p className="hidden text-center text-xs text-[#8C8594] lg:block">
              Not Registered Yet?{" "}
              <button
                type="button"
                onClick={() => switchMode("signup")}
                className="font-semibold text-[#78244C] transition hover:underline"
              >
                Create an account
              </button>
            </p>
          </div>
        ) : (
          <div className="space-y-3 text-center">
            <button
              type="button"
              onClick={() => switchMode("login")}
              className="w-full rounded-full bg-[#F5F2F6] px-4 py-3 text-sm font-semibold text-[#5A1C46] transition hover:bg-[#ECE6EE] lg:hidden"
            >
              {mode === "reset" ? "Back to Login" : "Login to your account"}
            </button>
            <p className="hidden text-center text-xs text-[#8C8594] lg:block">
              {mode === "reset"
                ? "Remembered your password? "
                : "Already have an account? "}
              <button
                type="button"
                onClick={() => switchMode("login")}
                className="font-semibold text-[#78244C] transition hover:underline"
              >
                {mode === "reset" ? "Back to Login" : "Login to your account"}
              </button>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
