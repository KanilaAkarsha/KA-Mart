import { Suspense, useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import {
  LayoutDashboard,
  Package,
  Boxes,
  ShoppingCart,
  Receipt,
  Calculator,
  Users,
  Truck,
  Wallet,
  Landmark,
  HandCoins,
  TrendingUp,
  ClipboardCheck,
  ArrowLeftRight,
  FileBarChart,
  Settings,
  Scale,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import { currentUser, tokenPayload } from "../utils";
import api from "../api";
import BrandLogo from "./BrandLogo";
import PageSkeleton from "./LoadingSkeleton";
import { useBusinessSettings } from "./BusinessSettings";
const nav = [
  ["/", "Dashboard", LayoutDashboard],
  ["/products", "Products", Package],
  ["/inventory", "Inventory", Boxes],
  ["/purchases", "Purchases", ShoppingCart],
  ["/sales", "Sales", Receipt],
  ["/cashier", "Cashier", Calculator],
  ["/customers", "Customers", Users],
  ["/suppliers", "Suppliers", Truck],
  ["/payables", "Payables & Receivables", Scale],
  ["/expenses", "Expenses", Wallet],
  ["/accounts", "Accounts", Landmark],
  ["/loans", "Loans", HandCoins],
  ["/cashflow", "Cash Flow", ArrowLeftRight],
  ["/pnl", "Profit & Loss", TrendingUp],
  ["/reports", "Reports", FileBarChart],
  ["/closing", "Daily Closing", ClipboardCheck],
  ["/settings", "Settings", Settings],
];
const clock = (ms) => {
  const d = new Date(ms);
  const sameDay =
    d.toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" }) ===
    new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" });
  return d.toLocaleString("en-LK", {
    timeZone: "Asia/Colombo",
    ...(sameDay ? {} : { month: "short", day: "numeric" }),
    hour: "numeric",
    minute: "2-digit",
  });
};
export default function Layout() {
  const [open, setOpen] = useState(false);
  const { settings } = useBusinessSettings();
  const user = currentUser();
  const payload = tokenPayload();
  const session = {
    loginAt: payload.iat && payload.iat * 1000,
    endsAt: payload.exp && payload.exp * 1000,
  };
  const isStaff = user.role === "staff";
  const cashierAllowed = !isStaff || user.cashierAccess !== false;
  return (
    <div className="app-shell min-h-screen md:flex">
      <aside
        className={`app-sidebar ${open ? "flex" : "hidden"} md:flex w-full md:w-64 text-white md:min-h-screen shrink-0`}
      >
        <div className="sidebar-brand">
          <div className="sidebar-logo-shell">
            <BrandLogo className="sidebar-logo" />
          </div>
          <button
            className="sidebar-close md:hidden"
            onClick={() => setOpen(false)}
            aria-label="Close navigation"
          >
            <X size={20} />
          </button>
        </div>
        <nav className="sidebar-nav">
          {nav
            .filter(
              ([to]) =>
                !isStaff ||
                ["/", "/products", "/customers", "/settings"].includes(to) ||
                (["/sales"].includes(to) && cashierAllowed) ||
                (to === "/cashier" && !isStaff),
            )
            .map(([to, label, Icon]) => (
              <NavLink
                key={to}
                to={to}
                end={to === "/"}
                onClick={() => setOpen(false)}
                className={({ isActive }) =>
                  `sidebar-link flex items-center gap-3 px-3 py-2 rounded-lg text-sm ${isActive ? "active" : ""}`
                }
              >
                <Icon size={18} />
                {label}
              </NavLink>
            ))}
        </nav>
        <div className="sidebar-footer">
          <div className="sidebar-user">
            <span className="sidebar-avatar">
              {(user.role || "U").slice(0, 1).toUpperCase()}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">
                {user.role === "staff" ? "Staff account" : "Administrator"}
              </span>
              <span className="block text-xs text-slate-400">
                {session.loginAt
                  ? `Logged in ${clock(session.loginAt)}`
                  : settings.businessName || "KA Mart"}
              </span>
              {session.endsAt && (
                <span className="block text-xs text-slate-400">
                  Session ends {clock(session.endsAt)}
                </span>
              )}
            </span>
          </div>
          <button
            onClick={async () => {
              // Record the logout time; never block logging out on the network.
              await api
                .post("/auth/logout", null, { timeout: 4000 })
                .catch(() => {});
              localStorage.removeItem("kam_token");
              localStorage.removeItem("kam_user");
              window.location.assign("/login");
            }}
            className="sidebar-logout flex items-center gap-2 text-sm"
          >
            <LogOut size={16} />
            Log out
          </button>
        </div>
      </aside>
      {open && (
        <button
          className="sidebar-backdrop md:hidden"
          onClick={() => setOpen(false)}
          aria-label="Close navigation"
        />
      )}
      <div className="app-content flex-1 min-w-0">
        <header className="app-header no-print">
          <button
            className="mobile-menu md:hidden"
            onClick={() => setOpen(!open)}
            aria-label={open ? "Close navigation" : "Open navigation"}
          >
            <Menu size={21} />
          </button>
          <div className="header-brand">
            <span className="header-business-label">BUSINESS</span>
            <span className="header-title">
              {settings.businessName || "Management"}
            </span>
          </div>
          <span className="header-status">
            <span className="status-dot" />
            Workspace
          </span>
        </header>
        <main className="app-main p-4 md:p-6">
          <Suspense fallback={<PageSkeleton />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  );
}
