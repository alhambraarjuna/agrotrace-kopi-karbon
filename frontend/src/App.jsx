import React, { Suspense, lazy, useCallback, useEffect, useState } from "react";
import { getAuthMe } from "./api/client";

const PortalGatewayPage = lazy(() => import("./pages/PortalGatewayPage"));
const PublicPassportPage = lazy(() => import("./pages/PublicPassportPage"));
const MonitoringDashboard = lazy(() => import("./pages/MonitoringDashboard"));
const OperatorPortalPage = lazy(() => import("./pages/OperatorPortalPage"));

const TOKEN_STORAGE_KEY = "agrotrace_auth_token";

function getCurrentLocation() {
  if (typeof window === "undefined") {
    return { pathname: "/", search: "" };
  }
  return {
    pathname: window.location.pathname || "/",
    search: window.location.search || "",
  };
}

function RouteFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0C0A09] px-4">
      <div className="glass-card rounded-2xl border border-amber-500/20 px-6 py-5 text-center">
        <div className="mx-auto h-7 w-7 animate-spin rounded-full border-2 border-amber-400 border-t-transparent" />
        <p className="mt-3 text-xs text-stone-400">Memuat AgroTrace...</p>
      </div>
    </div>
  );
}

export default function App() {
  const [loc, setLoc] = useState(getCurrentLocation);
  const [token, setToken] = useState(() =>
    typeof window !== "undefined" ? localStorage.getItem(TOKEN_STORAGE_KEY) || "" : ""
  );
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(() => !token);

  useEffect(() => {
    const onPopState = () => setLoc(getCurrentLocation());
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = useCallback((to, { replace = false } = {}) => {
    if (typeof window === "undefined") return;
    if (replace) {
      window.history.replaceState({}, "", to);
    } else {
      window.history.pushState({}, "", to);
    }
    setLoc(getCurrentLocation());
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const handleLogout = useCallback(() => {
    if (typeof window !== "undefined") {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
    setToken("");
    setUser(null);
    setAuthChecked(true);
    navigate("/", { replace: true });
  }, [navigate]);

  // Verify stored token on startup / token change
  useEffect(() => {
    if (!token) {
      setUser(null);
      setAuthChecked(true);
      return undefined;
    }
    let active = true;
    setAuthChecked(false);
    getAuthMe(token)
      .then((res) => {
        if (!active) return;
        setUser(res);
        setAuthChecked(true);
      })
      .catch(() => {
        if (!active) return;
        if (typeof window !== "undefined") {
          localStorage.removeItem(TOKEN_STORAGE_KEY);
        }
        setToken("");
        setUser(null);
        setAuthChecked(true);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const handleLoginSuccess = useCallback(
    (authRes) => {
      if (typeof window !== "undefined") {
        localStorage.setItem(TOKEN_STORAGE_KEY, authRes.access_token);
      }
      setToken(authRes.access_token);
      setUser({
        username: authRes.username,
        role: authRes.role,
        label: authRes.label,
      });
      setAuthChecked(true);
      if (authRes.role === "company") {
        navigate("/dashboard", { replace: true });
      } else {
        navigate("/input", { replace: true });
      }
    },
    [navigate]
  );

  const pathname = loc.pathname;
  const searchParams = new URLSearchParams(loc.search);
  const batchParam = searchParams.get("batch");
  const isRoot = pathname === "/" || pathname === "";
  const isPublicPassport = isRoot && Boolean(batchParam);

  // Route normalization & role-based guards (skip when viewing public QR passport)
  useEffect(() => {
    if (isPublicPassport) return;
    if (pathname === "/operator" || pathname.startsWith("/operator/")) {
      navigate("/input", { replace: true });
      return;
    }
    if (!authChecked) return;

    if (isRoot && user) {
      navigate(user.role === "company" ? "/dashboard" : "/input", { replace: true });
    } else if (pathname === "/dashboard") {
      if (!user) {
        navigate("/", { replace: true });
      } else if (user.role !== "company") {
        navigate("/input", { replace: true });
      }
    } else if (pathname === "/input") {
      if (!user) {
        navigate("/", { replace: true });
      } else if (user.role === "company") {
        navigate("/dashboard", { replace: true });
      }
    }
  }, [isPublicPassport, pathname, isRoot, authChecked, user, navigate]);

  // Priority 1: Public QR Carbon Passport (always open without login)
  if (isPublicPassport) {
    return (
      <Suspense fallback={<RouteFallback />}>
        <PublicPassportPage fgId={batchParam} onNavigate={navigate} />
      </Suspense>
    );
  }

  // Wait for /operator alias redirect or token validation
  if (pathname === "/operator" || pathname.startsWith("/operator/") || !authChecked) {
    return <RouteFallback />;
  }

  // Priority 2: Role-protected routes
  if (pathname === "/dashboard") {
    if (!user || user.role !== "company") {
      return <RouteFallback />;
    }
    return (
      <Suspense fallback={<RouteFallback />}>
        <MonitoringDashboard token={token} user={user} onLogout={handleLogout} />
      </Suspense>
    );
  }

  if (pathname === "/input") {
    if (!user || (user.role !== "operator" && user.role !== "field_admin")) {
      return <RouteFallback />;
    }
    return (
      <Suspense fallback={<RouteFallback />}>
        <OperatorPortalPage token={token} user={user} onLogout={handleLogout} />
      </Suspense>
    );
  }

  // Priority 3: Root Gateway '/' (redirecting if already logged in)
  if (isRoot && user) {
    return <RouteFallback />;
  }

  return (
    <Suspense fallback={<RouteFallback />}>
      <PortalGatewayPage onLoginSuccess={handleLoginSuccess} onNavigate={navigate} />
    </Suspense>
  );
}
