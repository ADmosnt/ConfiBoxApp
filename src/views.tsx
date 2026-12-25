import { ClosingList } from "./closing";
import { networkLabel, version } from "./metrics";
import { shared } from "./store";
import { liveQuery } from "dexie";
import { CacheNotice, ReportStatus } from "./offline";
import { memo, useState, useEffect, useRef } from "react";
import {
  ArrowLeft,
  RefreshCw,
  Warehouse,
  LayoutGrid,
  Truck,
  PackageCheck,
  Wifi,
  WifiOff,
  MapPin,
  ChevronRight,
  CheckCheck,
  Clock3,
  CircleCheck,
  LockKeyhole,
  TriangleAlert,
  Minus,
  Plus,
  Copy,
  ChevronDown,
  Camera,
  X,
  ClipboardList,
} from "lucide-react";
import {
  reasons,
  initialGroups,
  type Group,
  type Load,
  type Action,
  type Report,
} from "./domain";
import { identity, loads, type Snapshot } from "./store";
import { listLoads } from "./mock";
const catalog = listLoads();
const links = [
  ["Inicio", LayoutGrid, ""],
  ["Despacho", Truck, "despacho"],
  ["Cierre", PackageCheck, "cierre"],
] as const;
export function Shell({
  route,
  writing,
  go,
  children,
}: {
  route: string;
  writing: boolean;
  go: (r: string) => void;
  children: React.ReactNode;
}) {
  const updates = useRef<HTMLDialogElement>(null);
  const [online, status] = useState(navigator.onLine);
  useEffect(() => {
    const update = () => status(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  const [states, set] = useState<(Snapshot | undefined)[]>([]);
  useEffect(() => {
    const sub = liveQuery(() =>
      loads.bulkGet(catalog.map((l) => identity(l))),
    ).subscribe(set);
    return () => sub.unsubscribe();
  }, []);
  const closing =
    shared &&
    ["close", "done"].includes(
      states[catalog.findIndex((l) => l.id === route)]?.flow?.phase ?? "",
    );
  const load = catalog.find((l) => l.id === route);
  return (
    <main>
      <header>
        <div className="flex">
          {load ? (
            <button
              className="icon"
              disabled={writing}
              aria-label={closing ? "Volver a cierre" : "Volver a despacho"}
              onClick={() => go(closing ? "cierre" : "despacho")}
            >
              <ArrowLeft />
            </button>
          ) : (
            <Warehouse size={26} />
          )}
          <div>
            <h1>
              {!route ? (
                <button
                  className="appTitle"
                  aria-haspopup="dialog"
                  aria-label="confiApp · Actualizaciones"
                  onClick={() => updates.current?.showModal()}
                >
                  confiApp
                </button>
              ) : (
                (load?.id ?? "confiApp")
              )}
            </h1>
            <small>
              {load
                ? load.route + " · " + load.vehicle
                : "Almacén · Operaciones"}
            </small>
          </div>
        </div>
        <small className={"flex " + (online ? "green" : "amber")}>
          {online ? <Wifi /> : <WifiOff />}
          {networkLabel()}
        </small>
      </header>
      {!route && (
        <dialog ref={updates} aria-labelledby="app-update-title">
          <div className="row">
            <h2 id="app-update-title">confiApp · v{version}</h2>
            <button
              className="icon"
              aria-label="Cerrar actualizaciones"
              onClick={() => updates.current?.close()}
            >
              <X />
            </button>
          </div>
          {online ? (
            <a className="updateLink flex" href="/actualizar.html">
              <RefreshCw />
              Buscar actualizaciones
            </a>
          ) : (
            <p>Conéctate a la red del almacén para buscar actualizaciones.</p>
          )}
        </dialog>
      )}
      <CacheNotice writing={writing} />
      {load ? (
        children
      ) : route === "cierre" && shared ? (
        <ClosingList states={states} catalog={catalog} go={go} />
      ) : route === "cierre" ? (
        <article>
          <PackageCheck className="amber" />
          <h2>Cierre de rutas</h2>
          <p>Abre la versión compartida para consultar y cerrar cargas.</p>
        </article>
      ) : (
        <Dashboard go={go} home={!route} />
      )}
      <footer>
        Datos ficticios ·{" "}
        {shared ? "Servidor de desarrollo" : "Solo en este dispositivo"}
      </footer>
      <nav>
        {links.map(([name, Icon, path]) => (
          <button
            disabled={writing}
            key={name}
            aria-current={
              (load ? (closing ? "cierre" : "despacho") : route) === path
                ? "page"
                : undefined
            }
            onClick={() => go(path)}
          >
            <Icon />
            {name}
          </button>
        ))}
      </nav>
    </main>
  );
}
export function Bar({ value, max }: { value: number; max: number }) {
  return (
    <div className="bar" aria-hidden>
      <div style={{ width: (value / max) * 100 + "%" }} />
    </div>
  );
}
function Dashboard({ home, go }: { home: boolean; go: (r: string) => void }) {
  const [states, set] = useState<(Snapshot | undefined)[]>(),
    [error, fail] = useState(false);
  useEffect(() => {
    const sub = liveQuery(() =>
      loads.bulkGet(catalog.map((l) => identity(l))),
    ).subscribe({ next: set, error: () => fail(true) });
    return () => sub.unsubscribe();
  }, []);
  const dispatch = catalog.filter((l, i) =>
    states?.[i]?.flow
      ? states[i]?.flow?.phase === "dispatch"
      : !["C-201", "C-202", "C-280", "C-299"].includes(l.id),
  );
  const closing = states?.filter((x) => x?.flow?.phase === "close").length ?? 0;
  return (
    <>
      {home ? (
        <>
          <h3>Resumen de operaciones</h3>
          <div className="tiles">
            <button onClick={() => go("despacho")}>
              <Truck className="blue" />
              <strong>{dispatch.length}</strong>Cargas en preparación
              <small>Despacho de camiones</small>
            </button>
            <button onClick={() => go("cierre")}>
              <PackageCheck className="amber" />
              <strong>{closing}</strong>Rutas por cerrar
              <small>
                {shared ? "Entregas y devoluciones" : "Solo en modo compartido"}
              </small>
            </button>
          </div>
        </>
      ) : (
        <h2 className="title">Despacho</h2>
      )}
      <div className="row heading">
        <h2>Cargas pendientes</h2>
        <small>{dispatch.length} registros</small>
      </div>
      {error && <p role="alert">No se pudo consultar el progreso local.</p>}
      {dispatch.map((l) => {
        const i = catalog.indexOf(l);
        const groups = states?.[i]?.groups ?? initialGroups(l),
          done = groups.filter((x) => x.count === x.expected).length,
          b = groups.filter((x) => x.uom === "Bultos").length;
        return (
          <button className="load" key={l.id} onClick={() => go(l.id)}>
            <span className="row">
              <b>{l.id}</b>
              <span className="badge">
                {shared
                  ? states?.[i]
                    ? "Disponible sin red"
                    : "Sin descargar"
                  : "En preparación"}
              </span>
            </span>
            <span className="flex">
              <MapPin />
              {l.route}
            </span>
            <small className="flex">
              <Truck />
              {l.vehicle} · {l.date}
            </small>
            <span className="row">
              <small>
                Bultos ({b}) · Unidades ({groups.length - b})
              </small>
              <b className="flex">
                {states ? done + " / " + groups.length : "—"}
                <ChevronRight />
              </b>
            </span>
            {states && <Bar value={done} max={groups.length} />}
          </button>
        );
      })}
    </>
  );
}
function ProductCard({
  compact,
  head,
  review,
  resolving,
  g,
  related,
  pending,
  change,
  load,
}: {
  compact: boolean;
  head?: string;
  review: boolean;
  resolving?: boolean;
  g: Group;
  related: Group[];
  pending: number;
  change: (g: Group, a: Action) => void;
  load: Load;
}) {
  const locked = related.some((x) => x.report),
    full = g.count === g.expected,
    n = g.count ?? 0,
    b = g.uom === "Bultos";
  const Icon = locked
    ? LockKeyhole
    : full
      ? CircleCheck
      : g.count === null
        ? Clock3
        : ClipboardList;
  const [preview, set] = useState<File>(),
    [error, fail] = useState("");
  const opened = useRef<string | undefined>(undefined);
  function current() {
    if (!shared || opened.current === head) return true;
    alert(
      "Otro conteo cambió este producto. Cierra el panel y revisa la cantidad antes de continuar.",
    );
    return false;
  }
  const editor = useRef<HTMLDialogElement>(null);
  const [draft, write] = useState("");
  const valid = /^[0-9]+$/.test(draft) && Number(draft) <= g.expected;
  const dialog = useRef<HTMLDialogElement>(null);
  const invoices = new Map(
    g.lines.map((l) => [
      l.invoice,
      g.lines.filter((x) => x.invoice === l.invoice),
    ]),
  );
  return (
    <section
      data-key={g.key}
      className={
        (compact ? "compact " : "") +
        (locked ? "warn" : full ? "done" : g.count === null ? "" : "warn")
      }
    >
      <div className="productHead">
        <small className="eyebrow">
          {load.id} · {g.uom}
        </small>
        <div className="row">
          <h2>{g.name}</h2>
          <span className="badge">
            <Icon />
            {review ? (
              <strong className="danger">
                Requiere revisión{locked ? " · Bloqueado" : ""}
              </strong>
            ) : locked ? (
              "Bloqueado"
            ) : full ? (
              "Completo"
            ) : g.count === null ? (
              "Sin contar"
            ) : (
              "Parcial"
            )}
          </span>
        </div>
        <small>
          {g.product} · {b ? "Bulto de " + g.factor : "Unidad individual"}
          {!compact && related.length > 1
            ? " · Total " +
              related.reduce((n, x) => n + x.factor * x.expected, 0) +
              " uds."
            : ""}
        </small>
      </div>
      {!compact && (
        <div className="metrics">
          {["Esperados", "Contados", "Faltantes"].map((t, i) => (
            <div key={t}>
              <small>{t}</small>
              <b>{[g.expected, n, g.expected - n][i]}</b>
            </div>
          ))}
        </div>
      )}
      <Bar value={n} max={g.expected} />
      <div className="row counter">
        <button
          aria-label="Restar"
          disabled={resolving || locked || (!pending && !n)}
          onClick={() => change(g, -1)}
        >
          <Minus />
        </button>
        <button
          className="number"
          aria-label={"Editar cantidad de " + g.name}
          disabled={resolving || locked || !!pending}
          onClick={() => {
            write(g.count === null ? "" : String(n));
            opened.current = head;
            editor.current?.showModal();
            editor.current?.querySelector("input")?.select();
          }}
        >
          <strong>
            {n} / {g.expected}
            <span className="sr"> {g.uom.toLowerCase()}</span>
          </strong>
          {!compact && <small>{n * g.factor} unidades base</small>}
        </button>
        <button
          aria-label="Sumar"
          disabled={resolving || locked || (!pending && full)}
          onClick={() => change(g, 1)}
        >
          <Plus />
        </button>
      </div>
      {!locked && (
        <button
          className="wide finish"
          title="Marcar completo"
          disabled={resolving || !!pending || full}
          onClick={() => change(g, "complete")}
        >
          <CheckCheck />
          <span className={compact ? "sr" : ""}>
            {full ? "Conteo completo" : "Marcar completo"}
          </span>
        </button>
      )}
      <details>
        <summary>
          <Copy />
          {compact ? "Facturas" : "Desglose por factura"} ({invoices.size})
          {compact && <small>{n * g.factor} uds. base</small>}
          <ChevronDown />
        </summary>
        {compact && related.length > 1 && (
          <p>
            Total del producto ·{" "}
            {related.reduce((n, x) => n + x.expected * x.factor, 0)} unidades
            base
          </p>
        )}
        {Array.from(invoices, ([invoice, lines]) => (
          <div key={invoice}>
            {lines.map((l) => (
              <p key={l.id}>
                {invoice} · Despacho {l.picking} · {l.qty} {g.uom.toLowerCase()}
              </p>
            ))}
          </div>
        ))}
        {!full && g.count !== null && <p>Faltantes sin asignar a facturas</p>}
      </details>
      {locked ? (
        <aside>
          <LockKeyhole />
          {g.report ? (
            <ReportStatus
              load={load}
              groupKey={g.key}
              reason={g.report.reason}
            />
          ) : (
            "Novedad en otra presentación"
          )}
          <p>{g.report?.note}</p>
          {g.report?.photo && <Photo blob={g.report.photo} />}
        </aside>
      ) : (
        (!full || compact) && (
          <button
            className="wide amber report"
            title="Reportar novedad"
            disabled={resolving || full || !!pending}
            onClick={() => {
              opened.current = head;
              dialog.current?.showModal();
            }}
          >
            <TriangleAlert />
            <span className={compact ? "sr" : ""}>Reportar novedad</span>
          </button>
        )
      )}
      <dialog ref={editor} aria-label="Editar conteo">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!current() || !valid || pending) return;
            if (Number(draft) !== g.count) change(g, { value: Number(draft) });
            editor.current?.close();
          }}
        >
          <h2>{g.name}</h2>
          <p>
            {g.product} · {g.uom} · Máximo {g.expected}
          </p>
          <label>
            Cantidad contada
            <input
              inputMode="numeric"
              autoFocus
              value={draft}
              onChange={(e) => write(e.target.value)}
            />
          </label>
          {draft && !valid && (
            <p role="alert">Introduce un entero entre 0 y {g.expected}.</p>
          )}
          <div className="tiles">
            <button type="button" onClick={() => editor.current?.close()}>
              Cancelar
            </button>
            <button disabled={!valid || !!pending} className="solid">
              Guardar
            </button>
          </div>
        </form>
      </dialog>
      <dialog ref={dialog} aria-label="Novedad">
        <div className="row">
          <h2>Reportar novedad</h2>
          <button
            aria-label="Cerrar"
            className="icon"
            onClick={() => dialog.current?.close()}
          >
            <X />
          </button>
        </div>
        <b>
          {g.name} · {g.uom}
        </b>
        {g.count === null ? (
          <>
            <p>
              Aún no hay conteo. Si no encontraste producto, registra cero antes
              de reportar.
            </p>
            <button
              className="solid wide"
              onClick={() => {
                dialog.current?.close();
                if (current()) change(g, "zero");
              }}
            >
              Registrar cero
            </button>
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!current()) return;
              const data = new FormData(e.currentTarget);
              submit({
                reason: data.get("reason") as Report["reason"],
                note: String(data.get("note")),
                photo: preview?.slice(0, preview.size, preview.type),
              });
              dialog.current?.close();
            }}
          >
            <p>
              Esperados {g.expected} · Contados {n} · Faltan {g.expected - n}
            </p>
            <label>
              Motivo
              <select name="reason">
                {reasons.slice(b ? 0 : 1).map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </label>
            <label>
              Observaciones
              <textarea name="note" placeholder="Describe lo ocurrido" />
            </label>
            <label className="upload">
              <Camera />
              {preview ? "Cambiar foto" : "Añadir foto"} · hasta 5 MB
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (
                    f &&
                    (!f.size ||
                      f.size > 5242880 ||
                      !["image/png", "image/jpeg", "image/webp"].includes(
                        f.type,
                      ))
                  ) {
                    fail("Usa PNG, JPEG o WebP de hasta 5 MB");
                    set(undefined);
                    return;
                  }
                  fail("");
                  set(f);
                }}
              />
            </label>
            {error && <p role="alert">{error}</p>}
            {preview && <Photo blob={preview} />}
            <p className="amber">
              Al reportar se bloquearán todas las presentaciones de este
              producto en la carga.
            </p>
            <div className="tiles">
              <button type="button" onClick={() => dialog.current?.close()}>
                Cancelar
              </button>
              <button disabled={!!error} className="solid">
                Reportar
              </button>
            </div>
          </form>
        )}
      </dialog>
    </section>
  );
  function submit(r: Report) {
    change(g, r);
  }
}

export function Photo({ blob }: { blob: Blob }) {
  const [url, set] = useState("");
  useEffect(() => {
    const u = URL.createObjectURL(blob);
    set(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url ? <img alt="Evidencia local" src={url} /> : null;
}

// Las líneas y factores permanecen fijos dentro de una revisión de carga.
// Durante una ráfaga solo se repintan las filas cuyo estado cambió.
export const Product = memo(
  ProductCard,
  (a, b) =>
    a.resolving === b.resolving &&
    a.review === b.review &&
    a.head === b.head &&
    a.load === b.load &&
    a.change === b.change &&
    a.compact === b.compact &&
    a.pending === b.pending &&
    a.g.key === b.g.key &&
    a.g.count === b.g.count &&
    a.related.every((g, i) => !!g.report === !!b.related[i]?.report),
);
