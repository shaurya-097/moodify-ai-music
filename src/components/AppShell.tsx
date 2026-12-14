"use client";

import React, { useState } from "react";
import dynamic from "next/dynamic";
import { MusicProvider, useMusic } from "@/context/MusicContext";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";
import { MainContent } from "./MainContent";
import { PlayerBar } from "./PlayerBar";
import { QueueDrawer } from "./QueueDrawer";

const MoodScanModal = dynamic(
  () => import("./MoodScanModal").then((m) => m.MoodScanModal),
  { ssr: false }
);

function ShellInner() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { toast, isScanModalOpen, isQueueOpen } = useMusic();

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-black text-white">
      {/* Main Workspace: Sidebar + Scrollable Content */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <Sidebar
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />

        <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden p-2 pl-2 md:pl-0">
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl bg-[#121212]">
            <TopBar onOpenMobileMenu={() => setMobileMenuOpen(true)} />
            <div className="flex-1 overflow-y-auto">
              <MainContent />
            </div>
          </div>
        </main>
      </div>

      {/* Bottom Sticky Spotify Player Bar */}
      <PlayerBar />

      {/* Lazy Overlays */}
      {isQueueOpen && <QueueDrawer />}
      {isScanModalOpen && <MoodScanModal />}

      {/* Toast Notification */}
      {toast && (
        <div className="pointer-events-none fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[#2E77D0] px-4 py-2 text-xs font-semibold text-white shadow-xl backdrop-blur-md">
          {toast}
        </div>
      )}
    </div>
  );
}

export function AppShell() {
  return (
    <MusicProvider>
      <ShellInner />
    </MusicProvider>
  );
}
