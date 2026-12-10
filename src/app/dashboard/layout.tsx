"use client";

import { useTireProLocale } from "@/shared/useTireProLocale";

import React from "react";
import Sidebar from "./sidebar";
import RouteGuard from "./RouteGuard";
import styles from "./dashboard-workspace.module.css";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const locale = useTireProLocale();
  const [collapsed, setCollapsed] = React.useState(false);
  const [isMobileOpen, setIsMobileOpen] = React.useState(false);

  // Apply Saturn V class on mount if active
  React.useEffect(() => {
    try {
      if (localStorage.getItem("saturnVActive") === "1") {
        document.documentElement.classList.add("saturn-v");
      }
    } catch { /* */ }
  }, []);

  return (
    <div lang={locale} className={styles.shell} data-collapsed={collapsed ? "" : undefined}>
      <Sidebar collapsed={collapsed} setCollapsed={setCollapsed} isMobileOpen={isMobileOpen} setIsMobileOpen={setIsMobileOpen} />
      <main className={styles.content} id="dashboard-main">
        <div className={styles.inner}><RouteGuard>{children}</RouteGuard></div>
      </main>
    </div>
  );
}
