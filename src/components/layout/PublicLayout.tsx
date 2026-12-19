import { lazy, Suspense, useState } from "react";
import { Outlet } from "@tanstack/react-router";
import { Navbar } from "./Navbar";
import { Footer } from "./Footer";
import { AnnouncementBar } from "./AnnouncementBar";
const SearchModal = lazy(() =>
  import("./SearchModal").then((m) => ({ default: m.SearchModal })),
);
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
      {searchOpen && (
        <Suspense
          fallback={
            <span role="status" className="sr-only">
              Opening search
            </span>
          }
        >
          <SearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
        </Suspense>
      )}
      <ScrollToTop />
      <ChatWidget />
      <CookieConsent />
    </>
  );
}
