import MonthlyPage from "./pages/MonthlyPage.jsx";
import AuthPage from "./pages/AuthPage.jsx";
import { useAuth } from "./auth/AuthContext.jsx";
import { useI18n } from "./i18n/I18nContext.jsx";

export default function App() {
  const { user } = useAuth();
  const { t } = useI18n();
  if (user === undefined) return <p className="p-8 text-sm opacity-70">{t("loading")}</p>;
  // key = user id: every section remounts after a login switch, so no old data lingers.
  return user ? <MonthlyPage key={user.id} /> : <AuthPage />;
}
