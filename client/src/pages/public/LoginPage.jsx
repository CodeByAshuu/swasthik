import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { api, getApiErrorMessage } from "../../services/api";
import { ROLE_DASHBOARD_PATH, useAuthStore } from "../../store/authStore";
import { t } from "../../i18n/translations";
import BrandLogo from "../../components/common/BrandLogo";

export default function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, language, setLanguage, setSession } = useAuthStore();

  const [mainTab, setMainTab] = useState("login");
  const [loginMethod, setLoginMethod] = useState(
    searchParams.get("portal") === "organization" ? "pid" : "phone"
  );

  // Phone & OTP state
  const [phoneStep, setPhoneStep] = useState(1);
  const [loginPhone, setLoginPhone] = useState("");
  const [loginOtp, setLoginOtp] = useState("");
  const [resendTimer, setResendTimer] = useState(0);
  const [phoneStep2State, setPhoneStep2State] = useState({ token: "", loginId: "", password: "", showPw: false });

  // User ID + Password + MFA state
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [mfaState, setMfaState] = useState({ required: false, mfaToken: "", code: "", maskedPhone: "" });

  // Patient Sign up state
  const [signupStep, setSignupStep] = useState(1);
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [signupForm, setSignupForm] = useState({
    full_name: "",
    date_of_birth: "",
    gender: "PREFER_NOT_TO_SAY",
    phone: "",
    email: "",
    address: "",
    password: "",
    consent_acknowledged: true,
  });
  const [signupOtp, setSignupOtp] = useState("");

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (user?.role && ROLE_DASHBOARD_PATH[user.role]) {
      navigate(ROLE_DASHBOARD_PATH[user.role], { replace: true });
    }
  }, [user, navigate]);

  useEffect(() => {
    if (resendTimer <= 0) return undefined;
    const id = setTimeout(() => setResendTimer((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [resendTimer]);

  const completeAuthAndRedirect = (data, successMsg) => {
    setSession(data);
    toast.success(successMsg || `Signed in as ${data.user.full_name}`);
    const target = ROLE_DASHBOARD_PATH[data.user.role] || "/patient";
    navigate(target, { replace: true });
  };

  const handleRequestLoginOtp = async () => {
    setErrorMsg("");
    if (!loginPhone.trim()) {
      setErrorMsg("Please enter your registered mobile number.");
      return;
    }
    setBusy(true);
    try {
      await api.post("/auth/otp/request/", {
        phone: loginPhone.trim(),
        purpose: "UNIFIED_PHONE_LOGIN",
      });
      setPhoneStep(2);
      setResendTimer(30);
      toast.success("Verification code sent to your mobile number.");
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, "Unable to send OTP."));
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyLoginOtp = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setBusy(true);
    try {
      const { data } = await api.post("/auth/otp/verify/", {
        phone: loginPhone.trim(),
        otp_code: loginOtp.trim(),
        purpose: "UNIFIED_PHONE_LOGIN",
      });
      if (data.password_required) {
        setPhoneStep2State({ token: data.step2_token, loginId: data.login_id, password: "", showPw: false });
        setPhoneStep(3);
        toast("Phone verified! Enter your account password to finish signing in.");
      } else {
        completeAuthAndRedirect(data);
      }
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, "OTP verification failed."));
    } finally {
      setBusy(false);
    }
  };

  const handlePhoneSecondFactorPassword = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setBusy(true);
    try {
      const { data } = await api.post("/auth/otp/verify-password/", {
        step2_token: phoneStep2State.token,
        password: phoneStep2State.password,
      });
      completeAuthAndRedirect(data);
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, "Incorrect password."));
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordLogin = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    if (!identifier.trim() || !password) {
      setErrorMsg("Please enter your User ID and password.");
      return;
    }
    setBusy(true);
    try {
      const { data } = await api.post("/auth/login/", {
        identifier: identifier.trim(),
        password,
      });
      if (data.mfa_required) {
        setMfaState({
          required: true,
          mfaToken: data.mfa_token,
          code: "",
          maskedPhone: data.masked_phone || "",
        });
        toast("Enter the 6-digit MFA code sent to your registered phone.");
      } else {
        completeAuthAndRedirect(data);
      }
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, "Invalid login credentials."));
    } finally {
      setBusy(false);
    }
  };

  const handleMfaVerify = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setBusy(true);
    try {
      const { data } = await api.post("/auth/mfa/verify/", {
        mfa_token: mfaState.mfaToken,
        code: mfaState.code.trim(),
      });
      completeAuthAndRedirect(data);
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, "Invalid MFA code."));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = () => {
    setErrorMsg("");
    const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (!googleClientId || !window.google?.accounts?.id) {
      toast.error(
        "Google OAuth client is not configured yet. Add VITE_GOOGLE_CLIENT_ID in client/.env and GOOGLE_OAUTH_CLIENT_ID in server/.env."
      );
      return;
    }
    window.google.accounts.id.initialize({
      client_id: googleClientId,
      callback: async (response) => {
        setBusy(true);
        try {
          const { data } = await api.post("/auth/google/", { id_token: response.credential });
          if (data.requires_phone_verification) {
            toast("Please complete mobile OTP registration to link your Google account.");
            setMainTab("signup");
            setSignupForm((f) => ({
              ...f,
              full_name: data.google_name || f.full_name,
              email: data.google_email || f.email,
            }));
          } else {
            completeAuthAndRedirect(data);
          }
        } catch (err) {
          setErrorMsg(getApiErrorMessage(err, "Google sign-in denied."));
        } finally {
          setBusy(false);
        }
      },
    });
    window.google.accounts.id.prompt();
  };

  const handleSignupRequestOtp = async () => {
    setErrorMsg("");
    if (!signupForm.full_name.trim() || !signupForm.phone.trim() || signupForm.password.length < 8) {
      setErrorMsg("Full name, valid mobile number, and an 8+ character password are required.");
      return;
    }
    if (!signupForm.consent_acknowledged) {
      setErrorMsg("Please agree to the consent notice to create your patient record.");
      return;
    }
    setBusy(true);
    try {
      await api.post("/auth/otp/request/", {
        phone: signupForm.phone.trim(),
        purpose: "PATIENT_REGISTER",
      });
      setSignupStep(2);
      toast.success("Verification code sent to your mobile.");
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, "Unable to send registration code."));
    } finally {
      setBusy(false);
    }
  };

  const handleSignupComplete = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setBusy(true);
    try {
      const { data } = await api.post("/auth/register/patient/", {
        ...signupForm,
        date_of_birth: signupForm.date_of_birth || null,
        email: signupForm.email.trim() || null,
        preferred_language: language,
        otp_code: signupOtp.trim(),
      });
      completeAuthAndRedirect(
        data,
        `Account created! Your Patient ID is ${data.user?.assignment?.patient_code || data.user?.login_id}`
      );
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, "Unable to complete registration."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      id="top"
      className="min-h-screen flex flex-col justify-between bg-surface px-4 py-6 sm:px-8 sm:py-8"
    >
      {/* Minimal Top Utility Bar */}
      <header className="w-full max-w-5xl mx-auto flex items-center justify-between gap-3">
        <Link
          to="/login"
          className="inline-flex items-center text-on-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary rounded-md"
        >
          <BrandLogo />
        </Link>

        <div className="relative">
          <label htmlFor="language-select" className="sr-only">
            Choose language
          </label>
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-container-lowest text-on-surface border border-outline-variant hover:bg-surface-container-low transition-colors duration-150">
            <span className="material-symbols-outlined text-title-md text-primary" aria-hidden="true">
              translate
            </span>
            <select
              id="language-select"
              aria-label="Preferred language"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="bg-transparent border-0 py-0.5 pl-1 pr-2 font-label text-label-md text-on-surface focus:outline-none cursor-pointer"
            >
              <option value="en">English</option>
              <option value="hi">हिन्दी</option>
              <option value="ta">தமிழ்</option>
              <option value="bn">বাংলা</option>
              <option value="mr">मराठी</option>
            </select>
          </div>
        </div>
      </header>

      {/* Centered Auth Card */}
      <main className="w-full max-w-[448px] mx-auto my-6 flex flex-col gap-6">
        <article className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 sm:p-8 swasthik-card-shadow flex flex-col gap-6">
          <header className="flex flex-col gap-1.5 text-center">
            <h1 className="font-headline text-headline-md sm:text-headline-lg text-on-surface">
              {t(language, "welcomeTitle")}
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">
              {t(language, "welcomeSub")}
            </p>
          </header>

          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-md bg-error-container text-on-error-container font-body text-body-md flex items-start gap-2"
            >
              <span className="material-symbols-outlined text-title-md shrink-0 mt-0.5">error</span>
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Primary Mode Switcher: Log in / Sign up */}
          <div className="w-full flex flex-col gap-6">
            <div
              role="tablist"
              aria-label="Account access mode"
              className="grid grid-cols-2 p-1 rounded-full bg-surface-container-low border border-outline-variant"
            >
              <button
                role="tab"
                type="button"
                aria-selected={mainTab === "login"}
                onClick={() => {
                  setMainTab("login");
                  setErrorMsg("");
                }}
                className={
                  mainTab === "login"
                    ? "py-2 px-4 rounded-full bg-surface-container-lowest text-primary shadow-sm font-label text-label-lg transition-all duration-150 cursor-pointer"
                    : "py-2 px-4 rounded-full text-on-surface-variant hover:text-on-surface font-label text-label-lg transition-all duration-150 cursor-pointer"
                }
              >
                {t(language, "tabLogin")}
              </button>
              <button
                role="tab"
                type="button"
                aria-selected={mainTab === "signup"}
                onClick={() => {
                  setMainTab("signup");
                  setErrorMsg("");
                }}
                className={
                  mainTab === "signup"
                    ? "py-2 px-4 rounded-full bg-surface-container-lowest text-primary shadow-sm font-label text-label-lg transition-all duration-150 cursor-pointer"
                    : "py-2 px-4 rounded-full text-on-surface-variant hover:text-on-surface font-label text-label-lg transition-all duration-150 cursor-pointer"
                }
              >
                {t(language, "tabSignup")}
              </button>
            </div>

            {/* LOG IN PANEL */}
            {mainTab === "login" && (
              <div role="tabpanel" className="flex flex-col gap-5">
                <div className="flex flex-col gap-2">
                  <span className="font-label text-label-md text-on-surface-variant">
                    {t(language, "signInWith")}
                  </span>
                  <div role="tablist" aria-label="Login method" className="grid grid-cols-2 gap-2.5">
                    <button
                      role="tab"
                      type="button"
                      aria-selected={loginMethod === "phone"}
                      onClick={() => {
                        setLoginMethod("phone");
                        setErrorMsg("");
                      }}
                      className={
                        loginMethod === "phone"
                          ? "inline-flex items-center justify-center gap-2 py-3 px-3 rounded-md bg-surface-variant text-primary border border-primary font-label text-label-lg transition-colors duration-150 cursor-pointer"
                          : "inline-flex items-center justify-center gap-2 py-3 px-3 rounded-md bg-surface-container-low text-on-surface-variant border border-outline-variant hover:text-on-surface font-label text-label-lg transition-colors duration-150 cursor-pointer"
                      }
                    >
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                        smartphone
                      </span>
                      <span>{t(language, "phoneOtp")}</span>
                    </button>
                    <button
                      role="tab"
                      type="button"
                      aria-selected={loginMethod === "pid"}
                      onClick={() => {
                        setLoginMethod("pid");
                        setErrorMsg("");
                      }}
                      className={
                        loginMethod === "pid"
                          ? "inline-flex items-center justify-center gap-2 py-3 px-3 rounded-md bg-surface-variant text-primary border border-primary font-label text-label-lg transition-colors duration-150 cursor-pointer"
                          : "inline-flex items-center justify-center gap-2 py-3 px-3 rounded-md bg-surface-container-low text-on-surface-variant border border-outline-variant hover:text-on-surface font-label text-label-lg transition-colors duration-150 cursor-pointer"
                      }
                    >
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                        badge
                      </span>
                      <span>{t(language, "userId")}</span>
                    </button>
                  </div>
                </div>

                {/* Method 1: Phone & OTP */}
                {loginMethod === "phone" && (
                  <div className="flex flex-col gap-4">
                    {phoneStep === 1 && (
                      <div className="flex flex-col gap-4">
                        <label className="flex flex-col gap-1.5 w-full">
                          <span className="font-label text-label-lg text-on-surface">
                            {t(language, "mobileNumber")}
                          </span>
                          <div className="relative flex items-center">
                            <span
                              className="material-symbols-outlined absolute left-3.5 text-title-lg text-on-surface-variant pointer-events-none"
                              aria-hidden="true"
                            >
                              call
                            </span>
                            <input
                              type="tel"
                              inputMode="numeric"
                              autoComplete="tel"
                              value={loginPhone}
                              onChange={(e) => setLoginPhone(e.target.value)}
                              placeholder="+91 98765 43210"
                              className="w-full pl-11 pr-4 py-3 rounded-md bg-surface-container-low border border-outline-variant font-mono text-mono-md text-on-surface placeholder:text-outline focus:bg-surface-container-lowest focus:border-primary focus:ring-2 focus:ring-surface-variant focus:outline-none transition-colors duration-150"
                            />
                          </div>
                          <span className="font-label text-label-md text-on-surface-variant">
                            {t(language, "mobileHelper")}
                          </span>
                        </label>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={handleRequestLoginOtp}
                          className="w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-primary text-on-primary font-label text-label-lg transition-all duration-150 hover:bg-primary-container active:scale-[0.99] disabled:opacity-60 cursor-pointer"
                        >
                          {busy ? "Sending..." : t(language, "sendCode")}
                        </button>
                      </div>
                    )}

                    {phoneStep === 2 && (
                      <form onSubmit={handleVerifyLoginOtp} className="flex flex-col gap-4">
                        <div className="flex items-center justify-between gap-2 p-3 rounded-md bg-surface-container-low border border-outline-variant">
                          <div className="flex flex-col">
                            <span className="font-label text-label-md text-on-surface-variant">
                              {t(language, "codeSentTo")}
                            </span>
                            <span className="font-mono text-mono-md text-on-surface">{loginPhone}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setPhoneStep(1);
                              setLoginOtp("");
                            }}
                            className="font-label text-label-md text-primary hover:underline px-2 py-1 cursor-pointer"
                          >
                            {t(language, "change")}
                          </button>
                        </div>

                        <label className="flex flex-col gap-1.5 w-full">
                          <span className="font-label text-label-lg text-on-surface">
                            {t(language, "sixDigitCode")}
                          </span>
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            autoComplete="one-time-code"
                            value={loginOtp}
                            onChange={(e) => setLoginOtp(e.target.value)}
                            placeholder="123456"
                            className="w-full px-4 py-3 rounded-md bg-surface-container-low border border-outline-variant font-mono text-mono-md text-on-surface tracking-widest placeholder:text-outline focus:bg-surface-container-lowest focus:border-primary focus:ring-2 focus:ring-surface-variant focus:outline-none"
                          />
                          <span className="font-label text-label-md text-on-surface-variant">
                            {resendTimer > 0
                              ? `Didn't get the SMS? You can resend in ${resendTimer}s.`
                              : "You can request a new code if needed."}
                          </span>
                        </label>

                        <div className="flex flex-col gap-2">
                          <button
                            type="submit"
                            disabled={busy}
                            className="w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container disabled:opacity-60 cursor-pointer"
                          >
                            {busy ? "Verifying..." : t(language, "verifySignIn")}
                          </button>
                          <button
                            type="button"
                            disabled={busy || resendTimer > 0}
                            onClick={handleRequestLoginOtp}
                            className="w-full inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-surface-container-lowest text-primary border border-outline-variant font-label text-label-md hover:bg-surface-container-low disabled:opacity-50 cursor-pointer"
                          >
                            {t(language, "resendCode")}
                          </button>
                        </div>
                      </form>
                    )}

                    {phoneStep === 3 && (
                      <form onSubmit={handlePhoneSecondFactorPassword} className="flex flex-col gap-4">
                        <div className="p-3 rounded-md bg-surface-variant text-primary font-body text-body-md">
                          Phone verified for <strong className="font-mono">{phoneStep2State.loginId}</strong>. Enter your password to complete multi-factor sign-in.
                        </div>
                        <label className="flex flex-col gap-1.5 w-full">
                          <span className="font-label text-label-lg text-on-surface">
                            {t(language, "passwordLabel")}
                          </span>
                          <div className="relative flex items-center">
                            <input
                              type={phoneStep2State.showPw ? "text" : "password"}
                              autoComplete="current-password"
                              value={phoneStep2State.password}
                              onChange={(e) =>
                                setPhoneStep2State((s) => ({ ...s, password: e.target.value }))
                              }
                              placeholder="Enter your password"
                              className="w-full pl-4 pr-11 py-3 rounded-md bg-surface-container-low border border-outline-variant font-body text-body-lg text-on-surface focus:bg-surface-container-lowest focus:border-primary focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setPhoneStep2State((s) => ({ ...s, showPw: !s.showPw }))
                              }
                              className="absolute right-3 text-on-surface-variant hover:text-on-surface cursor-pointer"
                              aria-label="Toggle password visibility"
                            >
                              <span className="material-symbols-outlined text-title-lg">
                                {phoneStep2State.showPw ? "visibility_off" : "visibility"}
                              </span>
                            </button>
                          </div>
                        </label>
                        <div className="flex flex-col gap-2">
                          <button
                            type="submit"
                            disabled={busy}
                            className="w-full inline-flex items-center justify-center px-6 py-3 rounded-full bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container disabled:opacity-60 cursor-pointer"
                          >
                            {busy ? "Signing in..." : "Complete Sign In"}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPhoneStep(1);
                              setLoginOtp("");
                              setPhoneStep2State({ token: "", loginId: "", password: "", showPw: false });
                            }}
                            className="w-full py-2.5 rounded-full border border-outline-variant font-label text-label-md text-on-surface-variant cursor-pointer"
                          >
                            Use another number
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                )}

                {/* Method 2: User ID & Password (+ MFA Challenge) */}
                {loginMethod === "pid" && (
                  <div className="flex flex-col gap-4">
                    {!mfaState.required ? (
                      <form onSubmit={handlePasswordLogin} className="flex flex-col gap-4">
                        <label className="flex flex-col gap-1.5 w-full">
                          <span className="font-label text-label-lg text-on-surface">
                            {t(language, "userIdLabel")}
                          </span>
                          <input
                            type="text"
                            value={identifier}
                            onChange={(e) => setIdentifier(e.target.value)}
                            placeholder="SUP-000001 / ADM-... / DOC-... / PAT-..."
                            className="w-full px-4 py-3 rounded-md bg-surface-container-low border border-outline-variant font-mono text-mono-md text-on-surface placeholder:text-outline focus:bg-surface-container-lowest focus:border-primary focus:ring-2 focus:ring-surface-variant focus:outline-none"
                          />
                          <span className="font-label text-label-md text-on-surface-variant">
                            {t(language, "userIdHelper")}
                          </span>
                        </label>

                        <label className="flex flex-col gap-1.5 w-full">
                          <div className="flex items-center justify-between">
                            <span className="font-label text-label-lg text-on-surface">
                              {t(language, "passwordLabel")}
                            </span>
                            <Link
                              to="/forgot-password"
                              className="font-label text-label-md text-primary hover:underline"
                            >
                              {t(language, "forgotPassword")}
                            </Link>
                          </div>
                          <div className="relative flex items-center">
                            <input
                              type={showPassword ? "text" : "password"}
                              autoComplete="current-password"
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              placeholder="Enter your password"
                              className="w-full pl-4 pr-11 py-3 rounded-md bg-surface-container-low border border-outline-variant font-body text-body-lg text-on-surface placeholder:text-outline focus:bg-surface-container-lowest focus:border-primary focus:ring-2 focus:ring-surface-variant focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword((v) => !v)}
                              className="absolute right-3 text-on-surface-variant hover:text-on-surface cursor-pointer"
                              aria-label={showPassword ? "Hide password" : "Show password"}
                            >
                              <span className="material-symbols-outlined text-title-lg">
                                {showPassword ? "visibility_off" : "visibility"}
                              </span>
                            </button>
                          </div>
                        </label>

                        <button
                          type="submit"
                          disabled={busy}
                          className="w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container active:scale-[0.99] disabled:opacity-60 cursor-pointer"
                        >
                          {busy ? "Signing in..." : t(language, "signIn")}
                        </button>

                        <div className="flex items-center gap-3">
                          <span className="flex-1 h-px bg-outline-variant" />
                          <span className="font-label text-label-md text-on-surface-variant">
                            {t(language, "orGoogle")}
                          </span>
                          <span className="flex-1 h-px bg-outline-variant" />
                        </div>

                        <button
                          type="button"
                          onClick={handleGoogleSignIn}
                          className="w-full inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-surface-container-lowest text-on-surface border border-outline-variant font-label text-label-lg hover:bg-surface-container-low cursor-pointer"
                        >
                          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                            <path
                              fill="#4285F4"
                              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                            />
                            <path
                              fill="#34A853"
                              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                            />
                            <path
                              fill="#FBBC05"
                              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                            />
                            <path
                              fill="#EA4335"
                              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                            />
                          </svg>
                          <span>{t(language, "continueGoogle")}</span>
                        </button>
                      </form>
                    ) : (
                      <form onSubmit={handleMfaVerify} className="flex flex-col gap-4">
                        <div className="p-3 rounded-md bg-surface-variant text-primary font-body text-body-md">
                          Privileged security check: enter your authenticator TOTP or the 6-digit SMS MFA code sent to{" "}
                          <strong className="font-mono">{mfaState.maskedPhone || "your registered phone"}</strong>.
                        </div>
                        <label className="flex flex-col gap-1.5 w-full">
                          <span className="font-label text-label-lg text-on-surface">
                            6-digit MFA code
                          </span>
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            value={mfaState.code}
                            onChange={(e) => setMfaState((s) => ({ ...s, code: e.target.value }))}
                            placeholder="123456"
                            className="w-full px-4 py-3 rounded-md bg-surface-container-low border border-outline-variant font-mono text-mono-md text-on-surface tracking-widest focus:bg-surface-container-lowest focus:border-primary focus:outline-none"
                          />
                        </label>
                        <div className="flex flex-col gap-2">
                          <button
                            type="submit"
                            disabled={busy}
                            className="w-full inline-flex items-center justify-center px-6 py-3 rounded-full bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container cursor-pointer"
                          >
                            {busy ? "Verifying..." : "Verify MFA & sign in"}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setMfaState({ required: false, mfaToken: "", code: "", maskedPhone: "" })
                            }
                            className="w-full py-2.5 rounded-full border border-outline-variant font-label text-label-md text-on-surface-variant hover:bg-surface-container-low cursor-pointer"
                          >
                            Back
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* SIGN UP PANEL (Public Patient Registration Only) */}
            {mainTab === "signup" && (
              <form onSubmit={handleSignupComplete} className="flex flex-col gap-4">
                {signupStep === 1 ? (
                  <div className="flex flex-col gap-3.5">
                    <label className="flex flex-col gap-1.5 w-full">
                      <span className="font-label text-label-lg text-on-surface">
                        {t(language, "fullName")}
                      </span>
                      <input
                        type="text"
                        autoComplete="name"
                        value={signupForm.full_name}
                        onChange={(e) => setSignupForm((f) => ({ ...f, full_name: e.target.value }))}
                        placeholder="Ananya Sharma"
                        className="w-full px-4 py-3 rounded-md bg-surface-container-low border border-outline-variant font-body text-body-lg text-on-surface placeholder:text-outline focus:bg-surface-container-lowest focus:border-primary focus:outline-none"
                      />
                    </label>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="flex flex-col gap-1.5 w-full">
                        <span className="font-label text-label-lg text-on-surface">
                          {t(language, "dobLabel")}
                        </span>
                        <input
                          type="date"
                          value={signupForm.date_of_birth}
                          onChange={(e) =>
                            setSignupForm((f) => ({ ...f, date_of_birth: e.target.value }))
                          }
                          className="w-full px-3 py-3 rounded-md bg-surface-container-low border border-outline-variant font-body text-body-md text-on-surface focus:bg-surface-container-lowest focus:border-primary focus:outline-none"
                        />
                      </label>
                      <label className="flex flex-col gap-1.5 w-full">
                        <span className="font-label text-label-lg text-on-surface">
                          {t(language, "genderLabel")}
                        </span>
                        <select
                          value={signupForm.gender}
                          onChange={(e) => setSignupForm((f) => ({ ...f, gender: e.target.value }))}
                          className="w-full px-3 py-3 rounded-md bg-surface-container-low border border-outline-variant font-body text-body-md text-on-surface focus:bg-surface-container-lowest focus:border-primary focus:outline-none"
                        >
                          <option value="FEMALE">Female</option>
                          <option value="MALE">Male</option>
                          <option value="OTHER">Other</option>
                          <option value="PREFER_NOT_TO_SAY">Prefer not to say</option>
                        </select>
                      </label>
                    </div>

                    <label className="flex flex-col gap-1.5 w-full">
                      <span className="font-label text-label-lg text-on-surface">
                        {t(language, "mobileNumber")}
                      </span>
                      <div className="relative flex items-center">
                        <span
                          className="material-symbols-outlined absolute left-3.5 text-title-lg text-on-surface-variant pointer-events-none"
                          aria-hidden="true"
                        >
                          call
                        </span>
                        <input
                          type="tel"
                          inputMode="numeric"
                          autoComplete="tel"
                          value={signupForm.phone}
                          onChange={(e) => setSignupForm((f) => ({ ...f, phone: e.target.value }))}
                          placeholder="+91 98765 43210"
                          className="w-full pl-11 pr-4 py-3 rounded-md bg-surface-container-low border border-outline-variant font-mono text-mono-md text-on-surface placeholder:text-outline focus:bg-surface-container-lowest focus:border-primary focus:outline-none"
                        />
                      </div>
                    </label>

                    <label className="flex flex-col gap-1.5 w-full">
                      <div className="flex items-center justify-between">
                        <span className="font-label text-label-lg text-on-surface">
                          {t(language, "emailLabel")}
                        </span>
                        <span className="font-label text-label-md text-on-surface-variant">
                          {t(language, "optional")}
                        </span>
                      </div>
                      <input
                        type="email"
                        autoComplete="email"
                        value={signupForm.email}
                        onChange={(e) => setSignupForm((f) => ({ ...f, email: e.target.value }))}
                        placeholder="ananya@example.org"
                        className="w-full px-4 py-3 rounded-md bg-surface-container-low border border-outline-variant font-body text-body-md text-on-surface placeholder:text-outline focus:bg-surface-container-lowest focus:border-primary focus:outline-none"
                      />
                    </label>

                    <label className="flex flex-col gap-1.5 w-full">
                      <div className="flex items-center justify-between">
                        <span className="font-label text-label-lg text-on-surface">
                          {t(language, "addressLabel")}
                        </span>
                        <span className="font-label text-label-md text-on-surface-variant">
                          {t(language, "optional")}
                        </span>
                      </div>
                      <input
                        type="text"
                        value={signupForm.address}
                        onChange={(e) => setSignupForm((f) => ({ ...f, address: e.target.value }))}
                        placeholder="City, District, State"
                        className="w-full px-4 py-3 rounded-md bg-surface-container-low border border-outline-variant font-body text-body-md text-on-surface placeholder:text-outline focus:bg-surface-container-lowest focus:border-primary focus:outline-none"
                      />
                    </label>

                    <label className="flex flex-col gap-1.5 w-full">
                      <span className="font-label text-label-lg text-on-surface">
                        {t(language, "passwordLabel")}
                      </span>
                      <div className="relative flex items-center">
                        <input
                          type={showSignupPassword ? "text" : "password"}
                          autoComplete="new-password"
                          value={signupForm.password}
                          onChange={(e) => setSignupForm((f) => ({ ...f, password: e.target.value }))}
                          placeholder="At least 8 characters"
                          className="w-full pl-4 pr-11 py-3 rounded-md bg-surface-container-low border border-outline-variant font-body text-body-md text-on-surface placeholder:text-outline focus:bg-surface-container-lowest focus:border-primary focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowSignupPassword((v) => !v)}
                          className="absolute right-3 text-on-surface-variant hover:text-on-surface cursor-pointer"
                          aria-label={showSignupPassword ? "Hide password" : "Show password"}
                        >
                          <span className="material-symbols-outlined text-title-lg">
                            {showSignupPassword ? "visibility_off" : "visibility"}
                          </span>
                        </button>
                      </div>
                    </label>

                    <label className="flex items-start gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={signupForm.consent_acknowledged}
                        onChange={(e) =>
                          setSignupForm((f) => ({ ...f, consent_acknowledged: e.target.checked }))
                        }
                        className="mt-1 w-4 h-4 rounded-sm border-outline-variant text-primary focus:ring-primary"
                      />
                      <span className="font-body text-body-md text-on-surface-variant">
                        {t(language, "consentText")}
                      </span>
                    </label>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleSignupRequestOtp}
                      className="w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container disabled:opacity-60 cursor-pointer"
                    >
                      {busy ? "Sending OTP..." : t(language, "createAccount")}
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-4">
                    <div className="flex items-center justify-between gap-2 p-3 rounded-md bg-surface-container-low border border-outline-variant">
                      <div className="flex flex-col">
                        <span className="font-label text-label-md text-on-surface-variant">
                          Verify mobile number
                        </span>
                        <span className="font-mono text-mono-md text-on-surface">
                          {signupForm.phone}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSignupStep(1)}
                        className="font-label text-label-md text-primary hover:underline px-2 py-1 cursor-pointer"
                      >
                        Edit
                      </button>
                    </div>

                    <label className="flex flex-col gap-1.5 w-full">
                      <span className="font-label text-label-lg text-on-surface">
                        6-digit verification code
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        autoComplete="one-time-code"
                        value={signupOtp}
                        onChange={(e) => setSignupOtp(e.target.value)}
                        placeholder="123456"
                        className="w-full px-4 py-3 rounded-md bg-surface-container-low border border-outline-variant font-mono text-mono-md text-on-surface tracking-widest focus:bg-surface-container-lowest focus:border-primary focus:outline-none"
                      />
                      <span className="font-label text-label-md text-on-surface-variant">
                        We will generate your personal Patient ID right after verification
                      </span>
                    </label>

                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container disabled:opacity-60 cursor-pointer"
                    >
                      {busy ? "Creating account..." : t(language, "verifyFinish")}
                    </button>
                  </div>
                )}
              </form>
            )}
          </div>
        </article>

        {/* Quiet Trust & Low-Connectivity Footer */}
        <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-on-surface-variant px-4">
          <div className="inline-flex items-center gap-1.5">
            <span className="material-symbols-outlined text-title-md text-primary" aria-hidden="true">
              verified_user
            </span>
            <span className="font-label text-label-md">{t(language, "trustConsent")}</span>
          </div>
          <div className="inline-flex items-center gap-1.5">
            <span className="material-symbols-outlined text-title-md text-primary" aria-hidden="true">
              signal_cellular_alt
            </span>
            <span className="font-label text-label-md">{t(language, "trustNetwork")}</span>
          </div>
        </div>
      </main>

      {/* Minimal Footer with Provisioning / Hospital Onboarding Links */}
      <footer className="w-full max-w-5xl mx-auto flex flex-wrap items-center justify-center gap-4 text-on-surface-variant">
        <span className="font-label text-label-md">Swasthik Patient Care</span>
        <span aria-hidden="true" className="text-outline-variant">
          •
        </span>
        <Link to="/hospital-apply" className="font-label text-label-md text-primary hover:underline">
          {t(language, "hospitalApplyLink")}
        </Link>
        <span aria-hidden="true" className="text-outline-variant">
          •
        </span>
        <Link to="/activate" className="font-label text-label-md hover:text-primary">
          {t(language, "activateInviteLink")}
        </Link>
      </footer>
    </div>
  );
}
