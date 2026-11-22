// web/src/panels/room/OffersPanel.jsx
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, getToken } from "../../api";
import { useAutoReload } from "../../live/useAutoReload";
import { navigate } from "../../router";
import RoutePreviewModal from "../../components/RoutePreviewModal";
import { rowSelectionStyle } from "../../utils/listUi";
import { displayStatusLabel } from "../../utils/displayStatus";
import { clearCopilotSelection, setCopilotSelection } from "../../utils/copilotSelection";
import ListSelectionBanner from "../../components/ListSelectionBanner";
import { fetchProviderScoreMap } from "../../utils/providerScores";
import OfferQualityRankingCard from "../shared/OfferQualityRankingCard";
import { formatOfferAmountMinor, parseOfferAmountInput } from "../shared/offerAmountPresentation";
import { useSession } from "../../state/session";
import { buildRoomCounterPayload } from "./roomCounterValidation";
import { apiWithPasskeyStepUp } from "../../utils/passkeyStepUp";

function fmtTR(iso) {
  if (!iso) return "-";
  return new Date(iso).toLocaleString("tr-TR", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatTRY(amount) {
  return formatOfferAmountMinor(amount);
}

function offerIdFromRoute() {
  if (typeof window === "undefined") return 0;
  const hash = String(window.location.hash || "");
  const queryStart = hash.indexOf("?");
  if (queryStart < 0) return 0;
  const value = new URLSearchParams(hash.slice(queryStart + 1)).get("offerId");
  return toPositiveIntOrZero(value);
}

function pill(status) {
  const s = String(status || "").toUpperCase();
  const label = displayStatusLabel(s);
  return (
    <span className="pill" data-status={s} title={label}>
      {label}
    </span>
  );
}

function toPositiveIntOrZero(v) {
  const n = Number(v || 0);
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : 0;
}

function parsePositiveAmountInput(value) {
  return parseOfferAmountInput(value);
}

function shiftRequiredPax(shift) {
  return Math.max(
    toPositiveIntOrZero(shift?.requiredPax),
    toPositiveIntOrZero(shift?.assignmentCount),
    toPositiveIntOrZero(shift?.peopleCount),
    toPositiveIntOrZero(shift?.orgPassengerCount),
    0
  );
}

function vehicleCapacityValue(vehicle) {
  return toPositiveIntOrZero(vehicle?.capacity);
}

function companyName(shift) {
  const company = shift?.company || {};
  return company?.name || (shift?.companyId ? `Hizmet Alan Firma #${shift.companyId}` : '-');
}

function minutePackageKey(offer) {
  const shift = offer?.shift || {};
  const companyId = Number(shift?.companyId || 0);
  const createdAt = shift?.createdAt ? new Date(shift.createdAt) : null;
  if (!companyId || !createdAt || Number.isNaN(createdAt.getTime())) return `offer:${Number(offer?.id || 0)}`;
  createdAt.setSeconds(0, 0);
  return `company:${companyId}:created:${createdAt.toISOString()}`;
}


function buildCapacityMeta({ shift, vehicle }) {
  const requiredPax = shiftRequiredPax(shift);
  const vehicleCapacity = vehicleCapacityValue(vehicle);
  const missingCapacity = requiredPax > 0 ? Math.max(0, requiredPax - vehicleCapacity) : 0;
  const insufficient = requiredPax > 0 && vehicleCapacity < requiredPax;
  const minVehicleCount = requiredPax > 0 && vehicleCapacity > 0 ? Math.ceil(requiredPax / vehicleCapacity) : null;

  let blockMessage = "";
  if (requiredPax > 0 && vehicle && vehicleCapacity <= 0) {
    blockMessage = `Araç kapasitesi tanımsız. Gerekli yolcu: ${requiredPax}.`;
  } else if (insufficient) {
    blockMessage = `Yetersiz kapasite. Gerekli: ${requiredPax}, araç: ${vehicleCapacity}, eksik: ${missingCapacity}.`;
  }

  return {
    requiredPax,
    vehicleCapacity,
    missingCapacity,
    insufficient,
    minVehicleCount,
    blockMessage,
  };
}

function poolStatusMeta(data) {
  const reason = String(data?.limitingReason || "").toUpperCase();
  if (data?.enoughPoolCapacity) return { key: "OK", label: "HAVUZ YETER" };
  if (reason === "DRIVER_SHORTAGE") return { key: "CAPACITY_INSUFFICIENT", label: "DRIVER YETERSİZ" };
  if (reason === "VEHICLE_CAPACITY") return { key: "REJECTED", label: "ARAÇ YETERSİZ" };
  return { key: "REJECTED", label: "HAVUZ YETMEZ" };
}

function blockedDriverReasonText(d) {
  if (!d) return "";
  if (d.reasonMessage) return String(d.reasonMessage);
  if (d.reasonCode === "DRIVER_SHIFT_CONFLICT") return "Başka vardiya ile çakışıyor";
  if (d.reasonCode === "DRIVER_AGREEMENT_CONFLICT") return "Sözleşme ile çakışıyor";
  return d.reasonCode ? String(d.reasonCode) : "Bloklu";
}

const FILTERS = [
  { key: "OPEN,COUNTERED", label: "Açık (bekliyor + karşı teklif)" },
  { key: "OPEN", label: "Sadece açık" },
  { key: "COUNTERED", label: "Sadece karşı teklif" },
  { key: "ACCEPTED", label: "Kabul edildi" },
  { key: "CANCELLED", label: "İptal edildi" },
  { key: "", label: "Tümü" },
];

export default function RoomOffersPanel() {
  const { me } = useSession();
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [roomScores, setRoomScores] = useState({});

  // ✅ M46: bulk/package counter (select many offers -> one counter)
  const [sel, setSel] = useState({}); // { [offerId]: true }
  const [bulkAmount, setBulkAmount] = useState("");
  const [bulkNote, setBulkNote] = useState("");

  // ✅ M30: Accepted offer -> quick approve
  // ✅ M31: Approve + Start (single click)
  const [approveModal, setApproveModal] = useState({
    open: false,
    shiftId: null,
    offerId: null,
    vehicleId: "",
    driverId: "",
  });
  const [vehicles, setVehicles] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [poolSummary, setPoolSummary] = useState({ status: "idle", data: null, error: "" });
  const poolInflight = useRef(false);

  // A deep-linked authorized offer must remain visible even when its current
  // status is outside the default inbox filter. The API still enforces ROOM
  // scope; this only prevents the UI filter from hiding the requested record.
  const [statusFilter, setStatusFilter] = useState(() => (offerIdFromRoute() > 0 ? "" : "OPEN,COUNTERED"));
  const [q, setQ] = useState("");
  const [deepLinkedOfferId, setDeepLinkedOfferId] = useState(() => offerIdFromRoute());
  const [focusedOfferId, setFocusedOfferId] = useState(() => offerIdFromRoute());

  // per-offer counter input
  const [counterSel, setCounterSel] = useState({}); // { [offerId]: { amountRoom, noteRoom } }
  const [previewModal, setPreviewModal] = useState({ open: false, shiftId: null });

  function setCounter(offerId, patch) {
    setCounterSel((p) => ({
      ...p,
      [offerId]: { ...(p[offerId] || {}), ...(patch || {}) },
    }));
  }

  const load = useCallback(async () => {
    setErr("");
    try {
      const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}&take=200` : "?take=200";
      const r = await api.get(`/api/offers/inbox${qs}`);
      setItems(r?.items || []);
    } catch (e) {
      setErr(String(e?.message || e));
    }
  }, [statusFilter]);

  const loadAssets = useCallback(async () => {
    try {
      const [v, d] = await Promise.all([api.get("/api/vehicles"), api.get("/api/drivers")]);
      setVehicles(Array.isArray(v) ? v : v?.items ?? []);
      setDrivers(Array.isArray(d) ? d : d?.items ?? []);
    } catch {
      setVehicles([]);
      setDrivers([]);
    }
  }, []);

  useEffect(() => {
    load();
    loadAssets();
  }, [load, loadAssets, statusFilter]);

  useEffect(() => {
    const id = offerIdFromRoute();
    if (id > 0) {
      setDeepLinkedOfferId(id);
      setFocusedOfferId(id);
    }
  }, []);

  useAutoReload("offers", load, true);

  const filtered = useMemo(() => {
    const qq = String(q || "").trim().toLowerCase();
    if (!qq) return items;
    return (items || []).filter((o) => {
      const shift = o.shift || {};
      const company = shift?.company || {};
      const hay = [
        o.id,
        o.shiftId,
        o.status,
        company?.name,
        shift?.companyId,
        shift?.status, // ✅ shift status searchable
        o.noteCompany,
        o.noteRoom,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(qq);
    });
  }, [items, q]);

  const selectedIds = useMemo(() => {
    return Object.entries(sel)
      .filter(([, v]) => !!v)
      .map(([k]) => Number(k))
      .filter((x) => Number.isFinite(x) && x > 0);
  }, [sel]);

  const packageOfferIdsByKey = useMemo(() => {
    const map = new Map();
    for (const offer of items || []) {
      if (!offer || offer.status === "CANCELLED" || offer.status === "ACCEPTED") continue;
      const key = minutePackageKey(offer);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(Number(offer.id));
    }
    return map;
  }, [items]);

  const focusedOffer = useMemo(() => {
    const explicitId = Number(focusedOfferId || 0);
    const matched = explicitId > 0
      ? filtered.find((o) => Number(o?.id || 0) === explicitId) || null
      : null;
    // A visible first card is not a user selection. An explicit deep-link or
    // card click must be the only way to ground Copilot on an offer; otherwise
    // the list can say "no selected offer" while the assistant reads another
    // record from the same collection.
    return explicitId > 0 ? matched : null;
  }, [filtered, focusedOfferId]);

  const focusedPackageIds = useMemo(() => {
    if (!focusedOffer) return [];
    return packageOfferIdsByKey.get(minutePackageKey(focusedOffer)) || [Number(focusedOffer.id)];
  }, [focusedOffer, packageOfferIdsByKey]);

  const roomScoreIds = useMemo(
    () => Array.from(new Set((filtered || []).map((offer) => Number(offer?.room?.id || offer?.roomId || 0)).filter((id) => Number.isFinite(id) && id > 0))).slice(0, 24),
    [filtered]
  );

  useEffect(() => {
    let alive = true;
    (async () => {
      const canReadProviderScores = ["COMPANY", "SCHOOL", "ORGANIZATION", "SUPER_ADMIN"].includes(String(me?.role || "").toUpperCase());
      if (!canReadProviderScores) {
        if (alive) setRoomScores({});
        return;
      }
      if (!roomScoreIds.length) {
        if (alive) setRoomScores({});
        return;
      }
      try {
        const scores = await fetchProviderScoreMap(roomScoreIds, getToken());
        if (!alive) return;
        setRoomScores(scores || {});
      } catch {
        if (alive) setRoomScores({});
      }
    })();
    return () => {
      alive = false;
    };
  }, [me?.role, roomScoreIds]);

  function setPackageSelection(offerIds, checked = true) {
    const ids = Array.from(new Set((offerIds || []).map((x) => Number(x)).filter((x) => Number.isFinite(x) && x > 0)));
    if (!ids.length) return;
    setSel((prev) => {
      const next = { ...(prev || {}) };
      for (const id of ids) {
        if (checked) next[id] = true;
        else delete next[id];
      }
      return next;
    });
  }

  useEffect(() => {
    if (!focusedOffer) {
      clearCopilotSelection('/room/offers');
      return;
    }
    const shift = focusedOffer?.shift || {};
    const explicitlySelectedOfferIds = Array.from(new Set(selectedIds))
      .filter((id) => Number.isFinite(id) && id > 0);
    // A pair of visible offer cards is an unambiguous comparison set on this
    // screen. Preserve an explicit multi-select when present; otherwise pass
    // the exact two-card UI set so "iki teklif" is never collapsed to the
    // focused card or an entity count.
    const comparisonOfferIds = explicitlySelectedOfferIds.length >= 2
      ? explicitlySelectedOfferIds
      : filtered.length === 2
        ? filtered.map((offer) => Number(offer?.id || 0)).filter((id) => Number.isFinite(id) && id > 0)
        : [Number(focusedOffer?.id || 0)].filter((id) => id > 0);
    setCopilotSelection({
      scopeKey: '/room/offers',
      entityType: 'offer',
      entityId: Number(focusedOffer?.id || 0) || 0,
      relatedEntityType: 'shift',
      relatedEntityId: Number(focusedOffer?.shiftId || shift?.id || 0) || 0,
      entitySet: comparisonOfferIds.map((id) => ({
        type: 'offer',
        id,
        source: explicitlySelectedOfferIds.length >= 2 ? 'UI_SELECTION_SET' : comparisonOfferIds.length === 2 ? 'UI_VISIBLE_UNAMBIGUOUS_SET' : 'UI_FOCUSED_RECORD',
      })),
      label: `Teklif #${focusedOffer.id}`,
      summary: [displayStatusLabel(String(focusedOffer?.status || '').toUpperCase()), companyName(shift), shift?.status ? `Vardiya ${displayStatusLabel(String(shift.status).toUpperCase())}` : null].filter(Boolean).join(' • '),
      fields: [
        { label: 'Shift', value: focusedOffer?.shiftId ? `#${focusedOffer.shiftId}` : '-', help: 'Teklifin bağlı olduğu vardiya kaydını gösterir.' },
        { label: 'Karşı taraf', value: companyName(shift), help: 'Teklifin geldiği hizmet alan firma bilgisini gösterir.' },
        { label: 'Teklif Durumu', value: String(focusedOffer?.status || '-').toUpperCase(), help: 'Pazarlık akışındaki teklif durumunu gösterir.' },
        { label: 'Hizmet Alan Firma', value: formatTRY(focusedOffer?.amountCompany), help: 'Hizmet Alan Firma tarafından görünen tutarı gösterir.' },
        { label: 'Taşımacılık Firması', value: formatTRY(focusedOffer?.amountRoom), help: 'Taşımacılık Firması tarafından girilen tutarı gösterir.' },
      ],
      badges: [
        { label: 'Vardiya', value: String(shift?.status || '-').toUpperCase(), help: 'Bağlı vardiyanın durumunu gösterir.' },
      ],
      facts: { screenType: 'OFFERS', stage: String(focusedOffer?.status || '').toUpperCase(), nextBestAction: 'Önce teklif durumu ile tutarları birlikte oku. Sonra gerekiyorsa vardiyaya geç.' },
    });
  }, [focusedOffer, selectedIds, filtered]);

  function selectFocusedPackage() {
    if (!focusedPackageIds.length) return;
    setPackageSelection(focusedPackageIds, true);
  }

  async function onBulkCounter() {
    const ids = selectedIds;
    const bulkParsedAmount = parsePositiveAmountInput(bulkAmount);
    const selectedDraftAmounts = ids
      .map((id) => parsePositiveAmountInput(counterSel?.[id]?.amountRoom))
      .filter((amount) => amount != null);
    const uniqueDraftAmounts = Array.from(new Set(selectedDraftAmounts));
    const amountRoom = bulkParsedAmount ?? (selectedDraftAmounts.length === ids.length && uniqueDraftAmounts.length === 1 ? uniqueDraftAmounts[0] : null);
    const noteRoom = String(bulkNote || "").trim() || undefined;

    if (!ids.length) return setErr("Önce en az 1 teklif seç.");
    if (!amountRoom) {
      if (selectedDraftAmounts.length) {
        return setErr("Paket karşı teklif için üstte tek tutar gir veya seçili kartlarda aynı tutarı kullan.");
      }
      return setErr("Paket karşı teklif tutarı gerekli.");
    }

    setBusy(true);
    setErr("");
    try {
      await api.post(`/api/offers/bulk-counter`, { offerIds: ids, amountRoom, noteRoom });
      setSel({});
      setBulkAmount("");
      setBulkNote("");
      setCounterSel((prev) => {
        const next = { ...(prev || {}) };
        for (const id of ids) delete next[id];
        return next;
      });
      await load();
    } catch (e) {
      setErr(String(e?.message || e));
    } finally {
      setBusy(false);
    }
  }


  async function acceptCounterOffer(offerId, { navigatePending = true } = {}) {
    const oid = Number(offerId);
    if (!oid) return;
    setBusy(true);
    setErr("");
    try {
      const res = await api.put(`/api/offers/${oid}/room-accept`, {});
      const sid = Number(res?.shift?.id || res?.shiftId || 0);
      await load();
      if (navigatePending && sid > 0) {
        localStorage.setItem("room:focusPendingShiftId", String(sid));
        navigate("/room/shifts");
      }
    } catch (e) {
      setErr(String(e?.message || e));
    } finally {
      setBusy(false);
    }
  }

  async function acceptSelectedPackage() {
    const ids = selectedIds;
    if (!ids.length) return setErr("Önce kabul edeceğin teklifleri seç.");
    setBusy(true);
    setErr("");
    try {
      const res = await api.post(`/api/offers/room-accept-package`, { offerIds: ids });
      const firstShiftId = Number(res?.firstShiftId || res?.results?.[0]?.shift?.id || 0);
      setSel({});
      await load();
      if (firstShiftId > 0) {
        localStorage.setItem("room:focusPendingShiftId", String(firstShiftId));
        navigate("/room/shifts");
      }
    } catch (e) {
      setErr(String(e?.message || e));
    } finally {
      setBusy(false);
    }
  }

  async function onCounter(offerId) {
    const st = counterSel[offerId] || {};
    const payload = buildRoomCounterPayload(st);
    if (payload.error) {
      setErr(payload.error);
      return;
    }

    setBusy(true);
    setErr("");
    try {
      await api.put(`/api/offers/${offerId}/counter`, payload);
      await load();
    } catch (e) {
      setErr(String(e?.message || e));
    } finally {
      setBusy(false);
    }
  }

  function goShift(shiftId) {
    const sid = Number(shiftId);
    if (!sid) return;
    localStorage.setItem("room:focusShiftId", String(sid));
    navigate("/room/shifts");
  }

  function goPendingShift(shiftId) {
    const sid = Number(shiftId);
    if (!sid) return;
    localStorage.setItem("room:focusPendingShiftId", String(sid));
    navigate("/room/shifts");
  }


  const loadPoolSummary = useCallback(async (shiftId, { force = false } = {}) => {
    const sid = Number(shiftId || approveModal.shiftId);
    if (!sid) return null;
    if (!force && poolSummary?.status === "ok" && Number(poolSummary?.data?.shiftId) === sid) return poolSummary.data;
    if (poolInflight.current) return null;

    poolInflight.current = true;
    setPoolSummary((prev) => ({ ...prev, status: "loading", error: "" }));
    try {
      const data = await api.get(`/api/availability/pool?shiftId=${sid}`);
      setPoolSummary({ status: "ok", data, error: "" });
      return data;
    } catch (e) {
      const msg = String(e?.message || e || "Havuz özeti alınamadı.");
      setPoolSummary({ status: "error", data: null, error: msg });
      return null;
    } finally {
      poolInflight.current = false;
    }
  }, [approveModal.shiftId, poolSummary?.data, poolSummary?.status]);

  async function doApprove({ startAfter = false } = {}) {
    const sid = Number(approveModal.shiftId);
    const vid = Number(approveModal.vehicleId);
    const did = Number(approveModal.driverId);
    if (!sid || !vid || !did) {
      setErr("Approve için vehicle + driver seçmelisin.");
      return;
    }

    const shift = items.find((o) => Number(o?.shiftId) === sid)?.shift || null;
    const vehicle = vehicles.find((v) => Number(v.id) === vid) || null;
    const capacityMeta = buildCapacityMeta({ shift, vehicle });
    if (capacityMeta.blockMessage) {
      setErr(capacityMeta.blockMessage);
      return;
    }

    setBusy(true);
    setErr("");
    try {
      await apiWithPasskeyStepUp(`/api/shifts/${sid}/approve`, {
        method: "PUT",
        token: getToken(),
        body: { vehicleId: vid, driverId: did },
      }, "ROOM_SHIFT_WRITE");

      // ✅ M31: tek tık "Onayla + Başlat"
      if (startAfter) {
        await apiWithPasskeyStepUp(`/api/shifts/${sid}/start`, {
          method: "POST",
          token: getToken(),
          body: {},
        }, "ROOM_SHIFT_WRITE");
      }

      setApproveModal((p) => ({ ...p, open: false }));
      localStorage.setItem("room:focusShiftId", String(sid));
      await load();
      navigate("/room/shifts");
    } catch (e) {
      setErr(String(e?.message || e));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    const sid = Number(approveModal.shiftId || 0);
    if (!approveModal.open || !sid) {
      setPoolSummary({ status: "idle", data: null, error: "" });
      return;
    }

    const modalShift = items.find((o) => Number(o?.shiftId) === sid)?.shift || null;
    const modalVehicle = vehicles.find((v) => Number(v.id) === Number(approveModal.vehicleId)) || null;
    const capacityMeta = buildCapacityMeta({ shift: modalShift, vehicle: modalVehicle });
    if (capacityMeta.insufficient) loadPoolSummary(sid);
  }, [approveModal.open, approveModal.shiftId, approveModal.vehicleId, items, vehicles, loadPoolSummary]);

  return (
    <div className="wrap wrap--fluid">
      <div className="card">
        <h1 className="title">Teklifler (Gelen Teklifler)</h1>
        <div className="muted">Hizmet Alan Firma tarafının gönderdiği market vardiya teklifleri.</div>
      </div>

      {err ? <div className="card err">{err}</div> : null}

      <OfferQualityRankingCard
        title="Kalite karşılaştırması"
        subtitle="Taşımacılık Firması tarafında teklifler kalite, güven, konum, kanıt ve operasyon riskiyle salt okunur değerlendirilir."
        offers={filtered}
        roomScores={roomScores}
        summaryParams={{ role: "ROOM", scopeLabel: "Taşımacılık Firması teklif karşılaştırması" }}
        maxRows={4}
        compact
        style={{ padding: 14 }}
      />

      <div className="card">
        <div className="row" style={{ justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <div className="row" style={{ gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <div className="muted">Toplam: {filtered.length} • Seçili teklif: <b>{focusedOfferId || '-'}</b> • Paket: <b>{focusedPackageIds.length || 0}</b> vardiya</div>
            <label className="muted" style={{ display: "flex", gap: 6, alignItems: "center" }}>
              Durum
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} disabled={busy}>
                {FILTERS.map((f) => (
                  <option key={f.key} value={f.key}>
                    {f.label}
                  </option>
                ))}
              </select>
            </label>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Ara (firma / vardiya no / vardiya durumu / not...)"
              style={{ minWidth: 240 }}
            />
          </div>
          <div className="row" style={{ gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <button className="btn sm ghost" disabled={busy || !focusedPackageIds.length} onClick={selectFocusedPackage} title="Seçili teklifin paketindeki vardiyaları seçer">
              Paketi Seç
            </button>
            <input
              value={bulkAmount}
              onChange={(e) => setBulkAmount(e.target.value)}
              placeholder="Paket karşı teklif (₺)"
              title="Boş bırakılırsa seçili kartlardaki aynı karşı teklif tutarı kullanılır."
              style={{ width: 180 }}
            />
            <input
              value={bulkNote}
              onChange={(e) => setBulkNote(e.target.value)}
              placeholder="Paket not (ops)"
              style={{ minWidth: 240 }}
            />
            <button className="btn" disabled={busy || !selectedIds.length} onClick={onBulkCounter}>
              Pakete Karşı Teklif ({selectedIds.length})
            </button>
            <button className="btn" disabled={busy || !selectedIds.length} onClick={acceptSelectedPackage} title="Seçili firma karşı tekliflerini kabul edip ilgili bekleyen taleplere geç">
              Paketi Kabul Et ve Bekleyen Taleplere Geç
            </button>
            <button className="btn" disabled={busy} onClick={load}>
              Yenile
            </button>
          </div>
        </div>
        <ListSelectionBanner
          selectedLabel={focusedOffer ? `Teklif #${focusedOffer.id}` : ""}
          selectedSummary={focusedOffer ? [companyName(focusedOffer?.shift), displayStatusLabel(focusedOffer?.status), focusedOffer?.shift?.status ? `Vardiya ${displayStatusLabel(focusedOffer.shift.status)}` : ""].filter(Boolean).join(" • ") : ""}
          visibleCount={filtered.length}
          totalCount={items.length}
          filterValue={`${statusFilter} ${q}`.trim()}
          onClearFilter={() => { setQ(""); setStatusFilter("OPEN,COUNTERED"); }}
          helper="Sefer Abi seçili teklif kartını kullanır. Paket işlemlerinde önce paketi seç."
        />
      </div>

      {filtered.map((o) => {
        const shift = o.shift || {};
        const company = shift?.company;
        const c = counterSel[o.id] || {};
        const canCounter = o.status !== "CANCELLED" && o.status !== "ACCEPTED";

        const canQuickApprove = String(o.status) === "ACCEPTED" && ["REQUESTED"].includes(String(shift?.status || ""));

        return (
          <div className="card pre18-room-offer-card" key={o.id} onClick={() => setFocusedOfferId(Number(o.id) || 0)} style={rowSelectionStyle(Number(focusedOfferId || 0) === Number(o.id || 0))} data-copilot-record-type="OFFER" data-copilot-record-id={Number(o.id) || 0}>
            <div className="row" style={{ justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
              <div>
                <div style={{ fontWeight: 700 }}>
                  Vardiya #{o.shiftId} — {company?.name || `Firma #${shift?.companyId || "?"}`}
                </div>
                <div className="muted">
                  {fmtTR(shift?.startAt)} → {fmtTR(shift?.endAt)}
                </div>
              </div>
              <div className="row" style={{ gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <label className="muted" style={{ display: "flex", gap: 6, alignItems: "center" }} title="Pakete dahil et">
                  <input
                    type="checkbox"
                    disabled={!canCounter || busy}
                    checked={!!sel[o.id]}
                    onChange={(e) => { e.stopPropagation(); setPackageSelection(packageOfferIdsByKey.get(minutePackageKey(o)) || [Number(o.id)], e.target.checked); }}
                  />
                  Paketi Seç
                </label>
                {pill(o.status)}
                {pill(shift?.status)}
                {String(o.status || "").toUpperCase() === "COUNTERED" ? (
                  <button type="button" className="btn" disabled={busy} onClick={(e) => { e.stopPropagation(); setFocusedOfferId(Number(o.id) || 0); acceptCounterOffer(o.id); }} title="Kabul et → ilgili bekleyen talebe geç → araç ve sürücü seç">
                    Kabul Et ve Bekleyen Taleplere Geç
                  </button>
                ) : null}

                {canQuickApprove ? (
                  <button type="button" className="btn" disabled={busy} onClick={(e) => { e.stopPropagation(); setFocusedOfferId(Number(o.id) || 0); goPendingShift(o.shiftId); }} title="Bekleyen Taleplere git → araç ve sürücü seç → approve et">
                    Bekleyen Taleplere Git
                  </button>
                ) : null}
              </div>
            </div>

            <details className="pre18-offer-secondary" open={deepLinkedOfferId === Number(o.id) ? true : undefined} onClick={(e) => {
              // A canonical previous-record target activates its existing
              // disclosure. Let that summary click bubble to the card so the
              // selected offer is restored; controls inside the disclosure
              // remain isolated from card selection.
              if (e.target?.closest?.('summary')) return;
              e.stopPropagation();
            }}>
              <summary
                data-copilot-target={`room:offers:offer:${Number(o.id) || 0}`}
                data-copilot-semantic-id={`product:room:offer:${Number(o.id) || 0}`}
                data-copilot-label={`Teklif #${Number(o.id) || 0}`}
              >Teklif ayrıntılarını göster</summary>
              <div className="pre18-offer-secondary-body">
                <div className="row pre18-offer-secondary-values" style={{ gap: 12, flexWrap: "wrap" }}>
                  <div className="muted">
                    Hizmet Alan Firma: <b>{formatTRY(o.amountCompany)}</b>
                  </div>
                  <div className="muted">
                    Taşımacılık Firması: <b>{formatTRY(o.amountRoom)}</b>
                  </div>
                </div>

                {o.noteCompany ? <div className="muted">Not (Hizmet Alan Firma): {o.noteCompany}</div> : null}
                {o.noteRoom ? <div className="muted">Not (Taşımacılık Firması): {o.noteRoom}</div> : null}

                <div className="pre18-offer-secondary-actions">
                  <button type="button" className="btn sm" disabled={busy} onClick={(e) => { e.stopPropagation(); setFocusedOfferId(Number(o.id) || 0); goShift(o.shiftId); }}>
                    Vardiyaya Git
                  </button>
                  <button type="button" className="btn sm" disabled={busy} onClick={(e) => { e.stopPropagation(); setFocusedOfferId(Number(o.id) || 0); setPreviewModal({ open: true, shiftId: Number(o.shiftId) || null }); }}>
                    Harita Önizle
                  </button>
                </div>

                {canCounter ? (
                  <div className="pre18-offer-counter">
                    <div className="col">
                      <label className="muted">Karşı Teklif (TL)</label>
                      <input
                        value={c.amountRoom ?? ""}
                        onChange={(e) => setCounter(o.id, { amountRoom: e.target.value })}
                        placeholder="örn. 12500"
                      />
                    </div>
                    <div className="col">
                      <label className="muted">Not</label>
                      <input
                        value={c.noteRoom ?? ""}
                        onChange={(e) => setCounter(o.id, { noteRoom: e.target.value })}
                        placeholder="İsteğe bağlı"
                      />
                    </div>
                    <button className="btn" disabled={busy} onClick={() => onCounter(o.id)}>
                      Karşı Teklif Gönder
                    </button>
                  </div>
                ) : null}
              </div>
            </details>
          </div>
        );
      })}

      {previewModal.open ? (
        <RoutePreviewModal
          open={previewModal.open}
          onClose={() => setPreviewModal({ open: false, shiftId: null })}
          title={previewModal.shiftId ? `Vardiya #${previewModal.shiftId} — Rota/Durak Önizleme` : "Rota/Durak Önizleme"}
          shiftId={previewModal.shiftId}
        />
      ) : null}

      {/* ✅ M30/M31: Quick approve (+ optional start) modal */}
      {approveModal.open ? (() => {
        const modalShift = items.find((o) => Number(o?.shiftId) === Number(approveModal.shiftId))?.shift || null;
        const modalVehicle = vehicles.find((v) => Number(v.id) === Number(approveModal.vehicleId)) || null;
        const capacityMeta = buildCapacityMeta({ shift: modalShift, vehicle: modalVehicle });
        const approveBlocked = busy || capacityMeta.insufficient;
        return (
        <div className="modal-backdrop">
          <div className="modal card">
          <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <div style={{ fontWeight: 900 }}>Vardiya #{approveModal.shiftId} — Onay</div>
              <div className="muted">
                Kabul edildi teklif → bu shift artık senin. Araç + sürücü seçip <b>Onayla</b> veya <b>Onayla + Başlat</b>.
              </div>
            </div>
            <button type="button" className="btn" disabled={busy} onClick={() => setApproveModal((p) => ({ ...p, open: false }))}>
              Kapat
            </button>
          </div>

          <div className="row" style={{ gap: 10, marginTop: 10, flexWrap: "wrap" }}>
            <label className="muted" style={{ display: "flex", gap: 6, alignItems: "center" }}>
              Vehicle
              <select
                value={approveModal.vehicleId}
                onChange={(e) => setApproveModal((p) => ({ ...p, vehicleId: e.target.value }))}
                disabled={busy}
              >
                <option value="">Seç…</option>
                {(vehicles || []).filter((v) => !v?.archivedAt).map((v) => (
                  <option key={v.id} value={String(v.id)}>
                    {v.plate} (#{v.id})
                  </option>
                ))}
              </select>
            </label>

            <label className="muted" style={{ display: "flex", gap: 6, alignItems: "center" }}>
              Driver
              <select
                value={approveModal.driverId}
                onChange={(e) => setApproveModal((p) => ({ ...p, driverId: e.target.value }))}
                disabled={busy}
              >
                <option value="">Seç…</option>
                {(drivers || []).map((d) => (
                  <option key={d.id} value={String(d.id)}>
                    {d.fullName} (#{d.id})
                  </option>
                ))}
              </select>
            </label>

            {capacityMeta.requiredPax > 0 ? (
              <div className="card" style={{ marginTop: 8, width: "100%" }}>
                <div className="muted" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <span><b>Yolcu:</b> {capacityMeta.requiredPax}</span>
                  <span>• <b>Koltuk:</b> {capacityMeta.vehicleCapacity || "-"}</span>
                  {capacityMeta.insufficient ? <span>• <b>Eksik:</b> {capacityMeta.missingCapacity}</span> : null}
                  {capacityMeta.insufficient && capacityMeta.minVehicleCount ? <span>• <b>Min araç:</b> {capacityMeta.minVehicleCount}</span> : null}
                </div>
                {capacityMeta.blockMessage ? (
                  <div className="muted" style={{ marginTop: 6 }}><b>Kapasite uyarısı:</b> {capacityMeta.blockMessage}</div>
                ) : null}
              </div>
            ) : null}

            {capacityMeta.insufficient ? (
              <div className="card" style={{ marginTop: 8, width: "100%" }}>
                <div className="row" style={{ justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                  <div className="muted"><b>Taşımacılık Firması havuz özeti</b></div>
                  <button type="button" className="btn sm" disabled={busy || poolSummary.status === "loading"} onClick={() => loadPoolSummary(approveModal.shiftId, { force: true })}>
                    {poolSummary.status === "loading" ? "Yükleniyor..." : poolSummary.data ? "Yenile" : "Yükle"}
                  </button>
                </div>
                {poolSummary.data ? (() => {
                  const data = poolSummary.data;
                  const statusMeta = poolStatusMeta(data);
                  const blockedDrivers = Array.isArray(data?.blockedDrivers) ? data.blockedDrivers : [];
                  return (
                    <div className="muted" style={{ marginTop: 6 }}>
                      <div>
                        <b>Durum:</b>{" "}
                        <span className="pill" data-status={statusMeta.key}>{statusMeta.label}</span>
                      </div>
                      <div style={{ marginTop: 4 }}>
                        <b>Müsait araç:</b> {(data.availableVehicleCount ?? data.vehicles?.filter?.((x) => x.vehicleOk)?.length ?? 0)}/{data.roomVehicleCount ?? 0}
                        {" • "}<b>Eşleşebilir araç:</b> {(data.pairableVehicleCount ?? data.vehicles?.filter?.((x) => x.pairOk)?.length ?? 0)}
                        {" • "}<b>Boş driver:</b> {data.freeDriverCount || 0}
                      </div>
                      <div style={{ marginTop: 4 }}><b>Toplam eşleşebilir koltuk:</b> {data.totalPairCapacity || 0}{!data.enoughPoolCapacity ? ` • Eksik: ${data.missingPoolCapacity || 0}` : ""}</div>
                      {Array.isArray(data?.suggestedCombo?.items) && data.suggestedCombo.items.length ? (
                        <div style={{ marginTop: 4 }}><b>Öneri:</b> {data.suggestedCombo.items.map((x) => `${x.plate} (${x.capacity}${x?.allocatedPax ? ` → ${x.allocatedPax} kişi` : ""})${x?.suggestedDriver?.fullName ? ` → ${x.suggestedDriver.fullName}` : ""}`).join(" + ")}</div>
                      ) : null}
                      {data?.limitingReason === "DRIVER_SHORTAGE" ? (
                        <div style={{ marginTop: 4 }}><b>Driver durumu:</b> Araç kapasitesi havuzda yeterli; ancak en az {data.driverShortageCount || 0} ek boş driver gerekiyor.</div>
                      ) : null}
                      {blockedDrivers.length ? (
                        <div style={{ marginTop: 4 }}><b>Bloklu driverlar:</b> {blockedDrivers.slice(0, 3).map((d) => `${d.fullName} (${blockedDriverReasonText(d)})`).join(" • ")}{blockedDrivers.length > 3 ? ` • +${blockedDrivers.length - 3} daha` : ""}</div>
                      ) : null}
                    </div>
                  );
                })() : poolSummary.status === "error" ? (
                  <div className="muted" style={{ marginTop: 6 }}><b>Hata:</b> {poolSummary.error}</div>
                ) : (
                  <div className="muted" style={{ marginTop: 6 }}>Çoklu araç/driver havuzu yüklenmedi.</div>
                )}
              </div>
            ) : null}

            <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
              <button type="button" className="btn" disabled={approveBlocked} onClick={() => doApprove({ startAfter: false })} title={capacityMeta.blockMessage || ""}>
                {busy ? "..." : "Onayla"}
              </button>
              <button type="button" className="btn primary" disabled={approveBlocked} onClick={() => doApprove({ startAfter: true })} title={capacityMeta.blockMessage || ""}>
                {busy ? "..." : "Onayla + Başlat"}
              </button>
            </div>
          </div>
          </div>
        </div>
        );
      })() : null}
    </div>
  );
}
