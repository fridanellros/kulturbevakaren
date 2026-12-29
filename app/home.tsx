import type { FetchRunView } from "@/lib/jobs/fetch-runs";
import { fetchEventsNow } from "./actions";
import { FetchPanel } from "./fetch-panel";

interface Props {
  lastRun: FetchRunView | null | "unavailable";
}

/** The home page's content. Person cards come in roadmap step 12, above the panel. */
export function Home({ lastRun }: Props) {
  return (
    <main>
      <h1>Kulturbevakaren</h1>
      <FetchPanel lastRun={lastRun} fetchNow={fetchEventsNow} />
    </main>
  );
}
