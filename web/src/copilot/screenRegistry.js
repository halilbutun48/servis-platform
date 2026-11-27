import { companyBase } from "../utils/paths";
import { COPILOT_PERSONA } from "../utils/copilotFacts";
import { hubLabelForKind } from "../utils/labels";

const COPILOT_MENU_LABEL = COPILOT_PERSONA.drawerTitle || COPILOT_PERSONA.menuLabel || "Sefer Abi";
// Legacy terminalLabel remains internal metadata for older evidence readers;
// it is never used as a rendered navigation label after #17.
// COPILOT_PERSONA.terminalLabel

export function normalizeGuideRoleKey(me) {
  const role = String(me?.role || "");
  if (role === "COMPANY") {
    const kind = String(me?.companyKind || "").toUpperCase();
    if (kind === "SCHOOL") return "SCHOOL";
    if (kind === "ORGANIZATION") return "ORGANIZATION";
    return "COMPANY";
  }
  return role;
}

const SHARED = [
  { id: 9001, path: "/shared/notifications", label: "Bildirimler" },
  { id: 9002, path: "/shared/logs", label: "İşlem kayıtlarını dışa aktar" },
  { id: 9003, path: "/shared/kvkk", label: "KVKK" },
  { id: 9004, path: "/shared/feedback", label: "Geri Bildirim" },
];

// Trusted-device management is not a generic end-user feature. Keep its
// copilot metadata aligned with the same three roles that can reach the
// protected panel; do not advertise it to DRIVER, PERSONEL or PARENT.
const TRUSTED_DEVICES = { id: 9010, path: "/shared/security-devices", label: "Güvenilir Cihazlar" };

const REGISTRY = {
  ROOM: [
    { id: 1100, path: "/room", label: "Taşımacılık Firması Merkezi" },
    { id: 1101, path: "/room/map", label: "Canlı Takip" },
    { id: 1102, path: "/room/offers", label: "Teklifler" },
    { id: 1103, path: "/room/shifts", label: "Vardiyalar" },
    { id: 1104, path: "/room/vehicles", label: "Araçlar" },
    { id: 1105, path: "/room/drivers", label: "Sürücüler" },
    { id: 1106, path: "/room/agreements", label: "Sözleşmeler" },
    { id: 1107, path: "/room/copilot", label: COPILOT_MENU_LABEL },
    { id: 1108, path: "/room/hub", label: "Taşımacılık Firması Konumu" },
    { id: 1109, path: "/room/checkin", label: "Biniş kayıtları" },
    { id: 1110, path: "/room/financial-operations", label: "Finansal Operasyonlar" },
    { id: 1114, path: "/room/operation-health", label: "Operasyon Sağlığı" },
    { id: 1115, path: "/room/commercial-flow", label: "Ticari Akışım" },
    { id: 1116, path: "/room/reports", label: "Raporlar" },
    { id: 1119, path: "/room/cost-scenarios", label: "Maliyet Senaryoları" },
    TRUSTED_DEVICES,
    ...SHARED,
  ],
  COMPANY: [
    { id: 2101, path: "/company", label: "Planlama Merkezi" },
    { id: 2117, path: "/company/operations", label: "Operasyon Paneli" },
    { id: 2102, path: "/company/shifts", label: "Vardiyalar" },
    { id: 2103, path: "/company/agreements", label: "Sözleşmeler" },
    { id: 2104, path: "/company/access-links", label: "Personel bağlantıları" },
    { id: 2120, path: "/company/personel-access", label: "Personel erişimi" },
    { id: 2105, path: "/company/copilot", label: COPILOT_MENU_LABEL },
    { id: 2106, path: "/company/hub", label: hubLabelForKind("COMPANY") },
    { id: 2107, path: "/company/checkin", label: "Biniş kayıtları" },
    { id: 2109, path: "/company/georeview", label: "Personel Konum Seçici" },
    { id: 2113, path: "/company/map", label: "Harita" },
    { id: 2114, path: "/company/service-evaluation", label: "Hizmet Değerlendirme" },
    { id: 2115, path: "/company/commercial-flow", label: "Ticari Akışım" },
    { id: 2118, path: "/company/financial-operations", label: "Bütçe ve Servis Maliyeti" },
    { id: 2116, path: "/company/reports", label: "Raporlar" },
    TRUSTED_DEVICES,
    ...SHARED,
  ],
  SCHOOL: [
    { id: 2201, path: "/school", label: "Planlama Merkezi" },
    { id: 2218, path: "/school/operations", label: "Okul Operasyon Paneli" },
    { id: 2202, path: "/school/shifts", label: "Vardiyalar" },
    { id: 2203, path: "/school/agreements", label: "Sözleşmeler" },
    { id: 2204, path: "/school/access-links", label: "Öğrenci bağlantıları" },
    { id: 2205, path: "/school/copilot", label: COPILOT_MENU_LABEL },
    { id: 2206, path: "/school/hub", label: hubLabelForKind("SCHOOL") },
    { id: 2207, path: "/school/checkin", label: "Biniş kayıtları" },
    { id: 2209, path: "/school/georeview", label: "Öğrenci Konum Seçici" },
    { id: 2210, path: "/school/parents", label: "Veli Erişimi" },
    { id: 2214, path: "/school/map", label: "Harita" },
    { id: 2215, path: "/school/service-evaluation", label: "Hizmet Değerlendirme" },
    { id: 2216, path: "/school/commercial-flow", label: "Ticari Akışım" },
    { id: 2213, path: "/school/financial-operations", label: "Bütçe ve Servis Maliyeti" },
    { id: 2217, path: "/school/reports", label: "Raporlar" },
    ...SHARED,
  ],
  ORGANIZATION: [
    { id: 2301, path: "/organization", label: "Gezi / Planlama Merkezi" },
    { id: 2315, path: "/organization/operations", label: "Organizasyon Operasyon Paneli" },
    { id: 2302, path: "/organization/plans", label: "Organizasyon Planları" },
    { id: 2303, path: "/organization/shifts", label: "Vardiyalar" },
    { id: 2304, path: "/organization/agreements", label: "Sözleşmeler" },
    { id: 2305, path: "/organization/access-links", label: "Personel bağlantıları" },
    { id: 2306, path: "/organization/copilot", label: COPILOT_MENU_LABEL },
    { id: 2307, path: "/organization/hub", label: hubLabelForKind("ORGANIZATION") },
    { id: 2308, path: "/organization/checkin", label: "Biniş kayıtları" },
    { id: 2310, path: "/organization/georeview", label: "Konum İncele" },
    { id: 2311, path: "/organization/map", label: "Harita" },
    { id: 2312, path: "/organization/service-evaluation", label: "Hizmet Değerlendirme" },
    { id: 2313, path: "/organization/commercial-flow", label: "Ticari Akışım" },
    { id: 2316, path: "/organization/financial-operations", label: "Bütçe ve Servis Maliyeti" },
    { id: 2314, path: "/organization/reports", label: "Raporlar" },
    ...SHARED,
  ],
  DRIVER: [
    { id: 3101, path: "/driver/today", label: "Bugün" },
    { id: 3102, path: "/driver/route", label: "Rota" },
    { id: 3103, path: "/driver/map", label: "Harita" },
    { id: 3104, path: "/driver/checkin", label: "Biniş kaydı" },
    { id: 3105, path: "/driver/copilot", label: COPILOT_MENU_LABEL },
    { id: 3106, path: "/driver/change-pin", label: "PIN Değiştir" },
    ...SHARED,
  ],
  PERSONEL: [
    { id: 4101, path: "/personel/live", label: "Canlı" },
    { id: 4102, path: "/personel/my", label: "Servisim" },
    { id: 4103, path: "/personel/copilot", label: COPILOT_MENU_LABEL },
    ...SHARED,
  ],
  PARENT: [
    { id: 5101, path: "/parent/live", label: "Canlı" },
    { id: 5102, path: "/parent/copilot", label: COPILOT_MENU_LABEL },
    ...SHARED,
  ],
  SUPER_ADMIN: [
    { id: 6101, path: "/superadmin", label: "Genel Bakış" },
    { id: 6117, path: "/superadmin/operations", label: "Denetim Paneli" },
    { id: 6102, path: "/superadmin/companies", label: "Firmalar" },
    { id: 6103, path: "/superadmin/rooms", label: "Taşımacılık Firmaları" },
    { id: 6104, path: "/superadmin/users", label: "Kullanıcılar" },
    { id: 6105, path: "/superadmin/regions", label: "İller ve Bölgeler" },
    { id: 6106, path: "/superadmin/audit", label: "İşlem Kayıtları" },
    { id: 6107, path: "/superadmin/observability", label: "Canlı İzleme" },
    { id: 6108, path: "/superadmin/acceptance", label: "Kabul Merkezi" },
    { id: 6109, path: "/superadmin/operation-verification", label: "Operasyon Doğrulama" },
    { id: 6110, path: "/superadmin/pilot-launch-gate", label: "Sahaya Çıkış Kontrolü" },
    { id: 6111, path: "/superadmin/ssot-alignment", label: "Sistem Standartları" },
    { id: 6112, path: "/superadmin/commercial-core", label: "Ticari Akış" },
    { id: 6113, path: "/superadmin/trust-quality", label: "Güven ve Kalite" },
    { id: 6120, path: "/superadmin/telematics", label: "Konum veri sağlayıcıları" },
    { id: 6118, path: "/superadmin/onboarding-review", label: "Başvuru İncelemesi" },
    { id: 6114, path: "/superadmin/copilot", label: COPILOT_MENU_LABEL },
    { id: 6115, path: "/superadmin/logexport", label: "İşlem kayıtlarını dışa aktar" },
    { id: 6116, path: "/superadmin/natural-copilot", label: "Doğal yardımcı" },
    { id: 6119, path: "/superadmin/public-leads", label: "Başvuru İncelemesi" },
    TRUSTED_DEVICES,
    ...SHARED,
  ],
};

export function getCopilotScreenOptions(me) {
  const key = normalizeGuideRoleKey(me);
  return REGISTRY[key] || [];
}

export function resolveCopilotScreenContext(path, me) {
  const requestedPath = String(path || "");
  const rows = getCopilotScreenOptions(me);
  const exact = rows.find((x) => x.path === requestedPath) || null;
  return {
    screen: exact,
    label: exact?.label || "",
    path: exact?.path || "",
    requestedPath,
    metadataStatus: exact ? "FOUND" : "METADATA_MISSING",
  };
}

export function getCopilotMenuEntry(me) {
  const rows = getCopilotScreenOptions(me);
  const roleKey = normalizeGuideRoleKey(me);
  const fallbackPath = roleKey === "ROOM"
    ? "/room/copilot"
    : roleKey === "COMPANY"
      ? "/company/copilot"
      : roleKey === "SCHOOL"
        ? "/school/copilot"
        : roleKey === "ORGANIZATION"
          ? "/organization/copilot"
          : roleKey === "SUPER_ADMIN"
            ? "/superadmin/copilot"
            : roleKey === "DRIVER"
              ? "/driver/copilot"
              : roleKey === "PERSONEL"
                ? "/personel/copilot"
                : roleKey === "PARENT"
                  ? "/parent/copilot"
                  : "/superadmin/copilot";
  return rows.find((x) => x.path.endsWith('/copilot')) || { id: 0, path: fallbackPath, label: COPILOT_MENU_LABEL };
}

export function resolveRuntimeScopeKey(currentPath, fallbackPath) {
  const clean = String(currentPath || "").split("?")[0] || String(fallbackPath || "");
  if (clean.startsWith("/school/")) return String(fallbackPath || clean).replace(/^\/company(?=\/|$)/, "/school");
  if (clean.startsWith("/organization/")) return String(fallbackPath || clean).replace(/^\/company(?=\/|$)/, "/organization");
  if (clean.startsWith("/company/")) return String(fallbackPath || clean).replace(/^\/school(?=\/|$)|^\/organization(?=\/|$)/, "/company");
  if (clean === "/school" || clean === "/organization" || clean === "/company") return companyBase({ role: "COMPANY", companyKind: clean === "/school" ? "SCHOOL" : clean === "/organization" ? "ORGANIZATION" : "COMPANY" });
  return String(fallbackPath || clean);
}
