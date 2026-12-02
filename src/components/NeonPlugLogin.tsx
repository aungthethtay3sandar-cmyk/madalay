import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, Eye, EyeOff, Globe, KeyRound, Mail, ShieldCheck, User } from 'lucide-react';
import type { Language, PublicUser } from '../types';
import { apiFetch, setStoredSessionToken } from '../utils/api';

interface NeonPlugLoginProps {
  language: Language;
  onToggleLanguage: () => void;
  onAuthenticated: (user: PublicUser) => void;
  onClose?: () => void;
}

const MASTER_ADMIN_EMAIL = 'aungthethtay3sandar@gmail.com';
const CUSTOMER_EMAIL_KEY = 'smg_remember_customer_email';
const ADMIN_EMAIL_KEY = 'smg_remember_admin_email';

function readStoredEmail(key: string): string {
  try {
    return window.localStorage.getItem(key) || '';
  } catch {
    return '';
  }
}

function writeStoredEmail(key: string, value: string | null) {
  try {
    if (value) {
      window.localStorage.setItem(key, value);
    } else {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}

const FLOATING_INPUT_CLASSES =
  'peer w-full h-[40px] px-1 text-[15px] text-[#7CE6FC] bg-transparent border-0 outline-none [&:-webkit-autofill]:[-webkit-text-fill-color:#7CE6FC] [&:-webkit-autofill]:[box-shadow:0_0_0_1000px_#020306_inset]';

const FLOATING_LABEL_CLASSES =
  'pointer-events-none absolute left-1 top-1/2 -translate-y-1/2 text-[15px] text-[#7CE6FC]/75 transition-all duration-300 peer-focus:-top-2 peer-focus:translate-y-0 peer-focus:text-[12px] peer-focus:text-[#FC36BE] peer-[:not(:placeholder-shown)]:-top-2 peer-[:not(:placeholder-shown)]:translate-y-0 peer-[:not(:placeholder-shown)]:text-[12px] peer-[:not(:placeholder-shown)]:text-[#7CE6FC]';

export const NeonPlugLogin: React.FC<NeonPlugLoginProps> = ({
  language,
  onToggleLanguage,
  onAuthenticated,
  onClose,
}) => {
  const [portalMode, setPortalMode] = useState<'customer' | 'admin'>('customer');
  const [isSignUp, setIsSignUp] = useState(false);
  const [isForgotPassword, setIsForgotPassword] = useState(false);

  // Sign-In state
  const [loginEmail, setLoginEmail] = useState(() => readStoredEmail(CUSTOMER_EMAIL_KEY));
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(() => Boolean(readStoredEmail(CUSTOMER_EMAIL_KEY)));

  // Sign-Up state
  const [signUpName, setSignUpName] = useState('');
  const [signUpLocation, setSignUpLocation] = useState('');
  const [signUpEmail, setSignUpEmail] = useState('');
  const [signUpPassword, setSignUpPassword] = useState('');
  const [showSignUpPassword, setShowSignUpPassword] = useState(false);
  const [agreedTerms, setAgreedTerms] = useState(true);

  // Forgot Password (Gmail OTP) state
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [showResetNewPassword, setShowResetNewPassword] = useState(false);
  const [showResetConfirmPassword, setShowResetConfirmPassword] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  const [submitting, setSubmitting] = useState(false);
  const [connectedPhase, setConnectedPhase] = useState<'idle' | 'loading' | 'done'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [backendOffline, setBackendOffline] = useState(false);

  const formatAuthError = (err: any, fallback: string): string => {
    const msg = String(err?.message || fallback);
    if (msg.includes('BACKEND_404') || msg.includes('(404)') || msg.includes('(405)')) {
      return language === 'my'
        ? 'Backend Server (API) မရှိသော Static/Share Link မှ ဝင်နေသောကြောင့် အကောင့်ဖွင့်/ဝင်၍ မရပါ။ Live Workspace URL (ais-dev) သို့မဟုတ် Deploy လုပ်ထားသော Server URL မှ ဝင်ရောက်ပါ။'
        : 'Backend API server is not running on this static preview URL (404). Please open the live Workspace App URL or Deploy the full-stack app.';
    }
    return msg;
  };

  useEffect(() => {
    let active = true;
    apiFetch<{ ok?: boolean }>('/api/health')
      .then(() => {
        if (active) setBackendOffline(false);
      })
      .catch((err: any) => {
        const msg = String(err?.message || '');
        if (active && (msg.includes('BACKEND_404') || msg.includes('(404)'))) {
          setBackendOffline(true);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const switchPortal = (nextPortal: 'customer' | 'admin') => {
    setPortalMode(nextPortal);
    setIsSignUp(false);
    setIsForgotPassword(false);
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoginPassword('');
    setShowLoginPassword(false);

    if (nextPortal === 'admin') {
      const savedAdmin = readStoredEmail(ADMIN_EMAIL_KEY);
      setLoginEmail(savedAdmin);
      setRememberMe(Boolean(savedAdmin));
    } else {
      const savedCustomer = readStoredEmail(CUSTOMER_EMAIL_KEY);
      setLoginEmail(savedCustomer);
      setRememberMe(Boolean(savedCustomer));
    }
  };

  const openSignUp = (e: React.MouseEvent) => {
    e.preventDefault();
    setPortalMode('customer');
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsForgotPassword(false);
    setIsSignUp(true);
  };

  const openSignIn = (e: React.MouseEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsForgotPassword(false);
    setIsSignUp(false);
  };

  const openForgotPassword = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsSignUp(false);
    setResetStep('request');
    setResetEmail(loginEmail.trim());
    setResetCode('');
    setResetNewPassword('');
    setResetConfirmPassword('');
    setIsForgotPassword(true);
  };

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = loginEmail.trim().toLowerCase();
    setErrorMsg(null);

    if (portalMode === 'admin' && trimmedEmail !== MASTER_ADMIN_EMAIL) {
      setErrorMsg(
        language === 'my'
          ? 'Admin Panel ဝင်ရန် Admin အကောင့်ကိုသာ အသုံးပြုပါ။ Customer အကောင့်ဖြစ်ပါက Customer သို့ ပြောင်းပါ။'
          : 'Admin Panel access is restricted to the Admin account. Switch to Customer for customer accounts.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const data = await apiFetch<{ token: string; user: PublicUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: trimmedEmail, password: loginPassword }),
      });

      if (data.user.role === 'admin' || portalMode === 'admin') {
        writeStoredEmail(ADMIN_EMAIL_KEY, rememberMe ? trimmedEmail : null);
      } else {
        writeStoredEmail(CUSTOMER_EMAIL_KEY, rememberMe ? trimmedEmail : null);
      }

      setStoredSessionToken(data.token);
      setConnectedPhase('loading');
      window.setTimeout(() => {
        setConnectedPhase('done');
        window.setTimeout(() => {
          onAuthenticated(data.user);
        }, 550);
      }, 650);
    } catch (err: any) {
      setErrorMsg(formatAuthError(err, 'Sign in failed'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agreedTerms) {
      setErrorMsg(
        language === 'my'
          ? 'စည်းကမ်းချက်များကို သဘောတူပေးပါ။'
          : 'Please agree to the terms & conditions.'
      );
      return;
    }

    const trimmedEmail = signUpEmail.trim().toLowerCase();
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const data = await apiFetch<{ token: string; user: PublicUser }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          email: trimmedEmail,
          password: signUpPassword,
          name: signUpName.trim(),
          location: signUpLocation.trim() || 'Yangon, Myanmar',
        }),
      });

      writeStoredEmail(CUSTOMER_EMAIL_KEY, trimmedEmail);
      setStoredSessionToken(data.token);
      setConnectedPhase('loading');
      window.setTimeout(() => {
        setConnectedPhase('done');
        window.setTimeout(() => {
          onAuthenticated(data.user);
        }, 550);
      }, 650);
    } catch (err: any) {
      setErrorMsg(formatAuthError(err, 'Registration failed'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendResetCode = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const targetEmail = resetEmail.trim().toLowerCase();
    if (!targetEmail) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      await apiFetch<{ ok: boolean }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: targetEmail }),
      });
      setResetStep('confirm');
      setResendCooldown(45);
      setSuccessMsg(
        language === 'my'
          ? `${targetEmail} သို့ ဂဏန်း ၆ လုံး အတည်ပြုကုဒ် ပို့ပြီးပါပြီ`
          : `Verification code sent to ${targetEmail}`
      );
    } catch (err: any) {
      setErrorMsg(formatAuthError(err, 'Failed to send verification code'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEmail = resetEmail.trim().toLowerCase();
    const cleanCode = resetCode.trim();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!/^\d{6}$/.test(cleanCode)) {
      setErrorMsg(
        language === 'my'
          ? 'Gmail သို့ ပို့ထားသော ဂဏန်း ၆ လုံး ကုဒ်ကို မှန်ကန်စွာ ထည့်ပါ။'
          : 'Please enter the 6-digit verification code from your Gmail.'
      );
      return;
    }
    if (resetNewPassword.length < 6) {
      setErrorMsg(
        language === 'my'
          ? 'Password အသစ်သည် အနည်းဆုံး ၆ လုံး ရှိရပါမည်။'
          : 'New password must be at least 6 characters.'
      );
      return;
    }
    if (resetNewPassword !== resetConfirmPassword) {
      setErrorMsg(
        language === 'my'
          ? 'Password အသစ် နှစ်ခု တူညီမှု မရှိပါ။'
          : 'New passwords do not match.'
      );
      return;
    }

    setSubmitting(true);
    try {
      await apiFetch<{ ok: boolean }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          email: targetEmail,
          code: cleanCode,
          newPassword: resetNewPassword,
        }),
      });
      setLoginEmail(targetEmail);
      setLoginPassword('');
      setIsForgotPassword(false);
      setResetStep('request');
      setResetCode('');
      setResetNewPassword('');
      setResetConfirmPassword('');
      setSuccessMsg(
        language === 'my'
          ? 'Password အသစ် ပြောင်းလဲပြီးပါပြီ — Password အသစ်ဖြင့် ဝင်ရောက်နိုင်ပါပြီ'
          : 'Password changed successfully! You can now sign in with your new password.'
      );
    } catch (err: any) {
      setErrorMsg(formatAuthError(err, 'Failed to reset password'));
    } finally {
      setSubmitting(false);
    }
  };

  const isAdmin = portalMode === 'admin';

  return (
    <div
      className="min-h-screen w-full bg-[#020306] text-[#7CE6FC] flex flex-col items-center justify-center px-4 py-6 font-['Poppins',sans-serif]"
      style={{
        backgroundImage:
          'radial-gradient(circle at 18% 18%, rgba(124, 230, 252, 0.11), transparent 46%), radial-gradient(circle at 84% 82%, rgba(252, 54, 190, 0.11), transparent 48%)',
      }}
    >
      {/* Top Bar: Brand + Back to Website + Language Toggle */}
      <div className="w-full max-w-[420px] flex items-center justify-between gap-2 mb-5">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/src/assets/images/restaurant_logo_emblem_1794755921418.jpg"
            alt="Shwe Mandalay Grill"
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-full object-cover border border-[#7CE6FC]/60 shadow-[0_0_14px_rgba(124,230,252,0.28)] shrink-0"
          />
          <span className="text-sm font-semibold text-[#7CE6FC] truncate">Shwe Mandalay Grill</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="glass-btn glass-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{language === 'my' ? 'ဝဘ်ဆိုက်သို့' : 'Website'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleLanguage}
            className="glass-btn glass-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-[#FC36BE]" />
            <span>{language === 'en' ? 'မြန်မာ' : 'EN'}</span>
          </button>
        </div>
      </div>

      {/* Animated Cyan & Magenta Glass Wrapper Card */}
      <div className="relative w-full max-w-[400px] h-[590px] bg-[#04070E]/90 backdrop-blur-xl rounded-[20px] border border-[#7CE6FC]/30 overflow-hidden transition-shadow duration-500 shadow-[0_0_32px_rgba(124,230,252,0.12)] hover:shadow-[0_0_46px_rgba(124,230,252,0.34)] focus-within:shadow-[0_0_46px_rgba(252,54,190,0.38)]">
        {connectedPhase !== 'idle' ? (
          <div className="w-full h-full flex flex-col items-center justify-center gap-4 px-8 text-center">
            {connectedPhase === 'loading' ? (
              <div className="w-12 h-12 rounded-full border-[3px] border-[#7CE6FC]/20 border-t-[#FC36BE] animate-spin shadow-[0_0_22px_rgba(252,54,190,0.45)]" />
            ) : (
              <div className="w-12 h-12 rounded-full border-2 border-[#7CE6FC] bg-[#7CE6FC]/15 text-[#7CE6FC] flex items-center justify-center shadow-[0_0_22px_rgba(124,230,252,0.55)]">
                <Check className="w-6 h-6" />
              </div>
            )}
            <h2 className="text-2xl font-bold text-[#7CE6FC] tracking-wide">
              {connectedPhase === 'loading'
                ? language === 'my'
                  ? 'စစ်ဆေးနေပါသည်...'
                  : 'Signing in...'
                : language === 'my'
                  ? 'အောင်မြင်စွာ ဝင်ရောက်ပြီးပါပြီ'
                  : 'Welcome Back!'}
            </h2>
            <p className="text-xs text-[#FC36BE]">
              {isAdmin
                ? language === 'my'
                  ? 'Admin Panel သို့ ဝင်ရောက်နေပါသည်'
                  : 'Opening Admin Panel...'
                : language === 'my'
                  ? 'Shwe Mandalay Grill သို့ ဝင်ရောက်နေပါသည်'
                  : 'Entering Shwe Mandalay Grill...'}
            </p>
          </div>
        ) : (
          <>
            {/* Sign-In Form Wrapper */}
            <div
              className={`absolute inset-0 w-full h-full px-8 sm:px-10 py-8 flex flex-col justify-center transition-transform duration-700 ease-in-out ${
                isSignUp || isForgotPassword
                  ? '-translate-y-full pointer-events-none'
                  : 'translate-y-0'
              }`}
            >
              <form onSubmit={handleSignInSubmit} className="w-full">
                <h2 className="text-[28px] font-bold text-[#7CE6FC] text-center leading-tight">
                  {isAdmin
                    ? language === 'my'
                      ? 'Admin Panel'
                      : 'Admin Panel'
                    : language === 'my'
                      ? 'Sign-in'
                      : 'Sign-in'}
                </h2>

                {/* User / Admin Panel Role Toggle */}
                <div className="mt-4 mb-5 grid grid-cols-2 gap-1.5 p-1 rounded-full bg-[#020306] border border-[#7CE6FC]/25">
                  <button
                    type="button"
                    onClick={() => switchPortal('customer')}
                    className={`flex items-center justify-center gap-1.5 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                      !isAdmin
                        ? 'glass-btn glass-btn-primary'
                        : 'text-[#7CE6FC]/70 hover:text-[#7CE6FC]'
                    }`}
                  >
                    <User className="w-3.5 h-3.5" />
                    <span>{language === 'my' ? 'Customer' : 'Customer'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => switchPortal('admin')}
                    className={`flex items-center justify-center gap-1.5 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                      isAdmin
                        ? 'glass-btn glass-btn-primary'
                        : 'text-[#7CE6FC]/70 hover:text-[#7CE6FC]'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>{language === 'my' ? 'Admin Panel' : 'Admin Panel'}</span>
                  </button>
                </div>

                {backendOffline && !errorMsg && (
                  <div className="mb-4 px-3 py-2 rounded-xl bg-[#FC36BE]/15 border border-[#FC36BE]/55 text-[#FFD4F1] text-xs leading-relaxed">
                    {language === 'my'
                      ? 'Backend Server မရှိသော Static/Share Link ဖြစ်နေသဖြင့် အကောင့်ဖွင့်/ဝင်မရနိုင်ပါ။ Live Workspace URL (ais-dev) သို့မဟုတ် Deploy URL ကို ဖွင့်ပါ။'
                      : 'Static preview URL detected without Backend API. Open the live Workspace URL or Deploy the full-stack server to sign in/up.'}
                  </div>
                )}

                {errorMsg && !isSignUp && !isForgotPassword && (
                  <div className="mb-4 px-3 py-2 rounded-xl bg-rose-950/80 border border-[#FC36BE]/70 text-rose-200 text-xs leading-relaxed">
                    {errorMsg}
                  </div>
                )}

                {successMsg && !isSignUp && !isForgotPassword && (
                  <div className="mb-4 px-3 py-2 rounded-xl bg-[#7CE6FC]/12 border border-[#7CE6FC]/60 text-[#7CE6FC] text-xs leading-relaxed">
                    {successMsg}
                  </div>
                )}

                {/* Email Input */}
                <div className="relative my-6 border-b-2 border-[#7CE6FC]/45 focus-within:border-[#FC36BE] transition-colors">
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder=" "
                    className={FLOATING_INPUT_CLASSES}
                  />
                  <label htmlFor="login-email" className={FLOATING_LABEL_CLASSES}>
                    {isAdmin
                      ? language === 'my'
                        ? 'Admin Email'
                        : 'Admin Email'
                      : language === 'my'
                        ? 'Email'
                        : 'Email'}
                  </label>
                </div>

                {/* Password Input */}
                <div className="relative my-6 border-b-2 border-[#7CE6FC]/45 focus-within:border-[#FC36BE] transition-colors">
                  <input
                    id="login-password"
                    type={showLoginPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder=" "
                    className={`${FLOATING_INPUT_CLASSES} pr-9`}
                  />
                  <label htmlFor="login-password" className={FLOATING_LABEL_CLASSES}>
                    {language === 'my' ? 'Password' : 'Password'}
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword((prev) => !prev)}
                    aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1 top-1/2 -translate-y-1/2 text-[#7CE6FC]/70 hover:text-[#FC36BE] transition-colors cursor-pointer"
                  >
                    {showLoginPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>

                {/* Remember me & Forgot password */}
                <div className="-mt-1 mb-5 pl-1 flex items-center justify-between gap-2">
                  <label className="text-[#7CE6FC] text-[13px] flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="accent-[#FC36BE] w-3.5 h-3.5 cursor-pointer"
                    />
                    <span>{language === 'my' ? 'မှတ်ထားမည်' : 'Remember me'}</span>
                  </label>
                  <button
                    type="button"
                    onClick={openForgotPassword}
                    className="text-[12px] text-[#FC36BE] hover:underline font-medium cursor-pointer"
                  >
                    {language === 'my' ? 'Password မေ့နေပါသလား?' : 'Forgot password?'}
                  </button>
                </div>

                {/* Submit Button */}
                <button
                  type="submit"
                  disabled={submitting}
                  className="glass-btn glass-btn-primary w-full h-[45px] disabled:opacity-60 text-[15px] font-semibold rounded-[30px] cursor-pointer transition-all duration-300 shadow-[0_0_18px_rgba(252,54,190,0.45)] hover:shadow-[0_0_28px_rgba(252,54,190,0.75)]"
                >
                  {submitting
                    ? '...'
                    : isAdmin
                      ? language === 'my'
                        ? 'Admin Panel ဝင်မည်'
                        : 'Admin Login'
                      : language === 'my'
                        ? 'ဝင်ရောက်မည်'
                        : 'Login'}
                </button>

                {/* Bottom Switch Link */}
                <div className="text-[13px] text-center mt-5">
                  {isAdmin ? (
                    <p className="text-[#7CE6FC]/85">
                      {language === 'my' ? 'Customer အကောင့်သုံးမလား? ' : 'Customer account? '}
                      <a
                        href="#customer-login"
                        onClick={(e) => {
                          e.preventDefault();
                          switchPortal('customer');
                        }}
                        className="text-[#FC36BE] font-medium hover:underline cursor-pointer"
                      >
                        {language === 'my' ? 'Customer Login' : 'Switch to Customer'}
                      </a>
                    </p>
                  ) : (
                    <p className="text-[#7CE6FC]/85">
                      {language === 'my' ? 'အကောင့်မရှိသေးဘူးလား? ' : "Don't have an account? "}
                      <a
                        href="#sign-up"
                        onClick={openSignUp}
                        className="text-[#FC36BE] font-medium hover:underline cursor-pointer"
                      >
                        {language === 'my' ? 'Sign Up' : 'Sign Up'}
                      </a>
                    </p>
                  )}
                </div>
              </form>
            </div>

            {/* Sign-Up Form Wrapper */}
            <div
              className={`absolute inset-x-0 top-full w-full h-full px-8 sm:px-10 py-6 flex flex-col justify-center transition-transform duration-700 ease-in-out ${
                isSignUp ? '-translate-y-full' : 'translate-y-0 pointer-events-none'
              }`}
            >
              <form onSubmit={handleSignUpSubmit} className="w-full">
                <h2 className="text-[28px] font-bold text-[#7CE6FC] text-center leading-tight mb-4">
                  {language === 'my' ? 'Sign Up' : 'Sign Up'}
                </h2>

                {backendOffline && !errorMsg && (
                  <div className="mb-3 px-3 py-2 rounded-xl bg-[#FC36BE]/15 border border-[#FC36BE]/55 text-[#FFD4F1] text-xs leading-relaxed">
                    {language === 'my'
                      ? 'Backend Server မရှိသော Static/Share Link ဖြစ်နေသဖြင့် အကောင့်ဖွင့်မရနိုင်ပါ။ Live Workspace URL (ais-dev) သို့မဟုတ် Deploy URL ကို ဖွင့်ပါ။'
                      : 'Static preview URL detected without Backend API. Open the live Workspace URL or Deploy the full-stack server to sign up.'}
                  </div>
                )}

                {errorMsg && isSignUp && (
                  <div className="mb-3 px-3 py-2 rounded-xl bg-rose-950/80 border border-[#FC36BE]/70 text-rose-200 text-xs leading-relaxed">
                    {errorMsg}
                  </div>
                )}

                {/* Username / Full Name */}
                <div className="relative my-5 border-b-2 border-[#7CE6FC]/45 focus-within:border-[#FC36BE] transition-colors">
                  <input
                    id="signup-name"
                    type="text"
                    required
                    value={signUpName}
                    onChange={(e) => setSignUpName(e.target.value)}
                    placeholder=" "
                    className={FLOATING_INPUT_CLASSES}
                  />
                  <label htmlFor="signup-name" className={FLOATING_LABEL_CLASSES}>
                    {language === 'my' ? 'Username / အမည်' : 'Username'}
                  </label>
                </div>

                {/* Delivery Location */}
                <div className="relative my-5 border-b-2 border-[#7CE6FC]/45 focus-within:border-[#FC36BE] transition-colors">
                  <input
                    id="signup-location"
                    type="text"
                    required
                    value={signUpLocation}
                    onChange={(e) => setSignUpLocation(e.target.value)}
                    placeholder=" "
                    className={FLOATING_INPUT_CLASSES}
                  />
                  <label htmlFor="signup-location" className={FLOATING_LABEL_CLASSES}>
                    {language === 'my' ? 'မြို့နယ် / လိပ်စာ' : 'Delivery Location'}
                  </label>
                </div>

                {/* Email */}
                <div className="relative my-5 border-b-2 border-[#7CE6FC]/45 focus-within:border-[#FC36BE] transition-colors">
                  <input
                    id="signup-email"
                    type="email"
                    required
                    value={signUpEmail}
                    onChange={(e) => setSignUpEmail(e.target.value)}
                    placeholder=" "
                    className={FLOATING_INPUT_CLASSES}
                  />
                  <label htmlFor="signup-email" className={FLOATING_LABEL_CLASSES}>
                    {language === 'my' ? 'Email' : 'Email'}
                  </label>
                </div>

                {/* Password */}
                <div className="relative my-5 border-b-2 border-[#7CE6FC]/45 focus-within:border-[#FC36BE] transition-colors">
                  <input
                    id="signup-password"
                    type={showSignUpPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={signUpPassword}
                    onChange={(e) => setSignUpPassword(e.target.value)}
                    placeholder=" "
                    className={`${FLOATING_INPUT_CLASSES} pr-9`}
                  />
                  <label htmlFor="signup-password" className={FLOATING_LABEL_CLASSES}>
                    {language === 'my' ? 'Password (အနည်းဆုံး ၆ လုံး)' : 'Password'}
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowSignUpPassword((prev) => !prev)}
                    aria-label={showSignUpPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1 top-1/2 -translate-y-1/2 text-[#7CE6FC]/70 hover:text-[#FC36BE] transition-colors cursor-pointer"
                  >
                    {showSignUpPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>

                {/* Agree Terms */}
                <div className="-mt-1 mb-5 pl-1">
                  <label className="text-[#7CE6FC] text-[13px] flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={agreedTerms}
                      onChange={(e) => setAgreedTerms(e.target.checked)}
                      className="accent-[#FC36BE] w-3.5 h-3.5 cursor-pointer"
                    />
                    <span>
                      {language === 'my'
                        ? 'စည်းကမ်းချက်များကို သဘောတူပါသည်'
                        : 'I agree to the terms & conditions'}
                    </span>
                  </label>
                </div>

                {/* Sign Up Button */}
                <button
                  type="submit"
                  disabled={submitting}
                  className="glass-btn glass-btn-primary w-full h-[45px] disabled:opacity-60 text-[15px] font-semibold rounded-[30px] cursor-pointer transition-all duration-300 shadow-[0_0_18px_rgba(252,54,190,0.45)] hover:shadow-[0_0_28px_rgba(252,54,190,0.75)]"
                >
                  {submitting ? '...' : language === 'my' ? 'အကောင့်ဖွင့်မည်' : 'Sign Up'}
                </button>

                {/* Switch Back to Sign In */}
                <div className="text-[13px] text-center mt-4">
                  <p className="text-[#7CE6FC]/85">
                    {language === 'my' ? 'အကောင့်ရှိပြီးသားလား? ' : 'Already have an account? '}
                    <a
                      href="#sign-in"
                      onClick={openSignIn}
                      className="text-[#FC36BE] font-medium hover:underline cursor-pointer"
                    >
                      {language === 'my' ? 'Sign In' : 'Sign In'}
                    </a>
                  </p>
                </div>
              </form>
            </div>

            {/* Forgot Password / Gmail Verification Reset Wrapper */}
            <div
              className={`absolute inset-x-0 top-full w-full h-full px-8 sm:px-10 py-6 flex flex-col justify-center overflow-y-auto transition-transform duration-700 ease-in-out ${
                isForgotPassword ? '-translate-y-full' : 'translate-y-0 pointer-events-none'
              }`}
            >
              {resetStep === 'request' ? (
                <form onSubmit={handleSendResetCode} className="w-full">
                  <div className="flex flex-col items-center text-center mb-5">
                    <div className="w-11 h-11 rounded-full bg-[#FC36BE]/15 border border-[#FC36BE]/55 text-[#FC36BE] flex items-center justify-center mb-3 shadow-[0_0_16px_rgba(252,54,190,0.28)]">
                      <Mail className="w-5 h-5" />
                    </div>
                    <h2 className="text-[24px] font-bold text-[#7CE6FC] leading-tight">
                      {language === 'my' ? 'Password ပြန်ယူမည်' : 'Reset Password'}
                    </h2>
                    <p className="text-xs text-[#7CE6FC]/70 mt-1.5 leading-relaxed">
                      {language === 'my'
                        ? 'သင့် Gmail သို့ ဂဏန်း ၆ လုံး အတည်ပြုကုဒ် ပို့ပေးပါမည်။'
                        : 'Enter your registered Gmail to receive a 6-digit verification code.'}
                    </p>
                  </div>

                  {errorMsg && isForgotPassword && (
                    <div className="mb-4 px-3 py-2 rounded-xl bg-rose-950/80 border border-[#FC36BE]/70 text-rose-200 text-xs leading-relaxed">
                      {errorMsg}
                    </div>
                  )}

                  <div className="relative my-6 border-b-2 border-[#7CE6FC]/45 focus-within:border-[#FC36BE] transition-colors">
                    <input
                      id="reset-email"
                      type="email"
                      required
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder=" "
                      className={FLOATING_INPUT_CLASSES}
                    />
                    <label htmlFor="reset-email" className={FLOATING_LABEL_CLASSES}>
                      {language === 'my' ? 'Gmail / Email လိပ်စာ' : 'Gmail / Email'}
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="glass-btn glass-btn-primary w-full h-[45px] disabled:opacity-60 text-[15px] font-semibold rounded-[30px] cursor-pointer transition-all duration-300 shadow-[0_0_18px_rgba(252,54,190,0.45)] hover:shadow-[0_0_28px_rgba(252,54,190,0.75)]"
                  >
                    {submitting
                      ? '...'
                      : language === 'my'
                        ? 'Gmail သို့ Code ပို့မည်'
                        : 'Send Code to Gmail'}
                  </button>

                  <div className="text-[13px] text-center mt-5">
                    <a
                      href="#sign-in"
                      onClick={openSignIn}
                      className="text-[#FC36BE] font-medium hover:underline cursor-pointer inline-flex items-center gap-1"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>{language === 'my' ? 'Sign In သို့ ပြန်သွားမည်' : 'Back to Sign In'}</span>
                    </a>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleConfirmResetPassword} className="w-full">
                  <div className="flex items-center justify-center gap-2 mb-2">
                    <KeyRound className="w-5 h-5 text-[#FC36BE]" />
                    <h2 className="text-[22px] font-bold text-[#7CE6FC] leading-tight">
                      {language === 'my' ? 'Password အသစ်ထည့်မည်' : 'Set New Password'}
                    </h2>
                  </div>

                  <div className="mb-3 px-3 py-2 rounded-xl bg-[#020306] border border-[#7CE6FC]/35 flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-[#7CE6FC]/80 truncate">{resetEmail}</span>
                    <button
                      type="button"
                      disabled={resendCooldown > 0 || submitting}
                      onClick={() => void handleSendResetCode()}
                      className="text-[#FC36BE] font-semibold hover:underline disabled:opacity-50 shrink-0 cursor-pointer"
                    >
                      {resendCooldown > 0
                        ? `${resendCooldown}s`
                        : language === 'my'
                          ? 'ပြန်ပို့မည်'
                          : 'Resend'}
                    </button>
                  </div>

                  {errorMsg && isForgotPassword && (
                    <div className="mb-3 px-3 py-2 rounded-xl bg-rose-950/80 border border-[#FC36BE]/70 text-rose-200 text-xs leading-relaxed">
                      {errorMsg}
                    </div>
                  )}
                  {successMsg && isForgotPassword && (
                    <div className="mb-3 px-3 py-2 rounded-xl bg-[#7CE6FC]/12 border border-[#7CE6FC]/60 text-[#7CE6FC] text-xs leading-relaxed">
                      {successMsg}
                    </div>
                  )}

                  {/* 6-digit Code */}
                  <div className="relative my-4 border-b-2 border-[#7CE6FC]/45 focus-within:border-[#FC36BE] transition-colors">
                    <input
                      id="reset-code"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder=" "
                      className={`${FLOATING_INPUT_CLASSES} tracking-[0.3em] font-mono`}
                    />
                    <label htmlFor="reset-code" className={FLOATING_LABEL_CLASSES}>
                      {language === 'my' ? 'Gmail မှ Code ၆ လုံး' : '6-Digit Gmail Code'}
                    </label>
                  </div>

                  {/* New Password */}
                  <div className="relative my-4 border-b-2 border-[#7CE6FC]/45 focus-within:border-[#FC36BE] transition-colors">
                    <input
                      id="reset-new-password"
                      type={showResetNewPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={resetNewPassword}
                      onChange={(e) => setResetNewPassword(e.target.value)}
                      placeholder=" "
                      className={`${FLOATING_INPUT_CLASSES} pr-9`}
                    />
                    <label htmlFor="reset-new-password" className={FLOATING_LABEL_CLASSES}>
                      {language === 'my' ? 'Password အသစ် (၆ လုံးအထက်)' : 'New Password'}
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowResetNewPassword((p) => !p)}
                      aria-label={showResetNewPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-1 top-1/2 -translate-y-1/2 text-[#7CE6FC]/70 hover:text-[#FC36BE] cursor-pointer"
                    >
                      {showResetNewPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>

                  {/* Confirm New Password */}
                  <div className="relative my-4 border-b-2 border-[#7CE6FC]/45 focus-within:border-[#FC36BE] transition-colors">
                    <input
                      id="reset-confirm-password"
                      type={showResetConfirmPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={resetConfirmPassword}
                      onChange={(e) => setResetConfirmPassword(e.target.value)}
                      placeholder=" "
                      className={`${FLOATING_INPUT_CLASSES} pr-9`}
                    />
                    <label htmlFor="reset-confirm-password" className={FLOATING_LABEL_CLASSES}>
                      {language === 'my' ? 'Password အသစ် ထပ်ရိုက်ပါ' : 'Confirm New Password'}
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowResetConfirmPassword((p) => !p)}
                      aria-label={showResetConfirmPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-1 top-1/2 -translate-y-1/2 text-[#7CE6FC]/70 hover:text-[#FC36BE] cursor-pointer"
                    >
                      {showResetConfirmPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="glass-btn glass-btn-primary w-full h-[44px] mt-2 disabled:opacity-60 text-[15px] font-semibold rounded-[30px] cursor-pointer transition-all duration-300 shadow-[0_0_18px_rgba(252,54,190,0.45)] hover:shadow-[0_0_28px_rgba(252,54,190,0.75)]"
                  >
                    {submitting
                      ? '...'
                      : language === 'my'
                        ? 'Password အသစ်ပြောင်းမည်'
                        : 'Change Password'}
                  </button>

                  <div className="flex items-center justify-between text-[12px] mt-4">
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg(null);
                        setSuccessMsg(null);
                        setResetStep('request');
                      }}
                      className="text-[#7CE6FC]/70 hover:text-[#7CE6FC] cursor-pointer"
                    >
                      {language === 'my' ? 'Email ပြန်ပြင်မည်' : 'Change Email'}
                    </button>
                    <a
                      href="#sign-in"
                      onClick={openSignIn}
                      className="text-[#FC36BE] font-medium hover:underline cursor-pointer"
                    >
                      {language === 'my' ? 'Back to Sign In' : 'Back to Sign In'}
                    </a>
                  </div>
                </form>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
