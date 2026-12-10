'use client';

import { isColombiaOnlyDashboard } from "@/shared/colombiaWorkspace";
import { getTireProLocale, useTireProLocale } from "@/shared/useTireProLocale";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard, Plus, Settings, Search, Car, LogOut, Menu, X,
  ChevronLeft, ChevronRight, Truck, User2, Trash2, ClipboardList,
  Package, ShoppingCart, BookOpen, BarChart3, Sparkles, TriangleAlert,
} from "lucide-react";
import logo from "../../../public/logo_full.png";
import Image from "next/image";
import styles from "./dashboard-workspace.module.css";

// =============================================================================
// Types
// =============================================================================

type UserData    = { name: string; role: string; companyId: string };
type CompanyData = { name: string; profileImage?: string; plan: string };

type NavLink = { name: string; path: string; icon: React.ComponentType<{ className?: string }> };

// =============================================================================
// Constants — API base
// =============================================================================

const API_BASE = process.env.NEXT_PUBLIC_API_URL
  ? `${process.env.NEXT_PUBLIC_API_URL.replace(/\/$/, "")}/api`
  : "https://api.tirepro.com.co/api";

// =============================================================================
// Helpers — build nav links based on plan + role
// =============================================================================

const EN_NAV: Record<string, string> = {"Agregar": "Add tires", "Catálogo": "Catalog", "Perfil": "Profile", "Pedidos": "Orders", "Productos": "Products", "Estadísticas": "Statistics", "Resumen": "Overview", "Requiere atención": "Needs attention", "Desechos": "Disposals", "Gestión": "Management", "Vehículos": "Vehicles", "Buscar": "Search", "Asignaciones": "Assignments", "Modo IA": "Ana AI", "Agentes": "Automations", "Detalle": "Tire details", "Inventario": "Inventory"};

function buildLinks(plan: string, isAdmin: boolean, role?: string): NavLink[] {
  if (role === "viewer" || role === "regular") {
    return [
      { name: "Agregar", path: "/dashboard/agregarConductor", icon: Plus },
    ];
  }

  if (plan === "distribuidor") {
    if (role === "catalogo" || role === "catalogo_admin") {
      return [
        { name: "Catálogo", path: "/dashboard/catalogoSku", icon: BookOpen },
      ];
    }
    if (role === "marketplace_tracker") {
      return [
        { name: "Catálogo",     path: "/dashboard/catalogoSku",                 icon: BookOpen      },
        { name: "Perfil",       path: "/dashboard/marketplace/perfil",          icon: User2         },
        { name: "Pedidos",      path: "/dashboard/marketplace/pedidos",         icon: ShoppingCart  },
        { name: "Productos",    path: "/dashboard/marketplace/productos",       icon: Package       },
        { name: "Estadísticas", path: "/dashboard/marketplace/estadisticas",    icon: BarChart3     },
      ];
    }
    return [
      { name: "Resumen",   path: "/dashboard/distribuidor", icon: LayoutDashboard },
      { name: "Pedidos",   path: "/dashboard/pedidosDist",  icon: ShoppingCart    },
      { name: "Desechos",  path: "/dashboard/desechosDist", icon: Trash2          },
      { name: "Gestión",   path: "/dashboard/clientes",     icon: User2           },
      { name: "Vehículos", path: "/dashboard/vehiculoDist", icon: Truck           },
      { name: "Catálogo",  path: "/dashboard/catalogoSku",  icon: BookOpen        },
      { name: "Buscar",    path: "/dashboard/buscarDist",   icon: Search          },
      { name: "Agregar",   path: "/dashboard/agregarDist",  icon: Plus            },
    ];
  }

  if (plan === "plus" || plan === "pro") {
    const links: NavLink[] = [
      { name: "Resumen",    path: "/dashboard/resumen",    icon: LayoutDashboard },
      { name: "Requiere atención", path: "/dashboard/attention", icon: TriangleAlert },
    ];
    if (process.env.NEXT_PUBLIC_FLEET_ASSIGNMENTS_ENABLED === "true" && plan === "pro" && (isAdmin || role === "technician")) {
      links.push({ name: "Asignaciones", path: "/dashboard/assignments", icon: ClipboardList });
    }
    if (isAdmin) {
      links.push(
        { name: "Modo IA",  path: "/chat",          icon: Sparkles },
        { name: "Agentes", path: "/chat/agentes", icon: Sparkles },
      );
    }
    links.push(
      { name: "Detalle",    path: "/dashboard/detalle",    icon: ClipboardList   },
      { name: "Inventario", path: "/dashboard/inventario", icon: Package         },
      { name: "Vehículos",  path: "/dashboard/vehiculo",   icon: Car             },
      { name: "Agregar",    path: isAdmin ? "/dashboard/agregar" : "/dashboard/agregarConductor", icon: Plus },
      { name: "Buscar",     path: "/dashboard/buscar",     icon: Search          },
    );
    return links;
  }

  return [
    { name: "Agregar", path: "/dashboard/agregarConductor", icon: Plus },
  ];
}

// =============================================================================
// Avatar — company logo or initial
// =============================================================================

function CompanyAvatar({ company }: { company: CompanyData }) {
  return (
    <span className={styles.avatar} aria-hidden="true">
      {company.profileImage ? <img src={company.profileImage} alt="" /> : company.name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

function NavItem({
  link, active, compact, onClick, badge,
}: {
  link: NavLink; active: boolean; compact: boolean; onClick?: () => void; badge?: number;
}) {
  const Icon = link.icon;
  return (
    <Link href={link.path} onClick={onClick} className={styles.navItem}
      aria-current={active ? "page" : undefined} aria-label={compact ? link.name : undefined}
      title={compact ? link.name : undefined}>
      <Icon className={styles.navIcon} aria-hidden="true" />
      <span className={styles.navText}>{link.name}</span>
      {badge != null && badge > 0 && <span className={styles.navBadge}>{badge > 99 ? "99+" : badge}</span>}
    </Link>
  );
}

// =============================================================================
// Main Sidebar component
// =============================================================================

export default function Sidebar({
  collapsed,
  setCollapsed,
  isMobileOpen,
  setIsMobileOpen,
}: {
  collapsed: boolean;
  setCollapsed: (v: boolean) => void;
  isMobileOpen: boolean;
  setIsMobileOpen: (v: boolean) => void;
}) {
  const pathname = usePathname();
  const locale = useTireProLocale();
  const en = locale === "en" || getTireProLocale() === "en";
  const tr = (es: string, english: string) => en ? english : es;
  const [user,          setUser]          = useState<UserData | null>(null);
  const [company,       setCompany]       = useState<CompanyData | null>(null);
  const [openBidsCount,      setOpenBidsCount]      = useState<number>(0);
  const [pendingMarketplaceCount, setPendingMarketplaceCount] = useState<number>(0);
  const drawer = useRef<HTMLDialogElement>(null);
  const mobileToggle = useRef<HTMLButtonElement>(null);
  const mobileClose = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const raw   = localStorage.getItem("user");
    const token = localStorage.getItem("token");
    if (!raw || !token) {
      localStorage.clear();
      window.location.href = getTireProLocale() === "en" ? "/login?lang=en" : "/login";
      return;
    }
    try { setUser(JSON.parse(raw)); } catch { /* fall through to server fetch */ }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${API_BASE}/users/me`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        if (!res.ok || cancelled) return;
        const fresh = await res.json();
        if (!fresh?.id) return;
        const reconciled: UserData = {
          name:      fresh.name,
          role:      fresh.role,
          companyId: fresh.companyId ?? "",
        };
        try {
          const stored = JSON.parse(localStorage.getItem("user") ?? "{}");
          localStorage.setItem("user", JSON.stringify({
            ...stored, ...reconciled,
            id: fresh.id, email: fresh.email,
            userPlan: fresh.userPlan ?? stored.userPlan ?? "free",
            company: fresh.company ?? stored.company ?? null,
          }));
        } catch { /* ignore */ }
        setUser(reconciled);
      } catch { /* network blip */ }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!user?.companyId) return;
    import("@/shared/fetchCompany")
      .then(({ fetchCompany }) => fetchCompany(user.companyId))
      .then((c) => setCompany(c as CompanyData))
      .catch((err) => console.error("Error fetching company:", err));
  }, [user?.companyId]);

  useEffect(() => {
    const el = drawer.current;
    if (!el) return;
    if (!isMobileOpen) {
      if (el.open) el.close();
      return;
    }
    const desktop = window.matchMedia("(min-width: 1024px)");
    if (desktop.matches) { setIsMobileOpen(false); return; }
    if (!el.open) el.showModal();
    mobileClose.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeAtDesktop = () => { if (desktop.matches) setIsMobileOpen(false); };
    desktop.addEventListener("change", closeAtDesktop);
    return () => {
      desktop.removeEventListener("change", closeAtDesktop);
      if (el.open) el.close();
      document.body.style.overflow = previous;
    };
  }, [isMobileOpen, setIsMobileOpen]);

  useEffect(() => {
    if (en || getTireProLocale() === "en" || !user?.companyId || company?.plan !== "distribuidor") {
      setOpenBidsCount(0);
      return;
    }
    let cancelled = false;
    async function tick() {
      try {
        const token = typeof window !== "undefined" ? (localStorage.getItem("token") ?? "") : "";
        const res = await fetch(
          `${API_BASE}/marketplace/bid-requests/available?distributorId=${user!.companyId}`,
          { headers: token ? { Authorization: `Bearer ${token}` } : {} },
        );
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled) setOpenBidsCount(Array.isArray(data) ? data.length : 0);
      } catch { /* silent */ }
    }
    tick();
    const id = setInterval(tick, 60_000);
    return () => { cancelled = true; clearInterval(id); };
  }, [user?.companyId, company?.plan, en]);

  useEffect(() => {
    if (en || getTireProLocale() === "en" || !user?.companyId || company?.plan !== "distribuidor") {
      setPendingMarketplaceCount(0);
      return;
    }
    let cancelled = false;
    async function tick() {
      try {
        const token = typeof window !== "undefined" ? (localStorage.getItem("token") ?? "") : "";
        const res = await fetch(
          `${API_BASE}/marketplace/orders/distributor?distributorId=${user!.companyId}`,
          { headers: token ? { Authorization: `Bearer ${token}` } : {} },
        );
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled) return;
        const pending = Array.isArray(data)
          ? data.filter((o: { status?: string }) => o.status === "pendiente").length
          : 0;
        setPendingMarketplaceCount(pending);
      } catch { /* silent */ }
    }
    tick();
    const id = setInterval(tick, 60_000);
    return () => { cancelled = true; clearInterval(id); };
  }, [user?.companyId, company?.plan, en]);

  if (!user || !company) return null;

  const isAdmin = user.role === "admin";
  const canSeeSettings =
    isAdmin ||
    user.role === "catalogo" ||
    user.role === "catalogo_admin" ||
    user.role === "marketplace_tracker";
  const links = buildLinks(company.plan, isAdmin, user.role)
    .filter((link) => !en || !isColombiaOnlyDashboard(link.path))
    .map(link => en ? { ...link, name: (EN_NAV[link.name] ?? link.name) } : link);

  function handleLogout() {
    localStorage.clear();
    window.location.href = en ? "/login?lang=en" : "/login";
  }

  function closeMobile() { setIsMobileOpen(false); }

  const menuName = tr("Navegación del espacio de trabajo", "Workspace navigation");
  const companyIdentity = (
    <div className={styles.companyCard}>
      <CompanyAvatar company={company} />
      <div className={styles.companyText}>
        <p className={styles.companyName} title={company.name}>{company.name}</p>
        <p className={styles.userName} title={user.name}>{user.name}</p>
      </div>
    </div>
  );

  function renderNavigation(compact: boolean, mobile: boolean) {
    return (
      <nav className={styles.navGroup} aria-label={menuName}>
        {links.map((link) => (
          <NavItem key={link.path} link={link} compact={compact} active={pathname === link.path}
            onClick={mobile ? closeMobile : undefined}
            badge={link.path === "/dashboard/pedidosDist" ? openBidsCount + pendingMarketplaceCount
              : link.path === "/dashboard/marketplace/pedidos" ? pendingMarketplaceCount : undefined} />
        ))}
      </nav>
    );
  }

  function renderFooter(compact: boolean, mobile: boolean) {
    const items: NavLink[] = en ? [] : [{ name: "Marketplace", path: "/marketplace", icon: ShoppingCart }];
    if (canSeeSettings) items.push({ name: tr("Ajustes", "Settings"), path: "/settings", icon: Settings });
    const label = tr("Cerrar sesión", "Sign out");
    return (
      <div className={styles.sidebarFoot}>
        {items.map((link) => <NavItem key={link.path} link={link} compact={compact} active={pathname === link.path} onClick={mobile ? closeMobile : undefined} />)}
        <button type="button" className={`${styles.navItem} ${styles.signout}`} aria-label={compact ? label : undefined}
          title={compact ? label : undefined} onClick={handleLogout}>
          <LogOut className={styles.navIcon} aria-hidden="true" /><span className={styles.navText}>{label}</span>
        </button>
      </div>
    );
  }

  return (
    <>
      <header className={styles.mobileHeader}>
        <CompanyAvatar company={company} />
        <div className={styles.identity}>
          <p className={styles.companyName} title={company.name}>{company.name}</p>
          <p className={styles.userName} title={user.name}>{user.name}</p>
        </div>
        <button type="button" ref={mobileToggle} className={styles.menuButton} aria-controls="workspace-drawer"
          aria-expanded={isMobileOpen} aria-label={tr("Abrir menú", "Open menu")} onClick={() => setIsMobileOpen(true)}>
          <Menu size={17} aria-hidden="true" /><span>{tr("Menú", "Menu")}</span>
        </button>
      </header>

      <dialog ref={drawer} id="workspace-drawer" className={styles.drawer} aria-label={menuName}
        onCancel={closeMobile} onClose={() => {
          setIsMobileOpen(false);
          if (!window.matchMedia("(min-width: 1024px)").matches) mobileToggle.current?.focus({ preventScroll: true });
        }}
        onClick={(event) => {
          if (event.target !== event.currentTarget) return;
          const bounds = event.currentTarget.getBoundingClientRect();
          if (event.clientX < bounds.left || event.clientX > bounds.right) closeMobile();
        }}>
        <div className={styles.drawerHeader}>
          <Image src={logo} alt="TirePro" className={styles.brand} />
          <button type="button" className={styles.closeButton} ref={mobileClose} onClick={closeMobile}
            aria-label={tr("Cerrar menú", "Close menu")}><X size={18} aria-hidden="true" /></button>
        </div>
        {companyIdentity}
        {renderNavigation(false, true)}
        {renderFooter(false, true)}
      </dialog>

      <aside className={styles.sidebar} data-collapsed={collapsed ? "" : undefined}>
        <div className={styles.sidebarHeader}>
          <div className={styles.brandRow}>
            <Image src={logo} alt="TirePro" className={styles.brand} />
            <button type="button" className={styles.collapseButton} onClick={() => setCollapsed(!collapsed)}
              aria-label={collapsed ? tr("Expandir menú", "Expand menu") : tr("Contraer menú", "Collapse menu")}>
              {collapsed ? <ChevronRight size={17} aria-hidden="true" /> : <ChevronLeft size={17} aria-hidden="true" />}
            </button>
          </div>
          {companyIdentity}
        </div>
        {renderNavigation(collapsed, false)}
        {renderFooter(collapsed, false)}
      </aside>
    </>
  );
}
