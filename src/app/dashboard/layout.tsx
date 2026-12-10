"use client";

import { useTireProLocale } from "@/shared/useTireProLocale";

import React from "react";
import Sidebar from "./sidebar";
import RouteGuard from "./RouteGuard";

export default function DashboardLayout({ children }) {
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
    <div lang={locale} className="flex min-h-screen" style={{ background: '#F8FAFC' }}>
      {/* Sidebar */}
      <Sidebar
        collapsed={collapsed}
        setCollapsed={setCollapsed}
        isMobileOpen={isMobileOpen}
        setIsMobileOpen={setIsMobileOpen}
      />

      {/* Main Content */}
      <main
        className={`
          flex-1
          min-w-0
          overflow-x-hidden
          transition-all
          duration-300
          ease-in-out
          ${collapsed ? "lg:ml-20" : "lg:ml-64"}
        `}
        style={{ maxWidth: "100%", boxSizing: "border-box" }}
      >
        <div className="pt-16 lg:pt-6 px-4 md:px-6 pb-8">
          <RouteGuard>{children}</RouteGuard>
        </div>
      </main>
    </div>
  );
}
