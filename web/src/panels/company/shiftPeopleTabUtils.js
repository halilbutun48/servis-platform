const GUIDED_RESUME_KEY = "psv1:guidedResume:v1";
const transientPeopleByStorageKey = new Map();
const transientPeopleImportHandoffs = new Map();

function transientKey(prefix) {
  const random = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(16).slice(2)}`;
  return `${prefix}-${random}`;
}

export function peopleSnapshot(value) {
  return JSON.stringify(Array.isArray(value) ? value : []);
}

// A server hydration result is the persisted baseline, not a user edit.  The
// caller may persist only when the current list differs from that baseline.
export function shouldPersistPeopleSnapshot(current, persistedBaseline) {
  if (persistedBaseline === null || persistedBaseline === undefined) return false;
  return peopleSnapshot(current) !== peopleSnapshot(persistedBaseline);
}

export function writeGuidedResume(payload) {
  try {
    localStorage.setItem(GUIDED_RESUME_KEY, JSON.stringify({ ...payload, ts: Date.now() }));
  } catch {
    // ignore
  }
}

export function writePeopleImportHandoff(payload) {
  const key = transientKey("m19-personel-handoff");
  transientPeopleImportHandoffs.set(key, payload && typeof payload === "object" ? payload : null);
  return key;
}

export function readPeopleImportHandoff(key) {
  const safeKey = String(key || "");
  if (!safeKey) return null;
  const value = transientPeopleImportHandoffs.get(safeKey) || null;
  transientPeopleImportHandoffs.delete(safeKey);
  return value;
}

export function matchesCopilotPersonelHandoff(draft, { companyKey, ownerUserId, selectedShiftId } = {}) {
  if (!draft || draft.source !== "SEFER_ABI" || draft.role !== "COMPANY") return false;
  if (String(draft.companyKey || "") !== String(companyKey || "")) return false;
  if (String(draft.ownerUserId || "") !== String(ownerUserId || "")) return false;

  const handoffShiftId = Number(draft.shiftId || 0);
  const currentShiftId = Number(selectedShiftId || 0);
  // A new service-request draft has no shift yet.  Once Guided Plan creates
  // its draft shift, the same authorized, one-shot handoff may be consumed by
  // that newly selected shift.  A concrete shift id remains exact-match only.
  return handoffShiftId > 0 ? handoffShiftId === currentShiftId : currentShiftId > 0;
}

function haversineM(a, b) {
  const R = 6371000;
  const toRad = (x) => (x * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const s =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
  return R * c;
}

export function safeNum(x) {
  const n = Number(x);
  return Number.isFinite(n) ? n : null;
}

export function normalizeCoord(v, kind) {
  if (v === null || v === undefined) return null;
  let n = null;

  if (typeof v === "number") {
    n = v;
  } else {
    const s0 = String(v).trim();
    if (!s0) return null;
    const s = s0.replace(",", ".");
    const nn = Number(s);
    if (Number.isFinite(nn)) n = nn;
    else {
      const pf = parseFloat(s);
      if (Number.isFinite(pf)) n = pf;
    }
  }

  if (!Number.isFinite(n)) return null;

  // Excel/CSV bazen lat/lng'yi "mikro derece" (örn 37755276) olarak verir.
  // Heuristik: büyük sayıysa ölçekle.
  const abs = Math.abs(n);
  if (abs > 1000) {
    let scaled = n / 1e6;
    if (Math.abs(scaled) > 180) scaled = n / 1e5;
    if (Math.abs(scaled) > 180) scaled = n / 1e4;
    n = scaled;
  }

  if (!Number.isFinite(n)) return null;
  if (Object.is(n, -0)) n = 0;
  if (n === 0) return null;
  if (kind === "lat" && Math.abs(n) > 90) return null;
  if (kind === "lng" && Math.abs(n) > 180) return null;
  return n;
}

export function sanitizeAddress(input) {
  let s = String(input ?? "").trim();
  if (!s) return "";
  s = s.replace(/[/]+/g, " ");
  s = s.replace(/\b(no|no\.|numara|daire|apt|kat)\b\s*[:#-]?\s*\S+/gi, " ");
  s = s.replace(/\s+/g, " ").trim();
  if (!/türkiye|turkiye|tr\b/i.test(s)) s = s + " Türkiye";
  return s;
}

export function parseCsv(text) {
  // Canonical parser: virgül ayracı, quoted alanlar ve escaped quotes desteklenir.
  // Beklenen kolonlar (case-insensitive): name, address, lat, lng (phone varsa yok sayılır)
  const rows = parseCsvRows(text);
  if (!rows.length) return [];

  const head = rows[0].map(normalizeHeader);
  const hasHeader =
    head.some((h) => ["name", "ad", "ad soyad", "adsoyad", "full name", "fullname"].includes(h)) ||
    head.some((h) => ["phone", "telefon", "tel"].includes(h)) ||
    head.some((h) => ["address", "adres"].includes(h)) ||
    head.some((h) => ["lat", "enlem", "latitude"].includes(h)) ||
    head.some((h) => ["lng", "lon", "boylam", "longitude", "long"].includes(h));

  let startIdx = 0;
  let idx = { name: 0, phone: 1, address: 2, lat: 3, lng: 4 };

  if (hasHeader) {
    idx = {
      name: headerIndex(head, ["name", "ad", "ad soyad", "adsoyad", "full name", "fullname"]),
      phone: headerIndex(head, ["phone", "telefon", "tel"]),
      address: headerIndex(head, ["address", "adres"]),
      lat: headerIndex(head, ["lat", "enlem", "latitude"]),
      lng: headerIndex(head, ["lng", "lon", "boylam", "longitude", "long"]),
    };
    startIdx = 1;
  }

  const out = [];
  for (let i = startIdx; i < rows.length; i++) {
    const row = rows[i];
    const name = cellAt(row, idx.name);
    const address = cellAt(row, idx.address);
    const lat = normalizeCoord(cellAt(row, idx.lat), "lat");
    const lng = normalizeCoord(cellAt(row, idx.lng), "lng");

    out.push({ name, phone: "", address, lat, lng });
  }
  return out;
}

function parseCsvRows(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  const source = String(text || "");
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
    } else if (char === '"' && cell.trim() === "") {
      quoted = true;
    } else if (char === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && source[i + 1] === "\n") i += 1;
      row.push(cell.trim());
      if (row.some((item) => item !== "")) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }
  row.push(cell.trim());
  if (row.some((item) => item !== "")) rows.push(row);
  return rows;
}

function cellAt(row, index) {
  return index >= 0 ? String(row?.[index] ?? "").trim() : "";
}

function normalizeHeader(h) {
  return String(h || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/ı/g, "i")
    .replace(/ğ/g, "g")
    .replace(/ş/g, "s")
    .replace(/ö/g, "o")
    .replace(/ü/g, "u")
    .replace(/ç/g, "c");
}

function headerIndex(head, keys) {
  for (const k of keys) {
    const i = head.indexOf(k);
    if (i >= 0) return i;
  }
  return -1;
}

export function parseSheetRowsToPeople(rows2d) {
  const rows = Array.isArray(rows2d) ? rows2d : [];
  if (!rows.length) return [];

  const headRaw = rows[0] || [];
  const head = headRaw.map((h) => normalizeHeader(h));
  const hasHeader =
    head.some((h) => ["name", "ad", "ad soyad", "adsoyad", "full name", "fullname"].includes(h)) ||
    head.some((h) => ["address", "adres"].includes(h)) ||
    head.some((h) => ["lat", "enlem", "latitude"].includes(h)) ||
    head.some((h) => ["lng", "lon", "boylam", "longitude", "long"].includes(h));

  let startIdx = 0;
  let idx = { name: 0, phone: 1, address: 2, lat: 3, lng: 4 };

  if (hasHeader) {
    idx = {
      name: headerIndex(head, ["name", "ad", "ad soyad", "adsoyad", "full name", "fullname"]),
      address: headerIndex(head, ["address", "adres"]),
      lat: headerIndex(head, ["lat", "enlem", "latitude"]),
      lng: headerIndex(head, ["lng", "lon", "boylam", "longitude", "long"]),
    };
    startIdx = 1;
  }

  const out = [];
  for (let i = startIdx; i < rows.length; i++) {
    const row = rows[i] || [];
    const name = cellAt(row, idx.name);
    const address = cellAt(row, idx.address);
    const lat = normalizeCoord(cellAt(row, idx.lat), "lat");
    const lng = normalizeCoord(cellAt(row, idx.lng), "lng");
    out.push({ name, phone: "", address, lat, lng });
  }
  return out;
}

export async function parsePeopleImportFile(file) {
  const name = String(file?.name || "").toLowerCase();
  if (name.endsWith(".xlsx") || name.endsWith(".xls")) {
    const XLSX = await import("xlsx");
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: "array" });
    const worksheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows2d = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: "" });
    return parseSheetRowsToPeople(rows2d);
  }
  if (name.endsWith(".csv")) return parseCsv(await file.text());
  throw new Error("Desteklenen dosyalar: .xlsx, .xls, .csv");
}

export function buildPeopleImportPreview(rows) {
  const normalizedRows = (Array.isArray(rows) ? rows : []).map((row) => ({
    // The Sefer Abi handoff stores its already-normalized rows as fullName;
    // direct file parsing uses name.  Accept both at this canonical boundary
    // so the preview remains draft-only across the route handoff.
    fullName: String(row?.name || row?.fullName || "").trim(),
    phone: String(row?.phone || "").trim() || null,
    address: String(row?.address || "").trim() || null,
    lat: normalizeCoord(row?.lat, "lat"),
    lng: normalizeCoord(row?.lng, "lng"),
  }));
  const mapped = normalizedRows
    .map((row) => ({
      name: row.fullName,
      phone: row.phone || "",
      address: row.address || "",
      lat: typeof row.lat === "number" ? row.lat : null,
      lng: typeof row.lng === "number" ? row.lng : null,
      ...computeGeoMeta({ address: row.address, lat: row.lat, lng: row.lng }),
    }))
    .filter((row) => row.name && (row.address || (typeof row.lat === "number" && typeof row.lng === "number")));

  const warnings = [];
  normalizedRows.forEach((row, index) => {
    const rowNo = index + 1;
    if (!row.fullName) warnings.push({ rowNo, code: "MISSING_NAME", message: "Ad soyad boş olduğu için satır aktarılmayacak.", level: "error" });
    else if (!row.address && !(typeof row.lat === "number" && typeof row.lng === "number")) {
      warnings.push({ rowNo, code: "MISSING_ADDRESS_OR_COORDS", message: "Adres veya geçerli koordinat olmadığı için satır aktarılmayacak.", level: "error" });
    } else if ((row.lat == null) !== (row.lng == null)) {
      warnings.push({ rowNo, code: "INVALID_COORD", message: "Enlem/boylam eksik veya geçersiz; satır konum incelemesine gidecek.", level: "warning" });
    } else if (!(typeof row.lat === "number" && typeof row.lng === "number")) {
      warnings.push({ rowNo, code: "GEO_NEEDS_REVIEW", message: "Koordinat eksik; kayıt konum kontrolü gerektiriyor.", level: "warning" });
    }
  });

  const seen = new Set();
  let duplicateRows = 0;
  normalizedRows.forEach((row, index) => {
    if (!row.fullName) return;
    const locationKey = row.address || `${row.lat ?? ""},${row.lng ?? ""}`;
    const key = `${row.fullName.toLocaleLowerCase("tr-TR")}|${locationKey.toLocaleLowerCase("tr-TR")}`;
    if (seen.has(key)) {
      duplicateRows += 1;
      warnings.push({ rowNo: index + 1, code: "DUPLICATE_PERSON", message: "Aynı kişi ve konum satırı tekrar ediyor; aktarım öncesi kontrol gerekli.", level: "warning" });
    } else {
      seen.add(key);
    }
  });

  return {
    normalizedRows,
    mapped,
    warnings,
    summary: {
      totalRows: normalizedRows.length,
      acceptedRows: mapped.length,
      createdPersonels: 0,
      updatedPersonels: 0,
      linkedToShift: mapped.length,
      skippedRows: Math.max(0, normalizedRows.length - mapped.length),
      needsReviewRows: mapped.filter((row) => row.geoStatus === "NEEDS_REVIEW").length,
      locationReadyRows: mapped.filter((row) => row.geoStatus === "OK").length,
      duplicateRows,
      failedRows: Math.max(0, normalizedRows.length - mapped.length),
    },
  };
}

export function mapStoragePeopleToUi(items) {
  const list = Array.isArray(items) ? items : [];
  return list
    .map((x) => ({
      id: String(x?.id || ""),
      name: String(x?.name || ""),
      phone: String(x?.phone || ""),
      address: String(x?.address || ""),
      lat: typeof x?.lat === "number" ? x.lat : null,
      lng: typeof x?.lng === "number" ? x.lng : null,
      geoStatus: String(x?.geoStatus || ""),
      geoReason: String(x?.geoReason || ""),
      geoReasonText: String(x?.geoReasonText || ""),
    }))
    .filter((x) => x.id);
}

export function mapBackendPeopleToUi(items) {
  const list = Array.isArray(items) ? items : [];
  return list
    .map((p) => {
      const address = String(p?.homeAddress ?? "");
      const lat = typeof p?.homeLat === "number" ? p.homeLat : null;
      const lng = typeof p?.homeLng === "number" ? p.homeLng : null;
      const derived = computeGeoMeta({ address, lat, lng, geoManualOverride: Boolean(p?.geoManualOverride) });
      return {
        id: String(p?.id ?? ""),
        personelId: Number(p?.id ?? 0) || null,
        name: String(p?.fullName ?? ""),
        phone: String(p?.phone ?? ""),
        address,
        lat,
        lng,
        geoStatus: String(p?.geoStatus ?? derived.geoStatus),
        geoReason: String(p?.geoReason ?? p?.geoNote ?? derived.geoReason),
        geoReasonText: String(p?.geoReasonText ?? derived.geoReasonText),
        geoManualOverride: Boolean(p?.geoManualOverride),
      };
    })
    .filter((x) => x.id);
}

export function mergeSelectedExistingPeople(current, available, selectedIds) {
  const currentRows = Array.isArray(current) ? current : [];
  const availableRows = Array.isArray(available) ? available : [];
  const wanted = new Set((Array.isArray(selectedIds) ? selectedIds : []).map((id) => String(id)));
  const alreadyIncluded = new Set(currentRows.map((row) => String(row?.personelId ?? row?.id ?? "")));
  const additions = availableRows
    .filter((row) => wanted.has(String(row?.personelId ?? row?.id ?? "")))
    .filter((row) => !alreadyIncluded.has(String(row?.personelId ?? row?.id ?? "")))
    .map((row) => ({ ...row, personelId: Number(row.personelId || row.id) || null }));
  return [...currentRows, ...additions];
}

export function mapUiPeopleToBackend(list) {
  const arr = Array.isArray(list) ? list : [];
  return arr.map((p) => ({
    personelId: p.personelId || (String(p.id).match(/^\d+$/) ? Number(p.id) : undefined),
    fullName: String(p.name || "").trim(),
    phone: String(p.phone || "").trim() || null,
    address: String(p.address || "").trim() || null,
    lat: typeof p.lat === "number" ? p.lat : null,
    lng: typeof p.lng === "number" ? p.lng : null,
    geoManualOverride: Boolean(p.geoManualOverride),
    geoReason: String(p.geoReason || "") || null,
  }));
}

export function readPeopleFromStorage(storageKey) {
  try {
    if (transientPeopleByStorageKey.has(storageKey)) return transientPeopleByStorageKey.get(storageKey);
    const raw = localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    // Legacy localStorage may contain raw addresses from older builds. Remove
    // the persisted copy and return only the redacted fallback representation.
    localStorage.removeItem(storageKey);
    return mapStoragePeopleToUi(parsed).map((person) => ({
      ...person,
      address: "",
      lat: null,
      lng: null,
      geoStatus: person.geoStatus || "NEEDS_REVIEW",
      geoReason: "SESSION_ONLY_LOCATION",
      geoReasonText: "Konum ayrıntısı bu cihazda kalıcı tutulmaz",
    }));
  } catch {
    return [];
  }
}

export function writePeopleToStorage(storageKey, list) {
  try {
    const current = Array.isArray(list) ? list : [];
    transientPeopleByStorageKey.set(storageKey, current);
    const safe = current.map((person) => ({
      id: person?.id,
      personelId: person?.personelId,
      name: person?.name,
      phone: person?.phone || null,
      address: null,
      lat: null,
      lng: null,
      geoStatus: person?.geoStatus || "NEEDS_REVIEW",
      geoReason: person?.geoReason || "SESSION_ONLY_LOCATION",
      geoReasonText: "Konum ayrıntısı bu cihazda kalıcı tutulmaz",
    }));
    localStorage.setItem(storageKey, JSON.stringify(safe));
  } catch {
    // ignore
  }
}

export async function loadPeopleFromBackend(apiFn, token, shiftId) {
  const r = await apiFn(`/api/shifts/${shiftId}/people`, { token });
  return mapBackendPeopleToUi(r?.items);
}

export async function savePeopleToBackend(apiFn, token, shiftId, list) {
  const items = mapUiPeopleToBackend(list);
  return apiFn(`/api/shifts/${shiftId}/people?mode=REPLACE`, {
    method: "PUT",
    body: { items },
    token,
  });
}

export async function importPeopleToBackend(apiFn, token, shiftId, fileName, rows, mode) {
  return apiFn(`/api/shifts/${shiftId}/people/import?mode=${encodeURIComponent(String(mode || "REPLACE"))}`, {
    method: "POST",
    body: { fileName, rows },
    token,
  });
}

export function summarizeWarnings(list) {
  const items = Array.isArray(list) ? list : [];
  const counts = new Map();
  for (const item of items) {
    const key = String(item?.code || "UNKNOWN");
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return Array.from(counts.entries()).map(([code, count]) => ({ code, count }));
}

export function warningLabel(code) {
  const c = String(code || "");
  if (c === "MISSING_NAME") return "Ad Soyad eksik";
  if (c === "MISSING_ADDRESS_OR_COORDS") return "Adres/koordinat eksik";
  if (c === "INVALID_COORD") return "Koordinat geçersiz";
  if (c === "DUPLICATE_ROW") return "Tekrar satır";
  if (c === "GEO_NEEDS_REVIEW") return "Konum kontrolü gerekir";
  if (c === "INVALID_ROW") return "Satır okunamadı";
  return c || "Uyarı";
}

export function stripHubStop(list) {
  const arr = Array.isArray(list) ? list : [];
  return arr.filter((x) => String(x?.id || "") !== "hub");
}

export function withHubStop(stops, shift) {
  const list = Array.isArray(stops) ? [...stops] : [];
  const hubLat = typeof shift?.hubLat === "number" ? shift.hubLat : null;
  const hubLng = typeof shift?.hubLng === "number" ? shift.hubLng : null;
  if (hubLat == null || hubLng == null) return list;

  const hub = {
    id: "hub",
    title: "Toplanma Konumu",
    lat: hubLat,
    lng: hubLng,
    count: null,
    memberIds: [],
    _virtual: true,
  };

  const dir = String(shift?.direction || "").toUpperCase();
  if (dir === "OUTBOUND") return [hub, ...list];
  return [...list, hub];
}

// Persisted shift stops are authoritative server state. Keep the virtual
// collection location separate from those records so callers can present
// both meanings without turning an unknown list into a false zero.
export function mapPersistedStopsForDisplay(stops, shift) {
  const rows = Array.isArray(stops) ? stops : [];
  const realStops = rows
    .filter((s) => typeof s?.lat === "number" && typeof s?.lng === "number")
    .map((s, i) => ({
      id: String(s.id ?? `api_${i}`),
      title: String(s.title || s.name || `Durak ${i + 1}`),
      lat: s.lat,
      lng: s.lng,
      count: s.assignmentCount ?? null,
      memberIds: [],
    }));
  return withHubStop(realStops, shift);
}

export function buildStopSummary({ base = {}, stopsInput, peopleInput, computeGeoStatus: computeGeoStatusFn }) {
  const allStops = Array.isArray(stopsInput) ? stopsInput : [];
  const realStops = stripHubStop(allStops);
  const hubIncluded = allStops.some((x) => String(x?.id || "") === "hub");
  const totalPeople = Number(base.totalPeople ?? (Array.isArray(peopleInput) ? peopleInput.length : 0));
  const reviewCount = Number(base.reviewCount ?? (Array.isArray(peopleInput) ? peopleInput.filter((p) => (p.geoStatus || computeGeoStatusFn(p)) === "NEEDS_REVIEW").length : 0));
  const coveredCount = Number(base.coveredCount ?? realStops.reduce((sum, s) => sum + Number(s?.count || 0), 0));
  const singletonCount = Number(base.singletonCount ?? realStops.filter((s) => Number(s?.count || 0) === 1).length);
  const stopCountWithoutHub = Number(base.stopCountWithoutHub ?? base.stopCount ?? realStops.length);
  const stopCountWithHub = Number(base.stopCountWithHub ?? (stopCountWithoutHub + (hubIncluded ? 1 : 0)));
  const skippedCount = Number(base.skippedCount ?? Math.max(0, totalPeople - coveredCount - reviewCount));
  const stopLoads = realStops.map((s, i) => ({ title: String(s?.title || `Durak ${i + 1}`), count: Number(s?.count || 0) }));
  return {
    ...base,
    totalPeople,
    reviewCount,
    coveredCount,
    singletonCount,
    stopCount: stopCountWithoutHub,
    stopCountWithoutHub,
    stopCountWithHub,
    hubIncluded,
    skippedCount,
    stopLoads,
  };
}

export function computeGeoMeta(p) {
  const hasCoords = typeof p?.lat === "number" && typeof p?.lng === "number";
  const hasPartialCoords = (p?.lat == null) !== (p?.lng == null);
  const hasAddress = Boolean(String(p?.address || "").trim());
  if (Boolean(p?.geoManualOverride) && hasCoords) {
    return { geoStatus: "OK", geoReason: "MANUAL_OVERRIDE", geoReasonText: "Elle doğrulandı" };
  }
  if (hasCoords) {
    return { geoStatus: "OK", geoReason: "HAS_COORDS", geoReasonText: "Geçerli koordinat var" };
  }
  if (hasPartialCoords) {
    return { geoStatus: "NEEDS_REVIEW", geoReason: "INVALID_COORD", geoReasonText: "Koordinat eksik veya geçersiz" };
  }
  if (hasAddress) {
    return { geoStatus: "NEEDS_REVIEW", geoReason: "ADDRESS_ONLY", geoReasonText: "Adres var, koordinat yok" };
  }
  return { geoStatus: "FAILED", geoReason: "MISSING_ADDRESS", geoReasonText: "Adres ve koordinat yok" };
}

export function computeGeoStatus(p) {
  return computeGeoMeta(p).geoStatus;
}

export function clusterPeople(people, maxWalkM) {
  const pts = (people || []).filter((p) => typeof p.lat === "number" && typeof p.lng === "number");
  if (!pts.length) return [];

  // greedy clustering (MVP): sırayla yeni cluster, radius içinde ekle
  const used = new Set();
  const clusters = [];

  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (used.has(p.id)) continue;

    const members = [p];
    used.add(p.id);

    for (let j = i + 1; j < pts.length; j++) {
      const q = pts[j];
      if (used.has(q.id)) continue;
      const d = haversineM({ lat: p.lat, lng: p.lng }, { lat: q.lat, lng: q.lng });
      if (d <= maxWalkM) {
        members.push(q);
        used.add(q.id);
      }
    }

    const lat = members.reduce((s, x) => s + x.lat, 0) / members.length;
    const lng = members.reduce((s, x) => s + x.lng, 0) / members.length;

    clusters.push({
      id: `stop_${i}_${Math.random().toString(16).slice(2)}`,
      title: `Durak ${clusters.length + 1}`,
      lat,
      lng,
      count: members.length,
      memberIds: members.map((m) => m.id),
    });
  }

  return clusters;
}
