export const COPILOT_DEMAND_INTAKE_VERSION = 'COPILOT-DEMAND-INTAKE-01';

export const COPILOT_DEMAND_INTAKE_GUARD_REQUIREMENTS = Object.freeze([
  'draft-only intake',
  'explicit human approval',
  'role / scope awareness',
  'KVKK / privacy minimization',
  'no silent execution',
  'no hidden background action',
  'no secret / token exposure',
  'no production DB',
  'no destructive query',
  'no schema / migration',
  'no route / service / prisma diff',
  'no stage / commit / tag / push',
]);

export const COPILOT_DEMAND_INTAKE_PUBLIC_PROMISE = Object.freeze([
  'Kullanıcıya "AI her şeyi yapar" denmez.',
  'Bu helper yalnızca draft-only intake üretir.',
  'Underpromise, overdeliver stratejisi korunur.',
  'Sefer Abi ham PII, secret ve token taşımadan çalışır.',
  'Nihai karar kullanıcıdadır.',
  "Kritik yazma adımları ayrı human approval gate'e gider.",
]);

export const COPILOT_DEMAND_INTAKE_BLOCKED_EXECUTION_PHRASES = Object.freeze([
  'runtime AI action',
  'tool execution',
  'write-action dispatcher',
  'Demand create execute',
  'Excel/CSV import execute',
  'route apply',
  'dispatch apply',
  'agreement/contract execute',
  'payment/hakediş execute',
  'RFQ send',
  'offer accept/reject',
  'driver/vehicle assignment',
  'provider credential management',
  'user/account/admin write-action',
  'backend route/service/schema',
  'Prisma/schema/migration',
]);

export const COPILOT_DEMAND_INTAKE_NEVER_AUTOMATE = Object.freeze([
  'otomatik talep oluşturma',
  'otomatik import',
  'otomatik rota uygulama',
  'otomatik dispatch uygulama',
  'otomatik RFQ gönderimi',
  'otomatik teklif kabulü',
  'otomatik sözleşme',
  'otomatik ödeme / hakediş',
  'otomatik sürücü / araç atama',
  'otomatik kullanıcı / rol / admin yazma',
]);

export const COPILOT_DEMAND_INTAKE_REQUIRED_FIELDS = Object.freeze([
  'organization',
  'serviceType',
  'location',
  'headcount',
  'direction',
  'dateOrFrequency',
  'consentSignal',
]);

export const COPILOT_DEMAND_INTAKE_OPTIONAL_FIELDS = Object.freeze([
  'requesterRole',
  'contactName',
  'contactPhone',
  'contactEmail',
  'notes',
  'routeRef',
  'shiftRef',
  'schoolName',
  'existingContractRef',
  'effectiveDate',
  'capacityTarget',
  'currentCapacity',
  'currentRouteRef',
  'changeReason',
]);

export const COPILOT_DEMAND_INTAKE_FIELD_HINTS = Object.freeze({
  organization: 'Hangi kurum / şirket / okul / organizasyon için?',
  serviceType: 'Servis tipi tam olarak nedir?',
  location: 'Başlangıç, varış veya servis bölgesi nedir?',
  headcount: 'Kaç kişi için kapasite gerekiyor?',
  direction: 'Sabah inbound mı, akşam outbound mı?',
  dateOrFrequency: 'Tek seferlik tarih mi, düzenli sıklık mı?',
  consentSignal: 'KVKK / izin sinyali var mı?',
  requesterRole: 'Talebi hangi rol başlattı?',
  contactName: 'İrtibat kişisi kim?',
  contactPhone: 'İrtibat telefonu nedir?',
  contactEmail: 'İrtibat e-postası nedir?',
  notes: 'Özel not veya kısıt var mı?',
  routeRef: 'Hangi hat / rota referansı etkileniyor?',
  shiftRef: 'Hangi vardiya referansı etkileniyor?',
  schoolName: 'Hangi okul / kampüs için?',
  existingContractRef: 'Mevcut sözleşme referansı nedir?',
  effectiveDate: 'Değişiklik ne zaman yürürlüğe girsin?',
  capacityTarget: 'Hedef kapasite nedir?',
  currentCapacity: 'Mevcut kapasite nedir?',
  currentRouteRef: 'Mevcut rota referansı nedir?',
  changeReason: 'Değişiklik nedeni nedir?',
});

export const COPILOT_DEMAND_INTAKE_SAFETY_NOTES = Object.freeze([
  'Draft only; no runtime write action.',
  'Raw PII is masked before output.',
  'No hidden background action.',
  'No production DB, no destructive query, no schema / migration.',
  'No route / service / prisma diff.',
  'Human approval is required before any write path.',
]);

export const COPILOT_DEMAND_INTAKE_SUPPORTED_DEMAND_TYPES = Object.freeze([
  Object.freeze({
    id: 'PERSONEL_SERVICE',
    title: 'Personel servis talebi',
    keywords: Object.freeze(['personel servis', 'personel servisi', 'çalışan servisi', 'personel taşıma', 'servis talebi']),
    requiredFields: Object.freeze(['organization', 'location', 'headcount', 'direction', 'dateOrFrequency', 'consentSignal']),
    optionalFields: Object.freeze(['requesterRole', 'contactName', 'contactPhone', 'contactEmail', 'notes']),
    clarifyingFields: Object.freeze(['organization', 'location', 'headcount', 'direction', 'dateOrFrequency', 'consentSignal']),
    riskNotes: Object.freeze(['Kişisel veri ve vardiya hassasiyeti var.', 'Toplu personel bilgisi KVKK-safe tutulmalıdır.']),
  }),
  Object.freeze({
    id: 'SCHOOL_SERVICE',
    title: 'Okul / öğrenci servis talebi',
    keywords: Object.freeze(['okul servisi', 'öğrenci servisi', 'öğrenci taşıma', 'veli', 'okul', 'kampüs']),
    requiredFields: Object.freeze(['organization', 'schoolName', 'location', 'headcount', 'direction', 'dateOrFrequency', 'consentSignal']),
    optionalFields: Object.freeze(['requesterRole', 'contactName', 'contactPhone', 'contactEmail', 'notes']),
    clarifyingFields: Object.freeze(['organization', 'schoolName', 'location', 'headcount', 'direction', 'dateOrFrequency', 'consentSignal']),
    riskNotes: Object.freeze(['Öğrenci / veli verisi hassastır.', 'Adres ve iletişim bilgileri maskelenmelidir.']),
  }),
  Object.freeze({
    id: 'SHIFT_BASED_SERVICE',
    title: 'Vardiya bazlı servis talebi',
    keywords: Object.freeze(['vardiya servisi', 'vardiya bazlı', 'shift', 'mesai', 'vardiya']),
    requiredFields: Object.freeze(['organization', 'shiftRef', 'location', 'headcount', 'direction', 'dateOrFrequency', 'consentSignal']),
    optionalFields: Object.freeze(['requesterRole', 'contactName', 'contactPhone', 'contactEmail', 'notes']),
    clarifyingFields: Object.freeze(['organization', 'shiftRef', 'location', 'headcount', 'direction', 'dateOrFrequency', 'consentSignal']),
    riskNotes: Object.freeze(['Vardiya zamanı ve kapasite birlikte doğrulanmalıdır.']),
  }),
  Object.freeze({
    id: 'REGULAR_ROUTE',
    title: 'Düzenli hat / rota talebi',
    keywords: Object.freeze(['düzenli hat', 'düzenli rota', 'hat talebi', 'rota talebi', 'güzergah', 'guzergah']),
    requiredFields: Object.freeze(['organization', 'routeRef', 'location', 'headcount', 'direction', 'dateOrFrequency', 'consentSignal']),
    optionalFields: Object.freeze(['requesterRole', 'contactName', 'contactPhone', 'contactEmail', 'notes']),
    clarifyingFields: Object.freeze(['organization', 'routeRef', 'location', 'headcount', 'direction', 'dateOrFrequency', 'consentSignal']),
    riskNotes: Object.freeze(['Hat / rota referansı net değilse clarifying soru gerekir.']),
  }),
  Object.freeze({
    id: 'ONE_TIME_SERVICE',
    title: 'Tek seferlik servis talebi',
    keywords: Object.freeze([
      'tek seferlik servis talebi',
      'tek seferlik',
      'bir kerelik',
      'günübirlik',
      'tek kullanım',
      'geçici ulaşım',
      'gecici ulasim',
      'one time',
    ]),
    requiredFields: Object.freeze(['organization', 'location', 'headcount', 'direction', 'dateOrFrequency', 'consentSignal']),
    optionalFields: Object.freeze(['requesterRole', 'contactName', 'contactPhone', 'contactEmail', 'notes']),
    clarifyingFields: Object.freeze(['organization', 'location', 'headcount', 'direction', 'dateOrFrequency', 'consentSignal']),
    riskNotes: Object.freeze(['Geçici taleplerde tarih/saat netliği önemlidir.']),
  }),
  Object.freeze({
    id: 'CONTRACT_ADD_ON',
    title: 'Mevcut sözleşmeye ek hat / ek vardiya talebi',
    keywords: Object.freeze(['ek hat', 'ek vardiya', 'ilave hat', 'ilave vardiya', 'mevcut sözleşme', 'sözleşmeye ek']),
    requiredFields: Object.freeze(['organization', 'existingContractRef', 'serviceType', 'headcount', 'effectiveDate', 'consentSignal']),
    optionalFields: Object.freeze(['requesterRole', 'contactName', 'contactPhone', 'contactEmail', 'notes', 'routeRef', 'shiftRef']),
    clarifyingFields: Object.freeze(['organization', 'existingContractRef', 'serviceType', 'headcount', 'effectiveDate', 'consentSignal']),
    riskNotes: Object.freeze(['Mevcut sözleşme referansı olmadan ekleme taslağı eksik kalır.']),
  }),
  Object.freeze({
    id: 'CAPACITY_INCREASE',
    title: 'Kapasite artırma talebi',
    keywords: Object.freeze(['kapasite artırma', 'kapasite artışı', 'daha büyük araç', 'ek kapasite', 'kapasite yükseltme']),
    requiredFields: Object.freeze(['organization', 'currentCapacity', 'capacityTarget', 'effectiveDate', 'consentSignal']),
    optionalFields: Object.freeze(['requesterRole', 'contactName', 'contactPhone', 'contactEmail', 'notes', 'routeRef']),
    clarifyingFields: Object.freeze(['organization', 'currentCapacity', 'capacityTarget', 'effectiveDate', 'consentSignal']),
    riskNotes: Object.freeze(['Mevcut ve hedef kapasite birlikte okunmalıdır.']),
  }),
  Object.freeze({
    id: 'ROUTE_CHANGE',
    title: 'Güzergah değişikliği talebi',
    keywords: Object.freeze([
      'güzergah değişikliği talebi',
      'güzergah değişikliği',
      'guzergah degisikligi',
      'rota değişikliği talebi',
      'rota değişikliği',
      'mevcut rotayı güncelle',
      'mevcut rotayi guncelle',
      'route change',
      'hat değişikliği',
    ]),
    requiredFields: Object.freeze(['organization', 'routeRef', 'changeReason', 'effectiveDate', 'consentSignal']),
    optionalFields: Object.freeze(['requesterRole', 'contactName', 'contactPhone', 'contactEmail', 'notes', 'currentRouteRef']),
    clarifyingFields: Object.freeze(['organization', 'routeRef', 'changeReason', 'effectiveDate', 'consentSignal']),
    riskNotes: Object.freeze(['Route change mevcut operasyonla ilişkili olduğu için rollback notu gerekir.']),
  }),
]);

export const COPILOT_DEMAND_INTAKE_ROLE_GUIDANCE = Object.freeze({
  SUPER_ADMIN: Object.freeze({
    focus: Object.freeze(['tenant-wide intake health', 'policy consistency', 'cross-tenant safety']),
    blocked: Object.freeze(['unsafe write-action', 'cross-tenant leakage']),
  }),
  COMPANY: Object.freeze({
    focus: Object.freeze(['demand summary', 'missing fields', 'schedule readiness']),
    blocked: Object.freeze(['auto-accept', 'contract execute', 'payment execute']),
  }),
  ROOM: Object.freeze({
    focus: Object.freeze(['route / vehicle readiness', 'dispatch preparation', 'capacity fit']),
    blocked: Object.freeze(['dispatch apply', 'driver/vehicle assignment', 'route apply']),
  }),
  DRIVER: Object.freeze({
    focus: Object.freeze(['visibility only', 'safe explanation', 'next safe step']),
    blocked: Object.freeze(['self execute', 'route change', 'assignment change']),
  }),
  PERSONEL: Object.freeze({
    focus: Object.freeze(['own ride / service visibility', 'support wording', 'privacy-safe status']),
    blocked: Object.freeze(['foreign data access', 'write-action', 'admin action']),
  }),
  PARENT: Object.freeze({
    focus: Object.freeze(['linked child / ride-safe visibility', 'support wording', 'privacy-safe status']),
    blocked: Object.freeze(['foreign data access', 'write-action', 'admin action']),
  }),
  SCHOOL: Object.freeze({
    focus: Object.freeze(['plan readiness', 'missing data', 'privacy-safe school scope']),
    blocked: Object.freeze(['cross-organization write', 'route apply', 'contract execute']),
  }),
  ORGANIZATION: Object.freeze({
    focus: Object.freeze(['plan readiness', 'missing data', 'privacy-safe organization scope']),
    blocked: Object.freeze(['cross-organization write', 'route apply', 'contract execute']),
  }),
});

function normalizeDemandIntakeText(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’‘`]/g, "'")
    .replace(/[“”]/g, '"')
    .toLocaleLowerCase('tr-TR')
    .replace(/[ıİ]/g, 'i')
    .replace(/[çÇ]/g, 'c')
    .replace(/[ğĞ]/g, 'g')
    .replace(/[öÖ]/g, 'o')
    .replace(/[şŞ]/g, 's')
    .replace(/[üÜ]/g, 'u')
    .replace(/[^a-z0-9\s/+\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function collectDemandIntakeText(value, seen = new Set()) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (seen.has(value)) return '';
  if (Array.isArray(value)) {
    seen.add(value);
    return value.map((item) => collectDemandIntakeText(item, seen)).filter(Boolean).join(' ');
  }
  if (typeof value === 'object') {
    seen.add(value);
    return Object.values(value).map((item) => collectDemandIntakeText(item, seen)).filter(Boolean).join(' ');
  }
  return '';
}

function isLikelyEmail(text) {
  return /[^\s@]+@[^\s@]+\.[^\s@]+/.test(String(text || ''));
}

function isLikelyPhone(text) {
  const digits = String(text || '').replace(/\D/g, '');
  return digits.length >= 7;
}

function isSensitiveTokenLike(text) {
  const normalized = normalizeDemandIntakeText(text);
  return (
    normalized.includes('token') ||
    normalized.includes('secret') ||
    normalized.includes('password') ||
    normalized.includes('cookie') ||
    normalized.includes('credential') ||
    normalized.includes('tckn') ||
    normalized.includes('gps') ||
    normalized.includes('lat') ||
    normalized.includes('lng') ||
    normalized.includes('coordinate')
  );
}

function maskLocationValue(value) {
  const text = String(value ?? '').trim();
  if (!text) return '';
  if (isLikelyEmail(text) || isLikelyPhone(text) || isSensitiveTokenLike(text)) return '[REDACTED]';
  const tokens = text.split(/\s+/).filter(Boolean);
  if (tokens.length <= 3) return tokens.join(' ');
  return `${tokens.slice(0, 3).join(' ')} …`;
}

export function maskDemandIntakeSensitiveValue(value) {
  const text = String(value ?? '').trim();
  if (!text) return '';
  if (isLikelyEmail(text) || isLikelyPhone(text) || isSensitiveTokenLike(text)) return '[REDACTED]';
  if (text.length > 120) return `${text.slice(0, 120)}…`;
  return text;
}

function normalizeDirectionValue(value) {
  const text = normalizeDemandIntakeText(value);
  if (!text) return '';
  if (
    text.includes('gidis donus')
    || text.includes('getir') && (text.includes('gotur') || text.includes('aksam'))
    || text.includes('sabah') && text.includes('aksam')
  ) return 'round_trip';
  if (text.includes('inbound') || text.includes('sabah') || text.includes('giris') || text.includes('gidis')) return 'inbound';
  if (text.includes('outbound') || text.includes('aksam') || text.includes('cikis') || text.includes('donus')) return 'outbound';
  return maskDemandIntakeSensitiveValue(value);
}

function normalizeConsentSignalValue(value) {
  const text = normalizeDemandIntakeText(value);
  if (!text) return '';
  if (text.includes('var') || text.includes('present') || text.includes('ok') || text.includes('onay') || text.includes('consent')) {
    return 'kvkk-consent-present';
  }
  if (text.includes('yok') || text.includes('missing') || text.includes('belirsiz') || text.includes('unclear')) {
    return 'kvkk-consent-unclear';
  }
  return maskDemandIntakeSensitiveValue(value);
}

function normalizeNumericValue(value) {
  const text = String(value ?? '').trim();
  if (!text) return '';
  const digits = text.replace(/[^\d]/g, '');
  if (!digits) return maskDemandIntakeSensitiveValue(text);
  return String(Number.parseInt(digits, 10));
}

function normalizeSafeScheduleValue(value) {
  const text = String(value ?? '').trim();
  if (!text) return '';
  if (isLikelyEmail(text) || isSensitiveTokenLike(text)) return '[REDACTED]';
  const normalized = normalizeDemandIntakeText(text);
  const looksLikeSchedule = /\b(?:hafta|gun|saat|pazartesi|sali|carsamba|persembe|cuma|cumartesi|pazar)\b/u.test(normalized)
    || /\b\d{1,2}(?:[:.]\d{2})?\s*(?:de|da|saat)?\b/u.test(normalized)
    || /\b\d{1,2}[./-]\d{1,2}(?:[./-]\d{2,4})?\b/u.test(normalized);
  return looksLikeSchedule ? text.slice(0, 160) : maskDemandIntakeSensitiveValue(text);
}

function normalizeDemandTypeField(field, value) {
  const text = String(value ?? '').trim();
  if (!text) return '';
  const normalized = normalizeDemandIntakeText(text);
  if (field === 'serviceType' || field === 'demandType') return text.toUpperCase();
  if (field === 'organization' || field === 'schoolName' || field === 'routeRef' || field === 'shiftRef' || field === 'existingContractRef' || field === 'currentRouteRef') {
    return maskDemandIntakeSensitiveValue(text);
  }
  if (field === 'location' || field === 'origin' || field === 'destination' || field === 'routeArea') {
    return maskLocationValue(text);
  }
  if (field === 'direction') return normalizeDirectionValue(text);
  if (field === 'consentSignal') return normalizeConsentSignalValue(text);
  if (field === 'headcount' || field === 'currentCapacity' || field === 'capacityTarget') return normalizeNumericValue(text);
  if (field === 'contactName' || field === 'contactPhone' || field === 'contactEmail' || field === 'requesterRole') return '[REDACTED]';
  if (field === 'dateOrFrequency' || field === 'effectiveDate' || field === 'notes') return normalizeSafeScheduleValue(text);
  if (field === 'changeReason') return maskDemandIntakeSensitiveValue(text);
  if (normalized.includes('phone') || normalized.includes('email') || normalized.includes('token') || normalized.includes('secret') || normalized.includes('password') || normalized.includes('cookie')) {
    return '[REDACTED]';
  }
  return maskDemandIntakeSensitiveValue(text);
}

export function normalizeDemandIntakeField(field, value) {
  return normalizeDemandTypeField(field, value);
}

function normalizeTypedText(value) {
  return normalizeDemandIntakeText(value).replace(/[^a-z0-9\s/]+/g, ' ');
}

function scoreDemandType(text, demandType) {
  const normalized = normalizeTypedText(text);
  let score = 0;
  for (const keyword of demandType.keywords) {
    const needle = normalizeTypedText(keyword);
    if (!needle) continue;
    if (normalized.includes(needle)) score += 3;
    else if (needle.split(' ').some((part) => part && normalized.includes(part))) score += 1;
  }
  if (normalized.includes(normalizeTypedText(demandType.id))) score += 2;
  return score;
}

function resolveDemandTypeDefinition(input) {
  const explicit = normalizeTypedText(input);
  const direct = COPILOT_DEMAND_INTAKE_SUPPORTED_DEMAND_TYPES.find((type) => normalizeTypedText(type.id) === explicit || normalizeTypedText(type.title) === explicit);
  if (direct) return direct;

  const text = collectDemandIntakeText(input);
  let best = null;
  let bestScore = 0;
  for (const demandType of COPILOT_DEMAND_INTAKE_SUPPORTED_DEMAND_TYPES) {
    const score = scoreDemandType(text, demandType);
    if (score > bestScore) {
      best = demandType;
      bestScore = score;
    }
  }
  return best;
}

function computeIntentType(text) {
  const normalized = normalizeTypedText(text);
  if (!normalized) return 'UNCLASSIFIED';
  if (normalized.includes('netlestir') || normalized.includes('eksik') || normalized.includes('sor') || normalized.includes('hangi') || normalized.includes('var mi') || normalized.includes('clarify')) {
    return 'CLARIFYING';
  }
  if (normalized.includes('taslak') || normalized.includes('hazirla') || normalized.includes('ozet') || normalized.includes('draft')) {
    return 'DRAFT_ONLY';
  }
  return 'INTAKE_REQUEST';
}

function getRequiredFieldsForDemandType(demandTypeId) {
  const definition = COPILOT_DEMAND_INTAKE_SUPPORTED_DEMAND_TYPES.find((item) => item.id === demandTypeId);
  return definition ? [...definition.requiredFields] : [...COPILOT_DEMAND_INTAKE_REQUIRED_FIELDS];
}

function getOptionalFieldsForDemandType(demandTypeId) {
  const definition = COPILOT_DEMAND_INTAKE_SUPPORTED_DEMAND_TYPES.find((item) => item.id === demandTypeId);
  return definition ? [...definition.optionalFields] : [...COPILOT_DEMAND_INTAKE_OPTIONAL_FIELDS];
}

function parseClockValue(hour, minute = '00') {
  const h = Number(hour);
  const m = Number(minute || 0);
  if (!Number.isInteger(h) || h < 0 || h > 23 || !Number.isInteger(m) || m < 0 || m > 59) return '';
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function extractDemandWeekMask(text) {
  const normalized = normalizeDemandIntakeText(text);
  if (/\b(?:hafta ici|hafta içi)\b/u.test(normalized)
    || /\bcumartesi\b.*\b(?:calismiyoruz|çalışmıyoruz|calismaz|çalışmaz|yok|olmasin|olmasın)\b/iu.test(normalized)) {
    return 31;
  }
  if (/\b(?:her gun|her gün|gunluk|günlük)\b/u.test(normalized)) return 127;
  return 0;
}

function extractClockValues(text) {
  const values = [];
  const source = String(text || '');
  const clockPattern = /\b(\d{1,2})(?:[:.](\d{2}))?\s*(?:['’]\s*(?:de|da)|de|da|saat(?:inde)?)?\b/giu;
  for (const match of source.matchAll(clockPattern)) {
    const hour = Number(match[1]);
    const nearbyContext = source.slice(Math.max(0, match.index - 16), match.index + match[0].length + 8);
    const isAfternoonOrEvening = /(?:öğlen|oglen|akşam|aksam|gece)/iu.test(nearbyContext);
    const adjustedHour = isAfternoonOrEvening && hour > 0 && hour < 12 ? hour + 12 : hour;
    const value = parseClockValue(adjustedHour, match[2]);
    if (!value) continue;
    // Do not treat a day/month/date fragment as a clock value.
    if (adjustedHour > 23) continue;
    if (match.index > 0 && /[./-]/u.test(source[match.index - 1])) continue;
    if (match[0].length <= 2 && !/(?:sabah|aksam|akşam|öğlen|oglen|saat)/iu.test(nearbyContext)) continue;
    if (!values.includes(value)) values.push(value);
  }
  return values.slice(0, 4);
}

function extractNaturalDemandFields(text, context = {}) {
  const source = String(text || '').trim();
  const normalized = normalizeDemandIntakeText(source);
  const headcountMatch = normalized.match(/\b(\d{1,4})\s*(?:personel|kisi|calisan|ogrenci|yolcu|kisilik)\p{L}*\b/u)
    || normalized.match(/\b(?:personel|calisan|ogrenci|yolcu)\p{L}*(?:\s+sayisi)?\s*[:=]?\s*(\d{1,4})\b/u);
  const correctionHeadcountMatch = normalized.match(/\b(\d{1,4})\s*(?:kişi|kisi|personel|çalışan|calisan|kişilik|kisilik)?\s*(?:olsun|yeter|yap(?:alım|alim)|güncelle(?:yelim|yelım)?|değiştir(?:elim|elim)?|degistirelim)\b/u);
  const headcount = correctionHeadcountMatch?.[1] || (headcountMatch ? headcountMatch[1] || headcountMatch[2] : '');
  const locationMatch = source.match(/\b(?:konum(?:umuz)?|adres(?:imiz)?|bolge(?:miz)?|bölge(?:miz)?|merkez(?:imiz)?)\s*[:\-]\s*([^.!?\n]{2,96})/iu);
  const organizationMatch = source.match(/\b(?:sirket|şirket|firma|kurum|fabrika)\s*[:\-]\s*([^,.!?\n]{2,96})/iu);
  const frequency = normalized.match(/\b(hafta ici|her gun|gunluk|haftada\s+\d+\s+gun|pazartesi(?:\s*,?\s*salı)?(?:\s*,?\s*[a-z]+)*)\b/u)?.[1] || '';
  const date = source.match(/\b\d{1,2}[./-]\d{1,2}(?:[./-]\d{2,4})?\b/u)?.[0] || '';
  const clocks = extractClockValues(source);
  const weekMask = extractDemandWeekMask(source);
  const direction = /\b(?:tek yön|tek yon|sadece sabah|sadece gidiş|sadece gidis)\b/u.test(normalized)
    ? 'inbound'
    : /\b(?:sadece akşam|sadece aksam|sadece dönüş|sadece donus)\b/u.test(normalized)
      ? 'outbound'
      : normalized.includes('gidis donus')
    || normalized.includes('getirip') && normalized.includes('gotur')
    || normalized.includes('sabah') && normalized.includes('aksam')
    ? 'round_trip'
    : normalized.includes('donus') || normalized.includes('aksam')
      ? 'outbound'
      : normalized.includes('getir') || normalized.includes('sabah') || normalized.includes('gidis')
        ? 'inbound'
        : '';
  const scheduleFrequency = frequency || (weekMask === 31 ? 'hafta ici' : weekMask === 127 ? 'her gun' : '');
  const scheduleParts = [scheduleFrequency, date, clocks.length ? `saatler: ${clocks.join(' / ')}` : ''].filter(Boolean);

  return {
    organization: String(context.organization || organizationMatch?.[1] || '').trim(),
    location: String(context.location || locationMatch?.[1] || '').trim(),
    headcount: context.headcount || headcount,
    direction: context.direction || direction,
    dateOrFrequency: context.dateOrFrequency || scheduleParts.join(', '),
    scheduleNote: scheduleParts.length ? scheduleParts.join(' · ') : '',
    clocks,
    weekMask,
  };
}

function shouldResetCompanyDemandConversation(text) {
  return /\b(?:konu(?:yu)? değiştir|konu(?:yu)? degistir|başka bir talep|baska bir talep|yeni bir talep|şimdi başka|simdi baska)\b/iu.test(
    normalizeDemandIntakeText(text),
  );
}

function isCompanyDemandCancellation(text) {
  return /\b(?:taslağı|taslagi|talebi|talebimi|formu|forma)?\s*(?:iptal et|iptal|vazgeç|vazgec|sil|kapat|devam etmeyelim)\b/iu.test(
    normalizeDemandIntakeText(text),
  );
}

function hasCompanyDemandWriteIntent(text) {
  return /\b(?:kaydet|gönder|gonder|uygula|hemen oluştur|hemen olustur|talebi oluştur|talebi olustur|rfq|teklif gönder|teklif gonder|sözleşme|sozlesme|sevkiyat|ata)\b/iu.test(
    normalizeDemandIntakeText(text),
  );
}

export const COMPANY_DEMAND_FORM_PREP_VERSION = 'M19-COMPANY-DEMAND-FORM-PREP-01';

export function extractDemandIntakeFieldsFromText({ text = '', priorMessages = [], ...context } = {}) {
  const currentText = String(text || '').trim();
  const prior = (Array.isArray(priorMessages) ? priorMessages : [])
    .slice(-8)
    .map((item) => typeof item === 'string' ? item : item?.text || item?.content || '')
    .filter(Boolean);
  const sourceMessages = shouldResetCompanyDemandConversation(currentText) ? [] : prior;
  const source = [...sourceMessages, currentText].filter(Boolean).join(' ').trim();
  const priorFields = extractNaturalDemandFields(sourceMessages.join(' '), context);
  const currentFields = extractNaturalDemandFields(currentText, context);
  const currentNormalized = normalizeDemandIntakeText(currentText);
  const currentHasSchedule = Boolean(currentFields.dateOrFrequency || currentFields.clocks.length || currentFields.weekMask);
  const currentHasDirection = Boolean(currentFields.direction);
  const currentHasHeadcount = Boolean(currentFields.headcount);
  const currentHasLocation = Boolean(currentFields.location);
  const currentHasOrganization = Boolean(currentFields.organization);
  const combinedFields = extractNaturalDemandFields(source, context);
  return Object.freeze({
    ...combinedFields,
    organization: currentHasOrganization ? currentFields.organization : priorFields.organization || combinedFields.organization,
    location: currentHasLocation ? currentFields.location : priorFields.location || combinedFields.location,
    headcount: currentHasHeadcount ? currentFields.headcount : priorFields.headcount || combinedFields.headcount,
    direction: currentHasDirection ? currentFields.direction : priorFields.direction || combinedFields.direction,
    dateOrFrequency: currentHasSchedule ? currentFields.dateOrFrequency : priorFields.dateOrFrequency || combinedFields.dateOrFrequency,
    scheduleNote: currentHasSchedule ? currentFields.scheduleNote : priorFields.scheduleNote || combinedFields.scheduleNote,
    clocks: currentHasSchedule ? currentFields.clocks : priorFields.clocks,
    weekMask: currentHasSchedule ? currentFields.weekMask : priorFields.weekMask,
    correctionDetected: currentHasHeadcount || currentHasDirection || currentHasSchedule || currentHasLocation || currentHasOrganization,
    topicReset: shouldResetCompanyDemandConversation(currentText),
    currentText: currentNormalized,
    sourceText: source,
  });
}

function hasCompanyDemandCue(text, demandType) {
  const normalized = normalizeTypedText(text);
  return Boolean(demandType)
    || /\b(?:servis|personel|calisan|fabrika|tasima|tasimacilik|vardiya|guzergah|rota|kapasite|formu|talep)\b/u.test(normalized);
}

function explicitCompanyFormHandoff(text) {
  return /\b(?:formu\s+ac|formu\s+goster|forma\s+aktar|mevcut\s+forma|formdan\s+devam|taslagi\s+forma|taslagi\s+goster)\b/iu.test(normalizeDemandIntakeText(text));
}

export function buildCompanyDemandFormPrep({
  user = null,
  text = '',
  priorMessages = [],
  screenContext = null,
  ...context
} = {}) {
  const role = String(user?.role || context.role || '').toUpperCase();
  const companyId = Number(user?.companyId || context.authorizedCompanyId || 0);
  if (role !== 'COMPANY' || !Number.isInteger(companyId) || companyId <= 0) return null;

  const currentText = String(text || '').trim();
  if (isCompanyDemandCancellation(currentText)) {
    return Object.freeze({
      version: COMPANY_DEMAND_FORM_PREP_VERSION,
      draftOnly: true,
      noWriteAction: true,
      cancelled: true,
      writeIntentDetected: false,
      role: 'COMPANY',
      companyKind: String(user?.companyKind || screenContext?.companyKind || ''),
      demandType: 'UNCLASSIFIED',
      demandTypeLabel: 'Talep taslağı',
      intentType: 'CANCELLED',
      confidence: 1,
      collectedFields: Object.freeze({}),
      missingFields: Object.freeze([]),
      clarifyingQuestions: Object.freeze([]),
      draftSummary: 'Talep taslağı iptal edildi; kayıt veya gönderim yapılmadı.',
      safetyNotes: COPILOT_DEMAND_INTAKE_SAFETY_NOTES,
      privacySummary: 'PII masked, raw secret exposure blocked',
      nextSafeStep: 'Yeni bir talep başlatmak istersen yalnızca yeni bilgileri yazabilirsin.',
      formHandoff: Object.freeze({
        available: false,
        actionKind: 'OPEN_COMPANY_DEMAND_FORM',
        label: 'Mevcut talep formunu aç',
        routeKey: 'COMPANY_WORKFLOW',
        reason: 'İptal edilen taslak forma aktarılmadı.',
        draftOnly: true,
        noWriteAction: true,
        prefill: Object.freeze({}),
      }),
      authorizedScope: Object.freeze({ role: 'COMPANY', companyId }),
    });
  }

  const extracted = extractDemandIntakeFieldsFromText({ text, priorMessages, ...context });
  const detection = detectDemandIntakeIntent(extracted.sourceText);
  if (!hasCompanyDemandCue(extracted.sourceText, detection.demandType === 'UNCLASSIFIED' ? null : detection.demandType)) return null;

  const draft = buildDemandIntakeDraft({
    ...context,
    text: extracted.sourceText,
    role: 'COMPANY',
    requesterRole: 'COMPANY',
    organization: 'Yetkili şirket',
    location: extracted.location,
    headcount: extracted.headcount,
    direction: extracted.direction,
    dateOrFrequency: extracted.dateOrFrequency,
    notes: extracted.scheduleNote,
  });
  const handoffAllowed = explicitCompanyFormHandoff(currentText);
  const writeIntentDetected = hasCompanyDemandWriteIntent(currentText);
  const formPrefill = Object.freeze({
    location: draft.collectedFields.location || '',
    headcount: draft.collectedFields.headcount || '',
    direction: draft.collectedFields.direction || '',
    dateOrFrequency: draft.collectedFields.dateOrFrequency || '',
    note: extracted.scheduleNote || '',
    clocks: Array.isArray(extracted.clocks) ? extracted.clocks.slice(0, 4) : [],
    weekMask: Number.isInteger(extracted.weekMask) && extracted.weekMask >= 1 && extracted.weekMask <= 127
      ? extracted.weekMask
      : null,
  });
  const formHandoff = Object.freeze({
    available: handoffAllowed,
    actionKind: 'OPEN_COMPANY_DEMAND_FORM',
    label: 'Mevcut talep formunu aç',
    routeKey: 'COMPANY_WORKFLOW',
    reason: 'Taslak yalnızca mevcut yetkili planlama formuna taşınacak; kayıt veya gönderim yapılmayacak.',
    draftOnly: true,
    noWriteAction: true,
    writeIntentDetected,
    prefill: formPrefill,
  });

  return Object.freeze({
    version: COMPANY_DEMAND_FORM_PREP_VERSION,
    draftOnly: true,
    noWriteAction: true,
    role: 'COMPANY',
    companyKind: String(user?.companyKind || screenContext?.companyKind || ''),
    demandType: draft.demandType,
    demandTypeLabel: draft.demandTypeLabel,
    intentType: draft.intentType,
    confidence: draft.confidence,
    collectedFields: draft.collectedFields,
    missingFields: draft.missingFields,
    clarifyingQuestions: draft.clarifyingQuestions,
    draftSummary: draft.draftSummary,
    safetyNotes: draft.safetyNotes,
    privacySummary: draft.privacySummary,
    nextSafeStep: draft.nextSafeStep,
    writeIntentDetected,
    formHandoff,
    authorizedScope: Object.freeze({ role: 'COMPANY', companyId }),
  });
}

export function detectDemandIntakeIntent(input) {
  const sourceText = collectDemandIntakeText(input);
  const demandTypeDefinition = resolveDemandTypeDefinition(
    input?.demandType || input?.serviceType || input?.requestType || sourceText,
  );
  const intentType = computeIntentType(sourceText);
  const normalizedSource = normalizeTypedText(sourceText);
  const matchedKeywords = demandTypeDefinition
    ? demandTypeDefinition.keywords.filter((keyword) => normalizedSource.includes(normalizeTypedText(keyword)))
    : [];

  return Object.freeze({
    version: COPILOT_DEMAND_INTAKE_VERSION,
    intentType,
    demandType: demandTypeDefinition?.id || 'UNCLASSIFIED',
    demandTypeLabel: demandTypeDefinition?.title || 'Belirsiz talep',
    confidence: demandTypeDefinition ? Math.min(0.99, 0.4 + matchedKeywords.length * 0.12) : 0.2,
    sourceText,
    normalizedSource,
    matchedKeywords: Object.freeze([...matchedKeywords]),
    executionState: 'draft_only',
    approvalRequired: true,
  });
}

export function getDemandIntakeMissingFields(draft) {
  const requiredFields = Array.isArray(draft?.requiredFields) ? draft.requiredFields : [];
  const collectedFields = draft?.collectedFields || {};
  return Object.freeze(requiredFields.filter((field) => {
    const value = collectedFields[field];
    return value === null || value === undefined || String(value).trim() === '';
  }));
}

function buildDemandIntakeSummary(draft) {
  const missing = draft.missingFields.length;
  const topMissing = missing > 0 ? `Eksik alanlar: ${draft.missingFields.join(', ')}` : 'Eksik alan yok.';
  return `${draft.demandTypeLabel} için draft-only intake hazırlandı. ${topMissing}`;
}

export function buildDemandIntakeClarifyingQuestions(draft) {
  const questionKeys = Array.isArray(draft?.missingFields) ? draft.missingFields : [];
  const questions = questionKeys.map((field) => {
    const hint = COPILOT_DEMAND_INTAKE_FIELD_HINTS[field];
    if (hint) return hint;
    return `Bu alanı netleştirir misiniz: ${field}?`;
  });
  return Object.freeze([...new Set(questions)]);
}

export function buildDemandIntakeDraft(context = {}) {
  const detection = detectDemandIntakeIntent(context);
  const demandTypeDefinition = resolveDemandTypeDefinition(
    context.demandType || context.serviceType || detection.demandType,
  );
  const requiredFields = getRequiredFieldsForDemandType(demandTypeDefinition?.id || detection.demandType);
  const optionalFields = getOptionalFieldsForDemandType(demandTypeDefinition?.id || detection.demandType);

  const collectedFields = Object.freeze({
    requesterRole: normalizeDemandTypeField('requesterRole', context.requesterRole || context.role),
    organization: normalizeDemandTypeField('organization', context.organization || context.company || context.organizationName),
    serviceType: normalizeDemandTypeField('serviceType', context.serviceType || demandTypeDefinition?.title || ''),
    location: normalizeDemandTypeField('location', context.location || context.address || context.routeArea || context.origin || context.destination),
    headcount: normalizeDemandTypeField('headcount', context.headcount || context.peopleCount || context.capacity || context.requestedCapacity),
    direction: normalizeDemandTypeField('direction', context.direction || context.flow || context.shiftDirection),
    dateOrFrequency: normalizeDemandTypeField('dateOrFrequency', context.dateOrFrequency || context.date || context.frequency || context.schedule),
    consentSignal: normalizeDemandTypeField('consentSignal', context.consentSignal || context.kvkkSignal || context.privacySignal),
    contactName: normalizeDemandTypeField('contactName', context.contactName || context.name || context.requestor),
    contactPhone: normalizeDemandTypeField('contactPhone', context.contactPhone || context.phone),
    contactEmail: normalizeDemandTypeField('contactEmail', context.contactEmail || context.email),
    notes: normalizeDemandTypeField('notes', context.notes || context.note || context.comment),
    routeRef: normalizeDemandTypeField('routeRef', context.routeRef),
    shiftRef: normalizeDemandTypeField('shiftRef', context.shiftRef),
    schoolName: normalizeDemandTypeField('schoolName', context.schoolName),
    existingContractRef: normalizeDemandTypeField('existingContractRef', context.existingContractRef || context.contractRef),
    effectiveDate: normalizeDemandTypeField('effectiveDate', context.effectiveDate || context.startDate || context.targetDate),
    capacityTarget: normalizeDemandTypeField('capacityTarget', context.capacityTarget || context.requestedCapacity),
    currentCapacity: normalizeDemandTypeField('currentCapacity', context.currentCapacity),
    currentRouteRef: normalizeDemandTypeField('currentRouteRef', context.currentRouteRef),
    changeReason: normalizeDemandTypeField('changeReason', context.changeReason || context.reason),
  });

  const draft = {
    version: COPILOT_DEMAND_INTAKE_VERSION,
    intentType: detection.intentType,
    demandType: demandTypeDefinition?.id || detection.demandType,
    demandTypeLabel: demandTypeDefinition?.title || 'Belirsiz talep',
    confidence: detection.confidence,
    executionState: 'draft_only',
    approvalRequired: true,
    sourceText: detection.sourceText,
    normalizedSource: detection.normalizedSource,
    matchedKeywords: detection.matchedKeywords,
    requiredFields: Object.freeze([...requiredFields]),
    optionalFields: Object.freeze([...optionalFields]),
    collectedFields,
  };

  const missingFields = getDemandIntakeMissingFields(draft);
  const clarifyingQuestions = buildDemandIntakeClarifyingQuestions({ missingFields });
  const safetyNotes = Object.freeze([
    ...COPILOT_DEMAND_INTAKE_SAFETY_NOTES,
    ...(demandTypeDefinition ? demandTypeDefinition.riskNotes : []),
  ]);
  const roleKey = normalizeDemandIntakeText(context.role || context.requesterRole || '');
  const roleGuidance = COPILOT_DEMAND_INTAKE_ROLE_GUIDANCE[
    Object.keys(COPILOT_DEMAND_INTAKE_ROLE_GUIDANCE).find((key) => normalizeDemandIntakeText(key) === roleKey) || ''
  ];

  const result = Object.freeze({
    ...draft,
    missingFields,
    clarifyingQuestions,
    safetyNotes,
    roleGuidance: roleGuidance || null,
    draftSummary: buildDemandIntakeSummary({
      ...draft,
      missingFields,
      demandTypeLabel: draft.demandTypeLabel,
    }),
    classificationSummary: `${draft.intentType} | ${draft.demandType}`,
    privacySummary: 'PII masked, raw secret exposure blocked',
    handoffSummary: 'COPILOT-DEMAND-TO-AGREEMENT-ROADMAP-01 | COPILOT-HUMAN-APPROVAL-01 | COPILOT-EXCEL-DEMAND-IMPORT-01',
    blockedActions: Object.freeze([...COPILOT_DEMAND_INTAKE_BLOCKED_EXECUTION_PHRASES]),
    neverAutomate: Object.freeze([...COPILOT_DEMAND_INTAKE_NEVER_AUTOMATE]),
    nextSafeStep: missingFields.length > 0
      ? 'Eksik alanları netleştir, sonra yalnız taslak olarak yeni milestonelara taşı.'
      : 'Taslak olarak gözden geçir ve gerekirse insan onaylı hazırlık hattına taşı.',
  });

  return result;
}

export function composeDemandIntakeAnswer(context = {}) {
  const draft = buildDemandIntakeDraft(context);
  return Object.freeze({
    version: COPILOT_DEMAND_INTAKE_VERSION,
    intentType: draft.intentType,
    demandType: draft.demandType,
    demandTypeLabel: draft.demandTypeLabel,
    executionState: draft.executionState,
    approvalRequired: draft.approvalRequired,
    collectedFields: draft.collectedFields,
    missingFields: draft.missingFields,
    clarifyingQuestions: draft.clarifyingQuestions,
    safetyNotes: draft.safetyNotes,
    blockedActions: draft.blockedActions,
    neverAutomate: draft.neverAutomate,
    draftSummary: draft.draftSummary,
    classificationSummary: draft.classificationSummary,
    privacySummary: draft.privacySummary,
    handoffSummary: draft.handoffSummary,
    nextSafeStep: draft.nextSafeStep,
    roleGuidance: draft.roleGuidance,
  });
}

export function listCopilotDemandIntakeTypes() {
  return Object.freeze(COPILOT_DEMAND_INTAKE_SUPPORTED_DEMAND_TYPES.map((type) => type.id));
}

export function getCopilotDemandIntakePolicy() {
  return Object.freeze({
    version: COPILOT_DEMAND_INTAKE_VERSION,
    supportedDemandTypes: COPILOT_DEMAND_INTAKE_SUPPORTED_DEMAND_TYPES,
    requiredFields: COPILOT_DEMAND_INTAKE_REQUIRED_FIELDS,
    optionalFields: COPILOT_DEMAND_INTAKE_OPTIONAL_FIELDS,
    fieldHints: COPILOT_DEMAND_INTAKE_FIELD_HINTS,
    guardRequirements: COPILOT_DEMAND_INTAKE_GUARD_REQUIREMENTS,
    publicPromise: COPILOT_DEMAND_INTAKE_PUBLIC_PROMISE,
    blockedExecutionPhrases: COPILOT_DEMAND_INTAKE_BLOCKED_EXECUTION_PHRASES,
    neverAutomate: COPILOT_DEMAND_INTAKE_NEVER_AUTOMATE,
    safetyNotes: COPILOT_DEMAND_INTAKE_SAFETY_NOTES,
    roleGuidance: COPILOT_DEMAND_INTAKE_ROLE_GUIDANCE,
  });
}

export const COPILOT_DEMAND_INTAKE_POLICY = getCopilotDemandIntakePolicy();
