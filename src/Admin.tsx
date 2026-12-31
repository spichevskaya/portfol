import { useEffect, useState, useRef, type ReactNode } from "react";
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
import { App } from "./App";
import {
  isVideo,
  fonts,
  visible,
  type Data,
  type Entry,
  type Block,
  type Site,
} from "./model";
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
function Upload({
  label,
  src = "",
  change,
  accept = imageTypes,
}: {
  label: string;
  src?: string;
  change: (v: string) => void;
  accept?: string;
}) {
  const [progress, set] = useState(-1),
    [error, warn] = useState("");
  async function upload(f: File) {
    warn("");
    try {
      const ext = f.name.split(".").pop()!.toLowerCase();
      if (
        !accept.split(",").includes("." + ext) ||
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
        if (r.src) change(r.src);
      }
    } catch (e) {
      warn(String(e));
    } finally {
      set(-1);
    }
  }
  return (
    <div className="upload">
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
          accept={accept}
          disabled={progress >= 0}
          onChange={(e) => {
            let f = e.target.files?.[0];
            if (f) void upload(f);
            e.target.value = "";
          }}
        />
      </label>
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
    k: Exclude<keyof Entry, "blocks" | "published">,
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
      {field("slug", "Адрес — латиница, цифры и дефис")}
      {field("description", "Описание", true)}
      {!rd && (
        <>
          {field(
            "info",
            "Текст по кнопке «?» — разделяйте абзацы пустой строкой",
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
    k: Exclude<keyof Site, "links">,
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
    k: Exclude<keyof Site, "links">,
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
      {s[k] && ["regular", "medium", "bold", "cv"].includes(k) && (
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
      {upload("hero", "Рисунок")}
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
      {upload("logo", "Белый логотип на прозрачном фоне", ".svg")}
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
  const input = useRef<HTMLFormElement>(null);
  async function load() {
    try {
      const st = await request("status");
      update(st);
      if (st.auth) {
        const r = await request("content");
        set(r.data);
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
              await request(
                "login",
                Object.fromEntries(new FormData(input.current!)),
              );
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
                {status.setup ? "Придумайте пароль от 12 символов" : "Пароль"}
                <input
                  type="password"
                  name="password"
                  minLength={12}
                  maxLength={200}
                  required
                  autoComplete={
                    status.setup ? "new-password" : "current-password"
                  }
                />
              </label>
              <button className="save">Войти</button>
            </>
          )}
          <p role="status">{msg}</p>
        </form>
      </div>
    );
  const rd = tab === "studies",
    items = tab === "site" ? [] : data[tab],
    p = items.find((a) => a.id === id);
  function refresh() {
    set({ ...data! });
    mark(true);
    tell("Есть несохранённые изменения");
  }
  async function save() {
    if (document.querySelector("progress")) return tell("Дождитесь загрузки");
    if (!data) return;
    busy(true);
    try {
      const r = await request("content", { data, tag });
      version(r.tag);
      historySet(r.history);
      mark(false);
      tell("Изменения сохранены");
    } catch (e) {
      tell(String(e));
    } finally {
      busy(false);
    }
  }
  function add(copy?: Entry) {
    const id = crypto.randomUUID(),
      entry: Entry = {
        ...(copy
          ? structuredClone(copy)
          : {
              blocks: [{ kind: rd ? "image" : "slider", text: "", media: [] }],
            }),
        id,
        slug: "project-" + id.slice(0, 8),
        title: copy ? copy.title + " — копия" : "",
        published: false,
      };
    items.push(entry);
    pick(id);
    refresh();
  }
  if (preview) {
    const d = visible(data);
    if (p && rd) d.studies = [p, ...d.studies.filter((x) => x !== p)];
    if (p && !rd) d.works = [p, ...d.works.filter((x) => x !== p)];
    return (
      <div
        onClickCapture={(e) => {
          if ((e.target as Element).closest("a")) e.preventDefault();
        }}
      >
        <style>{fonts(d.site, "/")}</style>
        <button className="exit" onClick={() => show(false)}>
          Закрыть предпросмотр
        </button>
        <App
          preview
          key={id}
          path={rd ? "/rd" : p ? "/work/" + p.slug : "/"}
          data={d}
        />
      </div>
    );
  }
  return (
    <div className="cms">
      <div className="bar top">
        <strong>Портфолио</strong>
        <div role="status">{msg}</div>
        <button onClick={() => show(true)}>Предпросмотр</button>
        <button className="save" disabled={saving} onClick={save}>
          Сохранить изменения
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
              aria-pressed={tab === t}
              onClick={() => {
                select(t);
                pick("");
              }}
            >
              {["Проекты", "R&D", "Сайт"][i]}
            </button>
          ))}
          <details>
            <summary>История версий</summary>
            <p>
              Выберите состояние сайта до сохранения. Для восстановления нажмите
              «Сохранить изменения».
            </p>
            {history.map((v) => (
              <button
                key={v}
                onClick={async () => {
                  if (confirm("Загрузить эту версию вместо текущих правок?")) {
                    set(await request("version?date=" + encodeURIComponent(v)));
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
            <Settings s={data.site} refresh={refresh} />
          ) : p ? (
            <div key={p.id}>
              <div className="tools">
                <button onClick={() => pick("")}>К списку</button>
                <button onClick={() => add(p)}>Дублировать</button>
                <button
                  onClick={() =>
                    remove(() => {
                      items.splice(items.indexOf(p), 1);
                      pick("");
                      refresh();
                    })
                  }
                >
                  Удалить
                </button>
              </div>
              <label className="check">
                <input
                  type="checkbox"
                  checked={p.published}
                  onChange={(e) => {
                    p.published = e.target.checked;
                    refresh();
                  }}
                />
                Показывать на сайте
              </label>
              <Editor p={p} rd={rd} refresh={refresh} />
            </div>
          ) : (
            <>
              <button className="save" onClick={() => add()}>
                {rd ? "Добавить публикацию" : "Добавить проект"}
              </button>
              <List
                values={items}
                set={(v) => {
                  data[tab] = v;
                  refresh();
                }}
              >
                {(x) => (
                  <button className="item" onClick={() => pick(x.id)}>
                    {x.title || "Без названия"}{" "}
                    <small>{x.published ? "Опубликовано" : "Черновик"}</small>
                  </button>
                )}
              </List>
            </>
          )}
        </section>
      </fieldset>
    </div>
  );
}
