import { useState } from "react";
import { Outlet } from "@tanstack/react-router";
import { Navbar } from "./Navbar";
import { Footer } from "./Footer";
import { AnnouncementBar } from "./AnnouncementBar";
import { SearchModal } from "./SearchModal";
import {
  ChatWidget,
  CookieConsent,
  ScrollProgress,
  ScrollToTop,
} from "./SiteChrome";

export function PublicLayout() {
  const [searchOpen, setSearchOpen] = useState(false);
  return (
    <>
      <ScrollProgress />
      <AnnouncementBar />
      <Navbar onOpenSearch={() => setSearchOpen(true)} />
      <main id="main">
        <Outlet />
      </main>
      <Footer />
      <SearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
      <ScrollToTop />
      <ChatWidget />
      <CookieConsent />
    </>
  );
}
