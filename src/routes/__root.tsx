import { createRootRoute, Link, Outlet, redirect, useRouterState } from "@tanstack/react-router";
// import { TanStackRouterDevtools } from "@tanstack/react-router-devtools";
import { TopBar } from "@/componenets/TopBar";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { useEffect } from "react";
import { isAuthenticated } from "@/lib/authVerification";
import { ensureTimezoneSynced } from "@/lib/timezoneSync";
import "../index.css";

// The marketing landing page owns the root path and renders its own
// full-bleed header and background, so it isn't wrapped in the app shell.
const BARE_ROUTES = new Set(["/"]);

// Pages that were folded into goals. Old bookmarks land on the goal list.
const RETIRED_PATHS = new Set([
  "/dashboard",
  "/daily-activity",
  "/agent",
  "/todo",
  "/habit-tracker",
  "/reminder",
  "/focus",
]);

function NotFound() {
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="text-lg font-semibold text-white">This page doesn't exist</p>
      <p className="text-sm text-white/60">Everything in Zendoro lives inside your goals.</p>
      <Link
        to="/goals"
        className="mt-2 rounded-lg bg-sky-500 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-sky-400"
      >
        Go to your goals
      </Link>
    </div>
  );
}

const RootLayout = () => {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  useDocumentTitle("Zendoro");

  // Report the browser's time zone once per sign-in (a no-op after that),
  // so reminder emails and deadlines use the user's local time.
  useEffect(() => {
    if (isAuthenticated()) ensureTimezoneSynced();
  }, [pathname]);

  if (BARE_ROUTES.has(pathname)) {
    return <Outlet />;
  }

  return (
    <main className="relative flex h-screen w-full flex-col overflow-hidden">
      {/* Background */}
      <div className="absolute inset-0 -z-10 bg-[#000000] bg-[radial-gradient(#ffffff33_1px,#00091d_1px)] bg-[size:20px_20px]"></div>

      <TopBar />

      <div className="flex-1 overflow-x-hidden overflow-y-auto">
        <Outlet />
      </div>
      {/* <TanStackRouterDevtools /> */}
    </main>
  );
};

export const Route = createRootRoute({
  beforeLoad: ({ location }) => {
    if (RETIRED_PATHS.has(location.pathname.replace(/\/+$/, ""))) {
      throw redirect({ to: "/goals", replace: true });
    }
  },
  component: RootLayout,
  notFoundComponent: NotFound,
});
