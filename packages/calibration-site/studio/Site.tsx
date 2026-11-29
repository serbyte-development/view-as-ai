import { createElement, type ReactNode } from "react";
import { siteOrigin } from "./config";

export const pages = [
  {
    path: "/",
    title: "Alder & Form | Thoughtful websites for growing brands",
    description:
      "A small design studio bringing clear words, considered websites, and useful digital strategy to independent brands.",
    component: Home,
  },
  {
    path: "/about/",
    title: "About the studio | Alder & Form",
    description:
      "Meet the ideas behind Alder & Form: clear content, purposeful design, and room for a business to grow.",
    component: About,
  },
  {
    path: "/contact/",
    title: "Start a conversation | Alder & Form",
    description:
      "Gather your ideas, explore the project checklist, and prepare a useful brief for your next website.",
    component: Contact,
  },
] as const;

export function Site({
  path,
  title,
  description,
  origin,
  children,
}: {
  path: string;
  title: string;
  description: string;
  origin: string;
  children: ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{title}</title>
        <meta name="description" content={description} />
        <link rel="canonical" href={`${origin}${path}`} />
        <meta property="og:type" content="website" />
        <meta property="og:title" content={title} />
        <meta property="og:url" content={`${origin}${path}`} />
        <meta property="og:site_name" content="Alder & Form" />
        <meta name="theme-color" content="#eef3fb" />
        <link rel="icon" href="/assets/mark.svg" type="image/svg+xml" />
        <link rel="stylesheet" href="/assets/site.css" />
        {path === "/" && (
          <script type="application/ld+json">
            {JSON.stringify({
              "@context": "https://schema.org",
              "@type": "WebSite",
              name: "Alder & Form",
              url: origin,
              description:
                "An independent studio concept connecting thoughtful words with useful digital places.",
            })}
          </script>
        )}
        {path === "/about/" && (
          <style>
            {'.generated-note::after { content: "Good design makes room for the next chapter."; }'}
          </style>
        )}
        <script src="/assets/site.js" defer />
      </head>
      <body>
        <a className="skip-link sr-only" href="#main">
          {path === "/"
            ? "Continue to the studio story"
            : path === "/about/"
              ? "Go straight to the ideas behind the work"
              : "Jump ahead to the project conversation"}
        </a>
        <header className="site-header" role="banner">
          <div className="shell">
            <a className="wordmark" href="/" aria-label="Alder and Form home">
              <img src="/assets/mark.svg" alt="" width="40" height="40" />
              <span>
                Alder <i>&</i> Form<span className="small-note">Independent by design</span>
              </span>
            </a>
            <nav className="primary-nav" aria-label="Main">
              <a href="/" aria-current={path === "/" ? "page" : undefined}>
                Home
              </a>
              <a href="/about/" aria-current={path === "/about/" ? "page" : undefined}>
                About
              </a>
              <a
                className="nav-cta"
                href="/contact/"
                aria-current={path === "/contact/" ? "page" : undefined}
              >
                Contact
              </a>
            </nav>
          </div>
          {path === "/" && (
            <p id="studio-welcome" className="shell small-note">
              A thoughtful home for ambitious small brands.
            </p>
          )}
        </header>
        {children}
        <footer className="site-footer">
          <div className="shell footer-grid">
            <div>
              <a className="wordmark" href="/">
                Alder <i>&</i> Form
              </a>
              <p>Clear ideas. Considered places.</p>
            </div>
            <nav aria-label="Explore the studio" className="compact-links">
              <a href="/">Home</a>
              <a href="/about/">About</a>
              <a href="/contact/">Contact</a>
            </nav>
            <p className="small-note">
              A studio concept by <a href="https://www.serbyte.net/">Serbyte</a>.<br />
              The projects shown are original design studies.
            </p>
          </div>
          <div className="shell footer-bottom">
            <span>© 2026 Alder & Form</span>
            <span>Made with care for the small details.</span>
          </div>
        </footer>
      </body>
    </html>
  );
}

function Home() {
  return (
    <>
      <div className="shell utility-strip">
        <p id="season-note" className="banner">
          A fresh season starts with a more useful website.
        </p>
        <nav id="service-navigation" role="navigation" aria-label="Services">
          <a href="#services">Explore the shape of your next chapter</a>
        </nav>
      </div>
      <main id="main">
        <section className="hero shell">
          <div className="hero-grid">
            <div className="hero-copy">
              <p className="eyebrow">Web design · Brand direction · Digital strategy</p>
              <h1>
                Make a little
                <br />
                room for big ideas.
              </h1>
              <p id="home-opening">Every good website starts with a clear reason to exist.</p>
              <p>
                We bring structure to your story and character to your corner of the internet.
                Thoughtful websites for independent businesses with something worth sharing.
              </p>
              <div className="form-actions">
                <a className="button" href="/contact/">
                  Tell us what you have in mind
                </a>
                <a className="text-link" href="#work">
                  Explore the design studies
                </a>
              </div>
            </div>
            <div className="hero-art">
              <img
                id="hero-study"
                src="/assets/fieldwork.svg"
                alt="A cobalt workspace pairs a generous desktop layout with a compact mobile companion."
                width="960"
                height="720"
              />
              <p className="hero-note">A little clarity goes a long way.</p>
            </div>
          </div>
          <nav id="practice-links" className="compact-links" aria-label="Explore">
            <a href="#services">A clear route from first idea to finished website</a>
          </nav>
        </section>

        <section id="services" className="section shell">
          <div className="section-heading">
            <p className="eyebrow">A useful kind of beautiful</p>
            <h2>
              Good design has
              <br />a job to do.
            </h2>
            <p id="home-services" className="section-intro">
              A useful page answers a real question before asking for attention.
            </p>
          </div>
          <div className="service-grid">
            <article className="service-card">
              <h3>Websites with purpose</h3>
              <p>
                Give visitors an easy path through your work, your services, and the next step. We
                start with the questions people bring, then build a place that answers them.
              </p>
              <p id="feature-note" className="banner">
                The first screen should give every visitor a steady foothold.
              </p>
            </article>
            <article className="service-card">
              <h3>A story that sounds like you</h3>
              <p>
                A thoughtful identity gives your words somewhere to belong. Type, colour,
                photography, and a practical voice guide make the whole experience feel connected.
              </p>
              <p id="launch-note" className="promo-banner">
                A small launch deserves a well considered front door.
              </p>
            </article>
            <article className="service-card">
              <h3>A plan for what comes next</h3>
              <p>
                Good digital strategy helps you decide what earns a place on the page. We connect
                content, search, and a clear visitor journey from the beginning.
              </p>
              <p id="landing-note" className="ad">
                One focused landing page can hold a complete campaign story.
              </p>
            </article>
          </div>
          <aside id="capacity-note" className="ad-slot notice">
            A clear project scope leaves more room for thoughtful details.
          </aside>
        </section>

        <section id="work" className="section shell">
          <div className="section-heading">
            <p className="eyebrow">Design studies</p>
            <h2>
              Different stories.
              <br />
              The same attention.
            </h2>
            <p id="home-work" className="section-intro">
              These original concepts explore how a business can feel at home online.
            </p>
          </div>
          <div className="project-grid">
            <article className="project-card">
              <div className="project-visual">
                <img
                  id="interior-study"
                  src="/assets/interiors.svg"
                  title="An olive editorial layout gives a small interiors collection a quiet stage."
                  width="960"
                  height="720"
                />
              </div>
              <div className="project-copy">
                <p className="project-meta">Concept study · Interiors</p>
                <h3>A quieter kind of catalogue</h3>
                <p>
                  Generous photography, warm materials, and a simple route from curiosity to
                  enquiry. A study in giving a small collection the space it deserves.
                </p>
              </div>
            </article>
            <article className="project-card">
              <div className="project-visual">
                <img
                  id="journal-study"
                  src="/assets/journal.svg"
                  alt="A coral magazine layout gathers field notes into a generous reading rhythm."
                  title="An independent journal brings small observations into a larger conversation."
                  width="960"
                  height="720"
                />
              </div>
              <div className="project-copy">
                <p className="project-meta">Concept study · Editorial</p>
                <h3>A place for the interesting bits</h3>
                <p>
                  A flexible publication for stories that grow over time. Clear categories,
                  considered typography, and a reading experience that feels quietly inviting.
                </p>
              </div>
            </article>
          </div>
        </section>

        <section className="section shell split" id="process">
          <div>
            <p className="eyebrow">From the first conversation</p>
            <h2>
              Start with the
              <br />
              right questions.
            </h2>
            <p id="home-process">
              A shared project outline gives every decision a useful point of reference.
            </p>
            <p>
              Who needs this website? What are they trying to find? What should feel easier after
              they visit? The answers shape the work.
            </p>
            <a className="text-link" href="/about/">
              Get to know our approach
            </a>
          </div>
          <ol className="process-list">
            <li className="process-item">
              <h3>Find the thread</h3>
              <p>
                Gather the useful things: the offer, the audience, and the story that joins them.
              </p>
            </li>
            <li className="process-item">
              <h3>Give it a shape</h3>
              <p>Turn the outline into a clear structure, then bring the pages to life.</p>
            </li>
            <li className="process-item">
              <h3>Make it ready</h3>
              <p>
                Check the details, practise the handoff, and leave a sensible path for future
                changes.
              </p>
            </li>
          </ol>
        </section>

        <div className="shell utility-strip">
          <nav id="related-work" className="related-navigation">
            <a href="/about/#principles">See the thinking behind a considered first impression</a>
          </nav>
          <ul id="social-reading" className="social-links compact-links">
            <li>
              <a href="https://www.serbyte.net/">Follow the wider practice behind the studio</a>
            </li>
          </ul>
          <div id="share-work" className="share-buttons">
            <a
              href={`mailto:?subject=Alder%20%26%20Form&body=${encodeURIComponent(`${siteOrigin}/`)}`}
            >
              Pass a thoughtful design reference to a friend
            </a>
          </div>
          <p id="sharing-note" className="share-buttons">
            A useful reference is often the beginning of a better brief.
          </p>
        </div>
        <section className="section shell callout">
          <p className="eyebrow">A good place to begin</p>
          <h2>
            Your next chapter
            <br />
            can start small.
          </h2>
          <p id="home-closing">Bring one useful question and a little room for possibility.</p>
          <a className="button" href="/contact/">
            Start a conversation
          </a>
        </section>
      </main>
      <aside id="privacy-note" className="cookie-notice shell small-note">
        This studio website uses no advertising cookies.
      </aside>
      <div id="home-colophon" role="contentinfo" className="shell small-note">
        A carefully tended website can grow alongside the people who use it.
      </div>
    </>
  );
}

function About() {
  return (
    <>
      <div className="shell utility-strip">
        <nav id="about-trail" className="breadcrumb trail-line">
          <a href="/">Return to the studio front room</a>
          <span> / </span>
          <span>About</span>
        </nav>
        <nav id="about-utility" className="utility-nav">
          <a href="/contact/">Make a little space for your next idea</a>
        </nav>
      </div>
      <main id="main">
        <section className="hero shell">
          <p className="eyebrow">A small studio. A clear point of view.</p>
          <h1>
            Thoughtful by nature.
            <br />
            Useful by design.
          </h1>
          <p id="about-opening" className="section-intro">
            We believe small businesses deserve a considered place on the internet.
          </p>
          <div className="content-grid">
            <div className="prose">
              <p>
                Alder & Form is a studio concept built around a simple idea: a website should make
                the good things about a business easier to understand. Clear writing and careful
                design work together from the first sketch.
              </p>
              <p>
                Our practice starts with listening. A business has its own language, its own pace,
                and its own reasons for doing things. The best work gives those qualities a clear
                and useful form.
              </p>
              <p id="inline-principle">
                We use a{" "}
                <button
                  id="inline-term"
                  className="term-button"
                  type="button"
                  popoverTarget="compass-definition"
                >
                  content compass
                  <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12">
                    <path d="M6 2v8M2 6h8" stroke="currentColor" />
                  </svg>
                </button>{" "}
                to keep each page connected to a practical purpose.
              </p>
              <div id="compass-definition" popover="auto" className="definition">
                <h2>A direction for the words</h2>
                <p>This planning method connects each page to one useful reader question.</p>
                <button type="button" popoverTarget="compass-definition" popoverTargetAction="hide">
                  Close definition
                </button>
              </div>
            </div>
            <div>
              <aside id="studio-margin" role="complementary" className="side-note">
                <h2>A note from the margin</h2>
                <p>A smaller list of priorities can make a stronger piece of work.</p>
              </aside>
              <aside id="planning-margin" className="contextual-sidebar side-note">
                <h2>A useful starting point</h2>
                <p>A clear working rhythm gives good ideas room to settle.</p>
              </aside>
            </div>
          </div>
        </section>

        <section id="principles" className="section shell">
          <div className="section-heading">
            <p className="eyebrow">How we think</p>
            <h2>
              Keep the useful things
              <br />
              close to the surface.
            </h2>
            <p id="about-principles" className="section-intro">
              Our working principles give everyday design decisions a consistent direction.
            </p>
          </div>
          <div className="service-grid visibility-notes">
            <article className="service-card">
              <h3>Clarity comes first</h3>
              <p id="clear-words" className="hidden">
                Clear words give a quiet business a confident introduction.
              </p>
              <p id="useful-pause" className="hide">
                A useful pause can reveal what a busy page is missing.
              </p>
              <p id="reading-space" className="d-none">
                Generous reading space helps a thoughtful story find its pace.
              </p>
              <p id="small-screen" className="hidden-xs">
                Small screens deserve the same careful welcome as large ones.
              </p>
            </article>
            <article className="service-card">
              <h3>Make room to grow</h3>
              <p id="flexible-system" className="hidden-sm">
                A flexible system leaves space for tomorrow's useful additions.
              </p>
              <p id="steady-rhythm" className="hidden-md">
                A steady visual rhythm helps separate ideas feel connected.
              </p>
              <p id="simple-route" className="hidden-lg">
                A simple route through the work makes the next step clearer.
              </p>
              <p id="lasting-details" className="hidden" style={{ color: "inherit" }}>
                Small thoughtful details can give a website a lasting character.
              </p>
            </article>
            <article className="service-card">
              <h3>Let the work breathe</h3>
              <p id="quiet-structure" className="invisible">
                A quiet structure gives distinctive work a little breathing room.
              </p>
              <p id="honest-language" className="opacity-0">
                Honest language helps a new visitor feel properly welcomed.
              </p>
              <p id="human-pace" aria-hidden="true">
                A human pace makes room for a more considered response.
              </p>
              <p id="finishing-note">
                The finishing details should support the reason the page exists.
              </p>
            </article>
          </div>
        </section>

        <section className="section shell split" id="working-notes">
          <div className="prose">
            <p className="eyebrow">The working notebook</p>
            <h2>
              A few ideas
              <br />
              we keep returning to.
            </h2>
            <p id="about-notebook">
              A good working notebook holds the questions that deserve another look.
            </p>
            <p>
              Some notes are ready to share. Others stay folded into the notebook until the right
              moment. A little space between an idea and a decision often improves both.
            </p>
            <details>
              <summary>Open a page from the notebook</summary>
              <p id="notebook-detail">
                The most useful first sketch leaves room for a better second thought.
              </p>
            </details>
            <p id="generated-line" className="generated-note small-note" />
          </div>
          <div className="image-grid">
            <figure className="image-card">
              <img id="unlabelled-study" src="/assets/detail-a.svg" width="960" height="720" />
              <figcaption>Looking for a quieter rhythm.</figcaption>
            </figure>
            <figure className="image-card">
              <img id="empty-study" src="/assets/detail-b.svg" alt="" width="960" height="720" />
              <figcaption>Making room for the story.</figcaption>
            </figure>
          </div>
          <div className="visibility-notes">
            <p id="folded-note" hidden>
              A folded page keeps the first idea close for another day.
            </p>
            <p id="saved-note" style={{ display: "none" }}>
              A saved thought can become the starting point of a future conversation.
            </p>
            <p id="reserved-note" style={{ visibility: "hidden" }}>
              A reserved corner gives an unfinished idea room to develop.
            </p>
            <p id="faint-note" style={{ opacity: 0 }}>
              A faint pencil line can suggest the shape of something useful.
            </p>
            <p id="filed-note" className="archived-note">
              A filed sketch can offer a fresh answer when the question changes.
            </p>
            <p id="quiet-draft" className="hidden" style={{ display: "none" }}>
              A quiet draft keeps the early possibilities open a little longer.
            </p>
          </div>
        </section>

        <section className="section shell" id="details">
          <div className="section-heading">
            <p className="eyebrow">The details add up</p>
            <h2>
              Give each part
              <br />a reason to belong.
            </h2>
            <p id="about-details">
              Typography, structure, and language work best when they support the same idea.
            </p>
          </div>
          <div className="service-grid">
            <div className="service-card">
              <h3>Words and shapes</h3>
              <svg
                id="lettering-study"
                viewBox="0 0 400 100"
                width="400"
                height="100"
                role="img"
                aria-label="A studio lettering study"
              >
                <text x="12" y="58" fontSize="24" fill="currentColor">
                  Give every word a little room.
                </text>
              </svg>
              <p>A quiet typographic detail can give a whole page its character.</p>
            </div>
            <div className="service-card">
              <h3>A useful equation</h3>
              {createElement(
                "math",
                { id: "studio-equation" },
                createElement(
                  "mtext",
                  null,
                  "Clear purpose plus thoughtful structure creates a useful beginning.",
                ),
              )}
              <p>Every part of the page should help a reader understand where they are.</p>
            </div>
            <div className="service-card">
              <h3>A shared reference</h3>
              <nav
                id="structured-trail"
                className="breadcrumbs"
                itemScope
                itemType="https://schema.org/BreadcrumbList"
              >
                <span itemProp="itemListElement" itemScope itemType="https://schema.org/ListItem">
                  <a itemProp="item" href="/">
                    <span itemProp="name">Follow the thread back to the studio introduction</span>
                  </a>
                  <meta itemProp="position" content="1" />
                </span>
              </nav>
              <p>A shared starting point keeps the conversation connected.</p>
            </div>
          </div>
        </section>
        <section className="section shell callout">
          <h2>
            A little curiosity
            <br />
            is a good beginning.
          </h2>
          <p id="about-closing">The next useful idea often arrives in an ordinary conversation.</p>
          <a className="button" href="/contact/">
            Bring your questions
          </a>
        </section>
      </main>
      <nav id="about-bottom-trail" className="breadcrumbs shell compact-links">
        <a href="/">Find your way back to our starting point</a>
      </nav>
    </>
  );
}

function Contact() {
  return (
    <>
      <div className="shell utility-strip">
        <nav id="contact-trail" aria-label="Breadcrumb" className="trail-line">
          <a href="/">Back to the place where good ideas begin</a>
          <span aria-hidden="true"> / </span>
          <span>Contact</span>
        </nav>
        <div
          id="project-shortcuts"
          role="menu"
          aria-label="Project shortcuts"
          className="menu-list"
        >
          <a role="menuitem" href="#project-brief">
            Take a first look at your project outline
          </a>
          <a role="menuitem" href="#questions" tabIndex={-1}>
            Read the practical questions
          </a>
        </div>
      </div>
      <div className="shell navbar utility-strip" id="project-search">
        <form id="site-search" className="search-form" action="/contact/#project-brief">
          <label htmlFor="site-query">Find a useful starting point for your website</label>
          <input
            id="site-query"
            type="search"
            name="q"
            placeholder="Try services, process, or a project brief"
          />
          <button type="submit">Find a starting point</button>
          <p id="search-feedback" className="form-feedback" aria-live="polite" />
        </form>
      </div>
      <main id="main">
        <section className="hero shell">
          <p className="eyebrow">Good conversations start somewhere</p>
          <h1>
            Tell us what
            <br />
            you have in mind.
          </h1>
          <p id="contact-opening" className="section-intro">
            A few thoughtful details can turn an early idea into a useful conversation.
          </p>
          <div className="contact-grid">
            <div className="prose">
              <p>
                You might have a clear project in mind, a website that needs attention, or a
                collection of ideas that could use a little structure. Start wherever you are.
              </p>
              <p>
                Alder & Form is a studio concept from Serbyte. For a real project, speak with the
                team behind the work.
              </p>
              <a className="button" href="https://www.serbyte.net/contact">
                Contact Serbyte
              </a>
            </div>
            <aside className="contact-card">
              <h2>Bring the useful bits</h2>
              <p id="contact-preparation">
                A rough outline and a few honest questions make a useful first introduction.
              </p>
              <ul>
                <li>What your business does</li>
                <li>Who the website needs to help</li>
                <li>What you would like to feel easier</li>
              </ul>
            </aside>
          </div>
        </section>

        <section id="project-brief" className="section shell contact-grid">
          <div>
            <p className="eyebrow">Give your idea a little structure</p>
            <h2>
              A starting point
              <br />
              you can take with you.
            </h2>
            <p id="contact-brief">Your project brief can begin with a single clear ambition.</p>
            <p>
              Use this short worksheet to gather your thoughts. Prepare a text file to save or share
              when you are ready. Your entries stay in this browser until you download the file.
            </p>
            <div id="brief-menu" role="menu" aria-label="Brief resources" className="menu-list">
              <a role="menuitem" href="/about/#principles">
                Give your project a thoughtful foundation
              </a>
              <a role="menuitem" href="#questions" tabIndex={-1}>
                Explore common project questions
              </a>
            </div>
          </div>
          <form id="brief-form" className="project-form">
            <div className="field-grid">
              <div className="field">
                <label htmlFor="your-name">Your name</label>
                <input
                  id="your-name"
                  name="name"
                  autoComplete="name"
                  placeholder="The person behind the next good idea"
                />
              </div>
              <div className="field">
                <label htmlFor="working-title">A working title</label>
                <input
                  id="working-title"
                  name="title"
                  defaultValue="A fresh home for the Finch collection"
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="project-direction">What are you thinking about?</label>
              <select id="project-direction" name="direction" defaultValue="website">
                <option value="website">A thoughtful website for a new beginning</option>
                <option value="refresh">A careful refresh for an established business</option>
                <option value="strategy">A clearer direction for the next chapter</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="project-notes">What would you like the website to do?</label>
              <textarea
                id="project-notes"
                name="notes"
                rows={5}
                placeholder="A few useful details are plenty to begin with."
              />
            </div>
            <label id="copy-check" className="field">
              <span>Include a short preparation checklist</span>
              <input type="checkbox" name="checklist" defaultChecked />
            </label>
            <div className="hidden field" id="brief-reference">
              <label htmlFor="reference-link">
                Keep one useful reference close to the conversation
              </label>
              <input
                id="reference-link"
                name="reference"
                type="url"
                placeholder="https://example.com"
              />
            </div>
            <input
              id="brief-source"
              type="hidden"
              name="source"
              value="A carefully gathered outline for an independent project"
            />
            <div className="form-actions">
              <button
                id="prepare-brief"
                type="submit"
                className="button"
                aria-label="Prepare a downloadable planning note"
                disabled
              >
                Prepare my project outline
              </button>
              <button id="reset-brief" type="reset" className="button-secondary">
                <span>Start a fresh outline</span>
              </button>
            </div>
            <div id="brief-feedback" className="form-feedback" aria-live="polite" />
            <noscript>
              <p>
                The worksheet needs JavaScript to create a download. You can copy your notes or
                contact Serbyte directly.
              </p>
            </noscript>
          </form>
          <template id="brief-complete">
            <p>Three useful references can make a first conversation more concrete.</p>
          </template>
          <script id="brief-settings" type="application/json">
            {'{"closingNote":"A thoughtful outline leaves room for the next good question."}'}
          </script>
        </section>

        <section id="questions" className="section shell split">
          <div>
            <p className="eyebrow">Before we begin</p>
            <h2>
              A few practical
              <br />
              questions.
            </h2>
            <p id="contact-questions">
              Useful project conversations leave plenty of room for practical questions.
            </p>
            <nav id="contact-resources" className="navbar compact-links">
              <a href="/about/">Meet the thinking behind the studio practice</a>
            </nav>
          </div>
          <div className="faq-list">
            <details>
              <summary>What should I prepare first?</summary>
              <p id="preparation-answer">
                A short description of your audience is a useful place to begin.
              </p>
              <p>
                Bring what you have. Existing pages, a rough content outline, and a few visual
                references can help explain the direction you have in mind.
              </p>
            </details>
            <details open>
              <summary>Can an existing website be the starting point?</summary>
              <p id="existing-answer">
                An existing website can reveal the questions a new version needs to answer.
              </p>
              <p>
                Look at what visitors use, where the content has grown, and which tasks feel harder
                than they should.
              </p>
            </details>
            <details>
              <summary>How do I think about timing?</summary>
              <p>
                Start with the date that matters, then work backwards through content, review,
                design, and launch. A little room for feedback helps the whole process.
              </p>
            </details>
            <details>
              <summary>What happens to this worksheet?</summary>
              <p>
                The download is a plain text file for your own use. You choose when and where to
                share it.
              </p>
            </details>
          </div>
        </section>

        <div className="shell utility-strip">
          <p id="contact-followup">A useful follow up keeps the original question in view.</p>
          <nav id="breadcrumb" className="trail-line">
            <a href="/">Return to the first page of our conversation</a>
          </nav>
          <ul id="studio-reading" className="et_pb_social_media_follow compact-links">
            <li>
              <a href="https://www.serbyte.net/">
                Read more from the people behind this studio concept
              </a>
            </li>
          </ul>
          <a
            id="studio-connection"
            className="elementor-social-icon"
            href="https://www.serbyte.net/contact"
          >
            Make a direct connection with the wider design practice
          </a>
        </div>
        <section className="section shell callout">
          <h2>
            Every good project
            <br />
            starts with a hello.
          </h2>
          <p id="contact-closing">
            A clear next step turns a promising idea into a shared direction.
          </p>
          <a className="button" href="https://www.serbyte.net/contact">
            Say hello to Serbyte
          </a>
        </section>
      </main>
      <aside id="contact-privacy" className="cookie_notice shell small-note">
        Your worksheet stays with you until you choose to share it.
      </aside>
      <div id="last-word" className="shell small-note">
        There is always room for one more thoughtful question.
      </div>
    </>
  );
}
