import Link from "next/link";

/** Friendly 404 — used by the root not-found boundary (unknown routes & ids). */
export default function NotFound() {
  return (
    <div className="panel p-10 text-center space-y-4 max-w-lg mx-auto mt-10">
      <p className="text-5xl font-black text-accent" aria-hidden>
        404
      </p>
      <h1 className="text-xl font-bold text-text">Page not found</h1>
      <p className="text-sm text-text-muted">
        The page you are looking for does not exist — it may have been renamed,
        or the id may be wrong.
      </p>
      <div className="flex flex-wrap gap-2 justify-center">
        <Link href="/" className="btn btn-primary">
          Home
        </Link>
        <Link href="/lab" className="btn btn-secondary">
          Virtual Lab
        </Link>
        <Link href="/experiments" className="btn btn-secondary">
          Experiment Library
        </Link>
      </div>
    </div>
  );
}
