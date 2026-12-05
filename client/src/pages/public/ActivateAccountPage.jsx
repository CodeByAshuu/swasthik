import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { api, getApiErrorMessage } from "../../services/api";
import BrandLogo from "../../components/common/BrandLogo";

export default function ActivateAccountPage() {
  const [params] = useSearchParams();
  const [tokenInput, setTokenInput] = useState(params.get("token") || "");
  const [inviteInfo, setInviteInfo] = useState(null);
  const [password, setPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [activationResult, setActivationResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const verifyToken = async (tok) => {
    if (!tok.trim()) return;
    setErrorMsg("");
    setBusy(true);
    try {
      const { data } = await api.get(`/auth/invitations/verify/?token=${encodeURIComponent(tok.trim())}`);
      setInviteInfo(data);
    } catch (err) {
      setInviteInfo(null);
      setErrorMsg(getApiErrorMessage(err, "Invitation token is invalid or expired."));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const tkn = params.get("token");
    if (!tkn) return undefined;
    const id = setTimeout(() => {
      verifyToken(tkn);
    }, 0);
    return () => clearTimeout(id);
  }, [params]);

  const handleRequestOtp = async () => {
    setErrorMsg("");
    setBusy(true);
    try {
      await api.post("/auth/invitations/otp/", { token: tokenInput.trim() });
      toast.success("Activation OTP sent to your registered phone.");
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, "Unable to send activation OTP."));
    } finally {
      setBusy(false);
    }
  };

  const handleActivate = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setBusy(true);
    try {
      const { data } = await api.post("/auth/invitations/activate/", {
        token: tokenInput.trim(),
        password,
        otp_code: otpCode.trim(),
      });
      setActivationResult(data);
      toast.success("Account activated! You can now sign in.");
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, "Activation failed."));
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
          Go to Login
        </Link>
      </header>

      <main className="w-full max-w-[448px] mx-auto my-6">
        <article className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 sm:p-8 swasthik-card-shadow flex flex-col gap-5">
          <header className="flex flex-col gap-1.5">
            <h1 className="font-headline text-headline-md text-on-surface">Activate Provisioned Account</h1>
            <p className="font-body text-body-md text-on-surface-variant">
              Verify your phone via OTP and set a strong password to activate your Hospital Admin or Doctor account.
            </p>
          </header>

          {errorMsg && (
            <div className="p-3 rounded-md bg-error-container text-on-error-container font-body text-body-md">
              {errorMsg}
            </div>
          )}

          {activationResult ? (
            <div className="p-5 rounded-md bg-surface-variant flex flex-col gap-4">
              <h2 className="font-headline text-title-md text-primary">Account Activated</h2>
              <p className="font-body text-body-md">
                Login ID: <strong className="font-mono">{activationResult.login_id}</strong> ({activationResult.role})
              </p>
              {activationResult.mfa_totp_secret && (
                <div className="p-3 rounded-md bg-surface-container-lowest border border-outline-variant text-body-md">
                  <p className="font-label text-label-md text-on-surface-variant mb-1">
                    Save your Authenticator TOTP Secret (MFA is mandatory for Hospital Admins):
                  </p>
                  <code className="font-mono text-mono-md text-primary break-all">
                    {activationResult.mfa_totp_secret}
                  </code>
                </div>
              )}
              <Link
                to="/login"
                className="w-full text-center py-3 px-6 rounded-full bg-primary text-on-primary font-label text-label-lg"
              >
                Sign In Now
              </Link>
            </div>
          ) : !inviteInfo ? (
            <div className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg">Invitation Token</span>
                <input
                  type="text"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="Paste your invitation token"
                  className="px-4 py-3 rounded-md bg-surface-container-low border border-outline-variant font-mono text-body-md"
                />
              </label>
              <button
                type="button"
                disabled={busy}
                onClick={() => verifyToken(tokenInput)}
                className="w-full py-3 rounded-full bg-primary text-on-primary font-label text-label-lg cursor-pointer"
              >
                {busy ? "Checking..." : "Verify Invitation"}
              </button>
            </div>
          ) : (
            <form onSubmit={handleActivate} className="flex flex-col gap-4">
              <div className="p-3.5 rounded-md bg-surface-container-low border border-outline-variant flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface-variant">Provisioned Identity</span>
                <span className="font-headline text-title-md text-on-surface">{inviteInfo.full_name}</span>
                <span className="font-mono text-mono-md text-primary">
                  {inviteInfo.login_id} • {inviteInfo.role}
                </span>
                <span className="font-body text-body-md text-on-surface-variant">{inviteInfo.phone}</span>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleRequestOtp}
                className="w-full py-2.5 px-4 rounded-full bg-surface-container-lowest border border-primary text-primary font-label text-label-md hover:bg-surface-variant cursor-pointer"
              >
                Send Phone Verification OTP
              </button>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg">6-digit Phone OTP</span>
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
                <span className="font-label text-label-lg">Set Account Password</span>
                <input
                  required
                  type="password"
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="px-4 py-3 rounded-md bg-surface-container-low border border-outline-variant"
                />
              </label>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 rounded-full bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container cursor-pointer"
              >
                {busy ? "Activating..." : "Activate Account"}
              </button>
            </form>
          )}
        </article>
      </main>
      <footer className="text-center font-label text-label-md text-on-surface-variant">
        Swasthik Identity Verification
      </footer>
    </div>
  );
}
