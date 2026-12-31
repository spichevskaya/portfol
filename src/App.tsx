import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Gallery, Asset } from "./Gallery";
import { Cursor } from "./Cursor";
import { findPage, type Data, type Entry } from "./model";
export function App({
  data,
  path: initial,
  base = "/",
  preview = false,
}: {
  data: Data;
  path: string;
  base?: string;
  preview?: boolean;
}) {
  const { site: s, works, studies } = data;
  const [path, route] = useState(initial),
    [scrolled, scroll] = useState(false);
  const { ok, project } = findPage(data, path),
    current = project || works[0];
  const header = useRef<HTMLElement>(null);
  const home = path === "/",
    rd = path === "/rd",
    about = path === "/about";
  const active = rd
    ? "r&d"
    : about
      ? "about"
      : project || scrolled
        ? "work"
        : "";
  const to = (p: string) => base + p.slice(1);
  const workY = () => document.getElementById("work")?.offsetTop || 0;
  useEffect(() => {
    const el = header.current!;
    const resize = () =>
      document.documentElement.style.setProperty(
        "--header",
        el.offsetHeight + "px",
      );
    const ro = new ResizeObserver(resize);
    resize();
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    function spy() {
      scroll(
        path === "/" && workY() > 0 && scrollY >= workY() - innerHeight * 0.45,
      );
    }
    spy();
    window.addEventListener("scroll", spy, { passive: true });
    const reveal = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("seen");
            reveal.unobserve(e.target);
          }
        }),
      { threshold: 0.1 },
    );
    document.querySelectorAll(".reveal:not(.seen)").forEach((el) => {
      if (el.getBoundingClientRect().top > innerHeight - 2) {
        el.classList.add("pending");
        reveal.observe(el);
      } else el.classList.add("seen");
    });
    return () => {
      window.removeEventListener("scroll", spy);
      reveal.disconnect();
    };
  }, [path]);
  useEffect(() => {
    if (preview) return;
    history.scrollRestoration = "manual";
    const reduce = () => matchMedia("(prefers-reduced-motion:reduce)").matches;
    let last = 0;
    function navigate(url: URL, pop = false) {
      const next = "/" + url.pathname.slice(base.length).replace(/\/$/, "");
      const same = next === path;
      const toWork = url.hash === "#work";
      const prevY = scrollY;
      if (!pop) {
        history.replaceState({ ...history.state, y: prevY }, "");
        if (!same || location.hash !== url.hash)
          history.pushState({ from: path, y: 0 }, "", url);
      }
      const y = pop ? history.state?.y : undefined;
      function change() {
        flushSync(() => route(next));
        const dest = y ?? (toWork ? workY() : 0);
        window.scrollTo({
          top: dest,
          behavior: same && !reduce() && !pop ? "smooth" : "instant",
        });
        if (!same) {
          document
            .querySelector<HTMLElement>("main")
            ?.focus({ preventScroll: true });
        }
      }
      if (
        !same &&
        !reduce() &&
        document.startViewTransition &&
        performance.now() - last > 450
      ) {
        document.startViewTransition(change);
        last = performance.now();
      } else change();
    }
    function click(e: MouseEvent) {
      const a = (e.target as Element).closest("a");
      if (
        !a ||
        e.defaultPrevented ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey ||
        e.button ||
        a.target ||
        a.download ||
        !a.href.startsWith(location.origin + base)
      )
        return;
      e.preventDefault();
      const url = new URL(a.href);
      if (project && url.hash === "#work" && history.state?.from === "/") {
        history.back();
        return;
      }
      navigate(url);
    }
    const back = () => navigate(new URL(location.href), true);
    document.addEventListener("click", click);
    window.addEventListener("popstate", back);
    return () => {
      document.removeEventListener("click", click);
      window.removeEventListener("popstate", back);
    };
  }, [path, preview]);
  useEffect(() => {
    if (!preview) document.title = titleFor(data, path);
  }, [path]);
  function renderWork(w: Entry) {
    const blocks = w.cover
      ? [
          {
            kind: "slider",
            media: [{ src: w.cover, alt: w.title, caption: "" }],
            text: "",
          },
          ...w.blocks,
        ]
      : w.blocks;
    return (
      <section
        id="work"
        className={"work " + (home ? "reveal" : "")}
        aria-label="Work"
      >
        <nav className="selector" aria-label="Projects">
          {works.map((p) => (
            <a
              key={p.id}
              href={to("/work/" + p.slug)}
              aria-current={p === w ? "page" : undefined}
            >
              {p.title}
            </a>
          ))}
        </nav>
        <article key={w.id}>
          <div className="synopsis">
            <h2>
              <a href={to("/work/" + w.slug)}>{w.title}</a>
            </h2>
            <p>{w.description}</p>
          </div>
          {blocks.map((b, i) => (
            <div className={i ? "block reveal" : "primary"} key={i}>
              {b.kind === "text" ? (
                <p>{b.text}</p>
              ) : b.kind === "slider" || (!i && b.media.length === 1) ? (
                <Gallery
                  base={base}
                  label={w.title}
                  items={b.media}
                  info={i === 0 ? w.info : undefined}
                />
              ) : (
                <div className={b.kind === "group" ? "group" : ""}>
                  {b.media.map((m, j) => (
                    <figure key={j}>
                      <Asset base={base} m={m} />
                      {m.caption && <figcaption>{m.caption}</figcaption>}
                    </figure>
                  ))}
                </div>
              )}
            </div>
          ))}
        </article>
      </section>
    );
  }
  return (
    <>
      <header ref={header}>
        <a className="brand" href={base} aria-label="Home">
          <img src={base + s.logo} alt="" />
        </a>
        <nav aria-label="Main">
          {[
            ["about", "/about"],
            ["r&d", "/rd"],
            ["work", "/#work"],
          ].map(([name, url]) => (
            <a
              key={name}
              data-label={name}
              href={to(url)}
              aria-current={active === name ? "page" : undefined}
            >
              <span>{name}</span>
            </a>
          ))}
        </nav>
      </header>
      <main tabIndex={-1} key={path}>
        {home && (
          <section className="intro">
            <div
              className={
                "drawing " + (s.hero === "art/hero.png" ? "original" : "")
              }
            >
              <img alt="" src={base + s.hero} fetchPriority="high" />
            </div>
            <div className="hello">
              <h1>{s.title}</h1>
              <p>{s.intro}</p>
            </div>
            {current && (
              <a
                href={base + "#work"}
                className="down"
                aria-label="View projects"
              >
                ↓
              </a>
            )}
          </section>
        )}
        {(home || project) && current && renderWork(current)}
        {about && (
          <section className="about">
            <h1 className="sr">About</h1>
            {s.cv && (
              <a
                className="cv"
                target="_blank"
                rel="noopener"
                href={base + s.cv}
              >
                download CV
              </a>
            )}
            <p>{s.bio}</p>
          </section>
        )}
        {rd && (
          <section className="rd">
            <h1>{s.rd}</h1>
            <Gallery
              label="R&D"
              rd
              items={studies.flatMap((e) => e.blocks.flatMap((b) => b.media))}
              base={base}
            />
          </section>
        )}
        {!ok && (
          <section className="about">
            <h1>404</h1>
            <a href={base}>{s.title}</a>
          </section>
        )}
      </main>
      <footer>
        <span>find me here</span>
        {(["instagram", "telegram", "behance", "linkedin"] as const).map(
          (k) =>
            s[k] && (
              <a key={k} href={s[k]}>
                {k}
              </a>
            ),
        )}
        {s.links.map((item, i) => (
          <a key={i} href={item.url}>
            {item.name}
          </a>
        ))}
        <a className="email" href={"mailto:" + s.email}>
          {s.email}
        </a>
      </footer>
      {!preview && <Cursor />}
    </>
  );
}
export function titleFor(d: Data, path: string) {
  const { project: p, ok } = findPage(d, path);
  return !ok
    ? "404 · " + d.site.seo
    : p?.seo ||
        (path === "/about"
          ? d.site.aboutTitle
          : path === "/rd"
            ? d.site.rdTitle
            : "") ||
        [
          p?.title ||
            (path === "/about" ? "About" : path === "/rd" ? "R&D" : ""),
          d.site.seo,
        ]
          .filter(Boolean)
          .join(" · ");
}
