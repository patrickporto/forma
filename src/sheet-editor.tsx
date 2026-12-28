import { FormulaEditor } from "./formula-editor";
import { withValue } from "./formula";
import {
  createContext,
  useContext,
  useMemo,
  useState,
  useRef,
  useLayoutEffect,
  type RefObject,
} from "react";
import {
  DynamicDataSheetGrid,
  keyColumn,
  createTextColumn,
  type CellProps,
  type DataSheetGridRef,
} from "react-datasheet-grid";
import "react-datasheet-grid/dist/style.css";
import { Plus, Sheet, Undo2, Redo2 } from "lucide-react";
import { showError } from "./dialog";
import { tr } from "./i18n";
import { columnLabel, maxCols, maxRows, type Rows } from "./sheet";
import { calculate } from "./sheet-calc";
import "./sheet.css";

const Values = createContext<string[][]>([]);
const textColumn = createTextColumn({ continuousUpdates: false });
const Input = textColumn.component!;
function Cell(
  props: CellProps<string | null, NonNullable<typeof textColumn.columnData>>,
) {
  const value = useContext(Values)[props.rowIndex]?.[props.columnIndex] ?? "";
  return (
    <>
      <Input {...props} />
      {!props.focus && (
        <span
          className="sheetValue"
          data-error={value.startsWith("#") && props.rowData?.startsWith("=")}
          data-number={!!value && Number.isFinite(Number(value))}
          title={value}
        >
          {value}
        </span>
      )}
    </>
  );
}
type Row = Record<string, string | null>;
export function SheetEditor({
  rows,
  model,
  readOnly = false,
  compact,
  change,
  title,
  rename,
  heading,
}: {
  model?: string;
  rows: Rows;
  readOnly?: boolean;
  compact?: boolean;
  change: (r: Rows) => void;
  title: string;
  rename: (t: string) => void;
  heading: RefObject<HTMLTextAreaElement | null>;
}) {
  const [cell, select] = useState({ col: 0, row: 0 });
  const [height, resize] = useState(400);
  const [narrow, setNarrow] = useState(false);
  const mobile = compact ?? narrow;
  const gridRef = useRef<DataSheetGridRef>(null);
  const frame = useRef<HTMLDivElement>(null);
  const [undo, back] = useState<Rows[]>([]),
    [redo, forward] = useState<Rows[]>([]);
  const count = Math.max(5, ...rows.map((r) => r.length));
  const n = Math.max(20, rows.length);
  const values = useMemo(() => calculate(rows), [rows]);
  const grid = useMemo(
    () =>
      Array.from(
        { length: n },
        (_, i) =>
          Object.fromEntries(
            (rows[i] ?? []).map((v, j) => [
              String(j),
              v == null ? null : String(v),
            ]),
          ) as Row,
      ),
    [rows, n],
  );
  const columns = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        ...keyColumn<Row>(String(i), { ...textColumn, component: Cell }),
        title: columnLabel(i),
        minWidth: mobile ? 110 : 128,
        disabled: readOnly,
        cellClassName: ({ rowIndex }: { rowIndex: number }) =>
          rowIndex === 0 ? "sheetFirst" : "",
      })),
    [count, readOnly, mobile],
  );
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([e]) => {
      setNarrow(e.contentRect.width <= 760);
      resize(Math.max(60, e.contentRect.height));
    });
    observer.observe(frame.current!);
    return () => observer.disconnect();
  }, []);
  function commit(next: Rows) {
    if (readOnly) return;
    if (
      next.some((row) =>
        row.some((v) => typeof v === "string" && v.length > 8000),
      )
    ) {
      void showError(
        new Error(tr("Each cell can contain up to 8,000 characters.")),
      );
      return;
    }
    back([...undo.slice(-29), rows]);
    forward([]);
    change(next);
  }
  useLayoutEffect(() => {
    if (cell.row >= n || cell.col >= count) select({ col: 0, row: 0 });
  }, [n, count, cell]);
  const address = columnLabel(cell.col) + (cell.row + 1);
  const raw = String(rows[cell.row]?.[cell.col] ?? "");
  const controls = (
    <>
      {" "}
      <button
        disabled={!undo.length}
        aria-label={tr("Undo")}
        onClick={() => {
          forward([...redo, rows]);
          change(undo.at(-1)!);
          back(undo.slice(0, -1));
        }}
      >
        <Undo2 />
      </button>
      <button
        disabled={!redo.length}
        aria-label={tr("Redo")}
        onClick={() => {
          back([...undo, rows]);
          change(redo.at(-1)!);
          forward(redo.slice(0, -1));
        }}
      >
        <Redo2 />
      </button>
    </>
  );
  function revealCell() {
    const viewport =
      frame.current?.querySelector<HTMLElement>(".dsg-container");
    if (!viewport) return;
    const gutter =
      viewport.querySelector<HTMLElement>(".dsg-cell-gutter")?.offsetWidth ??
      40;
    const width =
      viewport.querySelector<HTMLElement>(
        ".dsg-cell-header:not(.dsg-cell-gutter)",
      )?.offsetWidth || (mobile ? 110 : 128);
    const x = cell.col * width,
      y = cell.row * 38;
    viewport.scrollLeft = Math.max(
      x + width + gutter - viewport.clientWidth + 1,
      Math.min(x, viewport.scrollLeft),
    );
    viewport.scrollTop = Math.max(
      y + 38 + (mobile ? 29 : 34) - viewport.clientHeight + 1,
      Math.min(y, viewport.scrollTop),
    );
  }
  return (
    <section className="sheetEditor" data-mobile={mobile}>
      {!mobile && (
        <div className="sheetHeading">
          <Sheet />
          <textarea
            ref={heading}
            rows={1}
            aria-label={tr("Spreadsheet")}
            placeholder={tr("Untitled spreadsheet")}
            value={title}
            maxLength={180}
            onChange={(e) => rename(e.target.value.replaceAll("\n", ""))}
          />
          {controls}
        </div>
      )}
      <div className="sheetFormula">
        <button
          type="button"
          className="sheetAddress"
          title={tr("Show active cell")}
          aria-label={tr("Show active cell") + " " + address}
          onClick={() => {
            gridRef.current?.setActiveCell({ ...cell });
            revealCell();
          }}
        >
          {address}
        </button>
        <FormulaEditor
          key={address + ":" + raw}
          {...{ model, rows, cell, address, raw, readOnly, revealCell }}
          commit={(v) => commit(withValue(rows, cell, v))}
        />
      </div>
      <div ref={frame} className="sheetFrame">
        <Values.Provider value={values}>
          <DynamicDataSheetGrid<Row>
            ref={gridRef}
            value={grid}
            height={height}
            rowHeight={38}
            headerRowHeight={mobile ? 29 : 34}
            lockRows
            disableContextMenu
            addRowsComponent={false}
            columns={columns}
            onActiveCellChange={({ cell }) => {
              if (cell) select({ row: cell.row, col: cell.col });
            }}
            onChange={(data) =>
              commit(
                data.map((r, index) => {
                  if (r === grid[index]) return rows[index] ?? [];
                  return Array.from({ length: count }, (_, i) =>
                    r[i] === grid[index]?.[i]
                      ? (rows[index]?.[i] ?? null)
                      : (r[i] ?? null),
                  );
                }),
              )
            }
          />
        </Values.Provider>
      </div>
      <div
        className="sheetFoot"
        style={readOnly ? { display: "none" } : undefined}
      >
        {mobile && controls}
        <button
          aria-label={tr("Add rows")}
          disabled={n >= maxRows}
          onClick={() =>
            commit([
              ...rows,
              ...Array.from(
                { length: Math.min(n + 10, maxRows) - rows.length },
                () => [],
              ),
            ])
          }
        >
          <Plus />
          {mobile ? tr("Rows") : tr("Add rows")}
        </button>
        <button
          aria-label={tr("Add column")}
          disabled={count >= maxCols}
          onClick={() =>
            commit([
              [...rows[0], ...Array(count + 1 - rows[0].length).fill(null)],
              ...rows.slice(1),
            ])
          }
        >
          <Plus />
          {mobile ? tr("Column") : tr("Add column")}
        </button>
        <small>
          {n} × {count}
        </small>
      </div>
    </section>
  );
}
