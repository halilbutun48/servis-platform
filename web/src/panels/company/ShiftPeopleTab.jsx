
// web/src/panels/company/ShiftPeopleTab.jsx
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../../api";
import { apiOr404Fallback } from "../../utils/apiFallback";
import { personLabel, peopleLabel } from "../../utils/labels";
import { companyPath } from "../../utils/paths";
import { navigate } from "../../router";
import RoutePreviewModal from "../../components/RoutePreviewModal";
import { clearUiDataCache } from "../../utils/uiDataCache";
import { buildShiftPeopleTabActions } from "./shiftPeopleTabActions";
import { guidedRoomText } from "./guidedPlanUserCopy";

import { getApiErrorMessage } from "../../utils/apiContract";
import {
  writeGuidedResume,
  parseCsv,
  parseSheetRowsToPeople,
  sanitizeAddress,
  computeGeoMeta,
  computeGeoStatus,
  clusterPeople,
  summarizeWarnings,
  warningLabel,
  stripHubStop,
  withHubStop,
  mapPersistedStopsForDisplay,
  mapBackendPeopleToUi,
  mergeSelectedExistingPeople,
  normalizeCoord,
  parsePeopleImportFile,
  buildPeopleImportPreview,
  buildStopSummary,
  readPeopleFromStorage,
  writePeopleToStorage,
  readPeopleImportHandoff,
  matchesCopilotPersonelHandoff,
  peopleSnapshot,
  shouldPersistPeopleSnapshot,
  loadPeopleFromBackend as loadPeopleFromBackendApi,
  savePeopleToBackend as savePeopleToBackendApi,
  importPeopleToBackend as importPeopleToBackendApi,
} from "./shiftPeopleTabUtils";
import {
  ShiftPeopleSummarySection,
  ShiftPeopleHubSection,
  ShiftPeopleImportSection,
  ShiftPeopleOverviewSection,
  ShiftPeopleListSection,
} from "./shiftPeopleTabSections";

const COPILOT_PERSONEL_IMPORT_DRAFT_KEY = "psv1:copilot:personel-import-draft:v1";

export default function ShiftPeopleTab({ token, me, shifts, roomsById, mirrorShiftIds, preferredShiftId, initialPersonnelMethod = "", guidedMode = false, hideGeoReviewLinks = false, onSummaryChange = null }) {
  const who = personLabel(me);
  const whoPlural = peopleLabel(me);
  const companyKey = String(me?.companyId ?? me?.id ?? "unknown");

  async function openGuidedGeoPicker(personId = null) {
    const basePath = companyPath(me, "");
    try {
      if (selectedShiftId && peopleBackend !== "off") {
        const ids = (mirrorIds.length ? mirrorIds : [Number(selectedShiftId || 0)])
          .map((x) => Number(x || 0))
          .filter((x) => Number.isFinite(x) && x > 0);
        for (const sid of ids) {
        await savePeopleToBackendApi(api, token, String(sid), people);
        }
        clearUiDataCache("/api/company/personels");
        setPeopleBackend("on");
      }
    } catch (e) {
      setErr(getApiErrorMessage(e));
    }
    writeGuidedResume({
      basePath,
      step: 2,
      personId: Number(personId || 0) || null,
      source: "shift-people-tab",
    });
    try {
      localStorage.setItem("psv1:georeview:openMode:v1", JSON.stringify({ mode: "SESSION", source: "shift-people-tab", forceRefresh: true, ts: Date.now() }));
    } catch {
      // ignore
    }
    navigate(companyPath(me, "/georeview"));
  }

  const [selectedShiftId, setSelectedShiftId] = useState("");
  const [maxWalkM, setMaxWalkM] = useState(me?.companyKind === "SCHOOL" ? 50 : 250);

  // M51.B: Shift Toplanma Konumu (Toplanma/Dağıtım)
  const [hubDirection, setHubDirection] = useState("INBOUND");
  const [hubAddress, setHubAddress] = useState("");
  const [hubLat, setHubLat] = useState("");
  const [hubLng, setHubLng] = useState("");

  // manual add form
  const [pName, setPName] = useState("");
  const [pAddress, setPAddress] = useState("");
  const [pLat, setPLat] = useState("");
  const [pLng, setPLng] = useState("");

  const [people, setPeople] = useState([]);
  const [existingPeople, setExistingPeople] = useState([]);
  const [existingPeopleOpen, setExistingPeopleOpen] = useState(false);
  const [existingPeopleBusy, setExistingPeopleBusy] = useState(false);
  const [draftStops, setDraftStops] = useState([]);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [stopSummary, setStopSummary] = useState(null);
  const [stopEvidenceSource, setStopEvidenceSource] = useState("UNKNOWN");

  const [busy, setBusy] = useState(false);
  const [stopActionBusy, setStopActionBusy] = useState(false);
  const [err, setErr] = useState("");
  const [info, setInfo] = useState("");
  const [importMode, setImportMode] = useState("REPLACE");
  const [importSummary, setImportSummary] = useState(null);
  const [importWarnings, setImportWarnings] = useState([]);
  const [pendingImport, setPendingImport] = useState(null);
  const [rowGeocodeBusyId, setRowGeocodeBusyId] = useState("");
  const [importQuickBusy, setImportQuickBusy] = useState(false);
  const [importQuickStats, setImportQuickStats] = useState({ found: 0, notFound: 0, error: 0 });
  const appliedPersonnelMethodRef = useRef("");

  // M16.2 soft-switch: backend varsa kullan; endpoint yoksa (404) localStorage fallback
  const [peopleBackend, setPeopleBackend] = useState("unknown"); // unknown | on | off
  const [shiftPatchById, setShiftPatchById] = useState({});
  const peoplePersistedBaselineRef = useRef(null);

  const shiftOptions = useMemo(() => {
    const list = Array.isArray(shifts) ? shifts : [];
    const sorted = [...list].sort((a, b) => Number(b?.id || 0) - Number(a?.id || 0));
    return sorted;
  }, [shifts]);
  const validShiftIdSet = useMemo(() => new Set(shiftOptions.map((s) => Number(s?.id || 0)).filter((x) => Number.isFinite(x) && x > 0)), [shiftOptions]);


  const selectedShiftBase = useMemo(() => {
    const sid = Number(selectedShiftId || 0);
    return shiftOptions.find((s) => Number(s.id) === sid) || null;
  }, [shiftOptions, selectedShiftId]);

  const selectedShift = useMemo(() => {
    if (!selectedShiftBase) return null;
    const key = String(selectedShiftBase.id);
    const patch = shiftPatchById?.[key];
    return patch ? { ...selectedShiftBase, ...patch } : selectedShiftBase;
  }, [selectedShiftBase, shiftPatchById]);

  // Guided Mode: aynı personel/stop setini birden fazla taslak shift'e aynala
  const mirrorIds = useMemo(() => {
    const base = Array.isArray(mirrorShiftIds) ? mirrorShiftIds : [];
    const ids = [Number(selectedShiftId || 0), ...base.map((x) => Number(x || 0))]
      .filter((x) => Number.isFinite(x) && x > 0);
    return Array.from(new Set(ids));
  }, [mirrorShiftIds, selectedShiftId]);

  const peopleStorageKey = useMemo(() => {
    const sid = String(selectedShiftId || "");
    return `psv1:company:${companyKey}:shift:${sid}:people:v1`;
  }, [companyKey, selectedShiftId]);

  // init selected shift
  useEffect(() => {
    const pid = Number(preferredShiftId || 0);
    if (!pid) return;
    if (!shiftOptions?.length) return;

    const exists = shiftOptions.some((s) => Number(s.id) === pid);
    if (!exists) return;

    // Kullanıcı elle başka shift seçmediyse otomatik seç
    setSelectedShiftId((cur) => (cur ? cur : String(pid)));
  }, [preferredShiftId, shiftOptions]);

  useEffect(() => {
    if (selectedShiftId) return;
    if (shiftOptions.length) setSelectedShiftId(String(shiftOptions[0].id));
  }, [shiftOptions, selectedShiftId]);

  useEffect(() => {
    if (!selectedShiftId) return;
    const sid = Number(selectedShiftId || 0);
    if (validShiftIdSet.has(sid)) return;
    setSelectedShiftId(shiftOptions.length ? String(shiftOptions[0].id) : "");
  }, [selectedShiftId, shiftOptions, validShiftIdSet]);

  // load people on shift change (backend first; 404 => localStorage fallback)
  useEffect(() => {
    if (!selectedShiftId) return;
    if (!validShiftIdSet.has(Number(selectedShiftId || 0))) return;

    let alive = true;
    // A new selection starts a read-only hydration cycle. Until the
    // persisted baseline is installed, no save may be inferred from state
    // initialization or from the previous shift's list.
    peoplePersistedBaselineRef.current = null;
    setBusy(true);
    setErr("");
    setInfo("");
    setImportSummary(null);
    setImportWarnings([]);
    setPendingImport(null);
    setStopSummary(null);
    setStopEvidenceSource("LOADING");
    setImportQuickStats({ found: 0, notFound: 0, error: 0 });

    try {
      const draft = JSON.parse(sessionStorage.getItem(COPILOT_PERSONEL_IMPORT_DRAFT_KEY) || "null");
      const draftCompanyKey = String(draft?.companyKey || "");
      const draftOwnerUserId = String(draft?.ownerUserId || "");
      if (matchesCopilotPersonelHandoff(draft, {
        companyKey,
        ownerUserId: String(me?.id ?? ""),
        selectedShiftId,
      }) && draftCompanyKey === companyKey && draftOwnerUserId === String(me?.id ?? "")) {
        const handoff = draft.handoffKey ? readPeopleImportHandoff(draft.handoffKey) : null;
        const preview = handoff?.normalizedRows ? buildPeopleImportPreview(handoff.normalizedRows) : null;
        if (preview?.mapped?.length) {
          setPendingImport({ fileName: String(draft.fileName || "dosya"), ...preview });
          setImportWarnings(preview.warnings);
          setImportSummary(preview.summary);
          setInfo("Sefer Abi önizlemesi forma alındı. İş verisine yazılmadı; satırları kontrol edip açıkça onayla.");
        } else if (draft?.normalizedRows) {
          setErr("Eski dosya önizlemesi güvenli geçici bellekte bulunamadı; dosyayı yeniden seç.");
        }
        sessionStorage.removeItem(COPILOT_PERSONEL_IMPORT_DRAFT_KEY);
      }
    } catch {
      // A malformed or unavailable handoff is fail-closed and never writes.
    }

    const sid = String(selectedShiftId);

    (async () => {
      let backendAvailable = false;
      try {
        const list = await apiOr404Fallback(
          async () => {
            const data = await loadPeopleFromBackendApi(api, token, sid);
            backendAvailable = true;
            setPeopleBackend("on");
            return data;
          },
          async () => {
            setPeopleBackend("off");
            return readPeopleFromStorage(peopleStorageKey);
          }
        );

        if (!alive) return;
        peoplePersistedBaselineRef.current = peopleSnapshot(list);
        setPeople(list);
        // The guided-drafts response contains the stop rows, but its payload
        // is intentionally sanitized and may not carry per-stop assignment
        // counts.  Re-read the scoped stop endpoint after a server-backed
        // resume so a real persisted stop does not reappear as
        // "outside/skipped" after the modal is closed and reopened.
        let persistedStops = Array.isArray(selectedShiftBase?.stops)
          ? mapPersistedStopsForDisplay(selectedShiftBase.stops, selectedShiftBase)
          : null;
        if (backendAvailable) {
          try {
            const stopResponse = await api(`/api/shifts/${sid}/stops`, { token });
            const stopRows = Array.isArray(stopResponse)
              ? stopResponse
              : stopResponse?.items ?? stopResponse?.stops ?? [];
            persistedStops = mapPersistedStopsForDisplay(stopRows, selectedShiftBase);
          } catch {
            // Keep the already loaded guided-draft rows as a safe read-only
            // fallback.  A stop-read failure must not infer a deletion.
          }
        }
        if (persistedStops) {
          setDraftStops(persistedStops);
          setStopSummary(buildStopSummary({
            base: { source: "PERSISTED_SHIFT" },
            stopsInput: persistedStops,
            peopleInput: list,
            computeGeoStatus,
          }));
          setStopEvidenceSource("PERSISTED_SHIFT");
        } else {
          setDraftStops([]);
          setStopEvidenceSource("UNKNOWN");
        }
        setInfo("");
      } catch (e) {
        if (!alive) return;
        setErr(getApiErrorMessage(e));
        setPeople(readPeopleFromStorage(peopleStorageKey));
      } finally {
        if (alive) setBusy(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [companyKey, me?.id, peopleStorageKey, selectedShiftBase, selectedShiftId, validShiftIdSet, token]);

  // keep localStorage in sync + (soft) persist to backend
  useEffect(() => {
    if (!selectedShiftId) return;
    if (!validShiftIdSet.has(Number(selectedShiftId || 0))) return;

    // always keep local fallback updated
    writePeopleToStorage(peopleStorageKey, people);

    // debounce backend save; only if backend not known as missing. Hydration
    // installs a baseline first, so passive resume/display never issues a
    // personnel REPLACE write. Only a subsequent user edit is dirty.
    if (peopleBackend === "off") return;
    const persistedBaseline = peoplePersistedBaselineRef.current;
    if (!persistedBaseline) return;
    if (!shouldPersistPeopleSnapshot(people, JSON.parse(persistedBaseline))) return;

    const sid = String(selectedShiftId);
    const snapshotAtSchedule = peopleSnapshot(people);
    const t = setTimeout(async () => {
      try {
        await apiOr404Fallback(
          async () => {
            // Guided Mode: aynı listeyi taslak shift'lerin hepsine yaz
            const ids = (mirrorIds.length ? mirrorIds : [Number(sid)]).filter((id) => validShiftIdSet.has(Number(id || 0)));
            if (!ids.length) return false;
            for (const id of ids) {
              await savePeopleToBackendApi(api, token, String(id), people);
            }
            setPeopleBackend("on");
            peoplePersistedBaselineRef.current = snapshotAtSchedule;
            return true;
          },
          async () => {
            setPeopleBackend("off");
            return false;
          }
        );
      } catch (e) {
        if (Number(e?.status || 0) === 404) {
          setPeopleBackend("off");
          return;
        }
        // Do not overwrite UI; just show error
        setErr(getApiErrorMessage(e));
      }
    }, 500);

    return () => clearTimeout(t);
  }, [people, selectedShiftId, peopleBackend, mirrorIds, validShiftIdSet, peopleStorageKey, token]);

  const geoStats = useMemo(() => {
    let ok = 0,
      review = 0,
      failed = 0;
    for (const p of people) {
      const st = p.geoStatus || computeGeoStatus(p);
      if (st === "OK") ok++;
      else if (st === "NEEDS_REVIEW") review++;
      else failed++;
    }
    return { ok, review, failed, total: people.length };
  }, [people]);

  const selectedExistingPeople = useMemo(
    () => new Set(people.map((person) => String(person?.personelId || "")).filter(Boolean)),
    [people],
  );

  async function openExistingPeoplePicker() {
    setExistingPeopleBusy(true);
    setErr("");
    try {
      const response = await api("/api/company/personels?kind=PERSONEL&take=120", { token });
      const rows = Array.isArray(response?.items) ? response.items : Array.isArray(response) ? response : [];
      setExistingPeople(mapBackendPeopleToUi(rows));
      setExistingPeopleOpen(true);
      if (!rows.length) setInfo("Bu yetkili kapsamda kayıtlı personel bulunamadı.");
    } catch (e) {
      setErr(getApiErrorMessage(e, "Kayıtlı personel listesi alınamadı."));
    } finally {
      setExistingPeopleBusy(false);
    }
  }

  function toggleExistingPerson(personelId, checked) {
    const key = String(personelId || "");
    if (!key) return;
    if (checked) {
      setPeople((current) => mergeSelectedExistingPeople(current, existingPeople, [key]));
      return;
    }
    setPeople((current) => current.filter((person) => String(person?.personelId || "") !== key));
  }

  useEffect(() => {
    const method = String(initialPersonnelMethod || "").toUpperCase();
    const sid = String(selectedShiftId || "");
    if (!sid || !["FILE", "REGISTERED", "MANUAL"].includes(method)) return;
    const marker = `${method}:${sid}`;
    if (appliedPersonnelMethodRef.current === marker) return;
    appliedPersonnelMethodRef.current = marker;
    if (method === "REGISTERED") {
      setInfo("Kayıtlı personel seçimi açıldı; yalnız yetkili şirket kayıtları listelenir.");
      openExistingPeoplePicker();
      return;
    }
    if (method === "FILE") {
      setInfo("Excel / CSV seçimi hazır. Dosya önizlemesi açık onay olmadan iş verisine yazılmaz.");
      return;
    }
    setInfo("Elle personel ekleme alanı hazır. Konumu doğrulanmayan kayıtlarla ilerlenmez.");
  }, [initialPersonnelMethod, selectedShiftId]);

  useEffect(() => {
    if (typeof onSummaryChange !== "function") return;
    onSummaryChange({
      selectedShiftId: Number(selectedShiftId || 0) || null,
      geoStats,
      stopSummary,
      blocking: Number(geoStats.review || 0) > 0 || Number(geoStats.failed || 0) > 0,
      ready: Number(geoStats.review || 0) === 0 && Number(geoStats.failed || 0) === 0,
    });
  }, [onSummaryChange, selectedShiftId, geoStats, stopSummary]);

  // M51.B: selected shift değişince toplanma konumu formunu doldur
  useEffect(() => {
    if (!selectedShift) return;
    const dir = String(selectedShift?.direction || "INBOUND").toUpperCase();
    setHubDirection(dir === "OUTBOUND" ? "OUTBOUND" : "INBOUND");
    setHubLat(typeof selectedShift?.hubLat === "number" ? String(selectedShift.hubLat) : "");
    setHubLng(typeof selectedShift?.hubLng === "number" ? String(selectedShift.hubLng) : "");
    setHubAddress("");
  }, [selectedShift]);

  const hubPosLabel = useMemo(() => {
    const dir = String(hubDirection || "").toUpperCase();
    const n = stripHubStop(draftStops).length;
    if (dir === "OUTBOUND") return "1. durak";
    return `${n + 1}. durak`;
  }, [hubDirection, draftStops]);

  async function geocodeHubAddress() {
    setErr("");
    setInfo("");
    const q = sanitizeAddress(hubAddress);
    if (!q) {
      setErr("Adres gir.");
      return;
    }
    setBusy(true);
    try {
      const r = await api("/api/geocode", { token, method: "POST", body: { q, country: "tr" } });
      setHubLat(String(r?.lat ?? ""));
      setHubLng(String(r?.lng ?? ""));
      if (typeof r?.lat === "number" && typeof r?.lng === "number") {
        setInfo(`Toplanma konumu bulundu: ${Number(r.lat).toFixed(6)}, ${Number(r.lng).toFixed(6)}.`);
      } else {
        setInfo("Toplanma konumu bulundu. Enlem/Boylam alanlarını kontrol et.");
      }
    } catch (e) {
      const m = e?.payload?.error === "notfound" ? "Konum bulunamadı." : e?.message || String(e);
      setErr(m);
    } finally {
      setBusy(false)
    }
  }

  async function saveHubToShift() {
    setErr("");
    setInfo("");
    const sid = Number(selectedShiftId || 0);
    if (!sid) {
      setErr("Vardiya seç.");
      return;
    }

    const lat = normalizeCoord(hubLat, "lat");
    const lng = normalizeCoord(hubLng, "lng");
    if (lat == null || lng == null) {
      setErr("Toplanma konumu enlem/boylam zorunlu. (Adresten Bul ile doldurabilirsin)");
      return;
    }

    const dir = String(hubDirection || "INBOUND").toUpperCase();
    setBusy(true);
    try {
      const updated = await api(`/api/shifts/${sid}/route-evidence`, {
        token,
        method: "PUT",
        body: { hubLat: lat, hubLng: lng, direction: dir },
      });

      setShiftPatchById((prev) => ({
        ...(prev || {}),
        [String(sid)]: {
          hubLat: updated?.hubLat ?? lat,
          hubLng: updated?.hubLng ?? lng,
          direction: updated?.direction ?? dir,
        },
      }));

      // Draft durak listesine toplanma konumunu ekle (OUTBOUND: başa, INBOUND: sona)
      const baseStops = stripHubStop(draftStops);
      const withHub = withHubStop(baseStops, { ...(selectedShift || {}), hubLat: lat, hubLng: lng, direction: dir });
      setDraftStops(withHub);

      setInfo(`Toplanma konumu kaydedildi. Liste pozisyonu: ${hubPosLabel}`);
    } catch (e) {
      setErr(String(e?.payload?.message || e?.payload?.error || e?.message || e));
    } finally {
      setBusy(false);
    }
  }

  async function clearHubOnShift() {
    setErr("");
    setInfo("");
    const sid = Number(selectedShiftId || 0);
    if (!sid) return;
    setBusy(true);
    try {
      await api(`/api/shifts/${sid}/route-evidence`, { token, method: "PUT", body: { hubLat: null, hubLng: null } });
      setShiftPatchById((prev) => ({ ...(prev || {}), [String(sid)]: { ...(prev?.[String(sid)] || {}), hubLat: null, hubLng: null } }));
      setHubLat("");
      setHubLng("");
      setDraftStops(stripHubStop(draftStops));
      setInfo("Toplanma konumu temizlendi.");
    } catch (e) {
      setErr(String(e?.payload?.message || e?.payload?.error || e?.message || e));
    } finally {
      setBusy(false);
    }
  }



  async function geocodeManualAddress() {
    setErr("");
    setInfo("");

    const q = sanitizeAddress(pAddress);
    if (!q) {
      setErr("Adres gir.");
      return;
    }

    setBusy(true);
    try {
      const r = await api("/api/geocode", { token, method: "POST", body: { q, country: "tr" } });
      setPLat(String(r?.lat ?? ""));
      setPLng(String(r?.lng ?? ""));
      if (typeof r?.lat === "number" && typeof r?.lng === "number") {
        setInfo(`Konum bulundu: ${Number(r.lat).toFixed(6)}, ${Number(r.lng).toFixed(6)}.`);
      } else {
        setInfo("Konum bulundu. Enlem/Boylam alanlarını kontrol et.");
      }
    } catch (e) {
      const m = e?.payload?.error === "notfound" ? "Konum bulunamadı." : e?.message || String(e);
      setErr(m);
    } finally {
      setBusy(false);
    }
  }

  function addPersonManual(e) {
    e.preventDefault();
    setErr("");
    setInfo("");

    const name = String(pName || "").trim();
    const address = String(pAddress || "").trim();
    const lat = normalizeCoord(pLat, "lat");
    const lng = normalizeCoord(pLng, "lng");

    if (!name) {
      setErr("Ad Soyad zorunlu.");
      return;
    }
    if ((String(pLat || "").trim() && lat === null) || (String(pLng || "").trim() && lng === null)) {
      setErr("Enlem/Boylam sayı olmalı (opsiyonel). Örn: 37.12345 veya 37,12345");
      return;
    }

    const row = {
      id: `p_${Date.now()}_${Math.random().toString(16).slice(2)}`,
      name,
      address,
      lat,
      lng,
      ...computeGeoMeta({ address, lat, lng }),
    };

    setPeople((prev) => [row, ...(prev || [])]);
    setPName("");
    setPAddress("");
    setPLat("");
    setPLng("");
  }

  async function importFile(file) {
    setErr("");
    setInfo("");
    setImportSummary(null);
    setImportWarnings([]);
    setPendingImport(null);
    setImportQuickStats({ found: 0, notFound: 0, error: 0 });
    if (!file) return;

    try {
      const rows = await parsePeopleImportFile(file);
      if (!rows.length) {
        setErr("Dosyada okunabilir satır bulunamadı.");
        return;
      }

      const preview = buildPeopleImportPreview(rows);
      if (!preview.mapped.length) {
        setErr("Dosyada geçerli satır bulunamadı (Ad Soyad zorunlu; adres veya koordinat olmalı).");
        return;
      }
      setPendingImport({ fileName: String(file.name || ""), ...preview });
      setImportWarnings(preview.warnings);
      setImportSummary(preview.summary);
      setInfo(`${preview.mapped.length} satır için önizleme hazır. İş verisine yazılmadı; devam etmek için açık onay ver.`);
    } catch (e) {
      setErr(getApiErrorMessage(e));
    }
  }

  async function confirmImport() {
    if (!pendingImport?.mapped?.length) {
      setErr("Önce bir dosya seçip önizlemeyi hazırla.");
      return;
    }
    setErr("");
    setInfo("");
    setBusy(true);
    try {
      const normalizedRows = pendingImport.normalizedRows;
      if (selectedShiftId && peopleBackend !== "off") {
        const sid = Number(selectedShiftId);
        const ids = mirrorIds.length ? mirrorIds : [sid];
        let firstResp = null;
        await apiOr404Fallback(
          async () => {
            for (const id of ids) {
              const resp = await importPeopleToBackendApi(api, token, String(id), pendingImport.fileName || null, normalizedRows, importMode);
              if (!firstResp) firstResp = resp;
            }
            setPeopleBackend("on");
            return true;
          },
          async () => {
            setPeopleBackend("off");
            return false;
          },
        );
        if (firstResp?.summary) setImportSummary(firstResp.summary);
        const warnings = Array.isArray(firstResp?.warnings) ? firstResp.warnings : pendingImport.warnings;
        setImportWarnings(warnings);
        const fresh = await loadPeopleFromBackendApi(api, token, String(sid));
        setPeople(fresh);
        setInfo(`İçe aktarma tamamlandı: ${firstResp?.summary?.acceptedRows ?? pendingImport.mapped.length}/${firstResp?.summary?.totalRows ?? normalizedRows.length} satır işlendi.`);
      } else {
        const mapped = pendingImport.mapped.map((row) => ({
          id: `p_${Date.now()}_${Math.random().toString(16).slice(2)}_${Math.random().toString(16).slice(2)}`,
          ...row,
        }));
        setPeople((prev) => (importMode === "REPLACE" ? mapped : [...mapped, ...(prev || [])]));
        setInfo(`${mapped.length} kayıt taslağa aktarıldı.`);
      }
      setPendingImport(null);
    } catch (e) {
      const payload = e?.payload || {};
      if (payload?.summary) setImportSummary(payload.summary);
      const warnings = Array.isArray(payload?.warnings) ? payload.warnings : [];
      setImportWarnings(warnings);
      setErr(getApiErrorMessage(e, "Dosya içe aktarılamadı."));
    } finally {
      setBusy(false);
    }
  }

  const shiftPeopleActions = buildShiftPeopleTabActions({
    api,
    apiOr404Fallback,
    buildStopSummary,
    clearUiDataCache,
    companyPath,
    clusterPeople,
    computeGeoMeta,
    computeGeoStatus,
    draftStops,
    getApiErrorMessage,
    hubAddress,
    hubDirection,
    hubLat,
    hubLng,
    hubPosLabel,
    importMode,
    importPeopleToBackendApi,
    loadPeopleFromBackendApi,
    mapPersistedStopsForDisplay,
    me,
    mirrorIds,
    maxWalkM,
    navigate,
    normalizeCoord,
    pAddress,
    pLat,
    pLng,
    pName,
    parseCsv,
    parseSheetRowsToPeople,
    people,
    peopleBackend,
    peopleStorageKey,
    savePeopleToBackendApi,
    sanitizeAddress,
    selectedShift,
    selectedShiftId,
    setBusy,
    setDraftStops,
    setErr,
    setImportQuickBusy,
    setImportQuickStats,
    setImportSummary,
    setImportWarnings,
    setInfo,
    setPeople,
    setPeopleBackend,
    setPAddress,
    setPLat,
    setPLng,
    setPName,
    setRowGeocodeBusyId,
    setStopSummary,
    setStopEvidenceSource,
    setShiftPatchById,
    setStopActionBusy,
    stripHubStop,
    summarizeWarnings,
    stopActionBusy,
    token,
    withHubStop,
    writeGuidedResume,
    writePeopleToStorage,
  });
  const {
    removePerson,
    updatePerson,
    geocodePersonAddress,
    runImportQuickGeocode,
    generateDraftStops,
    prepareDraftStops,
    loadShiftStopsFromApi,
  } = shiftPeopleActions;


  const roomText = useMemo(() => {
    return guidedRoomText(selectedShift, roomsById);
  }, [selectedShift, roomsById]);

  const importWarningSummary = useMemo(() => summarizeWarnings(importWarnings), [importWarnings]);
  const geoReviewPath = companyPath(me, "/georeview");

  return (
    <div className="card">
      <ShiftPeopleOverviewSection
        err={err}
        info={info}
        busy={busy}
        selectedShiftId={selectedShiftId}
        setSelectedShiftId={setSelectedShiftId}
        shiftOptions={shiftOptions}
        maxWalkM={maxWalkM}
        setMaxWalkM={setMaxWalkM}
        companyKind={me?.companyKind}
        stopActionBusy={stopActionBusy}
        onPrepareDraftStops={prepareDraftStops}
        onGenerateDraftStops={generateDraftStops}
        onLoadShiftStops={loadShiftStopsFromApi}
        onOpenPreview={() => setPreviewOpen(true)}
        roomText={roomText}
        who={who}
        whoPlural={whoPlural}
        geoStats={geoStats}
        hideGeoReviewLinks={hideGeoReviewLinks}
        onOpenGuidedGeoPicker={openGuidedGeoPicker}
        geoReviewPath={geoReviewPath}
        draftStopsLength={draftStops.length}
        stopEvidenceSource={stopEvidenceSource}
        stopSummary={stopSummary}
        hubDirection={hubDirection}
        setHubDirection={setHubDirection}
        hubAddress={hubAddress}
        setHubAddress={setHubAddress}
        onGeocodeHubAddress={geocodeHubAddress}
        hubLat={hubLat}
        setHubLat={setHubLat}
        hubLng={hubLng}
        setHubLng={setHubLng}
        onSaveHubToShift={saveHubToShift}
        onClearHubOnShift={clearHubOnShift}
        hubPosLabel={hubPosLabel}
        selectedShift={selectedShift}
        pName={pName}
        setPName={setPName}
        pAddress={pAddress}
        setPAddress={setPAddress}
        pLat={pLat}
        setPLat={setPLat}
        pLng={pLng}
        setPLng={setPLng}
        onAddPersonManual={addPersonManual}
        onGeocodeManualAddress={geocodeManualAddress}
        importMode={importMode}
        setImportMode={setImportMode}
        onImportFile={importFile}
        guidedMode={guidedMode}
        importSummary={importSummary}
        importPending={Boolean(pendingImport)}
        onConfirmImport={confirmImport}
        onRunImportQuickGeocode={runImportQuickGeocode}
        importQuickBusy={importQuickBusy}
        importQuickStats={importQuickStats}
        importWarnings={importWarnings}
        importWarningSummary={importWarningSummary}
        warningLabel={warningLabel}
        existingPeople={existingPeople}
        existingPeopleOpen={existingPeopleOpen}
        existingPeopleBusy={existingPeopleBusy}
        selectedExistingPeople={selectedExistingPeople}
        onOpenExistingPeople={openExistingPeoplePicker}
        onToggleExistingPerson={toggleExistingPerson}
      />

      <ShiftPeopleListSection
        who={who}
        people={people}
        onRemove={removePerson}
        onUpdate={updatePerson}
        onGeocodeAddress={geocodePersonAddress}
        onOpenGeoPicker={guidedMode ? openGuidedGeoPicker : null}
        geocodeBusyId={rowGeocodeBusyId}
      />

      <RoutePreviewModal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
    title={selectedShift ? `Vardiya #${selectedShift.id} - Rota/Durak önizleme` : "Rota/Durak önizleme"}
        stops={draftStops}
        people={people}
      />
    </div>
  );
}
