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
    list = works.filter((w) => !w.page && w.state !== "link"),
    current = project || list[0];
  const [notice, setNotice] = useState("");
  const timer = useRef<number>(0);
  function pending(name: string) {
    window.clearTimeout(timer.current);
    setNotice(name + " — coming soon");
    timer.current = window.setTimeout(() => setNotice(""), 1800);
  }
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const header = useRef<HTMLElement>(null);
  const home = path === "/",
    rd = path === "/rd",
    about = path === "/about";
  const active = rd
    ? "r&d"
    : about
      ? "about"
      : project?.page
        ? project.title
        : project || scrolled || home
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
          history.pushState({ from: path }, "", url);
      }
      const y = pop ? history.state?.y : undefined;
      function change() {
        flushSync(() => route(next));
        const dest = y ?? (toWork ? workY() : 0);
        window.scrollTo({
          top:
            toWork && !pop
              ? Math.max(0, dest - (innerWidth <= 800 ? 62 : 0))
              : dest,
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
      if (project?.state === "link") return;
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
  function projectList() {
    return (
      <section id="work" aria-label="Work">
        {list.map((w) => {
          const cover = w.cover || w.blocks.flatMap((b) => b.media)[0]?.src;
          const body = (
            <>
              <div className="work-meta">
                <h2>
                  {w.title}
                  <small>{w.year}</small>
                </h2>
                <div>
                  {w.category?.split(",").map((c, i) => (
                    <span key={i}>{c.trim()}</span>
                  ))}
                </div>
              </div>
              {cover && (
                <div className="cover">
                  <Asset base={base} m={{ src: cover, alt: w.title }} loop />
                </div>
              )}
            </>
          );
          return (
            <article className="reveal" key={w.id}>
              {w.blocks.length ? (
                <a href={to("/work/" + w.slug)}>{body}</a>
              ) : (
                body
              )}
            </article>
          );
        })}
      </section>
    );
  }
  function renderWork(w: Entry) {
    const blocks = w.blocks.length
      ? w.blocks
      : w.cover
        ? [
            {
              kind: "image",
              media: [{ src: w.cover, alt: w.title }],
              text: "",
            } as import("./model").Block,
          ]
        : [];
    return (
      <article className="case">
        <h1>
          <a href={base + "#work"} aria-label="Back to work">
            go back
          </a>
          {w.heading || w.title}
        </h1>
        {w.description && <p>{w.description}</p>}
        {blocks.map((b, i) => (
          <div
            key={i}
            className="piece reveal"
            style={{
              marginTop: b.space,
              background: b.dark ? "#1e201d" : undefined,
              color: b.dark ? "white" : undefined,
            }}
          >
            {b.kind === "text" ? (
              <p>{b.text}</p>
            ) : b.kind === "slider" ? (
              <Gallery base={base} label={w.title} items={b.media} />
            ) : (
              <div className={b.kind === "group" ? "group" : ""}>
                {b.media.map((m, j) => (
                  <figure key={j}>
                    <Asset base={base} m={m} eager={!i} />
                    {m.caption && <figcaption>{m.caption}</figcaption>}
                  </figure>
                ))}
              </div>
            )}
            {!i && w.info && (
              <div className="notes">
                {w.info.split("\n\n").map((note, j) => {
                  const [key, ...lines] = note.split("\n");
                  return (
                    <div key={j}>
                      <span>{key}</span>
                      <p>{lines.join("\n")}</p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ))}
        {w.credits && <p>{w.credits}</p>}
      </article>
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
            ...works
              .filter((p) => p.page && p.nav && p.state !== "link")
              .map((p) => [p.title, "/work/" + p.slug]),
          ].map(([name, url]) => (
            <a
              key={name}
              data-label={name}
              href={to(url)}
              aria-current={
                active === name || path === url ? "page" : undefined
              }
            >
              <span>{name}</span>
            </a>
          ))}
        </nav>
      </header>
      <main tabIndex={-1} key={path}>
        {home && (
          <section
            className={"intro " + (s.hero === "art/f4.webp" ? "ink" : "")}
          >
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
        {home && current && projectList()}
        {project && renderWork(project)}
        {about && (
          <section className="about">
            <h1 className="sr">About</h1>
            {!s.cv ? (
              <button className="cv" onClick={() => pending("CV")}>
                download CV
              </button>
            ) : (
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
        {(["instagram", "telegram", "behance", "linkedin"] as const).map((k) =>
          !s[k] ? (
            <button key={k} onClick={() => pending(k)}>
              {k === "linkedin" ? "linkedIn" : k}
            </button>
          ) : (
            <a key={k} href={s[k]}>
              {k === "linkedin" ? "linkedIn" : k}
            </a>
          ),
        )}
        {s.links.map((item, i) => (
          <a key={i} href={item.url}>
            {item.name}
          </a>
        ))}
      </footer>
      {notice && (
        <div role="status" className="notice">
          {notice}
        </div>
      )}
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
