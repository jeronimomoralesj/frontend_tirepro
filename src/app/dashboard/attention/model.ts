export type Priority = "critical" | "warning";
export type GroupMode = "priority" | "vehicle";
export type AttentionRow = {
  id: string; priority: Priority; serial: string; vehicleId: string; plate: string;
  position: number | null; date: string | null; inspectionId: string | null;
};
const asObject = (v: unknown): Record<string, unknown> => v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : {};
const readString = (v: unknown): string => typeof v === "string" ? v.trim() : "";

export function verifyFleetSession(raw: unknown) {
  const actor = asObject(raw);
  const company = asObject(actor.company);
  const companyId = readString(actor.companyId);
  const role = readString(actor.role);
  if (!readString(actor.id) || !companyId || company.id !== companyId ||
      (company.plan !== "plus" && company.plan !== "pro") ||
      (role !== "admin" && role !== "technician")) return null;
  return { companyId, allowAssign: company.plan === "pro" && role === "admin" };
}

export function readAlert(v: unknown, priority: Priority, companyId: string): AttentionRow | null {
  const tire = asObject(v);
  const id = readString(tire.id);
  if (!id || tire.companyId !== companyId || tire.alertLevel !== priority) throw new Error("Invalid alert record");
  const vehicleId = readString(tire.vehicleId);
  if (!vehicleId || tire.vidaActual === "fin") return null;
  const inspection = asObject(Array.isArray(tire.inspecciones) ? tire.inspecciones[0] : null);
  const date = readString(inspection.fecha);
  const verifiedDate = date && Number.isFinite(Date.parse(date)) ? date : null;
  const lastInspectionDate = readString(tire.lastInspeccionDate);
  const inspectionId = verifiedDate && inspection.tireId === id &&
    Date.parse(verifiedDate) === Date.parse(lastInspectionDate) ? readString(inspection.id) || null : null;
  const rawPosition = tire.posicion;
  return {
    id, priority, serial: readString(tire.placa), vehicleId,
    plate: readString(asObject(tire.vehicle).placa),
    position: typeof rawPosition === "number" && Number.isInteger(rawPosition) && rawPosition > 0 ? rawPosition : null,
    date: verifiedDate, inspectionId,
  };
}

export const prioritize = (a: AttentionRow, b: AttentionRow) =>
  Number(b.priority === "critical") - Number(a.priority === "critical") ||
  (b.date ? Date.parse(b.date) : 0) - (a.date ? Date.parse(a.date) : 0) ||
  a.id.localeCompare(b.id);

export function groupRows(rows: AttentionRow[], mode: GroupMode) {
  const groups = new Map<string, { key: string; first: AttentionRow; rows: AttentionRow[] }>();
  for (const row of rows) {
    const key = mode === "priority" ? row.priority : row.vehicleId;
    const current = groups.get(key);
    if (current) current.rows.push(row);
    else groups.set(key, { key, first: row, rows: [row] });
  }
  return [...groups.values()];
}

export async function readAttention(
  companyId: string, readPage: (priority: Priority, offset: number) => Promise<unknown>, onPage: () => void = () => {},
): Promise<AttentionRow[]> {
  const seen = new Set<string>();
  const read = async (priority: Priority) => {
    const rows: AttentionRow[] = [];
    let expected: number | undefined;
    let offset = 0;
    do {
      const body = asObject(await readPage(priority, offset));
      onPage();
      const total = body.total;
      if (typeof total !== "number" || !Number.isSafeInteger(total) || total < 0 ||
          (expected !== undefined && total !== expected) || body.offset !== offset ||
          total > 10_000 || !Array.isArray(body.data) || body.data.length > 500 ||
          body.data.length + offset > total || (!body.data.length && offset < total)) throw new Error("Incomplete alert listing");
      expected = total;
      for (const item of body.data) {
        const row = readAlert(item, priority, companyId);
        const id = readString(asObject(item).id);
        if (seen.has(id)) throw new Error("Duplicate alert record");
        seen.add(id);
        if (row) rows.push(row);
      }
      offset += body.data.length;
    } while (offset < expected);
    return rows;
  };
  const both = await Promise.all([read("critical"), read("warning")]);
  return both.flat().sort(prioritize);
}
