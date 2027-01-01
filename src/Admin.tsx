import {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
  type ReactNode,
} from "react";
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

import { isVideo, type Data, type Entry, type Block, type Site } from "./model";
import "./admin.css";

async function request(path: string, payload?: unknown) {
  const r = await fetch(
    "/api/" + path,
    payload
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-CMS": "1" },
          body: JSON.stringify(payload),
        }
      : {},
  );
  const result = await r.json();
  if (!r.ok) throw Error(result.error || "Ошибка сервера");
  return result;
}
function Field({
  label,
  value = "",
  set,
  multi = false,
  required = false,
}: {
  label: string;
  value?: string;
  set: (v: string) => void;
  multi?: boolean;
  required?: boolean;
}) {
  const props = {
    value,
    required,
    onChange: (e: { target: { value: string } }) => set(e.target.value),
  };
  return (
    <label>
      {label}
      {multi ? <textarea rows={4} {...props} /> : <input {...props} />}
    </label>
  );
}
const imageTypes = ".webp,.png,.jpg,.jpeg,.svg,.avif,.gif",
  videos = ".mp4,.webm";
const Library = createContext<{ data: Data; refresh: () => void } | null>(null);
function Upload({
  batch = false,
  label,
  src = "",
  change,
  accept = imageTypes,
}: {
  batch?: boolean;
  label: string;
  src?: string;
  change: (v: string) => void;
  accept?: string;
}) {
  const [progress, set] = useState(-1),
    [error, warn] = useState("");
  const ctx = useContext(Library);
  const [query, search] = useState("");
  async function many(files: File[]) {
    for (const f of batch ? files : files.slice(0, 1)) await upload(f);
  }
  async function upload(
    f: File,
    derivative = false,
  ): Promise<string | undefined> {
    warn("");
    try {
      const ext = f.name.split(".").pop()!.toLowerCase();
      if (
        (!derivative && !accept.split(",").includes("." + ext)) ||
        !f.size ||
        f.size > 104857600
      )
        throw Error("Выберите файл до 100 МБ в формате " + accept);
      set(0);
      const step = 3145728;
      let id = "";
      for (let i = 0; i * step < f.size; i++) {
        const r = await new Promise<{ id: string; src?: string }>((ok, no) => {
          const xhr = new XMLHttpRequest();
          xhr.open(
            "POST",
            "/api/upload?ext=" +
              ext +
              "&size=" +
              f.size +
              "&id=" +
              id +
              "&i=" +
              i,
          );
          xhr.setRequestHeader("X-CMS", "1");
          xhr.responseType = "json";
          xhr.upload.onprogress = (e) =>
            set(Math.round(((step * i + e.loaded) / f.size) * 100));
          xhr.onerror = () =>
            no(Error("Связь прервалась. Повторите загрузку."));
          xhr.onload = () =>
            xhr.status === 200
              ? ok(xhr.response)
              : no(Error(xhr.response?.error || "Ошибка загрузки"));
          xhr.send(f.slice(i * step, (i + 1) * step));
        });
        id = r.id;
        if (r.src) {
          if (derivative) return r.src;
          let small: string | undefined;
          if (/^(jpg|jpeg|png|webp|avif)$/.test(ext)) {
            try {
              const im = await createImageBitmap(f);
              if (im.width > 1000) {
                const canvas = document.createElement("canvas");
                canvas.width = 800;
                canvas.height = Math.round((im.height * 800) / im.width);
                canvas
                  .getContext("2d")
                  ?.drawImage(im, 0, 0, 800, canvas.height);
                const blob = await new Promise<Blob | null>((ok) =>
                  canvas.toBlob(ok, "image/webp", 0.92),
                );
                if (blob && blob.type === "image/webp")
                  small = await upload(new File([blob], "small.webp"), true);
              }
              im.close();
            } catch {
              /* Original remains available. */
            }
          }
          if (ctx) {
            (ctx.data.library ??= []).push({ src: r.src, name: f.name, small });
            ctx.refresh();
          }
          change(r.src);
        }
      }
    } catch (e) {
      warn(String(e));
    } finally {
      set(-1);
    }
  }
  return (
    <div
      className="upload"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (progress < 0) void many([...e.dataTransfer.files]);
      }}
    >
      {src &&
        (isVideo(src) ? (
          <video src={"/" + src} controls playsInline />
        ) : /\.(pdf|woff2)$/.test(src) ? (
          <a href={"/" + src} target="_blank" rel="noopener">
            Открыть файл
          </a>
        ) : (
          <img src={"/" + src} alt={label} />
        ))}
      <label>
        {label}
        <input
          type="file"
          multiple={batch}
          accept={accept}
          disabled={progress >= 0}
          onChange={(e) => {
            void many(Array.from(e.target.files || []));
            e.target.value = "";
          }}
        />
      </label>
      {ctx && (batch || !!ctx.data.library?.length) && (
        <details open={batch || undefined}>
          <summary>Медиатека</summary>
          <input
            placeholder="Поиск по названию"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <div className="files">
            {ctx.data.library
              ?.filter(
                (x) =>
                  accept.split(",").includes("." + x.src.split(".").pop()) &&
                  x.name.toLowerCase().includes(query.toLowerCase()),
              )
              .map((x) => (
                <button
                  key={x.src}
                  onClick={() => {
                    if (!batch) {
                      change(x.src);
                      return;
                    }
                    const used = JSON.stringify({
                      ...ctx.data,
                      library: undefined,
                    }).includes(x.src);
                    if (used)
                      return alert(
                        "Файл используется на сайте. Сначала замените его в блоках или настройках.",
                      );
                    if (
                      confirm(
                        "Убрать из медиатеки? Оригинал сохранится для истории версий.",
                      )
                    ) {
                      ctx.data.library = ctx.data.library?.filter(
                        (f) => f.src !== x.src,
                      );
                      ctx.refresh();
                    }
                  }}
                >
                  {isVideo(x.src) ? (
                    <video muted src={"/" + x.src} />
                  ) : (
                    !x.src.match(/pdf$|woff2$/) && (
                      <img
                        loading="lazy"
                        src={"/" + (x.small || x.src)}
                        alt=""
                      />
                    )
                  )}
                  {x.name}
                  {batch && " · Убрать"}
                </button>
              ))}
          </div>
        </details>
      )}
      {progress >= 0 && <progress value={progress} max="100" />}
      {error && <strong role="alert">{error}</strong>}
    </div>
  );
}
function Row({ id, children }: { id: string; children: ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition } =
    useSortable({ id });
  return (
    <div
      className="row"
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      <button
        type="button"
        className="handle"
        aria-label="Переместить"
        {...attributes}
        {...listeners}
      >
        ⠿
      </button>
      <div>{children}</div>
    </div>
  );
}
function List<T>({
  values,
  set,
  children,
}: {
  values: T[];
  set: (items: T[]) => void;
  children: (x: T, i: number) => ReactNode;
}) {
  const keys = values.map((_, i) => String(i)),
    sensors = useSensors(
      useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
      useSensor(KeyboardSensor, {
        coordinateGetter: sortableKeyboardCoordinates,
      }),
    );
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={({ active, over }) => {
        if (over && active.id !== over.id)
          set(arrayMove(values, +active.id, +over.id));
      }}
    >
      <SortableContext items={keys} strategy={verticalListSortingStrategy}>
        {values.map((x, i) => (
          <Row key={i} id={String(i)}>
            {children(x, i)}
          </Row>
        ))}
      </SortableContext>
    </DndContext>
  );
}
const kinds = {
  slider: "Слайдер",
  image: "Изображение",
  video: "Видео",
  text: "Текст",
  group: "Группа изображений",
};
const remove = (fn: () => void) => {
  if (confirm("Удалить? Изменение вступит в силу после сохранения.")) fn();
};
function Editor({
  p,
  rd,
  refresh,
}: {
  p: Entry;
  rd: boolean;
  refresh: () => void;
}) {
  function field(
    k: Exclude<
      keyof Entry,
      "blocks" | "published" | "state" | "nav" | "page" | "format"
    >,
    label: string,
    multi = false,
  ) {
    return (
      <Field
        key={k}
        label={label}
        value={p[k]}
        required={k === "title" || k === "slug"}
        multi={multi}
        set={(v) => {
          p[k] = v;
          refresh();
        }}
      />
    );
  }
  const render = (b: Block, i: number) => (
    <>
      <div className="bar">
        <b>{kinds[b.kind]}</b>
        {!rd && (
          <>
            <button
              onClick={() => {
                p.blocks.splice(i + 1, 0, structuredClone(b));
                refresh();
              }}
            >
              Копировать блок
            </button>
            <button
              onClick={() => {
                b.hidden = !b.hidden;
                refresh();
              }}
            >
              {b.hidden ? "Показать" : "Скрыть"}
            </button>
            <button
              onClick={() => {
                b.dark = !b.dark;
                refresh();
              }}
            >
              {b.dark ? "Белый фон" : "Тёмный фон"}
            </button>
            <label>
              Отступ{" "}
              <select
                value={b.space ?? ""}
                onChange={(e) => {
                  b.space =
                    e.target.value === "" ? undefined : Number(e.target.value);
                  refresh();
                }}
              >
                <option value="">Авто</option>
                {[0, 15, 30, 60, 120].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          </>
        )}
        {!rd && (
          <button
            onClick={() =>
              remove(() => {
                p.blocks.splice(i, 1);
                refresh();
              })
            }
          >
            Удалить блок
          </button>
        )}
      </div>
      {b.kind === "text" ? (
        <Field
          label="Текст"
          multi
          value={b.text}
          set={(v) => {
            b.text = v;
            refresh();
          }}
        />
      ) : (
        <>
          {!rd && b.kind !== "slider" && (
            <label>
              Пропорции контейнера
              <select
                value={b.frame || "auto"}
                onChange={(e) => {
                  b.frame = e.target.value as Block["frame"];
                  refresh();
                }}
              >
                <option value="auto">По файлу</option>
                <option value="wide">Широкий · 1698 × 956</option>
                <option value="tall">Высокий · 1698 × 1418</option>
                <option value="pair">Парный · 842 × 956</option>
              </select>
            </label>
          )}
          <List
            values={b.media}
            set={(v) => {
              b.media = v;
              refresh();
            }}
          >
            {(m, j) => (
              <>
                <Upload
                  label="Заменить файл"
                  src={m.src}
                  accept={
                    rd || b.kind === "slider"
                      ? imageTypes + "," + videos
                      : b.kind === "video"
                        ? videos
                        : imageTypes
                  }
                  change={(v) => {
                    m.src = v;
                    refresh();
                  }}
                />
                <Field
                  label="Альтернативное описание"
                  value={m.alt}
                  set={(v) => {
                    m.alt = v;
                    refresh();
                  }}
                />
                {isVideo(m.src) ? (
                  <Upload
                    label="Постер"
                    src={m.poster}
                    change={(v) => {
                      m.poster = v;
                      refresh();
                    }}
                  />
                ) : (
                  <label>
                    Фокус по вертикали
                    <input
                      type="range"
                      value={m.focus ?? 50}
                      onChange={(e) => {
                        m.focus = +e.target.value;
                        refresh();
                      }}
                    />
                  </label>
                )}
                <Field
                  label="Подпись"
                  value={m.caption}
                  set={(v) => {
                    m.caption = v;
                    refresh();
                  }}
                />
                <button
                  onClick={() =>
                    remove(() => {
                      b.media.splice(j, 1);
                      refresh();
                    })
                  }
                >
                  Удалить файл
                </button>
              </>
            )}
          </List>
          {(!b.media.length || ["group", "slider"].includes(b.kind)) && (
            <Upload
              label="Добавить файл"
              accept={
                rd || b.kind === "slider"
                  ? imageTypes + "," + videos
                  : b.kind === "video"
                    ? videos
                    : imageTypes
              }
              change={(src) => {
                b.media.push({ src, alt: p.title });
                refresh();
              }}
            />
          )}
        </>
      )}
    </>
  );
  return (
    <>
      {field("title", "Название")}
      {!rd && field("heading", "Заголовок внутри страницы")}
      {field("slug", "Адрес — латиница, цифры и дефис")}
      {field("description", "Описание", true)}
      {!rd && (
        <>
          {field(
            "info",
            "Пояснения под первым блоком. Отделяйте абзацы пустой строкой",
            true,
          )}
          <details>
            <summary>Год, категория и команда</summary>
            {field("year", "Год")}
            {field("category", "Категория")}
            {field("client", "Клиент")}
            {field("role", "Роль")}
            {field("credits", "Кредиты", true)}
          </details>
          <details>
            <summary>Обложка и поиск</summary>
            <label>
              Расположение и формат обложки
              <select
                value={p.format || "wide"}
                onChange={(e) => {
                  p.format = e.target.value as Entry["format"];
                  refresh();
                }}
              >
                <option value="wide">Работы · 842 × 545</option>
                <option value="portrait">Работы · 841 × 806</option>
                <option value="archive">Архив · 556 × 545</option>
              </select>
            </label>
            <p>
              Если обложка не задана, первой появится работа из верхнего блока.
            </p>
            <Upload
              label="Обложка"
              src={p.cover}
              change={(v) => {
                p.cover = v;
                refresh();
              }}
            />
            {p.cover && (
              <button
                onClick={() => {
                  p.cover = "";
                  refresh();
                }}
              >
                Убрать обложку
              </button>
            )}
            {field("seo", "Заголовок страницы")}
            {field("summary", "Описание для поиска", true)}
            <Upload
              label="Превью ссылки"
              src={p.og}
              change={(v) => {
                p.og = v;
                refresh();
              }}
            />
          </details>
        </>
      )}
      <h3>{rd ? "Материал" : "Блоки"}</h3>
      <List
        values={p.blocks}
        set={(v) => {
          p.blocks = v;
          refresh();
        }}
      >
        {render}
      </List>
      {!rd && (
        <div className="tools">
          {(Object.keys(kinds) as Block["kind"][]).map((k) => (
            <button
              key={k}
              onClick={() => {
                p.blocks.push({ kind: k, text: "", media: [] });
                refresh();
              }}
            >
              + {kinds[k]}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
function Settings({ s, refresh }: { s: Site; refresh: () => void }) {
  const field = (
    k: Exclude<keyof Site, "links" | "banners">,
    label: string,
    multi = false,
  ) => (
    <Field
      key={k}
      label={label}
      value={s[k]}
      multi={multi}
      set={(v) => {
        s[k] = v;
        refresh();
      }}
    />
  );
  const upload = (
    k: Exclude<keyof Site, "links" | "banners">,
    label: string,
    accept = imageTypes,
  ) => (
    <>
      <Upload
        label={label}
        src={s[k]}
        accept={accept}
        change={(v) => {
          s[k] = v;
          refresh();
        }}
      />
      {s[k] && ["regular", "medium", "bold", "cv", "hero"].includes(k) && (
        <button
          onClick={() => {
            s[k] = "";
            refresh();
          }}
        >
          Убрать файл
        </button>
      )}
    </>
  );
  return (
    <>
      {field("title", "Приветствие")}
      {field("intro", "Текст первого экрана", true)}
      <h3>Картинки на главной</h3>
      <p>
        При отскоке появится следующая картинка. Перетаскивайте файлы за ручку,
        чтобы задать порядок. Для объектов без фона подойдут PNG и WebP.
      </p>
      <List
        values={s.banners ?? []}
        set={(v) => {
          s.banners = v;
          refresh();
        }}
      >
        {(src, i) => (
          <>
            <Upload
              label="Заменить картинку"
              src={src}
              accept={imageTypes}
              change={(v) => {
                s.banners![i] = v;
                refresh();
              }}
            />
            <button
              onClick={() => {
                s.banners!.splice(i, 1);
                refresh();
              }}
            >
              Убрать из анимации
            </button>
          </>
        )}
      </List>
      <Upload
        label="Добавить картинку"
        accept={imageTypes}
        change={(v) => {
          s.banners = [...(s.banners ?? []), v];
          refresh();
        }}
      />
      {field("rd", "Заголовок R&D")}
      {field("bio", "Биография", true)}
      {upload("cv", "Резюме", ".pdf")}
      <h3>Контакты</h3>
      {field("email", "Электронная почта")}
      {field("telegram", "Telegram")}
      {field("instagram", "Instagram")}
      {field("behance", "Behance")}
      {field("linkedin", "LinkedIn")}
      {s.links.map((x, i) => (
        <div key={i}>
          <Field
            label="Название ссылки"
            value={x.name}
            set={(v) => {
              x.name = v;
              refresh();
            }}
          />
          <Field
            label="Ссылка"
            value={x.url}
            set={(v) => {
              x.url = v;
              refresh();
            }}
          />
          <button
            onClick={() =>
              remove(() => {
                s.links.splice(i, 1);
                refresh();
              })
            }
          >
            Удалить ссылку
          </button>
        </div>
      ))}
      <button
        onClick={() => {
          s.links.push({ name: "", url: "" });
          refresh();
        }}
      >
        + Ссылка
      </button>
      <h3>Оформление</h3>
      {upload("logo", "Чёрный логотип на прозрачном фоне", ".svg")}
      {upload("icon", "Значок вкладки")}
      <p>Загружайте только шрифты с веб-лицензией. Нужны три файла WOFF2.</p>
      {upload("regular", "Обычный 400", ".woff2")}
      {upload("medium", "Средний 500", ".woff2")}
      {upload("bold", "Жирный 700", ".woff2")}
      <h3>Поиск и соцсети</h3>
      {field("seo", "Заголовок сайта")}
      {field("summary", "Метаописание", true)}
      {field("aboutTitle", "Заголовок About")}
      {field("aboutSummary", "Описание About")}
      {field("rdTitle", "Заголовок R&D для поиска")}
      {field("rdSummary", "Описание R&D для поиска")}
      {upload("og", "Превью ссылки")}
    </>
  );
}
export function Admin() {
  const [status, update] = useState<{ auth: boolean; setup: boolean }>(),
    [data, set] = useState<Data>(),
    [tag, version] = useState(""),
    [history, historySet] = useState<string[]>([]),
    [tab, select] = useState<"works" | "studies" | "site">("works"),
    [id, pick] = useState(""),
    [msg, tell] = useState(""),
    [preview, show] = useState(false),
    [saving, busy] = useState(false),
    [dirty, mark] = useState(false);
  const [reset, resetMode] = useState(false),
    [backup, showBackup] = useState(""),
    [frame, setFrame] = useState(""),
    [size, setSize] = useState("100%"),
    [pages, pagesMode] = useState(false);
  const pending = useRef(false),
    revision = useRef(0);
  useEffect(() => {
    if (!dirty || !data || !status?.auth) return;
    const timeout = setTimeout(() => void save(true), 1700);
    return () => clearTimeout(timeout);
  }, [data, dirty, status]);
  const input = useRef<HTMLFormElement>(null);
  async function load() {
    try {
      const st = await request("status");
      update(st);
      if (st.auth) {
        const r = await request("content");
        set(r.data);
        if (r.draft) tell("Открыт черновик");
        version(r.tag);
        historySet(r.history);
      }
    } catch (e) {
      tell(String(e));
    }
  }
  useEffect(() => {
    void load();
  }, []);
  useEffect(() => {
    const guard = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty]);
  if (!status?.auth || !data)
    return (
      <div className="cms signin">
        <form
          ref={input}
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const result = await request(
                "login",
                Object.fromEntries(new FormData(input.current!)),
              );
              showBackup(result.backup || "");
              tell("");
              await load();
            } catch (e) {
              tell(String(e));
            }
          }}
        >
          <h1>Портфолио Софии</h1>
          {status && (
            <>
              <label>
                Электронная почта
                <input
                  type="email"
                  name="email"
                  autoComplete="username"
                  required
                />
              </label>
              {reset && (
                <label>
                  Код восстановления
                  <input type="password" name="recovery" required />
                </label>
              )}
              {status.setup && (
                <label>
                  Код первого входа
                  <input
                    type="password"
                    name="setup"
                    required
                    autoComplete="off"
                  />
                </label>
              )}
              <label>
                {status.setup || reset
                  ? "Придумайте пароль от 12 символов"
                  : "Пароль"}
                <input
                  type="password"
                  name="password"
                  minLength={12}
                  maxLength={200}
                  required
                  autoComplete={
                    status.setup || reset ? "new-password" : "current-password"
                  }
                />
              </label>
              <button className="save">
                {reset ? "Задать пароль" : "Войти"}
              </button>{" "}
              {!status.setup && (
                <button type="button" onClick={() => resetMode(!reset)}>
                  {reset ? "Отмена" : "Забыли пароль?"}
                </button>
              )}
            </>
          )}
          <p role="status">{msg}</p>
        </form>
      </div>
    );
  if (backup)
    return (
      <div className="cms signin">
        <h1>Сохраните код восстановления</h1>
        <p>
          Он понадобится, если вы забудете пароль. Сохраните его в менеджере
          паролей. Повторно код не показывается.
        </p>
        <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
          {backup}
        </pre>
        <button onClick={() => showBackup("")}>Сохранила код</button>
      </div>
    );
  const rd = tab === "studies",
    items = tab === "site" ? [] : data[tab],
    p = items.find((a) => a.id === id);
  function refresh() {
    revision.current++;
    set((prev) =>
      prev ? { ...prev, library: data?.library || prev.library } : prev,
    );
    mark(true);
    tell("Есть несохранённые изменения");
  }
  async function save(draft = false) {
    if (document.querySelector("progress")) return tell("Дождитесь загрузки");
    if (!data || pending.current) return;
    const rev = revision.current;
    pending.current = true;
    if (!draft) busy(true);
    try {
      const r = await request(draft ? "draft" : "content", { data, tag });
      version(r.tag);
      if (!draft) historySet(r.history);
      if (rev === revision.current) {
        mark(false);
        tell(draft ? "Черновик сохранён" : "Изменения опубликованы");
      } else set({ ...data });
    } catch (e) {
      tell(String(e));
    } finally {
      pending.current = false;
      busy(false);
    }
  }
  function add(copy?: Entry) {
    const id = crypto.randomUUID(),
      entry: Entry = {
        ...(copy
          ? structuredClone(copy)
          : {
              blocks: [
                {
                  kind: rd ? "image" : pages ? "text" : "slider",
                  text: "",
                  media: [],
                },
              ],
            }),
        id,
        slug: "project-" + id.slice(0, 8),
        title: copy ? copy.title + " — копия" : "",
        published: false,
        state: "draft",
        page: pages,
        nav: false,
      };
    items.push(entry);
    pick(id);
    refresh();
  }
  async function inspect(route?: string) {
    if (!data) return;
    try {
      const copy = structuredClone(data);
      if (p) {
        const entry = copy[rd ? "studies" : "works"].find(
          (v) => v.id === p.id,
        )!;
        entry.published = true;
        entry.state = "public";
      }
      const r = await request("preview", {
        data: copy,
        route: route || (rd ? "/rd" : p ? "/work/" + p.slug : "/"),
      });
      setFrame(r.html);
      show(true);
    } catch (e) {
      tell(String(e));
    }
  }
  if (preview)
    return (
      <div className="viewer">
        <div className="cms bar">
          {["100%", "768px", "390px"].map((x, i) => (
            <button
              key={x}
              aria-pressed={size === x}
              onClick={() => setSize(x)}
            >
              {["Компьютер", "Планшет", "Телефон"][i]}
            </button>
          ))}
          <button onClick={() => show(false)}>Закрыть</button>
        </div>
        <iframe title="Предпросмотр" style={{ width: size }} srcDoc={frame} />
      </div>
    );
  return (
    <Library.Provider value={{ data, refresh }}>
      <div className="cms">
        <div className="bar top">
          <strong>Портфолио</strong>
          <div role="status">{msg}</div>
          <button onClick={() => inspect()}>Предпросмотр</button>
          <button disabled={saving} onClick={() => save(true)}>
            Сохранить черновик
          </button>
          <button className="save" disabled={saving} onClick={() => save()}>
            Опубликовать
          </button>
          <button
            onClick={async () => {
              if (!dirty || confirm("Выйти без сохранения?")) {
                await request("logout", {});
                mark(false);
                location.reload();
              }
            }}
          >
            Выйти
          </button>
        </div>
        <fieldset disabled={saving}>
          <aside>
            {(["works", "studies", "site"] as const).map((t, i) => (
              <button
                key={t}
                aria-pressed={tab === t && !pages}
                onClick={() => {
                  select(t);
                  pagesMode(false);
                  pick("");
                }}
              >
                {["Проекты", "R&D", "Сайт"][i]}
              </button>
            ))}
            <details>
              <summary>Медиатека</summary>
              <Upload
                batch
                label="Перетащите файлы сюда"
                accept={imageTypes + "," + videos + ",.pdf,.woff2"}
                change={() => {}}
              />
            </details>
            <button
              aria-pressed={pages}
              onClick={() => {
                pagesMode(true);
                select("works");
                pick("");
              }}
            >
              Страницы
            </button>
            <button
              onClick={() => {
                const a = document.createElement("a");
                a.href = URL.createObjectURL(
                  new Blob([JSON.stringify(data, null, 2)], {
                    type: "application/json",
                  }),
                );
                a.download = "portfolio.json";
                a.click();
                setTimeout(() => URL.revokeObjectURL(a.href), 1000);
              }}
            >
              Скачать данные
            </button>
            <details>
              <summary>История версий</summary>
              <p>
                Выберите состояние сайта до сохранения. Для восстановления
                нажмите «Опубликовать».
              </p>
              {history.map((v) => (
                <button
                  key={v}
                  onClick={async () => {
                    if (
                      confirm("Загрузить эту версию вместо текущих правок?")
                    ) {
                      set(
                        await request("version?date=" + encodeURIComponent(v)),
                      );
                      pick("");
                      mark(true);
                      tell("Версия загружена. Проверьте и сохраните.");
                    }
                  }}
                >
                  {new Date(v).toLocaleString("ru")}
                </button>
              ))}
            </details>
          </aside>
          <section>
            {tab === "site" ? (
              <>
                <button onClick={() => inspect("/about")}>
                  Посмотреть About
                </button>
                <Settings s={data.site} refresh={refresh} />
              </>
            ) : p ? (
              <div key={p.id}>
                <div className="tools">
                  <button onClick={() => pick("")}>К списку</button>
                  <button onClick={() => add(p)}>Дублировать</button>
                  {p.state === "trash" ? (
                    <>
                      <button
                        onClick={() => {
                          p.state = "draft";
                          refresh();
                        }}
                      >
                        Восстановить
                      </button>
                      <button
                        onClick={() => {
                          if (confirm("Удалить навсегда?")) {
                            items.splice(items.indexOf(p), 1);
                            pick("");
                            refresh();
                          }
                        }}
                      >
                        Удалить навсегда
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={() => {
                        p.state = "trash";
                        p.published = false;
                        pick("");
                        refresh();
                      }}
                    >
                      В корзину
                    </button>
                  )}
                </div>
                {p.state !== "trash" && (
                  <label>
                    После публикации сайта{" "}
                    <select
                      value={p.state || (p.published ? "public" : "draft")}
                      onChange={(e) => {
                        p.state = e.target.value as Entry["state"];
                        p.published =
                          p.state === "public" || p.state === "link";
                        refresh();
                      }}
                    >
                      <option value="draft">Черновик</option>
                      <option value="public">Опубликована</option>
                      {!rd && <option value="link">Только по ссылке</option>}
                      <option value="hidden">Скрыта</option>
                    </select>
                  </label>
                )}
                {pages && (
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={!!p.nav}
                      onChange={() => {
                        p.nav = !p.nav;
                        refresh();
                      }}
                    />
                    В меню
                  </label>
                )}
                {!rd && <p>/work/{p.slug}</p>}
                <Editor p={p} rd={rd} refresh={refresh} />
              </div>
            ) : (
              <>
                <button className="save" onClick={() => add()}>
                  {rd
                    ? "Добавить публикацию"
                    : pages
                      ? "Добавить страницу"
                      : "Добавить проект"}
                </button>
                <List
                  values={items.filter((x) => !!x.page === pages)}
                  set={(v) => {
                    let i = 0;
                    data[tab] = items.map((x) =>
                      !!x.page === pages ? v[i++] : x,
                    );
                    refresh();
                  }}
                >
                  {(x) => (
                    <button className="item" onClick={() => pick(x.id)}>
                      {x.title || "Без названия"}{" "}
                      <small>
                        {x.state === "trash"
                          ? "Корзина"
                          : x.state === "hidden"
                            ? "Скрыта"
                            : x.state === "link"
                              ? "По ссылке"
                              : x.published
                                ? "Опубликовано"
                                : "Черновик"}
                      </small>
                    </button>
                  )}
                </List>
              </>
            )}
          </section>
        </fieldset>
      </div>
    </Library.Provider>
  );
}
