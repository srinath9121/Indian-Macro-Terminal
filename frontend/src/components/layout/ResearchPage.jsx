import Layout from "./Layout";
import "./research-page.css";

export default function ResearchPage({ title, description, shortcuts, className = "", children }) {
  return (
    <Layout>
      <div className={className ? "research-page " + className : "research-page"}>
        <header className="research-page-heading">
          <div>
            <h1>{title}</h1>
            <p>{description}</p>
          </div>
          {shortcuts && <nav className="research-shortcuts" aria-label="On this page">
            {shortcuts.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}
          </nav>}
        </header>
        {children}
      </div>
    </Layout>
  );
}
