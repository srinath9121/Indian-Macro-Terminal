import { Link } from "react-router-dom";

export default function Footer() {
  return (
    <footer className="border-t border-border-subtle">
      <div className="mx-auto flex max-w-[1256px] flex-wrap items-center gap-x-5 gap-y-1 px-4 py-3 text-xs leading-relaxed text-text-secondary">
        <Link to="/" className="inline-flex items-center gap-2 py-1.5 font-semibold hover:underline focus-visible:outline focus-visible:outline-accent-teal">
          <img src="/favicon.svg" alt="" width="16" height="16" /> Indian Macro Terminal
        </Link>
        <p>Research use only. Data may be delayed or historical. This is not investment advice.</p>
      </div>
    </footer>
  );
}
