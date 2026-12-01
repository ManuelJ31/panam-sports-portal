import Link from "next/link";
import { Medal, Users } from "lucide-react";

// Entry point to a committee's sports section, shown on its report page.
export default function NocAthleteCard({
  nocCode,
  summary,
}: {
  nocCode: string;
  /** undefined when the committee has no athletes registered yet. */
  summary?: { athletes: number; sports: number; results: number };
}) {
  const body = (
    <>
      <div className="flex items-center gap-4">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-soft text-blue">
          <Users className="h-5 w-5" aria-hidden />
        </span>
        <div>
          <p className="eyebrow">Sports</p>
          <h2 className="font-display text-xl leading-tight text-navy">Athlete Tracking</h2>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-navy-soft">
            {summary ? (
              <>
                {summary.athletes} {summary.athletes === 1 ? "athlete" : "athletes"} &middot;{" "}
                {summary.sports} {summary.sports === 1 ? "sport" : "sports"} &middot;{" "}
                <Medal className="h-3.5 w-3.5" aria-hidden /> {summary.results}{" "}
                {summary.results === 1 ? "result" : "results"}
              </>
            ) : (
              "No athletes registered yet"
            )}
          </p>
        </div>
      </div>
      {summary && (
        <span className="mt-4 inline-flex items-center justify-center gap-2 rounded-full bg-navy px-5 py-2.5 text-sm font-medium text-paper transition-colors group-hover:bg-blue-dim sm:mt-0">
          Open athletes
          <span aria-hidden className="transition-transform group-hover:translate-x-0.5">
            &rarr;
          </span>
        </span>
      )}
    </>
  );

  const shell =
    "flex flex-col justify-between rounded-2xl border border-paper-line bg-paper p-5 shadow-card sm:flex-row sm:items-center sm:px-6";

  return summary ? (
    <Link
      href={`/athletes/${nocCode}`}
      className={`group ${shell} transition-all duration-300 hover:-translate-y-0.5 hover:shadow-cardHover`}
    >
      {body}
    </Link>
  ) : (
    <div className={shell}>{body}</div>
  );
}
