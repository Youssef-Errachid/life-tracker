import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Languages, Lock, LogIn, Mail, NotebookPen, UserPlus } from "lucide-react";
import { useAuth } from "../auth/AuthContext.jsx";
import { useI18n } from "../i18n/I18nContext.jsx";
import { gsap, reducedMotion, reveal, shake } from "../utils/motion.js";

const input = "w-full border border-line bg-white/60 px-2 py-1.5 text-sm outline-none focus:bg-white/80";

export default function AuthPage() {
  const { t, toggleLang } = useI18n();
  const { login, register } = useAuth();
  const [mode, setMode] = useState("login"); // "login" | "register"
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const isLogin = mode === "login";
  const card = useRef(null);
  const form = useRef(null);
  const errorBox = useRef(null);

  // The card slides in once; the form fields re-appear whenever you switch sign in / register.
  useLayoutEffect(() => {
    if (reducedMotion() || !card.current) return;
    const ctx = gsap.context(() => {
      gsap.from(card.current, { opacity: 0, y: 28, duration: 0.6, ease: "power3.out", clearProps: "opacity,transform" });
    }, card);
    return () => ctx.revert();
  }, []);
  useEffect(() => {
    if (form.current) reveal(form.current.children, { y: 8, stagger: 0.06, duration: 0.35 });
  }, [mode]);
  useEffect(() => {
    if (error) shake(errorBox.current);
  }, [error]);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await (isLogin ? login : register)(email.trim(), password);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div ref={card} className="w-full max-w-sm border border-line bg-paper p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h1 className="text-xl font-semibold flex items-center gap-2">
            <NotebookPen size={22} aria-hidden="true" /> {t("appTitle")}
          </h1>
          <button
            type="button"
            className="p-2 rounded border border-line hover:bg-unset/60"
            onClick={toggleLang}
            aria-label={t("language")}
          >
            <Languages size={16} />
          </button>
        </div>
        <h2 className="text-sm opacity-70 mb-4">{isLogin ? t("signInTitle") : t("registerTitle")}</h2>

        <form ref={form} onSubmit={submit} className="space-y-3">
          <label className="block text-sm">
            <span className="flex items-center gap-1.5 mb-0.5"><Mail size={14} aria-hidden="true" /> {t("email")}</span>
            <input
              type="email"
              dir="ltr"
              required
              autoFocus
              autoComplete="email"
              className={input}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label className="block text-sm">
            <span className="flex items-center gap-1.5 mb-0.5"><Lock size={14} aria-hidden="true" /> {t("password")}</span>
            <input
              type="password"
              dir="ltr"
              required
              minLength={isLogin ? undefined : 8}
              autoComplete={isLogin ? "current-password" : "new-password"}
              className={input}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {!isLogin && <span className="text-xs opacity-60">{t("passwordHint")}</span>}
          </label>
          {error && (
            <p ref={errorBox} role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={busy}
            className="w-full flex items-center justify-center gap-2 border border-line bg-done/60 hover:bg-done px-2 py-2 text-sm font-semibold disabled:opacity-60"
          >
            {isLogin ? <LogIn size={16} aria-hidden="true" /> : <UserPlus size={16} aria-hidden="true" />}
            {busy ? t("working") : isLogin ? t("signIn") : t("createAccount")}
          </button>
        </form>

        <button
          type="button"
          className="mt-4 text-sm underline opacity-80 hover:opacity-100"
          onClick={() => {
            setMode(isLogin ? "register" : "login");
            setError(null);
          }}
        >
          {isLogin ? t("noAccount") : t("haveAccount")}
        </button>
      </div>
    </div>
  );
}
