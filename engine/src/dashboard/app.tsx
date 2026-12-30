import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createRootRoute,
  createRoute,
  createRouter,
  Navigate,
  retainSearchParams,
  RouterProvider,
} from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Shell } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SignedOutError } from "@/lib/api";
import { useAppQuery, useDashboardQuery, useLastDashboard } from "@/lib/dashboard";
import { readSearch } from "@/lib/search";
import { FindingsPage } from "@/pages/findings";
import { MemoryPage } from "@/pages/memory";
import { OverviewPage } from "@/pages/overview";
import { PullsPage } from "@/pages/pulls";
import { RunsPage } from "@/pages/runs";
import { SettingsPage } from "@/pages/settings";
import { SignInPage } from "@/pages/sign-in";
import { PeoplePage } from "@/pages/people";

const root = createRootRoute({
  component: Shell,
  notFoundComponent: () => <Navigate to="/" />,
  validateSearch: readSearch,
  search: { middlewares: [retainSearchParams(["repository", "days"])] },
});

const routeTree = root.addChildren([
  createRoute({ getParentRoute: () => root, path: "/", component: OverviewPage }),
  createRoute({ getParentRoute: () => root, path: "/pulls", component: PullsPage }),
  createRoute({ getParentRoute: () => root, path: "/findings", component: FindingsPage }),
  createRoute({ getParentRoute: () => root, path: "/runs", component: RunsPage }),
  createRoute({ getParentRoute: () => root, path: "/people", component: PeoplePage }),
  createRoute({ getParentRoute: () => root, path: "/memory", component: MemoryPage }),
  createRoute({ getParentRoute: () => root, path: "/settings", component: SettingsPage }),
]);

type Router = ReturnType<typeof createDashboardRouter>;

declare module "@tanstack/react-router" {
  interface Register {
    router: Router;
  }
}

export function openDashboard(element: Element): Root {
  const root = createRoot(element);

  root.render(
    <StrictMode>
      <QueryClientProvider client={new QueryClient()}>
        <TooltipProvider delay={200}>
          <App router={createDashboardRouter()} />
        </TooltipProvider>
      </QueryClientProvider>
    </StrictMode>,
  );

  return root;
}

function createDashboardRouter() {
  return createRouter({ routeTree });
}

type AppProps = { router: Router };

function App({ router }: AppProps) {
  const { data: app, error, refetch } = useAppQuery();

  if (app === undefined) {
    return <Waiting error={error} onRetry={refetch} />;
  }

  return (
    <>
      <title>{app.name}</title>
      <TabIcon logo={app.logo} look={app.look} pictures={app.pictures} />
      <Dashboard router={router} />
    </>
  );
}

type TabIconProps = Record<"logo" | "look" | "pictures", string | undefined>;

function TabIcon({ logo, look, pictures }: TabIconProps) {
  if (logo !== undefined) {
    return <link rel="icon" href={logo} />;
  }

  if (look !== "rings") {
    return <link rel="icon" href={`${pictures}/5.png`} />;
  }

  return ["light", "dark"].map((theme) => {
    const media = `(prefers-color-scheme: ${theme})`;
    return <link key={theme} rel="icon" media={media} href={`/rings/logo-${theme}.svg`} />;
  });
}

function Dashboard({ router }: AppProps) {
  const { data, error, isFetching, refetch } = useDashboardQuery();
  useLastDashboard();

  if (error instanceof SignedOutError) {
    return <SignInPage />;
  }

  if (data === undefined || (data.isOld && error !== null)) {
    return <Waiting error={isFetching ? null : error} onRetry={refetch} />;
  }

  return <RouterProvider router={router} />;
}

type WaitingProps = { error: Error | null; onRetry: () => void };

function Waiting({ error, onRetry }: WaitingProps) {
  return error === null ? (
    <p className="grid min-h-dvh place-content-center animate-in text-muted-foreground delay-300 fade-in fill-mode-backwards">
      Loading…
    </p>
  ) : (
    <main className="grid min-h-dvh place-content-center justify-items-center gap-3">
      <p>{error.message}</p>
      <Button variant="outline" onClick={() => onRetry()}>
        Try again
      </Button>
    </main>
  );
}
