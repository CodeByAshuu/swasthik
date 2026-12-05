import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { api, getApiErrorMessage } from "../../services/api";
import BrandLogo from "../../components/common/BrandLogo";

export default function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [identifier, setIdentifier] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const handleRequest = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setBusy(true);
    try {
      await api.post("/auth/password-reset/request/", { identifier: identifier.trim() });
      setStep(2);
      toast.success("Reset verification code sent if account exists.");
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, "Unable to initiate password reset."));
    } finally {
      setBusy(false);
    }
  };

  const handleConfirm = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setBusy(true);
    try {
      await api.post("/auth/password-reset/confirm/", {
        identifier: identifier.trim(),
        otp_code: otpCode.trim(),
        new_password: newPassword,
      });
      toast.success("Password updated! Sign in with your new password.");
      navigate("/login");
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, "Password reset failed."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface text-on-surface px-4 py-6 sm:px-8 flex flex-col justify-between">
      <header className="w-full max-w-4xl mx-auto flex items-center justify-between">
        <Link to="/login" className="inline-flex items-center text-on-surface">
          <BrandLogo />
        </Link>
        <Link to="/login" className="font-label text-label-md text-primary hover:underline">
          Back to login
        </Link>
      </header>

      <main className="w-full max-w-[448px] mx-auto my-6">
        <article className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 sm:p-8 swasthik-card-shadow flex flex-col gap-5">
          <header className="flex flex-col gap-1.5">
            <h1 className="font-headline text-headline-md text-on-surface">Reset your password</h1>
            <p className="font-body text-body-md text-on-surface-variant">
              Enter your User ID, registered mobile number, or email to receive a one-time reset code.
            </p>
          </header>

          {errorMsg && (
            <div className="p-3 rounded-md bg-error-container text-on-error-container font-body text-body-md">
              {errorMsg}
            </div>
          )}

          {step === 1 ? (
            <form onSubmit={handleRequest} className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg">User ID, mobile number, or email</span>
                <input
                  required
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="DOC-000001-0001 or +91..."
                  className="px-4 py-3 rounded-md bg-surface-container-low border border-outline-variant font-mono"
                />
              </label>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 rounded-full bg-primary text-on-primary font-label text-label-lg cursor-pointer"
              >
                {busy ? "Sending..." : "Send reset code"}
              </button>
            </form>
          ) : (
            <form onSubmit={handleConfirm} className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg">6-digit reset code</span>
                <input
                  required
                  type="text"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="123456"
                  className="px-4 py-3 rounded-md bg-surface-container-low border border-outline-variant font-mono tracking-widest"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg">New password</span>
                <input
                  required
                  type="password"
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  className="px-4 py-3 rounded-md bg-surface-container-low border border-outline-variant"
                />
              </label>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 rounded-full bg-primary text-on-primary font-label text-label-lg cursor-pointer"
              >
                {busy ? "Updating..." : "Reset password"}
              </button>
            </form>
          )}
        </article>
      </main>
      <footer className="text-center font-label text-label-md text-on-surface-variant">
        Swasthik Account Recovery
      </footer>
    </div>
  );
}
