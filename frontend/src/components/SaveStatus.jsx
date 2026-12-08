import { AlertCircle, Check, Loader2 } from "lucide-react";
import { useI18n } from "../i18n/I18nContext.jsx";

// Small indicator for autosaved fields: unsaved dot -> spinner -> check, or an error.
export default function SaveStatus({ status }) {
  const { t } = useI18n();
  if (status === "saving") return <Loader2 size={12} className="animate-spin opacity-60" aria-label={t("saving")} />;
  if (status === "saved") return <Check size={12} className="text-green-700" aria-label={t("saved")} />;
  if (status === "error") return <AlertCircle size={12} className="text-red-700" aria-label={t("saveFailed")} />;
  if (status === "dirty") return <span className="inline-block size-1.5 rounded-full bg-amber-500" aria-label={t("unsaved")} />;
  return null;
}
