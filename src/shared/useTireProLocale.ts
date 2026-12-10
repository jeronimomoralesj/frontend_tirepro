"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

export type TireProLocale = "es" | "en";
const KEY = "tirepro.workspace.language";

export function getTireProLocale(): TireProLocale {
  if (typeof window === "undefined") return "es";
  const requested = new URLSearchParams(window.location.search).get("lang");
  if (requested === "en" || requested === "es") return requested;
  try {
    return window.sessionStorage.getItem(KEY) === "en" ? "en" : "es";
  } catch {
    return "es";
  }
}

export function useTireProLocale(): TireProLocale {
  const path = usePathname();
  const [locale, setLocale] = useState<TireProLocale>("es");
  useEffect(() => {
    const refresh = () => {
      const current = getTireProLocale();
      try { window.sessionStorage.setItem(KEY, current); } catch { /* locale remains usable with a URL */ }
      setLocale(current);
    };
    refresh();
    window.addEventListener("popstate", refresh);
    return () => window.removeEventListener("popstate", refresh);
  }, [path]);
  return locale;
}

export function useTireProCopy() {
  const locale = useTireProLocale();
  return (spanish: string, english: string) => locale === "en" ? english : spanish;
}
