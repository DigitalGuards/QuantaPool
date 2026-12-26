import { useCallback, useEffect, useSyncExternalStore } from "react";
import { observer } from "mobx-react-lite";
import { BrowserRouter, Route, Routes } from "react-router";
import { Alerts } from "@/components/Alerts";
import { Header, TabBar } from "@/components/Layout/Header";
import { Footer } from "@/components/Layout/Footer";
import { TxBanner } from "@/components/TxBanner";
import { WalletPickerModal } from "@/components/WalletPickerModal";
import { QrPairModal } from "@/components/QrPairModal";
import { RouteSeo } from "@/components/RouteSeo";
import { ApprovalHint } from "@/components/ApprovalHint";
import { StakePage } from "@/pages/StakePage";
import { WithdrawalsPage } from "@/pages/WithdrawalsPage";
import { StatsPage } from "@/pages/StatsPage";
import { HowItWorksPage } from "@/pages/HowItWorksPage";
import { LegalPage } from "@/pages/LegalPage";
import { useStore } from "@/stores/store";

const App = observer(() => {
  const { poolStore } = useStore();

  useEffect(() => {
    void poolStore.init();
  }, [poolStore]);

  const subscribeApprovals = useCallback(
    (listener: () => void) => poolStore.approvals.subscribe(listener),
    [poolStore],
  );
  const approvalPending = useSyncExternalStore(subscribeApprovals, () =>
    poolStore.approvals.pending(),
  );

  return (
    <BrowserRouter>
      <RouteSeo />
      <Header />

      {/* The wallet a request is waiting for, named where the user is
          looking: a prompt can sit unseen behind the wallet's toolbar icon
          or on a paired device. It only informs, so clicks pass through. */}
      <div className="pointer-events-none fixed right-4 top-24 z-50 w-[calc(100%-2rem)] max-w-sm">
        <ApprovalHint
          wallet={poolStore.approvalWallet}
          pending={approvalPending}
          className="rounded-2xl bg-card [&:has([shown])]:shadow-xl"
        />
      </div>

      <Alerts />

      <main className="w-full flex-1">
        <Routes>
          <Route path="/" element={<StakePage />} />
          <Route path="/withdrawals" element={<WithdrawalsPage />} />
          <Route path="/stats" element={<StatsPage />} />
          <Route path="/how-it-works" element={<HowItWorksPage />} />
          <Route path="/legal" element={<LegalPage />} />
          <Route path="*" element={<StakePage />} />
        </Routes>
      </main>

      <Footer />
      <TabBar />
      <TxBanner />
      <WalletPickerModal />
      <QrPairModal />
    </BrowserRouter>
  );
});

export default App;
