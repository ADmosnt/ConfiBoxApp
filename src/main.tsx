import { Closing, Finalize } from "./closing";
import { stats } from "./metrics";
import { exchange, startShared } from "./shared";
import { shared } from "./store";
import { liveQuery } from "dexie";
import { Simulator } from "./sync";
import { Status, register } from "./offline";
import "@fontsource-variable/inter/index.css";
import { Shell, Product, Bar } from "./views";
import {
  Rows3,
  PanelsTopLeft,
  EyeOff,
  Undo2,
  CircleAlert,
  Search,
  HardDrive,
  Package,
  Box,
  LockKeyhole,
} from "lucide-react";
import {
  useCallback,
  useLayoutEffect,
  useState,
  useEffect,
  useRef,
} from "react";
import { createRoot } from "react-dom/client";
import { type Load, type Action, type Group } from "./domain";
import { listLoads } from "./mock";
import { openLoad, loads, save, identity, type Snapshot } from "./store";
import "./style.css";

const positions = new Map<
  string,
  {
    y: number;
    unit: Group["uom"];
    query: string;
    filter: string;
    order: string;
    hide: boolean;
  }
>();
const pref = "confiApp:demo:operario-demo:compact";
const catalog = listLoads();
function Dispatch({
  load,
  onBusy,
}: {
  load: Load;
  onBusy: (value: boolean) => void;
}) {
  const saved = positions.get(identity(load));
  const [compact, toggle] = useState(() => {
    try {
      return localStorage.getItem(pref) !== "false";
    } catch {
      return true;
    }
  });
  const [order, sort] = useState(saved?.order ?? "original"),
    [hide, hideDone] = useState(saved?.hide ?? false);
  const [filter, select] = useState(saved?.filter ?? "Todos"),
    [unit, switchTo] = useState(saved?.unit ?? load.lines[0].uom);
  const projected = useRef(new Map<string, number>());
  const backlog = useRef(0);
  const [state, set] = useState<Snapshot>(),
    [error, fail] = useState(""),
    [query, search] = useState(saved?.query ?? ""),
    [pending, busy] = useState(0);
  const remote = useRef<number | undefined>(undefined);
  const queue = useRef(Promise.resolve()),
    seq = useRef(0);
  useEffect(() => {
    navigator.storage?.persist?.().catch(() => false);
    if (shared) {
      const sub = liveQuery(() => loads.get(identity(load))).subscribe((s) => {
        if (s && seq.current >= 0) {
          remote.current = s.remote;
          seq.current = s.seq;
          set(s);
          fail("");
        }
      });
      loads
        .get(identity(load))
        .then(async (s) => {
          if (!s) await exchange(load);
        })
        .catch(() => fail("Carga no descargada"));
      return () => sub.unsubscribe();
    }
    new Simulator("Normal", () => navigator.onLine)
      .probe()
      .then((available) => openLoad(load, available))
      .then(() => loads.get(identity(load)))
      .then((s) => {
        if (!s) throw Error("Sin datos locales");
        seq.current = s.seq;
        set(s);
      })
      .catch((e) => fail(String(e)));
  }, [load]);
  const change = useCallback(
    (g: Group, a: Action) => {
      // Validar los límites incluyendo las pulsaciones aún sin persistir.
      if (typeof a === "number") {
        const next = (projected.current.get(g.key) ?? g.count ?? 0) + a;
        if (next < 0 || next > g.expected) return;
        projected.current.set(g.key, next);
      }
      if (a === "complete") projected.current.set(g.key, g.expected);
      if (a === "zero") projected.current.set(g.key, 0);
      if (typeof a === "object" && "value" in a)
        projected.current.set(g.key, a.value);
      const tapped = performance.now();
      backlog.current++;
      onBusy(true);
      busy((n) => n + 1);
      queue.current = queue.current
        .then(async () => {
          if (seq.current < 0) return;
          const next = await save(load, g.key, a, seq.current, remote.current);
          stats.escrituras++;
          stats.ultimoGuardadoMs = Math.round(performance.now() - tapped);
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              stats.ultimaVistaMs = Math.round(performance.now() - tapped);
            }),
          );
          seq.current = next.seq;
          set(next);
        })
        .catch((e) => {
          seq.current = -1;
          fail(
            "No se guardó el cambio. Se cancelaron las pulsaciones pendientes. " +
              String(e),
          );
        })
        .finally(() => {
          if (--backlog.current === 0) {
            projected.current.clear();
            onBusy(false);
          }
          busy((n) => n - 1);
        });
    },
    [load, onBusy],
  );
  const ready = !!state;
  const restore = useRef(saved?.y);
  useLayoutEffect(() => {
    if (!ready) return;
    if (restore.current !== undefined) {
      window.scrollTo(0, restore.current);
      restore.current = undefined;
    }
    const remember = () =>
      positions.set(identity(load), {
        y: window.scrollY,
        unit,
        query,
        filter,
        order,
        hide,
      });
    remember();
    window.addEventListener("scroll", remember);
    return () => window.removeEventListener("scroll", remember);
  }, [ready, unit, query, filter, order, hide, load]);
  if (error.includes("Carga no descargada"))
    return (
      <article>
        <h2>Carga no descargada</h2>
        <p>Conéctate y vuelve a abrir esta carga para descargarla.</p>
        <button onClick={() => location.reload()}>Reintentar</button>
      </article>
    );
  if (error)
    return (
      <section role="alert">
        <CircleAlert />
        {error} <button onClick={() => location.reload()}>Recargar</button>
      </section>
    );
  if (!state) return <p>Abriendo carga…</p>;
  if (state.flow && state.flow.phase !== "dispatch")
    return <Closing load={load} s={state} />;
  const groups = state.groups,
    done = groups.filter((g) => g.count === g.expected).length;

  const byProduct = new Map<string, Group[]>();
  for (const g of groups) {
    if (!byProduct.has(g.product)) byProduct.set(g.product, []);
    byProduct.get(g.product)!.push(g);
  }
  const last = groups.find((g) => g.key === state.undo?.key);
  const filtered = groups.filter((g) => {
    const locked = byProduct.get(g.product)!.some((x) => x.report);
    if (hide && g.count === g.expected && !locked) return false;
    return (
      (g.name + " " + g.product)
        .toLowerCase()
        .includes(query.trim().toLowerCase()) &&
      (filter === "Todos" ||
        filter ===
          (locked
            ? "Novedades"
            : g.count === g.expected
              ? "Completos"
              : "Pendientes"))
    );
  });
  const shown = filtered.filter((g) => g.uom === unit);
  if (order !== "original")
    shown.sort((a, b) =>
      order === "name"
        ? a.name.localeCompare(b.name, "es")
        : a.product.localeCompare(b.product, "es"),
    );
  return (
    <>
      <div className="sticky">
        <div className="row heading">
          <b>
            {done} de {groups.length} completos
          </b>
          <small className="flex" role="status">
            <HardDrive />
            {pending
              ? "Guardando…"
              : state.seq
                ? "Guardado local"
                : "Sin cambios"}
          </small>
        </div>
        <Bar value={done} max={groups.length} />
      </div>
      <Status load={load} seq={state.seq} />
      <label className="search">
        <Search />
        <input
          type="search"
          placeholder="Buscar por nombre o código"
          aria-label="Buscar producto"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      </label>
      <div className="filters">
        {["Todos", "Pendientes", "Completos", "Novedades"].map((f) => (
          <button
            aria-pressed={filter === f}
            key={f}
            onClick={() => {
              select(f);
              if (f === "Completos") hideDone(false);
            }}
          >
            {f}
          </button>
        ))}
      </div>
      <div className="tabs">
        {(["Bultos", "Unidades"] as const).map((u) => (
          <button key={u} aria-pressed={unit === u} onClick={() => switchTo(u)}>
            {u === "Bultos" ? <Package /> : <Box />}
            {u} ({filtered.filter((x) => x.uom === u).length})
          </button>
        ))}
      </div>
      <div className="tools">
        <select
          aria-label="Ordenar productos"
          value={order}
          onChange={(e) => sort(e.target.value)}
        >
          <option value="original">Original</option>
          <option value="name">Nombre</option>
          <option value="code">Código</option>
        </select>
        <button
          title="Ocultar completos"
          aria-label="Ocultar completos"
          aria-pressed={hide}
          onClick={() => {
            hideDone(!hide);
            if (filter === "Completos") select("Todos");
          }}
        >
          <EyeOff />
        </button>
        <button
          aria-label={compact ? "Vista detallada" : "Vista compacta"}
          onClick={() => {
            toggle(!compact);
            try {
              localStorage.setItem(pref, String(!compact));
            } catch {
              console.warn("Preferencia temporal");
            }
          }}
        >
          {compact ? <PanelsTopLeft /> : <Rows3 />}
          {compact ? "Detalle" : "Compacta"}
        </button>
        <button
          aria-label="Deshacer último conteo"
          title="Deshacer último conteo"
          disabled={!last || !!pending}
          onClick={() => {
            if (
              last &&
              window.confirm(
                "¿Restaurar " +
                  last.name +
                  " (" +
                  last.uom +
                  ") a " +
                  (state.undo?.previous ?? "sin contar") +
                  "?",
              )
            )
              change(last, "undo");
          }}
        >
          <Undo2 />
        </button>
      </div>
      {!shown.length && <p>Sin resultados en {unit.toLowerCase()}.</p>}
      {shown.map((g) => (
        <Product
          key={g.key}
          {...{ g, change, load }}
          pending={Number(pending > 0)}
          resolving={state.resolving?.includes(g.product)}
          compact={compact}
          review={!!state.sourceChanged || !!state.review?.includes(g.key)}
          head={state.heads?.[g.product]}
          related={byProduct.get(g.product)!}
        />
      ))}
      {shared ? (
        <Finalize load={load} s={state} />
      ) : (
        <button disabled className="wide">
          <LockKeyhole />
          Confirmación no disponible
        </button>
      )}
    </>
  );
}
function App() {
  const [writing, setWriting] = useState(false);
  const [route, set] = useState(location.hash.slice(1));
  useEffect(() => {
    const update = () => {
      if (writing) {
        history.replaceState(null, "", "#" + route);
        return;
      }
      set(location.hash.slice(1));
    };
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, [writing, route]);
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [route]);
  const load = catalog.find((l) => l.id === route);
  return (
    <Shell
      route={route}
      writing={writing}
      go={(r) => {
        if (route !== r && !writing) {
          history.pushState(null, "", "#" + r);
          set(r);
        }
      }}
    >
      {load && <Dispatch key={load.id} load={load} onBusy={setWriting} />}
    </Shell>
  );
}
createRoot(document.getElementById("root")!).render(<App />);

if (shared) startShared();
register();
