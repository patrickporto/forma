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
} from "react-datasheet-grid";
import "react-datasheet-grid/dist/style.css";
import { Plus, Sheet, FunctionSquare, Undo2, Redo2 } from "lucide-react";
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
  readOnly = false,
  change,
  title,
  rename,
  heading,
}: {
  rows: Rows;
  readOnly?: boolean;
  change: (r: Rows) => void;
  title: string;
  rename: (t: string) => void;
  heading: RefObject<HTMLTextAreaElement | null>;
}) {
  const [cell, select] = useState({ col: 0, row: 0 });
  const [height, resize] = useState(400);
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
        minWidth: 128,
        disabled: readOnly,
        cellClassName: ({ rowIndex }: { rowIndex: number }) =>
          rowIndex === 0 ? "sheetFirst" : "",
      })),
    [count, readOnly],
  );
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([e]) =>
      resize(Math.max(120, e.contentRect.height)),
    );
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
  return (
    <section className="sheetEditor">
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
      </div>
      <div className="sheetFormula">
        <b>{address}</b>
        <FunctionSquare />
        <input
          key={address + ":" + raw}
          aria-label={tr("Value or formula")}
          defaultValue={raw}
          readOnly={readOnly}
          maxLength={8000}
          spellCheck={false}
          placeholder={tr("Value or formula")}
          onKeyDown={(e) => {
            if (e.key === "Escape") e.currentTarget.value = raw;
            if (["Enter", "Escape"].includes(e.key)) e.currentTarget.blur();
          }}
          onBlur={(e) => {
            if (raw === e.target.value) return;
            const next = Array.from(
              { length: Math.max(rows.length, cell.row + 1) },
              (_, i) => rows[i] ?? [],
            );
            const row = [...next[cell.row]];
            while (row.length <= cell.col) row.push(null);
            row[cell.col] = e.target.value;
            next[cell.row] = row;
            commit(next);
          }}
        />
      </div>
      <div ref={frame} className="sheetFrame">
        <Values.Provider value={values}>
          <DynamicDataSheetGrid<Row>
            value={grid}
            height={height}
            rowHeight={38}
            headerRowHeight={34}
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
        <button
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
          {tr("Add rows")}
        </button>
        <button
          disabled={count >= maxCols}
          onClick={() =>
            commit([
              [...rows[0], ...Array(count + 1 - rows[0].length).fill(null)],
              ...rows.slice(1),
            ])
          }
        >
          <Plus />
          {tr("Add column")}
        </button>
        <small>
          {n} × {count}
        </small>
      </div>
    </section>
  );
}
