import React, { Suspense, lazy, useCallback, useEffect, useState } from "react";

const MonitoringDashboard = lazy(() => import("./pages/MonitoringDashboard"));
const OperatorPortalPage = lazy(() => import("./pages/OperatorPortalPage"));

function getCurrentPath() {
  if (typeof window === "undefined") return "/";
  return `${window.location.pathname}${window.location.search}`;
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
  const [routeUrl, setRouteUrl] = useState(getCurrentPath);

  useEffect(() => {
    const onPopState = () => setRouteUrl(getCurrentPath());
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = useCallback((to) => {
    if (typeof window === "undefined") return;
    window.history.pushState({}, "", to);
    setRouteUrl(getCurrentPath());
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const pathname = routeUrl.split("?")[0];
  const isOperator = pathname === "/operator" || pathname.startsWith("/operator/");

  return (
    <Suspense fallback={<RouteFallback />}>
      {isOperator ? (
        <OperatorPortalPage onNavigate={navigate} />
      ) : (
        <MonitoringDashboard onNavigate={navigate} />
      )}
    </Suspense>
  );
}
