import { useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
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
import { currentUser } from "../utils";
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
export default function Layout() {
  const [open, setOpen] = useState(false);
  const user = currentUser();
  const location = useLocation();
  const isStaff = user.role === "staff";
  const cashierAllowed = !isStaff || user.cashierAccess !== false;
  const currentPage =
    nav.find(([to]) =>
      to === "/" ? location.pathname === "/" : location.pathname.startsWith(to),
    )?.[1] || "KA Mart";
  return (
    <div className="app-shell min-h-screen md:flex">
      <aside
        className={`app-sidebar ${open ? "flex" : "hidden"} md:flex w-full md:w-64 text-white md:min-h-screen shrink-0`}
      >
        <div className="sidebar-brand">
          <img
            src="/IMG_0843.PNG"
            alt="KA Mart - Your One Stop Shopping Store"
            className="h-12 w-full object-contain object-left"
          />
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
              <span className="block text-xs text-slate-400">KA Mart</span>
            </span>
          </div>
          <button
            onClick={() => {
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
          <div className="min-w-0">
            <p className="header-eyebrow">KA MART MANAGEMENT</p>
            <h1 className="header-title">{currentPage}</h1>
          </div>
          <span className="header-status">
            <span className="status-dot" />
            Workspace
          </span>
        </header>
        <main className="app-main p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
