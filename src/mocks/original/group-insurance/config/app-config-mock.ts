import type { AppConfig } from "@shared/types";

/**
 * Group PAS app config — new-business revamp.
 *
 * Primary rail: Home | Policy | Policy 2
 * Policy submenu: Dashboard, My Desk, RFQs, Plan Templates, Sales Cockpit
 * Policy 2 submenu: Dashboard, Workbench, RFQ2
 */
export const groupInsuranceAppConfig: AppConfig = {
  title: "Bharti AXA",
  description: "Group Policy Administration System",
  logo: {
    icon: "Shield",
    size: 32,
  },
  navigation: {
    menuItems: [
      {
        id: "home",
        label: "Home",
        url: "/home/dashboard",
        icon: "House",
      },
      // ── Policy ─────────────────────────────────────────────────────
      {
        id: "policy2",
        label: "Policy",
        url: "/policy/dashboard",
        icon: "Shield",
        allowedRoles: ["SALES", "UNDERWRITER", "ACTUARY", "ACTUARIAL", "OPS", "SENIOR_OPS", "OPS_MEMBER", "MEDICAL_OPS", "ADMIN", "UW_MANAGER"],
        subMenuItems: [
          // ── HOME ──────────────────────────────────────────────────────────
          {
            id: "policy2-dashboard",
            label: "Dashboard",
            url: "/policy/dashboard",
            icon: "LayoutDashboard",
            group: "HOME",
          },
          {
            id: "policy2-workbench",
            label: "Workbench",
            url: "/policy/workbench",
            icon: "ClipboardList",
            group: "HOME",
          },
          {
            id: "policy2-referrals",
            label: "Dispatch",
            url: "/policy/referrals",
            icon: "UserRoundCog",
            group: "HOME",
          },
          // ── POLICY ────────────────────────────────────────────────────────
          {
            id: "policy2-quotes",
            label: "Quotes",
            url: "/policy/quotes",
            icon: "FileText",
            group: "POLICY",
            activePrefix: "/policy/quotes/rfq-",
          },
          {
            id: "policy2-proposals",
            label: "Proposals",
            url: "/policy/proposals",
            icon: "Handshake",
            group: "POLICY",
            activePrefix: "/policy/proposals",
          },
          {
            id: "policy2-approvals",
            label: "Approvals",
            url: "/policy/approvals",
            icon: "ShieldCheck",
            group: "POLICY",
            allowedRoles: ["SENIOR_OPS", "UW_MANAGER"],
          },
          {
            id: "policy2-issuance",
            label: "Issuance",
            url: "/policy/issuance",
            icon: "ShieldCheck",
            group: "POLICY",
          },
          // ── INSIGHTS ──────────────────────────────────────────────────────
          {
            id: "policy2-analytics",
            label: "Analytics",
            url: "/policy/analytics",
            icon: "ChartNoAxesCombined",
            group: "INSIGHTS",
            disabled: true,
          },
          {
            id: "policy2-reports",
            label: "Reports",
            url: "/policy/reports",
            icon: "FileChartColumn",
            group: "INSIGHTS",
            disabled: true,
          },
          {
            id: "policy2-health",
            label: "Health",
            url: "/policy/health",
            icon: "HeartPulse",
            group: "INSIGHTS",
            disabled: true,
          },
          // ── CONFIGURE ─────────────────────────────────────────────────────
          {
            id: "policy2-plan-templates",
            label: "Plan Templates",
            url: "/policy/plan-templates",
            icon: "FileBox",
            group: "CONFIGURE",
          },
        ],
      },
      // ── Claims ────────────────────────────────────────────────────────────
      { id: "claims", label: "Claims", url: "/claims/dashboard", icon: "FileText" },
      // ── Billing ───────────────────────────────────────────────────────────
      { id: "billing", label: "Billing", url: "/billing/dashboard", icon: "CreditCard" },
      // ── Rule Engine ───────────────────────────────────────────────────────
      { id: "rule-engine", label: "Rule Engine", url: "/rule-engine/dashboard", icon: "Goal" },
      // ── Products ──────────────────────────────────────────────────────────
      { id: "products", label: "Products", url: "/products/dashboard", icon: "Package" },
      // ── Party ─────────────────────────────────────────────────────────────
      { id: "party", label: "Party", url: "/party/dashboard", icon: "Building2" },
    ],
  },
};

