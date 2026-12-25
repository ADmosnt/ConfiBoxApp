import { Bar, Photo } from "./views";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Camera,
  Copy,
  ChevronDown,
  CircleCheck,
  Undo2,
  ChevronRight,
  FileText,
  Minus,
  Plus,
  Search,
  X,
  PackageCheck,
} from "lucide-react";
import { liveQuery } from "dexie";
import { type Load, type Line, group } from "./domain";
import {
  type Flow,
  type ReturnEntry,
  client,
  order,
  plate,
  returned,
  motives,
  summary,
} from "./flow";
import { identity, type Snapshot, type Operation } from "./store";
import { record } from "./shared";
import { historyFor } from "./sync";
import { Status } from "./offline";

type Props = { load: Load; s: Snapshot };
const amount = (qty: number, unit: Line["uom"]) =>
  qty +
  " " +
  (qty === 1 ? (unit === "Bultos" ? "bulto" : "unidad") : unit.toLowerCase());
const returnCount = (n: number) =>
  n === 1 ? "1 devolución" : n + " devoluciones";
const fmt = (n: number) => new Date(n).toLocaleString("es");
const unique = (lines: Line[]) => new Set(lines.map((x) => x.product)).size;
const docs = (l: Load) => [...new Set(l.lines.map((x) => x.invoice))];
const presentation = (l: Line) =>
  l.uom === "Bultos" ? "Bulto de " + l.factor : "Unidad";
function useHistory(load: Load) {
  const [ops, set] = useState<Operation[]>([]);
  useEffect(() => {
    const sub = liveQuery(() => historyFor(identity(load))).subscribe(set);
    return () => sub.unsubscribe();
  }, [load]);
  return ops;
}
function Drawer({
  title,
  exit,
  children,
}: {
  title: string;
  exit: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} aria-label={title} onCancel={exit} className="sheet">
      <div className="row">
        <h2>{title}</h2>
        <button className="icon" aria-label="Cerrar ventana" onClick={exit}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
function SearchBox({
  label,
  value,
  set,
}: {
  label: string;
  value: string;
  set: (q: string) => void;
}) {
  return (
    <label className="search">
      <Search />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );
}
function matches(q: string, ...values: string[]) {
  return values
    .join(" ")
    .toLocaleLowerCase("es")
    .includes(q.trim().toLocaleLowerCase("es"));
}

export function ClosingList({
  catalog,
  states,
  go,
}: {
  catalog: Load[];
  states: (Snapshot | undefined)[];
  go: (r: string) => void;
}) {
  const [done, tab] = useState(false),
    [q, search] = useState("");
  const cards = catalog.flatMap((source, i) => {
    const state = states[i],
      f = state?.flow,
      l = f?.manifest ?? source;
    if (
      f?.phase !== (done ? "done" : "close") ||
      !f.manifest ||
      !matches(q, l.id, l.route, l.vehicle, plate(l))
    )
      return [];
    return [
      <button key={l.id} className="load" onClick={() => go(l.id)}>
        <span className="row">
          <b>
            {l.id} · {l.route}
          </b>
          <ChevronRight />
        </span>
        <small>
          {l.vehicle} · {plate(l)}
        </small>
        <small>Despacho · {fmt(f.dispatch!.at)}</small>
        <span>
          {docs(f.manifest).length} facturas · {unique(f.manifest.lines)}{" "}
          productos
        </span>
        <span className="row">
          <small>
            {returnCount(f.returns.filter((x) => !x.voided).length)}
          </small>
          <ListState load={source} state={state!} />
        </span>
      </button>,
    ];
  });
  return (
    <>
      <h2 className="title">Cierre de cargas</h2>
      <div className="tabs">
        <button aria-pressed={!done} onClick={() => tab(false)}>
          Pendientes
        </button>
        <button aria-pressed={done} onClick={() => tab(true)}>
          Completadas
        </button>
      </div>
      <SearchBox label="Carga, ruta, vehículo o placa" value={q} set={search} />
      {cards.length ? cards : <p>Sin cargas descargadas en esta vista.</p>}
    </>
  );
}
function ListState({ load, state }: { load: Load; state: Snapshot }) {
  const ops = useHistory(load);
  const pending = ops.some((o) => ["pending", "error"].includes(o.status)),
    conflict = state.conflicts || ops.some((o) => o.status === "conflict");
  return (
    <small className={conflict ? "danger" : pending ? "amber" : "green"}>
      {conflict
        ? "En revisión"
        : pending
          ? "Por sincronizar"
          : state.lastSync || state.remote !== undefined
            ? "Confirmada en servidor"
            : "Local"}
    </small>
  );
}
function Totals({ f }: { f: Flow }) {
  const l = f.manifest!,
    active = f.returns.filter((x) => !x.voided);
  const lines = active.map((r) => l.lines.find((x) => x.id === r.line)!);
  const totals = new Map<string, number>();
  active.forEach((r, i) => {
    const k = lines[i].name + " · " + lines[i].product + " · " + r.reason;
    totals.set(k, (totals.get(k) ?? 0) + r.qty * lines[i].factor);
  });
  return (
    <>
      <p>
        {docs(l).length} facturas · {docs({ ...l, lines }).length} con
        devoluciones · Productos afectados {unique(lines)}
      </p>
      {!active.length ? (
        <b>Sin devoluciones</b>
      ) : (
        <>
          <b>
            {returnCount(active.length)} ·{" "}
            {(["Bultos", "Unidades"] as const)
              .map(
                (u) =>
                  active.reduce(
                    (n, r, i) => n + (lines[i].uom === u ? r.qty : 0),
                    0,
                  ) +
                  " " +
                  u.toLowerCase(),
              )
              .join(" · ")}
          </b>
          {Array.from(totals, ([k, v]) => (
            <p key={k}>
              {k} · {v} uds. base
            </p>
          ))}
        </>
      )}
      <p>
        Fotos adjuntas ·{" "}
        {f.photos.length + active.reduce((n, r) => n + r.photos.length, 0)}
      </p>
    </>
  );
}
export function Finalize({ load, s }: { load: Load; s: Snapshot }) {
  const [seen, open] = useState<Snapshot>(),
    [error, fail] = useState(""),
    [busy, start] = useState(false);
  const ops = useHistory(load);
  const f = s.flow,
    dispatch = f?.phase === "dispatch",
    label = dispatch ? "Confirmar despacho" : "Confirmar cierre";
  const pending = ops.filter((o) => ["pending", "error"].includes(o.status));
  const waiting = pending.some(
    (o) => o.flow?.type === "dispatch" || o.flow?.type === "close",
  );
  const conflicts = Math.max(
    s.conflicts ?? 0,
    ops.filter((o) => o.status === "conflict").length,
  );
  const totals = summary(s.groups);
  const stale = seen && (seen.remote !== s.remote || seen.seq !== s.seq);
  const last = ops.at(-1);
  if (!f || f.phase === "done") return null;
  return (
    <div className="finalBar">
      {last?.status === "rejected" && last.flow && (
        <small className="danger">{last.error}</small>
      )}
      <button
        className="wide solid"
        disabled={waiting}
        onClick={() => {
          open(s);
          fail("");
        }}
      >
        <PackageCheck />
        {waiting ? "Pendiente de confirmación del servidor" : label}
      </button>
      {seen && (
        <Drawer title={label} exit={() => open(undefined)}>
          <p>
            {load.id} · {load.route} · {load.vehicle}
          </p>
          {dispatch ? (
            <>
              <h3>Productos</h3>
              <p>
                Esperados {totals.expected} · Contados {totals.counted} ·
                Completos {totals.complete} · Con novedades {totals.reported}
              </p>
              <b>Pendientes {totals.missing.length}</b>
              {totals.missing.length > 0 && (
                <p className="amber">
                  Regulariza antes del despacho · {totals.missing.join(", ")}
                </p>
              )}
            </>
          ) : (
            <Totals f={f} />
          )}
          <p>
            {conflicts} conflictos · {pending.length} operaciones por
            sincronizar
          </p>
          {stale || s.sourceChanged ? (
            <p role="alert">La carga cambió. Vuelve a abrir el resumen.</p>
          ) : (
            <p>
              {dispatch
                ? "La carga pasará a Cierre y se bloqueará el conteo."
                : "Las cantidades sin devolución se considerarán entregadas. El cierre es definitivo."}
            </p>
          )}
          {!navigator.onLine && (
            <p className="amber">
              Sin red. La solicitud quedará pendiente hasta recibir la
              confirmación del servidor.
            </p>
          )}
          {error && <p role="alert">{error}</p>}
          <button
            className="wide solid"
            disabled={
              !!(
                stale ||
                busy ||
                conflicts ||
                pending.length ||
                s.sourceChanged ||
                (dispatch && totals.missing.length)
              )
            }
            onClick={async () => {
              start(true);
              try {
                await record(
                  load,
                  { type: dispatch ? "dispatch" : "close" },
                  seen,
                );
                open(undefined);
              } catch (e) {
                fail(String(e));
              } finally {
                start(false);
              }
            }}
          >
            {dispatch ? "Enviar despacho" : "Cerrar definitivamente"}
          </button>
        </Drawer>
      )}
    </div>
  );
}
function photos(files: FileList | null) {
  return Promise.all(
    Array.from(files ?? []).map(
      (file) =>
        new Promise<string>((resolve, reject) => {
          if (
            !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
            !file.size ||
            file.size > 5242880
          )
            return reject(Error("Selecciona PNG, JPEG o WebP de hasta 5 MB"));
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(Error("Error leyendo foto"));
          reader.readAsDataURL(file);
        }),
    ),
  );
}
function Images({ items }: { items: string[] }) {
  return (
    <div className="evidence">
      {items.map((src, i) => (
        <img key={i} src={src} alt={"Evidencia " + (i + 1)} />
      ))}
    </div>
  );
}
function ReturnForm({
  load,
  s,
  lines,
  existing,
  exit,
}: Props & { lines: Line[]; existing?: ReturnEntry; exit: () => void }) {
  const f = s.flow!,
    [id, select] = useState(
      existing?.line ?? (lines.length === 1 ? lines[0].id : ""),
    );
  const [input, write] = useState(String(existing?.qty ?? 1)),
    [reason, choose] = useState(existing?.reason ?? ""),
    [note, edit] = useState(existing?.note ?? ""),
    [images, set] = useState(existing?.photos ?? []);
  const [busy, start] = useState(false),
    [error, fail] = useState("");
  const l = lines.find((x) => x.id === id);
  if (!l)
    return (
      <Drawer title="Elegir línea de factura" exit={exit}>
        {lines.map((x) => (
          <button
            key={x.id}
            disabled={x.qty === returned(f, x.id)}
            className="load"
            onClick={() => select(x.id)}
          >
            {x.invoice} · {client(x)}
            <small>
              {x.invoiceLine} · {x.qty - returned(f, x.id)} disponibles
            </small>
          </button>
        ))}
      </Drawer>
    );
  const prior = returned(f, l.id, existing?.id),
    limit = l.qty - prior,
    n = Number(input),
    valid =
      /^\d+$/.test(input) && Number.isSafeInteger(n) && n > 0 && n <= limit;
  async function save(cancel = false) {
    if (cancel && !confirm("¿Anular esta devolución y conservar su historial?"))
      return;
    start(true);
    try {
      const entry = cancel
        ? existing!
        : {
            id: existing?.id ?? crypto.randomUUID(),
            line: id,
            qty: n,
            reason,
            note,
            photos: images,
          };
      await record(
        load,
        { type: cancel ? "cancel" : existing ? "edit" : "create", entry },
        s,
      );
      exit();
    } catch (e) {
      fail(String(e));
    } finally {
      start(false);
    }
  }
  return (
    <Drawer
      title={existing ? "Editar devolución" : "Registrar devolución"}
      exit={exit}
    >
      <b>
        {l.name} · {l.product}
      </b>
      <p>
        {l.invoice} · {client(l)} · {l.invoiceLine}
      </p>
      <p>
        {presentation(l)} · Original {l.qty} ·{" "}
        {existing ? "Otras devoluciones" : "Devuelto"} {prior} · Disponible{" "}
        {limit}
      </p>
      <div className="counter row">
        <button
          aria-label="Restar devolución"
          disabled={n <= 1}
          onClick={() => write(String(n - 1))}
        >
          <Minus />
        </button>
        <input
          inputMode="numeric"
          aria-label="Cantidad a devolver"
          value={input}
          onChange={(e) => write(e.target.value)}
        />
        <button
          aria-label="Sumar devolución"
          disabled={n >= limit}
          onClick={() => write(String(n + 1))}
        >
          <Plus />
        </button>
      </div>
      <small className={valid ? "green" : "amber"}>
        {valid
          ? amount(n, l.uom) +
            " = " +
            n * l.factor +
            (n * l.factor === 1 ? " unidad base" : " unidades base")
          : "Introduce un entero de 1 a " + limit}
      </small>
      <label>
        Motivo
        <select value={reason} onChange={(e) => choose(e.target.value)}>
          <option value="">Seleccionar motivo</option>
          {motives.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </label>
      <label>
        Observaciones
        <textarea value={note} onChange={(e) => edit(e.target.value)} />
      </label>
      <label className="upload">
        <Camera />
        Añadir fotos · 5 MB en total
        <input
          disabled={busy}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          onChange={async (e) => {
            start(true);
            try {
              const values = await photos(e.target.files);
              set([...images, ...values]);
              fail("");
            } catch (e) {
              fail(String(e));
            } finally {
              start(false);
            }
          }}
        />
      </label>
      <Images items={images} />
      {images.length > 0 && (
        <button onClick={() => set(images.slice(0, -1))}>
          Quitar última foto
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      <button
        className="wide solid"
        disabled={busy || !valid || !reason}
        onClick={() => save()}
      >
        Guardar devolución
      </button>
      {existing && (
        <button
          className="wide danger"
          disabled={busy}
          onClick={() => save(true)}
        >
          Anular devolución
        </button>
      )}
    </Drawer>
  );
}

export function Closing({ load, s }: Props) {
  const f = s.flow!,
    l = f.manifest!,
    done = f.phase === "done";
  const [invoice, pick] = useState(""),
    [selector, open] = useState(false),
    [q, search] = useState(""),
    [doc, find] = useState(""),
    [filter, choose] = useState("Todos");
  const [form, edit] = useState<{
      lines: Line[];
      existing?: ReturnEntry;
      seen: Snapshot;
    }>(),
    [error, fail] = useState(""),
    [busy, start] = useState(false);
  const ops = useHistory(load),
    conflicts = ops.filter((o) => o.status === "conflict");
  const groups = group(
    l.lines.filter((x) => !invoice || x.invoice === invoice),
  ).filter((g) => {
    const has = g.lines.some((x) => returned(f, x.id) > 0);
    return (
      matches(q, g.name, g.product) &&
      (filter === "Todos" ||
        filter === (has ? "Con devoluciones" : "Sin devoluciones"))
    );
  });
  const active = f.returns.filter((r) => !r.voided);
  async function review(o: Operation, apply: boolean) {
    if (
      !confirm(
        apply
          ? "¿Confirmas que la propuesta es correcta y no duplica mercancía?"
          : "¿Conservar la versión del servidor y archivar tu propuesta?",
      )
    )
      return;
    try {
      await record(
        load,
        {
          ...(apply ? o.flow! : { type: "discard" as const }),
          resolve: o.operationId,
        },
        s,
      );
      fail("");
    } catch (e) {
      fail(String(e));
    }
  }
  return (
    <div className="closing">
      <div className="row heading">
        <b className={done ? "green" : "blue"}>
          {done ? "Completada" : "Pendiente de cierre"}
        </b>
        <small>
          {plate(l)} · {l.date}
        </small>
      </div>
      <small>
        {docs(l).length} facturas · {unique(l.lines)} productos ·{" "}
        {returnCount(active.length)}
      </small>
      <Status load={load} seq={s.seq} />
      <details>
        <summary>Resumen e historial · {f.log.length} cambios</summary>
        <Totals f={f} />
        {[f.dispatch, f.close].map(
          (t, i) =>
            t && (
              <p key={i}>
                {i ? "Cierre" : "Despacho"} · {fmt(t.at)} · {t.alias} ·{" "}
                {t.device}
              </p>
            ),
        )}
        {f.log.map((entry, i) => (
          <div key={i}>
            <p>
              {fmt(entry.at)} · {entry.alias} ·{" "}
              {
                (
                  {
                    create: "Registro",
                    edit: "Edición",
                    cancel: "Anulación",
                    photo: "Foto general",
                    discard: "Propuesta archivada",
                  } as Record<string, string>
                )[entry.type]
              }{" "}
              ·{" "}
              {entry.entry &&
                l.lines.find((x) => x.id === entry.entry?.line)?.invoice}{" "}
              {entry.entry?.qty} {entry.entry?.reason} {entry.entry?.note}
            </p>
            {entry.entry && <Images items={entry.entry.photos} />}
          </div>
        ))}
      </details>
      {(s.confirmed ?? s.groups).some((g) => g.report) && (
        <details>
          <summary>Novedades de despacho</summary>
          {(s.confirmed ?? s.groups).map(
            (g) =>
              g.report && (
                <div key={g.key}>
                  <b>
                    {g.name} · {g.count} / {g.expected}
                  </b>
                  <p>
                    {g.report.reason} · {g.report.note}
                  </p>
                  {g.report.photo && <Photo blob={g.report.photo} />}
                </div>
              ),
          )}
        </details>
      )}
      {conflicts.map((o) => {
        if (!o.flow) {
          const g = s.groups.find((x) => x.key === o.key);
          return (
            <article key={o.operationId}>
              <b className="danger">Conteo recibido después del despacho</b>
              <p>
                {g?.name} · {g?.uom} · Local {o.count ?? "sin contar"} ·
                Servidor {g?.count ?? "sin contar"}
              </p>
              {o.reportRef && <p>Novedad local sin aplicar</p>}
              {!done && (
                <button onClick={() => review(o, false)}>
                  Conservar despacho y archivar intento
                </button>
              )}
            </article>
          );
        }
        const r = o.flow.entry,
          line = l.lines.find((x) => x.id === r?.line);
        return (
          <article key={o.operationId}>
            <b className="danger">Revisar devolución · {line?.invoice}</b>
            <p>
              {o.error} · {line?.name}
            </p>
            <p>
              Propuesta local ·{" "}
              {o.flow.type === "cancel"
                ? "Anular"
                : o.flow.type === "edit"
                  ? "Editar"
                  : "Registrar"}{" "}
              · {r && line && amount(r.qty, line.uom)} · {r?.reason} {r?.note}
            </p>
            <Images items={r?.photos ?? []} />
            {f.returns
              .filter((x) => x.line === r?.line)
              .map((x) => (
                <p key={x.id}>
                  Servidor · {line && amount(x.qty, line.uom)} · {x.reason}{" "}
                  {x.note} {x.voided && " · Anulada"}
                </p>
              ))}
            {!done && (
              <>
                <button onClick={() => review(o, false)}>
                  Conservar servidor
                </button>
                <button onClick={() => review(o, true)}>
                  Aplicar mi propuesta
                </button>
              </>
            )}
          </article>
        );
      })}
      {error && <p role="alert">{error}</p>}
      <details>
        <summary>
          <Camera />
          Fotos generales · {f.photos.length}
        </summary>
        <Images items={f.photos} />
        {!done && (
          <label className="upload">
            Añadir foto de cierre
            <input
              aria-label="Foto general"
              type="file"
              disabled={busy}
              accept="image/png,image/jpeg,image/webp"
              onChange={async (e) => {
                start(true);
                try {
                  const [photo] = await photos(e.target.files);
                  if (photo) await record(load, { type: "photo", photo }, s);
                  fail("");
                } catch (e) {
                  fail(String(e));
                } finally {
                  start(false);
                }
              }}
            />
          </label>
        )}
      </details>
      <div className="row">
        <button
          className="wide"
          onClick={() => {
            find("");
            open(true);
          }}
        >
          <FileText />
          {invoice || "Todas las facturas"}
          <ChevronRight />
        </button>
        {invoice && (
          <button aria-label="Quitar factura" onClick={() => pick("")}>
            <X />
          </button>
        )}
      </div>
      {selector && (
        <Drawer title="Facturas" exit={() => open(false)}>
          <SearchBox
            label="Factura, cliente, pedido o despacho"
            value={doc}
            set={find}
          />
          <button
            className="wide"
            onClick={() => {
              pick("");
              open(false);
            }}
          >
            Todas las facturas
          </button>
          {docs(l).map((i) => {
            const lines = l.lines.filter((x) => x.invoice === i);
            return (
              lines.some((x) =>
                matches(doc, i, client(x), order(x), x.picking),
              ) && (
                <button
                  key={i}
                  className="load"
                  onClick={() => {
                    pick(i);
                    open(false);
                  }}
                >
                  {i} · {client(lines[0])}
                  <small>
                    {unique(lines)} productos · {order(lines[0])} ·{" "}
                    {lines[0].picking}
                  </small>
                  <small>
                    {returnCount(
                      active.filter((r) => lines.some((x) => x.id === r.line))
                        .length,
                    )}
                  </small>
                </button>
              )
            );
          })}
        </Drawer>
      )}
      <SearchBox label="Producto o referencia" value={q} set={search} />
      <div className="filters">
        {["Todos", "Con devoluciones", "Sin devoluciones"].map((k) => (
          <button key={k} aria-pressed={filter === k} onClick={() => choose(k)}>
            {k}
          </button>
        ))}
      </div>
      {!groups.length && <p>Sin resultados.</p>}
      {(["Bultos", "Unidades"] as const).map((unit) => {
        const rows = groups.filter((g) => g.uom === unit);
        return (
          rows.length > 0 && (
            <div key={unit}>
              <h3>
                {unit} · {rows.length}
              </h3>
              {rows.map((g) => {
                const entries = active.filter((r) =>
                    g.lines.some((x) => x.id === r.line),
                  ),
                  qty = entries.reduce((n, r) => n + r.qty, 0);
                return (
                  <section
                    key={g.key}
                    className={"compact returnCard " + (qty ? "warn" : "done")}
                  >
                    <div className="productHead">
                      <h2>{g.name}</h2>
                      <span className="badge">
                        {qty ? <Undo2 /> : <CircleCheck />}
                        {qty === 0
                          ? "Sin devolución"
                          : qty === g.expected
                            ? "Devolución total"
                            : "Parcial"}
                      </span>
                      <small>
                        {g.product} · {presentation(g.lines[0])}
                        {invoice && " · " + invoice}
                      </small>
                    </div>
                    {!done && (
                      <button
                        className="returnAction"
                        disabled={qty === g.expected}
                        onClick={() => edit({ seen: s, lines: g.lines })}
                      >
                        <Undo2 size={17} />
                        Devolver
                      </button>
                    )}
                    <Bar value={g.expected - qty} max={g.expected} />
                    <div className="counter number returnCount">
                      <small>Devuelto</small>{" "}
                      <strong>
                        {qty} / {g.expected}
                      </strong>
                      <span className="sr">
                        {" "}
                        {unit.toLowerCase()} · Original {g.expected}
                      </span>
                    </div>
                    <details>
                      <summary>
                        <Copy />
                        Facturas ({new Set(g.lines.map((x) => x.invoice)).size})
                        <small title="Unidades base sin devolver">
                          {(g.expected - qty) * g.factor} uds. base
                        </small>
                        <ChevronDown />
                      </summary>
                      {g.lines.map((x) => (
                        <div key={x.id} className="invoiceRow">
                          <b>
                            {x.invoice} · {client(x)}
                          </b>
                          <small>
                            Despacho {x.picking} · {x.invoiceLine}
                          </small>
                          <p>
                            {amount(x.qty, unit)} · Devuelto {returned(f, x.id)}{" "}
                            / {x.qty}
                          </p>
                        </div>
                      ))}
                    </details>
                    {entries.map((r) => {
                      const line = g.lines.find((x) => x.id === r.line)!;
                      return (
                        <div key={r.id} className="record">
                          <b>
                            {line.invoice} · {amount(r.qty, unit)}
                          </b>
                          <p>
                            {r.reason} · {r.qty * line.factor} uds. base
                          </p>
                          {r.note}
                          <Images items={r.photos} />
                          {!done && (
                            <button
                              onClick={() =>
                                edit({ existing: r, lines: [line], seen: s })
                              }
                            >
                              Editar o anular
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </section>
                );
              })}
            </div>
          )
        );
      })}
      {form && !done && (
        <ReturnForm
          load={load}
          s={form.seen}
          lines={form.lines}
          existing={form.existing}
          exit={() => edit(undefined)}
        />
      )}
      {!done && <Finalize load={load} s={s} />}
    </div>
  );
}
