import assert from "node:assert/strict";
import test from "node:test";
import {
  buildStopSummary,
  buildPeopleImportPreview,
  computeGeoMeta,
  computeGeoStatus,
  mapPersistedStopsForDisplay,
  mapBackendPeopleToUi,
  matchesCopilotPersonelHandoff,
  mergeSelectedExistingPeople,
  normalizeCoord,
  parseCsv,
  parseSheetRowsToPeople,
  readPeopleFromStorage,
  writePeopleToStorage,
} from "./shiftPeopleTabUtils.js";

test("Sefer Abi personel handoff yeni servis taslağının ilk vardiyasına bağlanır", () => {
  const base = { source: "SEFER_ABI", role: "COMPANY", companyKey: "company-7", ownerUserId: "user-9" };
  assert.equal(matchesCopilotPersonelHandoff({ ...base, shiftId: null }, {
    companyKey: "company-7",
    ownerUserId: "user-9",
    selectedShiftId: 41,
  }), true);
  assert.equal(matchesCopilotPersonelHandoff({ ...base, shiftId: 41 }, {
    companyKey: "company-7",
    ownerUserId: "user-9",
    selectedShiftId: 42,
  }), false);
  assert.equal(matchesCopilotPersonelHandoff({ ...base, shiftId: null }, {
    companyKey: "other-company",
    ownerUserId: "user-9",
    selectedShiftId: 41,
  }), false);
});

test("blank guided coordinates stay missing instead of becoming zero", () => {
  assert.equal(normalizeCoord("", "lat"), null);
  assert.equal(normalizeCoord("", "lng"), null);
  assert.deepEqual(
    computeGeoMeta({ address: "", lat: null, lng: null }),
    { geoStatus: "FAILED", geoReason: "MISSING_ADDRESS", geoReasonText: "Adres ve koordinat yok" },
  );
});

test("guided people require a real coordinate pair for coordinate-ready status", () => {
  assert.deepEqual(
    computeGeoMeta({ address: "", lat: normalizeCoord("0", "lat"), lng: normalizeCoord("0", "lng") }),
    { geoStatus: "FAILED", geoReason: "MISSING_ADDRESS", geoReasonText: "Adres ve koordinat yok" },
  );
  assert.equal(computeGeoMeta({ address: "", lat: 41.028, lng: 28.995 }).geoStatus, "OK");
});

test("persisted guided stops keep assignment counts after a resume", () => {
  const stops = mapPersistedStopsForDisplay(
    [{ id: 112, name: "Pickup 1", lat: 41.021, lng: 28.986, assignmentCount: 1 }],
    { hubLat: 41.028, hubLng: 28.995, direction: "INBOUND" },
  );
  const summary = buildStopSummary({
    base: { source: "PERSISTED_SHIFT" },
    stopsInput: stops,
    peopleInput: [{ lat: 41.021, lng: 28.986, geoStatus: "OK" }],
    computeGeoStatus,
  });

  assert.equal(summary.coveredCount, 1);
  assert.equal(summary.skippedCount, 0);
  assert.equal(summary.stopLoads[0].count, 1);
});

test("Planning Center Step 3 CSV önizlemesi Türkçe kolonları ve koordinatları korur", () => {
  const rows = parseCsv([
    "Ad Soyad,Adres,Enlem,Boylam",
    "Ayşe Demir,Gebze Organize Sanayi,41028000,28995000",
  ].join("\n"));

  assert.deepEqual(rows, [{
    name: "Ayşe Demir",
    phone: "",
    address: "Gebze Organize Sanayi",
    lat: 41.028,
    lng: 28.995,
  }]);
});

test("Planning Center Step 3 XLSX satır önizlemesi kişisel alanı işleme taşımadan ad/adres eşler", () => {
  const rows = parseSheetRowsToPeople([
    ["ad soyad", "telefon", "adres", "enlem", "boylam"],
    ["Mehmet Kaya", "05550000000", "Tuzla Merkez", "40.85", "29.30"],
  ]);

  assert.deepEqual(rows, [{
    name: "Mehmet Kaya",
    phone: "",
    address: "Tuzla Merkez",
    lat: 40.85,
    lng: 29.3,
  }]);
});

test("personel Excel önizlemesi açık onaydan önce yalnızca taslak ve uyarı üretir", () => {
  const preview = buildPeopleImportPreview([
    { name: "Ayşe Demir", phone: "05550000000", address: "Gebze Organize Sanayi", lat: "", lng: "" },
    { name: "", phone: "", address: "", lat: "", lng: "" },
  ]);

  assert.equal(preview.summary.totalRows, 2);
  assert.equal(preview.summary.acceptedRows, 1);
  assert.equal(preview.summary.createdPersonels, 0);
  assert.equal(preview.summary.updatedPersonels, 0);
  assert.equal(preview.warnings[0].code, "GEO_NEEDS_REVIEW");
  assert.equal(preview.warnings[1].code, "MISSING_NAME");
  assert.equal(preview.summary.locationReadyRows, 0);
  assert.equal(preview.mapped[0].name, "Ayşe Demir");
});

test("Sefer Abi handoff normalize satırları forma aktarım önizlemesini korur", () => {
  const preview = buildPeopleImportPreview([
    { fullName: "Demo Kabul Kişisi", phone: null, address: "Atatürk Mahallesi Ankara", lat: null, lng: null },
    { fullName: "", phone: null, address: "Ankara Çankaya", lat: null, lng: null },
  ]);

  assert.equal(preview.summary.totalRows, 2);
  assert.equal(preview.summary.acceptedRows, 1);
  assert.equal(preview.summary.createdPersonels, 0);
  assert.equal(preview.warnings[0].code, "GEO_NEEDS_REVIEW");
  assert.equal(preview.warnings[1].code, "MISSING_NAME");
  assert.equal(preview.mapped[0].name, "Demo Kabul Kişisi");
});

test("yetkili kayıtlı personel seçimi mevcut kişi snapshot'ına idempotent eklenir", () => {
  const available = mapBackendPeopleToUi([
    { id: 41, fullName: "Kayıtlı Kişi", homeAddress: "Ankara", homeLat: 39.9, homeLng: 32.8 },
    { id: 42, fullName: "Eksik Konum", homeAddress: "İstanbul" },
  ]);
  const once = mergeSelectedExistingPeople([], available, [41, 42]);
  const twice = mergeSelectedExistingPeople(once, available, [41, 42]);

  assert.equal(once.length, 2);
  assert.equal(once[0].personelId, 41);
  assert.equal(once[1].geoStatus, "NEEDS_REVIEW");
  assert.equal(twice.length, 2);
});

test("CSV quoted commas stay inside the address column", () => {
  const rows = parseCsv([
    "Ad Soyad,Adres,Enlem,Boylam",
    'Ayşe Demir,"Gebze, Organize Sanayi",41.028,28.995',
  ].join("\n"));

  assert.equal(rows[0].address, "Gebze, Organize Sanayi");
  assert.equal(rows[0].lat, 41.028);
  assert.equal(rows[0].lng, 28.995);
});

test("CSV missing optional columns do not fall back to the first column", () => {
  const rows = parseCsv([
    "Ad Soyad,Telefon",
    "Ayşe Demir,05550000000",
  ].join("\n"));

  assert.deepEqual(rows[0], {
    name: "Ayşe Demir",
    phone: "",
    address: "",
    lat: null,
    lng: null,
  });
});

test("personel preview reports duplicate rows without hiding them", () => {
  const preview = buildPeopleImportPreview([
    { name: "Ayşe Demir", address: "Gebze Organize Sanayi", lat: 41.028, lng: 28.995 },
    { name: "Ayşe Demir", address: "Gebze Organize Sanayi", lat: 41.028, lng: 28.995 },
  ]);

  assert.equal(preview.summary.duplicateRows, 1);
  assert.equal(preview.warnings.at(-1).code, "DUPLICATE_PERSON");
  assert.equal(preview.mapped.length, 2);
});

test("local fallback never persists raw addresses but keeps the current session usable", () => {
  const previous = globalThis.localStorage;
  const values = new Map();
  globalThis.localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  };
  try {
    writePeopleToStorage("people-key", [{ id: "p1", name: "Ayşe Demir", address: "Gebze, gizli adres 12", lat: 41.028, lng: 28.995 }]);
    assert.doesNotMatch(values.get("people-key"), /Gebze|gizli adres/u);
    assert.equal(readPeopleFromStorage("people-key")[0].address, "Gebze, gizli adres 12");
  } finally {
    globalThis.localStorage = previous;
  }
});
