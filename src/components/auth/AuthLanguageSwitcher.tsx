"use client";

import React from "react";
import { Globe } from "lucide-react";
import { useT } from "@/i18n/I18nProvider";

/** Floating English / Arabic toggle for the signed-out pages (login, signup, forgot password). */
export default function AuthLanguageSwitcher() {
  const { lang, setLang } = useT();
  return (
    <div className="fixed top-4 end-4 z-50 flex items-center gap-1 rounded-full bg-white/95 border border-gray-200 shadow-md px-1.5 py-1">
      <Globe className="w-4 h-4 text-gray-400 mx-1.5" aria-hidden="true" />
      {([["en", "English"], ["ar", "العربية"]] as const).map(([code, label]) => (
        <button
          key={code}
          type="button"
          onClick={() => { if (code !== lang) void setLang(code); }}
          aria-current={code === lang ? "true" : undefined}
          className={`px-3 py-1 rounded-full text-[12px] font-semibold cursor-pointer transition-colors ${
            code === lang ? "bg-primary text-white" : "text-gray-600 hover:bg-gray-100"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
