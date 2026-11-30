import React, { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, X } from "lucide-react";
import {
  getAudit,
  getCarbonAnalysis,
  getHealth,
  getMethodology,
  getOverview,
  refreshCache,
} from "./api/client";
import Navbar from "./components/Navbar";
import AddBatchModal from "./components/AddBatchModal";
import OverviewPage from "./pages/OverviewPage";
import BatchExplorerPage from "./pages/BatchExplorerPage";
import CarbonAnalysisPage from "./pages/CarbonAnalysisPage";
import AuditPage from "./pages/AuditPage";
import MethodologyPage from "./pages/MethodologyPage";
import { fm } from "./utils/format";

function getInitialRouteState() {
  if (typeof window === "undefined") {
    return { tab: "overview", fgId: "" };
  }
  const params = new URLSearchParams(window.location.search);
  const batchParam = params.get("batch");
  if (batchParam) {
    return { tab: "batch", fgId: batchParam };
  }
  return { tab: "overview", fgId: "" };
}

export default function App() {
  const initial = getInitialRouteState();
  const [activeTab, setActiveTab] = useState(initial.tab);
  const [selectedFgId, setSelectedFgId] = useState(initial.fgId);

  const [health, setHealth] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [batchRefreshKey, setBatchRefreshKey] = useState(0);
  const [toast, setToast] = useState(null);

  const [overview, setOverview] = useState({ data: null, loading: true, error: null });
  const [carbon, setCarbon] = useState({ data: null, loading: false, error: null });
  const [auditState, setAuditState] = useState({ data: null, loading: false, error: null });
  const [onlyReview, setOnlyReview] = useState(true);
  const [methodology, setMethodology] = useState({ data: null, loading: false, error: null });

  const showToast = useCallback((text) => {
    setToast(text);
    setTimeout(() => {
      setToast((curr) => (curr === text ? null : curr));
    }, 5500);
  }, []);

  const loadHealth = useCallback(() => {
    getHealth()
      .then((res) => setHealth(res))
      .catch(() => {});
  }, []);

  const loadOverview = useCallback(() => {
    setOverview((prev) => ({ ...prev, loading: true, error: null }));
    getOverview()
      .then((res) => setOverview({ data: res, loading: false, error: null }))
      .catch((err) => setOverview({ data: null, loading: false, error: err.message }));
  }, []);

  const loadCarbon = useCallback(() => {
    setCarbon((prev) => ({ ...prev, loading: true, error: null }));
    getCarbonAnalysis()
      .then((res) => setCarbon({ data: res, loading: false, error: null }))
      .catch((err) => setCarbon({ data: null, loading: false, error: err.message }));
  }, []);

  const loadAudit = useCallback((reviewFlag) => {
    setAuditState((prev) => ({ ...prev, loading: true, error: null }));
    getAudit(reviewFlag)
      .then((res) => setAuditState({ data: res, loading: false, error: null }))
      .catch((err) => setAuditState({ data: null, loading: false, error: err.message }));
  }, []);

  const loadMethodology = useCallback(() => {
    setMethodology((prev) => ({ ...prev, loading: true, error: null }));
    getMethodology()
      .then((res) => setMethodology({ data: res, loading: false, error: null }))
      .catch((err) => setMethodology({ data: null, loading: false, error: err.message }));
  }, []);

  // Initial load
  useEffect(() => {
    loadHealth();
    loadOverview();
  }, [loadHealth, loadOverview]);

  // Lazy load page data when navigating tabs
  useEffect(() => {
    if (activeTab === "carbon" && !carbon.data && !carbon.loading) {
      loadCarbon();
    }
    if (activeTab === "audit" && !auditState.data && !auditState.loading) {
      loadAudit(onlyReview);
    }
    if (activeTab === "methodology" && !methodology.data && !methodology.loading) {
      loadMethodology();
    }
  }, [
    activeTab,
    carbon.data,
    carbon.loading,
    auditState.data,
    auditState.loading,
    methodology.data,
    methodology.loading,
    onlyReview,
    loadCarbon,
    loadAudit,
    loadMethodology,
  ]);

  // Keep URL query ?batch=<fg_id> synced when exploring batches
  const handleSelectBatch = useCallback((fgId) => {
    setSelectedFgId(fgId);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (fgId) {
        url.searchParams.set("batch", fgId);
      } else {
        url.searchParams.delete("batch");
      }
      window.history.replaceState({}, "", url.toString());
    }
  }, []);

  const handleOpenBatchFromAnywhere = useCallback(
    (fgId) => {
      handleSelectBatch(fgId);
      setActiveTab("batch");
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [handleSelectBatch]
  );

  const handleToggleOnlyReview = useCallback(
    (nextVal) => {
      setOnlyReview(nextVal);
      loadAudit(nextVal);
    },
    [loadAudit]
  );

  const syncAllPages = useCallback(() => {
    loadHealth();
    loadOverview();
    if (carbon.data) loadCarbon();
    if (auditState.data) loadAudit(onlyReview);
    if (methodology.data) loadMethodology();
    setBatchRefreshKey((k) => k + 1);
  }, [
    loadHealth,
    loadOverview,
    loadCarbon,
    loadAudit,
    loadMethodology,
    carbon.data,
    auditState.data,
    methodology.data,
    onlyReview,
  ]);

  const handleRefreshAll = useCallback(() => {
    setRefreshing(true);
    refreshCache()
      .then((res) => {
        setHealth(res);
        loadOverview();
        if (carbon.data) loadCarbon();
        if (auditState.data) loadAudit(onlyReview);
        if (methodology.data) loadMethodology();
        setBatchRefreshKey((k) => k + 1);
      })
      .finally(() => setRefreshing(false));
  }, [
    loadOverview,
    loadCarbon,
    loadAudit,
    loadMethodology,
    carbon.data,
    auditState.data,
    methodology.data,
    onlyReview,
  ]);

  const handleBatchCreated = useCallback(
    (createdDetail) => {
      setAddModalOpen(false);
      syncAllPages();
      handleSelectBatch(createdDetail.fg_id);
      setActiveTab("batch");
      window.scrollTo({ top: 0, behavior: "smooth" });
      showToast(
        `Batch ${createdDetail.fg_id} tersimpan · ${fm(createdDetail.karbon?.g_per_kemasan, 0)} g CO₂e/kemasan · Audit: ${createdDetail.status_audit}`
      );
    },
    [syncAllPages, handleSelectBatch, showToast]
  );

  const handleBatchDeleted = useCallback(
    (deletedFgId) => {
      handleSelectBatch("");
      syncAllPages();
      showToast(`Batch ${deletedFgId} berhasil dihapus.`);
    },
    [handleSelectBatch, syncAllPages, showToast]
  );

  return (
    <div className="min-h-screen pb-14">
      <Navbar
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
        health={health}
        refreshing={refreshing}
        onRefresh={handleRefreshAll}
        onOpenAddBatch={() => setAddModalOpen(true)}
      />

      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -14 }}
            className="fixed right-5 top-20 z-[90] flex max-w-md items-center gap-2.5 rounded-2xl border border-emerald-500/40 bg-stone-950/95 px-4 py-3 text-xs font-medium text-emerald-200 shadow-2xl backdrop-blur-md"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span className="flex-1">{toast}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-stone-400 hover:text-stone-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <AddBatchModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        onCreated={handleBatchCreated}
      />

      <main className="mx-auto mt-6 max-w-7xl px-4 sm:px-6">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          >
            {activeTab === "overview" && (
              <OverviewPage
                data={overview.data}
                loading={overview.loading}
                error={overview.error}
                onNavigate={(tab) => setActiveTab(tab)}
              />
            )}

            {activeTab === "batch" && (
              <BatchExplorerPage
                selectedFgId={selectedFgId}
                onSelectFgId={handleSelectBatch}
                refreshKey={batchRefreshKey}
                onOpenAddBatch={() => setAddModalOpen(true)}
                onBatchDeleted={handleBatchDeleted}
              />
            )}

            {activeTab === "carbon" && (
              <CarbonAnalysisPage
                data={carbon.data}
                loading={carbon.loading}
                error={carbon.error}
                onOpenBatch={handleOpenBatchFromAnywhere}
              />
            )}

            {activeTab === "audit" && (
              <AuditPage
                data={auditState.data}
                loading={auditState.loading}
                error={auditState.error}
                onlyReview={onlyReview}
                onToggleOnlyReview={handleToggleOnlyReview}
                onOpenBatch={handleOpenBatchFromAnywhere}
              />
            )}

            {activeTab === "methodology" && (
              <MethodologyPage
                data={methodology.data}
                loading={methodology.loading}
                error={methodology.error}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}
