import { pickTerms } from "./glossary.js";
import { button, canonicalButton, screen, semanticBlock } from "./screenCatalog.shared.js";
import { COMPANY, ROOM } from './screenCatalog.roomCompany.js';

// Copilot role/task matrix route anchors:
// /superadmin/trust-quality
// /room/offers
// /company/agreements
// /driver/today
// /personel/live
// /parent/live
// /school/operations
// /organization/operations

const SCHOOL = COMPANY.map((x) => {
  const path = x.path.replace('/company', '/school');
  const remapPaths = (items) => (Array.isArray(items) ? items.map((item) => ({
    ...item,
    path: String(item?.path || '').replace('/company', '/school'),
  })) : items);
  const base = {
    ...x,
    path,
    label: x.path === '/company' ? 'Okul Planlama' : x.path === '/company/georeview' ? 'Öğrenci Konum İncele' : x.label,
    screenMenus: remapPaths(x.screenMenus),
    nextScreens: remapPaths(x.nextScreens),
  };
  if (x.path === '/company') return {
    ...base,
    menuPurpose: 'Okul servis planını, öğrenci kapsamını ve durak hazırlığını kurmak için kullanılır.',
    forWhom: 'Okul tarafında servis planlayan yetkili kullanıcı içindir.',
    firstStep: 'Önce öğrenci ve durak konumlarının hazır olduğunu kontrol et.',
    nextStep: 'Plan hazırlandıktan sonra Vardiyalar ekranında takip et.',
  };
  if (x.path === '/company/operations') return {
    ...base,
    menuPurpose: 'Okul servis operasyon özetini, bekleyen işleri ve öğrenci/rota durumunu görmek için kullanılır.',
    forWhom: 'Okul servis operasyonunu yöneten kullanıcı içindir.',
    firstStep: 'Önce açık veya bekleyen servis işini seç.',
    nextStep: 'Gerekirse Vardiyalar veya Öğrenci Konum İncele ekranına geç.',
  };
  if (x.path === '/company/financial-operations') return {
    ...base,
    menuPurpose: 'Okul bütçe, servis maliyeti ve kârlılık önizlemelerini salt okunur görmek için kullanılır.',
    forWhom: 'Okul finansal operasyonlarını takip eden kullanıcı içindir.',
    firstStep: 'Önce okul bütçesi, servis maliyeti veya kârlılık önizlemesini seç.',
    nextStep: 'Gerekirse aynı okulun ilgili vardiya, sözleşme veya operasyon ekranına geç.',
  };
  if (x.path === '/company/agreements') return {
    ...base,
    menuPurpose: 'Okulun sözleşmeli servis işlerini ve bağlı vardiyaları görmek için kullanılır.',
    forWhom: 'Okulun sözleşmeli servis akışını yöneten kullanıcı içindir.',
  };
  return base;
}).concat([
  screen(2201, '/school/parents', 'Veli Erişimi', {
    menuPurpose: 'Veli tarafı için süreli link, erişim kodu ve PIN üretmek için kullanılır.',
    forWhom: 'Okul yönetimi içindir.',
    firstStep: 'Önce öğrenci seçimini yap.',
    nextStep: 'Süreyi seç ve paylaşım bilgisini kontrol et.',
    doNotDo: 'Yanlış öğrenci için erişim üretme.',
    stepByStep: ['Öğrenciyi seç.', 'Süreyi belirle.', 'Link, kod ve PIN üretip paylaşmadan önce kontrol et.'],
    commonMistakes: ['Yanlış öğrenci için erişim üretmek.'],
    doneChecklist: ['Doğru öğrenci için erişim üretildi.'],
    buttonGuides: [button('Erişim üret', 'Yeni veli erişimi üretir.', 'Yeni paylaşım gerektiğinde kullan.', 'Yeni erişim oluşur.')],
    screenMenus: [{ label: 'Öğrenci Link', path: '/school/access-links', purpose: 'Benzer paylaşım yüzeyini görmek için açılır.' }],
    simpleTerms: pickTerms(["veliErisimi", "erisimLinki"]),
  }),
]);

const ORGANIZATION = COMPANY.map((x) => {
  const remapPaths = (items) => (Array.isArray(items) ? items.map((item) => ({
    ...item,
    path: String(item?.path || '').replace('/company', '/organization'),
  })) : items);
  const mapped = {
    ...x,
    path: x.path.replace('/company', '/organization'),
    label: x.path === '/company/georeview' ? 'Lokasyon İncele' : x.label === 'Planlama Merkezi' ? 'Organizasyon Merkezi' : x.label,
    screenMenus: remapPaths(x.screenMenus),
    nextScreens: remapPaths(x.nextScreens),
  };

  if (x.path === '/company') {
    return screen(2101, '/organization', 'Gezi / Planlama Merkezi', {
      menuPurpose: 'Yeni gezi veya organizasyon işini burada kurarsın. Toplanma noktasını, plan paketini, tahmini kişi sayısını, gidilecek yerleri ve dönüş tipini burada tamamlarsın.',
      forWhom: 'Organizasyon tarafında gezi, tur veya toplu etkinlik işi kuran kullanıcı içindir.',
      firstStep: 'Önce toplanma noktasını ve gidilecek yerlerin koordinat durumunu kontrol et. Eksik koordinat varsa önce tamamla.',
      nextStep: 'Taslak plan tamam olduktan sonra ön izleme ve teklif adımına geç; takip için sonra Vardiyalar ekranını kullan.',
      doNotDo: 'Company/School planı gibi kişi-durak çözümünü zorunlu sanma veya eksik planı markete düşürmeye çalışma.',
      stepByStep: ['Toplanma noktasını kaydet.', 'Rehberi Başlat ile plan akışını aç.', 'Plan paketi, tarih ve günleri seç.', 'Tahmini kişi sayısını, gidilecek yerleri ve dönüş tipini gir.', 'Eksik koordinat varsa tamamla, sonra ön izleme ve rota sıralamayı kontrol et.', 'Plan tamamsa teklifi gönder; takip için Vardiyalar ekranına geç.'],
      commonMistakes: ['Toplanma noktasını kaydetmeden devam etmek.', 'Gidilecek yerleri eksik koordinatla bırakmak.', 'Takip ekranını yeni plan kurma ekranı sanmak.'],
      doneChecklist: ['Toplanma noktası kaydedildi.', 'Tahmini kişi sayısı girildi.', 'Gidilecek yerler ve dönüş tipi tamamlandı.', 'Teklif veya plan çıktısı üretildi.'],
      buttonGuides: [
        canonicalButton('organization:guided-plan-start', 'Rehberi Başlat', 'Gezi planlama akışını adım adım açar.', 'Yeni gezi veya organizasyon işi kuracaksan kullan.', 'Toplanma noktası → plan paketi → kişi sayısı / yerler → ön izleme akışı açılır.'),
        button('Konum kontrol et', 'Toplanma noktası ve gidilecek yerlerin konum sorunlarını düzeltmeye yardım eder.', 'Koordinat eksik veya hatalıysa kullan.', 'Eksik konumları tamamlayıp plana geri dönersin.'),
        button('Vardiyalar', 'Kurulan işin teklif ve operasyon takibine götürür.', 'Plan çıktıktan sonra kullan.', 'Vardiyalar ekranı açılır.'),
      ],
      screenMenus: [
        { label: 'Vardiyalar', path: '/organization/shifts', purpose: 'Kurulan gezi/organizasyon işinin teklif ve operasyon takibini yapmak için açılır.' },
        { label: 'Lokasyon İncele', path: '/organization/georeview', purpose: 'Konum sorunu olan kayıtları düzeltmek için açılır.' },
        { label: 'Copilot', path: '/organization/copilot', purpose: 'Takıldığında organization rehberi almak için açılır.' },
      ],
      simpleTerms: pickTerms(['teklif', 'atama']),
    });
  }

  if (x.path === '/company/shifts') {
    return screen(2102, '/organization/shifts', 'Vardiyalar', {
      menuPurpose: 'Bu ekranın ana işi takip etmektir. Burada açılmış gezi/organizasyon işlerini, teklifleri ve operasyon durumunu izlersin.',
      forWhom: 'Organizasyon tarafında oluşturulmuş işi takip eden kullanıcı içindir.',
      firstStep: 'Önce doğru planı veya takip sekmesini seç.',
      nextStep: "Yeni gezi kuracaksan Gezi / Planlama Merkezi'ne dön; mevcut işin takibini burada sürdür.",
      doNotDo: 'Vardiyalar ekranını yeni gezi planı kurmanın ana yeri sanma veya plan eksikse burada düzeltmeye çalışma.',
      stepByStep: ["Takip edeceğin işi seç.", "Market, Bekleyen veya Liste bölümünde durumu oku.", "Gerekirse önizleme, teklif detayı veya rota ekranını aç.", "Plan eksikse Gezi / Planlama Merkezi'ne dön."],
      commonMistakes: ['Yeni geziyi bu ekrandan kurmaya çalışmak.', 'Eksik koordinatı takip ekranında çözmeye çalışmak.', 'Takip ekranını plan kurma ekranı sanmak.'],
      doneChecklist: ['Doğru iş seçildi.', 'Teklif ve takip durumu okundu.', 'Gerekli takip adımı açıldı.'],
      buttonGuides: [
        button('Takip', 'Gezi/organizasyon işlerini takip görünümünde açar.', 'Mevcut işlerin durumunu izlemek istediğinde kullan.', 'Market, Bekleyen ve Liste alanları görünür.'),
        button('Önizle', 'Seçili işin rota ve özet bilgisini gösterir.', 'Karar öncesi kısa kontrol gerektiğinde kullan.', 'Vardiya özeti açılır.'),
        button('Süre uzat', 'Mevcut işin süresini uzatma akışını açar.', 'Aynı iş devam edecekse kullan.', 'Uzatma alanı açılır.'),
      ],
      screenMenus: [
        { label: 'Gezi / Planlama Merkezi', path: '/organization', purpose: 'Yeni gezi veya organizasyon işi kurmak için açılır.' },
        { label: 'Lokasyon İncele', path: '/organization/georeview', purpose: 'Konum sorunu olan kayıtları düzeltmek için açılır.' },
      ],
      simpleTerms: pickTerms(['atama']),
    });
  }

  if (x.path === '/company/operations') {
    return {
      ...mapped,
      menuPurpose: 'Gezi ve organizasyon işlerinin operasyon özetini, bekleyen işleri ve sonraki adımları görmek için kullanılır.',
      forWhom: 'Organizasyon operasyonunu yöneten kullanıcı içindir.',
      firstStep: 'Önce açık veya bekleyen gezi işini seç.',
      nextStep: 'Gerekirse Vardiyalar veya Lokasyon İncele ekranına geç.',
    };
  }
  if (x.path === '/company/agreements') {
    return {
      ...mapped,
      menuPurpose: 'Organizasyon ve gezi işlerine bağlı sözleşmeleri görmek ve takip etmek için kullanılır.',
      forWhom: 'Organizasyonun sözleşmeli iş akışını yöneten kullanıcı içindir.',
    };
  }

  if (x.path === '/company/financial-operations') {
    return {
      ...mapped,
    menuPurpose: 'Organizasyon bütçe, servis maliyeti ve kârlılık önizlemelerini salt okunur görmek için kullanılır.',
      forWhom: 'Organizasyon finansal operasyonlarını takip eden kullanıcı içindir.',
      firstStep: 'Önce organizasyon bütçesi, servis maliyeti veya kârlılık önizlemesini seç.',
      nextStep: 'Gerekirse aynı organizasyonun ilgili vardiya, sözleşme veya operasyon ekranına geç.',
    };
  }

  if (x.path === '/company/copilot') {
    return screen(2105, '/organization/copilot', 'Copilot', {
      menuPurpose: 'Organizasyon ekranlarında ne yapacağını anlamadığında sade ve adım adım yardım almak için kullanılır.',
      forWhom: 'Organizasyon kullanıcısı içindir.',
      firstStep: 'Önce hangi ekran veya hangi iş hakkında konuşacağını seç.',
      nextStep: 'Gerekirse hızlı geçişle Gezi / Planlama Merkezi, Vardiyalar veya Lokasyon İncele ekranına git.',
      doNotDo: 'Company ekranı gibi kişi-durak çözümü bekleme veya organization işini company metniyle yorumlamaya çalışma.',
      stepByStep: ["Ekranı veya kaydı seç.", "Toplanma noktası, tahmini kişi sayısı, gidilecek yerler ve dönüş tipi adımlarına göre cevabı oku.", "Plan eksikse önce Gezi / Planlama Merkezi'ne dön; plan tamamsa takip için Vardiyalar'a geç."],
      commonMistakes: ['Planlama ve takip ekranlarını karıştırmak.', 'Eksik koordinatı tamamlamadan teklif göndermeye çalışmak.', 'Copilot seçili ekranı company sanmak.'],
      doneChecklist: ['Doğru rehber seçildi.', 'Gerekli ekran açıldı.', 'Sıradaki adım netleşti.'],
      buttonGuides: [
        button('Rehberi aç', 'Seçilen organization rehberini çalıştırır.', 'Yol gösterecek sade yardım istediğinde kullan.', 'Rehber sonucu görünür.'),
        button('Analiz et', 'Gelişmiş analizi çalıştırır.', 'Detaylı yorum gerektiğinde kullan.', 'Gelişmiş sonuç görünür.'),
      ],
      screenMenus: [
        { label: 'Gezi / Planlama Merkezi', path: '/organization', purpose: 'Yeni gezi veya organizasyon işi kurmak için açılır.' },
        { label: 'Vardiyalar', path: '/organization/shifts', purpose: 'İş detaylarını ve takibi görmek için açılır.' },
        { label: 'Lokasyon İncele', path: '/organization/georeview', purpose: 'Konum sorunlarını düzeltmek için açılır.' },
      ],
    });
  }

  return mapped;
}).concat([
  screen(2301, '/organization/plans', 'Yer Planları', {
    menuPurpose: 'Organizasyon yer ve plan kayıtlarını yönetmek için kullanılır.',
    forWhom: 'Organizasyon yönetimi içindir.',
    firstStep: 'Önce doğru planı seç.',
    nextStep: 'Gerekirse iş akışına dön.',
    doNotDo: 'Yanlış plan üzerinde değişiklik yapma.',
    stepByStep: ['Planı seç.', 'Detayı incele.', 'Gerekli değişikliği yap.'],
    commonMistakes: ['Yanlış planı açmak.'],
    doneChecklist: ['Doğru plan açıldı.'],
    buttonGuides: [button('Planı aç', 'Seçili planın detayını açar.', 'Detay görmek için kullan.', 'Plan detayı açılır.')],
    screenMenus: [{ label: 'Organizasyon Merkezi', path: '/organization', purpose: 'Genel özet için açılır.' }],
  }),
]);

const SHARED = [
  screen(9001, '/shared/notifications', 'Bildirimler', {
    menuPurpose: 'Kullanıcıya giden uyarıları ve sistem bildirimlerini okumak için kullanılır.',
    forWhom: 'Tüm roller içindir.',
    firstStep: 'Bildirimin türünü ve zamanını incele.',
    nextStep: 'Gerekirse loglar veya ilgili ekranı aç.',
    doNotDo: 'Bildirim ile işlem kaydını aynı şey sanma.',
    screenMenus: [
      { label: 'Loglar', path: '/shared/logs', purpose: 'İşlem kaydını karşılaştırmak için açılır.' },
      { label: 'Geri Bildirim', path: '/shared/feedback', purpose: 'Kullanıcı yorumunu ve değerlendirmeyi görmek için açılır.' },
    ],
    workflowStages: [
      { key: 'SHARED_NOTIFICATION_READ', title: 'Kaynağı oku', action: 'Bildirimin hangi olaya bağlı olduğunu incele.', doneWhen: 'Kaynak olay ayırt edilir.', ifBlocked: 'Bildirimi işlem kaydı ile karıştırma.' },
      { key: 'SHARED_NOTIFICATION_CHECK', title: 'Bağlı kaydı aç', action: 'Gerekirse log veya ilgili kayıt ekranına geç.', doneWhen: 'İlgili ekran seçilir.', ifBlocked: 'Bildirim tek başına işlem kaydı değildir.' },
      { key: 'SHARED_NOTIFICATION_NEXT', title: 'Sonraki ekranı seç', action: 'Gerekirse loglar veya geri bildirim ekranını aç.', doneWhen: 'Doğru takip ekranı belli olur.', ifBlocked: 'Uyarı, olay ve kayıt aynı şey değildir.' },
    ],
    chatQuestions: ['Bu bildirim hangi olaydan geldi?', 'Bildirim kaynağı ne?', 'Bu bilgi neden görünmüyor?', 'İlgili kaydı aç'],
    simpleTerms: pickTerms(['bildirim', 'notification']),
  }),
  screen(9002, '/shared/logs', 'Log Dışa Aktarımı', {
    menuPurpose: 'Sistem işlem kayıtlarını ve izleri görmek için kullanılır.',
    forWhom: 'Tüm roller içindir.',
    firstStep: 'Karşılaştırılacak kaydı seç.',
    nextStep: 'Gerekirse ilgili bildirim veya ekranı aç.',
    doNotDo: 'Log ile kullanıcı bildirimini karıştırma.',
    screenMenus: [
      { label: 'Bildirimler', path: '/shared/notifications', purpose: 'Kullanıcıya giden uyarıyı görmek için açılır.' },
      { label: 'Geri Bildirim', path: '/shared/feedback', purpose: 'Geri bildirimin arkasındaki işlem kaydını görmek için açılır.' },
    ],
    workflowStages: [
      { key: 'SHARED_LOGS_PICK', title: 'Kayıdı seç', action: 'Karşılaştırılacak işlem kaydını aç.', doneWhen: 'Aranan olay netleşir.', ifBlocked: 'Log ile bildirimi aynı şey sanma.' },
      { key: 'SHARED_LOGS_READ', title: 'İzleri oku', action: 'Tarih, olay ve ilgili kaydı birlikte değerlendir.', doneWhen: 'Hangi olayın ne zaman olduğu anlaşılır.', ifBlocked: 'Tek kayıt ile kesin sonuca gitme.' },
      { key: 'SHARED_LOGS_NEXT', title: 'İlgili ekrana dön', action: 'Gerekirse bildirim, geri bildirim veya bağlı iş ekranına geç.', doneWhen: 'Doğru takip ekranı belli olur.', ifBlocked: 'Log ekranı kullanıcı bildirimi değildir.' },
    ],
    chatQuestions: ['İşlem kaydını aç', 'Bu kayıt kimde?', 'Bildirim kaydıyla farkı göster', 'Filtreleri nasıl kullanırım?'],
    simpleTerms: pickTerms(['islemKaydi']),
  }),
  screen(9003, '/shared/kvkk', 'KVKK', {
    menuPurpose: 'Görünürlük sınırını ve hangi bilginin nerede göründüğünü kontrol etmek için kullanılır. KVKK sınırı rol bazlı görünürlüğü belirler.',
    forWhom: 'Tüm roller içindir.',
    firstStep: 'Bu bilgi bu rolde görünmeyebilir.',
    nextStep: 'Gerekirse KVKK panelindeki detaylı açıklamayı aç.',
    doNotDo: 'Kısıtlı bilgiyi yetkisiz kullanıcıya açma.',
    workflowStages: [
      { key: 'SHARED_KVKK_CHECK', title: 'Görünürlük sınırını kontrol et', action: 'Rol ve görünürlük sınırını birlikte oku.', doneWhen: 'Neden görünmediği anlaşılır.', ifBlocked: 'Bilgiyi zorla açmaya çalışma.' },
      { key: 'SHARED_KVKK_READ', title: 'Hangi bilgi kapalı ayır', action: 'Hangi alanın bu rolde kapalı kaldığını netleştir.', doneWhen: 'Açık / kapalı ayrımı netleşir.', ifBlocked: 'Gizli bilgiyi yetkisiz kullanıcıya önerme.' },
      { key: 'SHARED_KVKK_NEXT', title: 'Gerekirse ilgili kayda dön', action: 'Aynı kayıt için doğru ekranı veya sorumlu rolü bul.', doneWhen: 'Takip edilecek adım belli olur.', ifBlocked: 'KVKK ekranını canlı operasyon kararı sanma.' },
    ],
    chatQuestions: ['KVKK sınırını açıkla', 'Bu rolde ne görünür?', 'Erişim neden kapalı?', 'Yetkili ekrana yönlendir'],
    simpleTerms: pickTerms(['kvkk']),
  }),
  screen(9004, '/shared/feedback', 'Geri Bildirim', {
    menuPurpose: 'Bu ekran, saha geri bildirimlerini, kullanıcı yorumlarını ve değerlendirme kayıtlarını toplar. Personel, veli, sürücü, firma/okul/organizasyon ve oda geri bildirimleri burada izlenir. Açık, kritik, tekrarlayan, çözüldü ve kapandı durumları ile yıldız değerlendirme, kategori, ilgili ekran ve sorumlu rol bilgileri okunur. Açık/kritik/tekrarlayan/çözüldü/kapandı durumları kontrol edilir. Bu ekran harita veya araç seçme ekranı değildir.',
    forWhom: 'Tüm roller içindir.',
    firstStep: 'Açık veya kritik kayıtları incele.',
    nextStep: 'Sonra tekrarlayan kayıtları ve sorumlu rolü kontrol et.',
    doNotDo: 'Bu ekranı harita, araç seçme veya canlı takip ekranı sanma.',
    stepByStep: [
      'Açık veya kritik kayıt var mı.',
      'Tekrarlayan kayıtları ayır.',
      'Sorumlu rol, yıldız ve ilgili ekran bilgisini kontrol et.',
    ],
    commonMistakes: ['Harita veya araç seçme ekranı sanmak.', 'Tekrarlayan kaydı açık kayıtla karıştırmak.'],
    doneChecklist: ['Açık/kritik kayıtlar görüldü.', 'Sorumlu rol ve yıldız değerlendirme okundu.'],
    screenMenus: [
      { label: 'Bildirimler', path: '/shared/notifications', purpose: 'İlgili kullanıcı uyarısını görmek için açılır.' },
      { label: 'Loglar', path: '/shared/logs', purpose: 'Geri bildirimin arkasındaki işlem kaydını karşılaştırmak için açılır.' },
      { label: 'KVKK', path: '/shared/kvkk', purpose: 'Görünürlük sınırını kontrol etmek için açılır.' },
    ],
    workflowStages: [
      { key: 'SHARED_FEEDBACK_READ', title: 'Durum satırını oku', action: 'Açık, kritik, çözüldü veya kapandı ayrımını kontrol et.', doneWhen: 'Kayıt durumu netleşir.', ifBlocked: 'Tek rozetle kayıt kapanmış sanma.' },
      { key: 'SHARED_FEEDBACK_OWNER', title: 'Sorumlu rolü ayır', action: 'Hangi rolün bakması gerektiğini ve yıldız/kategori bilgisini oku.', doneWhen: 'Sorumlu ve etki netleşir.', ifBlocked: 'Yetkisiz yönetim aksiyonu önermeden sadece rolü göster.' },
      { key: 'SHARED_FEEDBACK_NEXT', title: 'Bağlı ekrana geç', action: 'Gerekirse bildirim, log veya KVKK ekranına git.', doneWhen: 'Takip edilecek ekran belli olur.', ifBlocked: 'Harita veya araç seçme ekranı sanma.' },
    ],
    chatQuestions: ['Açık geri bildirimi göster', 'Sorumlu rolü göster', 'Bu kayıt ne durumda?', 'Kritik geri bildirimleri sırala'],
    simpleTerms: pickTerms(['geriBildirim', 'degerlendirme']),
  }),
];

function roleLabelForKey(key) {
  if (key === 'ROOM') return 'Turizm/Taşımacılık Firması';
  if (key === 'COMPANY') return 'Hizmet Alan Firma';
  if (key === 'SCHOOL') return 'Okul';
  if (key === 'ORGANIZATION') return 'Organizasyon';
  if (key === 'SUPER_ADMIN') return 'Süper Yönetici';
  return key;
}

const DRIVER = [
  screen(3101, '/driver/today', 'Bugün', {
    menuPurpose: 'Sürücünün bugün ne yapacağını sade şekilde görmek için kullanılır.',
    forWhom: 'Sürücü içindir.',
    firstStep: 'Önce bugün için atanmış işi kontrol et.',
    nextStep: 'Gerekirse rota veya harita ekranına geç.',
    doNotDo: 'Bugün ekranını görmeden yola çıkma.',
    stepByStep: ['Bugünkü işi oku.', 'Saat ve görev durumunu kontrol et.', 'Gerekirse rota ekranına geç.'],
    commonMistakes: ['Göreve bakmadan doğrudan haritaya gitmek.'],
    doneChecklist: ['Bugünkü görev okundu.', 'Sonraki adım netleşti.'],
    buttonGuides: [
      button('Rota aç', 'Bugünkü işin rota ekranını açar.', 'Nereye gideceğini görmek için kullan.', 'Rota ekranı açılır.'),
      button('Harita aç', 'Canlı konum ve harita ekranını açar.', 'Canlı konum görmek için kullan.', 'Harita ekranı açılır.'),
    ],
    screenMenus: [
      { label: 'Rota', path: '/driver/route', purpose: 'Durak sırasını görmek için açılır.' },
      { label: 'Harita', path: '/driver/map', purpose: 'Canlı konumu görmek için açılır.' },
      { label: 'Copilot', path: '/driver/copilot', purpose: 'Takıldığında yardım almak için açılır.' },
    ],
  firstControls: ['Önce bugün için atanmış görev var mı kontrol et.', 'Araç, saat ve durum alanı dolu mu kontrol et.', 'Görev yoksa boş ekranı canlı görev sanma.'],
    stuckChecks: ['Görev görünmüyorsa bugün atanmış vardiya olmayabilir.', 'Bugün ekranını rota ekranı sanma.', 'Canlı takibe geçmeden önce görev özeti okunmalı.'],
    workflowStages: [
      { key: 'DRIVER_TODAY_READ', title: 'Bugünkü görevi oku', action: 'Görev kartındaki iş, saat ve araç bilgisini kontrol et.', doneWhen: 'Nereye ve hangi araçla çıkacağını biliyorsun.', ifBlocked: 'Atama yoksa room/company tarafında sürücü bağı kontrol edilmeli.' },
      { key: 'DRIVER_TODAY_MOVE', title: 'Doğru ekrana geç', action: 'Durak sırası için Rota, canlı konum için Harita ekranına geç.', doneWhen: 'İhtiyacın olan sürücü ekranı açık.', ifBlocked: 'Yanlış ekrana geçersen eksik bilgi ararsın.' },
    ],
    nextScreens: [
      { label: 'Rota', path: '/driver/route', reason: 'Durak sırası ve bir sonraki durak için.' },
      { label: 'Harita', path: '/driver/map', reason: 'Canlı konum, tahmini varış süresi ve sesli destek için.' },
    ],
    dataRules: ['Bugün ekranı görev özetidir; canlı haritanın yerine geçmez.', 'Bugün boşsa sürücüye atanmış aktif vardiya olmayabilir.', 'Araç veya saat bilgisi eksikse room/company tarafında atama bağı kontrol edilmelidir.'],
    chatQuestions: ['Ne yapayım?', 'Bugünkü görevleri göster', 'Rota ne durumda?', 'Bildirimleri göster', 'PIN/GPS sınırı nedir?', 'Sürücünün telefon GPS’i devrede mi?'],
    fieldGuides: [
      { label: 'Görev', meaning: 'Bugün yapacağın işin özet başlığıdır.' },
      { label: 'Araç', meaning: 'Göreve bağlı araç bilgisidir.', risk: 'Boşsa atama eksik olabilir.' },
      { label: 'Saat', meaning: 'İşe çıkış veya başlangıç zamanını gösterir.', risk: 'Eksikse sürücü hazırlığı net değildir.' },
      { label: 'Durum', meaning: 'Bugünkü görevin hangi aşamada olduğunu gösterir.' },
    ],
    badgeGuides: [
      { label: 'ACTIVE', meaning: 'Görev bugün aktif ilerliyor olabilir.' },
      { label: 'APPROVED', meaning: 'Görev onaylıdır fakat sürücü açısından detay yine okunmalıdır.' },
      { label: 'YOK', meaning: 'Bugün atanmış görev görünmüyor olabilir.', actionHint: 'Room/company tarafında sürücü atamasını kontrol et.' },
    ],
    rowReadHint: 'Önce görev ve araç bilgisini oku. Sonra saat ve durum alanıyla bugün ne yapacağını netleştir. Eksik alan varsa rota veya haritaya geçmeden önce atama tarafını kontrol et.',
    semanticBlocks: [
      semanticBlock({
        semanticId: 'product:driver-today:assignment-block',
        blockKey: 'driver-today:assignment-block',
        label: 'Bugünkü Görev ve Atama',
        order: 1,
        controlSemanticIds: ['driver-today:route', 'driver-today:map'],
      }),
    ],
  }),
  screen(3102, '/driver/route', 'Rota', {
    menuPurpose: 'Durak sırasını ve rota akışını görmek için kullanılır.',
    forWhom: 'Sürücü içindir.',
    firstStep: 'Önce sıradaki durağı kontrol et.',
    nextStep: 'Gerekirse harita ekranına geç.',
    doNotDo: 'Sıradaki durağı okumadan yola devam etme.',
    stepByStep: ['Durakları sırayla oku.', 'Sıradaki durağı netleştir.', 'Gerekirse haritaya geç.'],
    commonMistakes: ['Yanlış durağı sıradaki sanmak.'],
    doneChecklist: ['Sıradaki durak netleşti.'],
    buttonGuides: [button('Harita aç', 'Rota için haritayı açar.', 'Yol ve konum görmek için kullan.', 'Harita ekranı açılır.')],
    screenMenus: [{ label: 'Bugün', path: '/driver/today', purpose: 'Görev özetine dönmek için açılır.' }],
    semanticBlocks: [
      semanticBlock({
        semanticId: 'product:driver-route:route-block',
        blockKey: 'driver-route:route-block',
        label: 'Rota ve Sıradaki Durak',
        order: 1,
        controlSemanticIds: ['driver-route:map'],
      }),
    ],
  }),
  screen(3103, '/driver/map', 'Harita', {
    menuPurpose: 'Sürücünün canlı konumunu ve işi harita üzerinde görmek için kullanılır.',
    forWhom: 'Sürücü içindir.',
    firstStep: 'Önce konumun güncel görünüp görünmediğine bak.',
    nextStep: 'Sorun varsa Copilot rehberine geç.',
    doNotDo: 'Eski konumu canlı sanma.',
    stepByStep: ['Harita açıldı mı kontrol et.', 'Konum güncelliğine bak.', 'Sorun varsa yardım aç.'],
    commonMistakes: ['Eski konumu yeni sanmak.'],
    doneChecklist: ['Konum kontrol edildi.'],
    buttonGuides: [
      button('Yenile', 'Harita ve görev verisini yeniden yükler.', 'Bilgi eski kaldıysa kullan.', 'Araç, durak ve rota özeti tekrar çekilir.'),
      button('Sonraki Durağa Navigasyon', 'Sıradaki durak için dış navigasyonu açar.', 'Sıradaki durağa gitmek istediğinde kullan.', 'Telefon navigasyonu sıradaki durağa göre açılır.'),
      button('Tam Rotayı Dış Navigasyonda Aç', 'Tüm durakları dış navigasyonda açar.', 'Mini önizleme yerine tam yol tarifi istediğinde kullan.', 'Harici navigasyon tam rota ile açılır.'),
      button('Yardım aç', 'Konum görünmüyorsa rehber ekranını açar.', 'Takıldığında kullan.', 'Copilot ekranı açılır.'),
    ],
    screenMenus: [{ label: 'Copilot', path: '/driver/copilot', purpose: 'Konum sorularında rehber almak için açılır.' }],
    simpleTerms: pickTerms(['telefonGps', 'cihazGps', 'konumKaynagi']),
    dataRules: ['Sıradaki durak, mesafe ve tahmini varış süresi hareket ettikçe değişmelidir; sabit kalıyorsa rota yenilenmiyor olabilir.', 'Ekran kapanınca canlılık düşüyorsa background location zinciri kontrol edilmelidir.', 'Auto reached durak yakınlığına ve aktif görev bağlamına göre çalışır; yalnız haritaya bakarak anlaşılmaz.', 'Sesli destek operasyonu yönlendirmek içindir; yalnız konuşması değil doğru anda konuşması önemlidir.'],
    fieldGuides: [
      { label: 'Son konum bilgisi', meaning: 'Konum bilgisinin en son ne zaman geldiğini gösterir.', risk: 'Eskiyse canlılık yanıltıcı olabilir.' },
      { label: 'Sıradaki Durak', meaning: 'Sıradaki hedef durağı gösterir.' },
      { label: 'Mesafe', meaning: 'Sıradaki durağa kalan yaklaşık yolu gösterir.' },
      { label: 'Tahmini varış süresi', meaning: 'Sıradaki durağa tahmini kalan süredir.', risk: 'Sabit kalıyorsa rota yenilenmiyor olabilir.' },
      { label: 'Alınacak Yolcu', meaning: 'Sıradaki durakta alınması beklenen yolcu sayısıdır.' },
    ],
    badgeGuides: [
      { label: 'ONLINE', meaning: 'Canlı GPS akışı geliyor.' },
      { label: 'OFFLINE', meaning: 'Canlı GPS akışı görünmüyor olabilir.', actionHint: 'İzin, bağlantı ve background GPS zincirini kontrol et.' },
      { label: 'ACTIVE', meaning: 'Görev aktif ilerliyor.' },
      { label: 'REACHED', meaning: 'Durak ulaşıldı olarak işaretlenmiş olabilir.' },
    ],
    firstControls: ['Önce konum güncel mi bak.', 'Sıradaki durak, mesafe ve tahmini varış süresi değişiyor mu kontrol et.', 'Ekran kapanınca canlılık sürüyor mu test et.'],
    stuckChecks: ['Harita var ama konum akmıyorsa background GPS izni veya yayın zinciri düşmüş olabilir.', 'Tahmini varış süresi sabit kalıyorsa rota tekrar çekilmiyor olabilir.', 'Auto reached çalışmıyorsa mesafe eşiği veya aktif görev bağını kontrol et.'],
    workflowStages: [
      { key: 'DRIVER_MAP_SIGNAL', title: 'Canlılığı doğrula', action: 'Harita açıldıktan sonra araç pininin ve son GPS zamanının hareket ettikçe değiştiğini kontrol et.', doneWhen: 'Konum akışı canlı görünüyor.', ifBlocked: 'Ekran kapanınca akış düşüyorsa background location akışını kontrol et.' },
      { key: 'DRIVER_MAP_STOP', title: 'Durak otomasyonunu izle', action: 'Sıradaki durak, mesafe ve auto reached davranışını takip et.', doneWhen: 'Durak gelince reached olur ve sonraki durak bilgisi güncellenir.', ifBlocked: 'Tahmini varış süresi veya mesafe değişmiyorsa rota refresh zincirini kontrol et.' },
      { key: 'DRIVER_MAP_VOICE', title: 'Sesli desteği doğrula', action: 'Durak yaklaşınca alınacak yolcu sayısı ve sonraki durak tahmini varış süresinin okunup okunmadığını dinle.', doneWhen: 'Sesli destek operasyonu gerçekten yönlendirir.', ifBlocked: 'Sesli destek yalnız ön planda çalışıyorsa cihaz güç yönetimini ve speech akışını kontrol et.' },
    ],
    nextScreens: [
      { label: 'Bugün', path: '/driver/today', reason: 'Görev özetine dönmek için.' },
      { label: 'Copilot', path: '/driver/copilot', reason: 'Canlılık veya tahmini varış süresi sorununu adım adım teşhis etmek için.' },
    ],
    chatQuestions: ['Konum neden güncellenmiyor?', 'Önce neyi kontrol edeyim?', 'Auto reached neden olmuyor?', 'Sesli destek ne zaman konuşur?'],
  }),
  screen(3104, '/driver/checkin', 'Check-in', {
    menuPurpose: 'Sürücünün check-in veya doğrulama tarafını görmek için kullanılır.',
    forWhom: 'Sürücü içindir.',
    firstStep: 'Önce hangi doğrulama adımında olduğunu kontrol et.',
    nextStep: 'Gerekirse Bugün ekranına dön.',
    doNotDo: 'Check-in yapılınca tüm görevin bittiğini sanma.',
    stepByStep: ['Kayıdı aç.', 'Check-in durumunu oku.', 'Gerekirse görev ekranına dön.'],
    commonMistakes: ['Check-in ile görevin tamamını karıştırmak.'],
    doneChecklist: ['Check-in anlamı netleşti.'],
    buttonGuides: [button('Yardım aç', 'Check-in ne demek sorusuna sade yardım açar.', 'Takıldığında kullan.', 'Copilot ekranı açılır.')],
    screenMenus: [{ label: 'Bugün', path: '/driver/today', purpose: 'Görev özetine dönmek için açılır.' }],
    simpleTerms: pickTerms(['checkin']),
  }),
  screen(3106, '/driver/change-pin', 'PIN Değiştir', {
    menuPurpose: 'Sürücünün kullanıcı kodu, PIN veya ilk şifre değiştirme akışını yönetmek için kullanılır.',
    forWhom: 'Sürücü içindir.',
    firstStep: 'Önce mevcut PIN veya ilk şifreyi doğrula.',
    nextStep: 'Sonra yeni PIN belirle ve girişini yenile.',
    doNotDo: 'PIN bilgisini başka biriyle paylaşma.',
    stepByStep: ['Mevcut PIN veya ilk şifreyi doğrula.', 'Yeni PIN belirle.', 'Gerekirse tekrar giriş yap.'],
    commonMistakes: ['Eski PIN ile yeni PIN’i karıştırmak.', 'Başkasının hesabında işlem yapmak.'],
    doneChecklist: ['PIN değişikliği tamamlandı.', 'Yeni giriş doğrulandı.'],
    buttonGuides: [button("PIN'i Kaydet", 'Yeni PIN değişikliğini yetkili sürücü hesabına kaydeder.', 'Eski PIN doğrulandıktan ve yeni PIN iki kez eşleştiğinde kullan.', 'Başarı veya anlaşılır doğrulama hatası görünür; yeni PIN ekranda gösterilmez.')],
    screenMenus: [{ label: 'Bugün', path: '/driver/today', purpose: 'Göreve dönmek için açılır.' }],
    chatQuestions: ['PIN değişikliğini nasıl tamamlarım?', 'Eski PIN yanlışsa ne olur?', 'Yeni PIN ile tekrar nasıl giriş yaparım?', 'PIN veya cihaz bilgimi paylaşmalı mıyım?'],
    simpleTerms: pickTerms(['pin', 'ilkSifre']),
  }),
  screen(3105, '/driver/copilot', 'Copilot', {
    menuPurpose: 'Sürücünün ekranda ne yapacağını anlaması için sade yardım verir.',
    forWhom: 'Sürücü içindir.',
    firstStep: 'Önce hangi ekranı anlamak istediğini seç.',
    nextStep: 'Gerekirse ilgili ekrana hızlı geçiş kullan.',
    doNotDo: 'Görev ekranını görmeden genel yorumla yetinme.',
    stepByStep: ['Ekranı seç.', 'Rehberi aç.', 'Sonucu uygula.'],
    commonMistakes: ['Yanlış ekranı seçmek.'],
    doneChecklist: ['İlgili ekran rehberi açıldı.'],
    buttonGuides: [button('Rehberi aç', 'Ekran rehberini çalıştırır.', 'Ne yapacağını bilmiyorsan kullan.', 'Sade yardım görünür.')],
    firstControls: ['Önce hangi ekran veya kayıt hakkında konuşacağını seç.', 'Seçili vardiya/araç bağlamı varsa doğru geldi mi kontrol et.', 'Kısa soru yerine bağlamı söyleyen soru sor.'],
    stuckChecks: ['Yanlış ekran seçiliyse cevap genel kalır.', 'Seçili kayıt yoksa copilot yalnız ekran seviyesinde yanıt verir.', 'Kısa takip sorularında önceki bağlamı korumak için aynı sohbeti sürdür.'],
    workflowStages: [
      { key: 'COPILOT_SCOPE', title: 'Bağlamı netleştir', action: 'Önce ekranı ve varsa seçili kaydı doğrula.', doneWhen: 'Copilot üstünde doğru ekran ve seçili kayıt görünür.', ifBlocked: 'Yanlış scope varsa ilgili ekrana dönüp kaydı yeniden seç.' },
      { key: 'COPILOT_ASK', title: 'Doğru soru tipini sor', action: 'Önce neyi kontrol edeyim, kontrol listesi ver, sık hata ne, hangi ekrana geçeyim gibi sorular kullan.', doneWhen: 'Cevap operasyonel ve adım adım gelir.', ifBlocked: 'Soru çok genelse daha spesifik ekran veya kayıt belirt.' },
      { key: 'COPILOT_APPLY', title: 'Cevabı ekrana uygula', action: 'Quick action veya önerilen ekran geçişini aç.', doneWhen: 'Konuşma ekranda bir sonraki adıma dönüşür.', ifBlocked: 'Yalnız sohbet edip ekrana dönmüyorsan değer üretemez.' },
    ],
    nextScreens: [
      { label: 'Bugün', path: '/driver/today', reason: 'Görev özetine dönmek için.' },
      { label: 'Harita', path: '/driver/map', reason: 'Canlılık, tahmini varış süresi ve rota takibi için.' },
      { label: 'Rota', path: '/driver/route', reason: 'Durak sırasını görmek için.' },
    ],
    chatQuestions: ['Bu ekranda önce neyi kontrol edeyim?', 'Kontrol listesi ver', 'Sık hata ne?', 'Hangi ekrana geçeyim?'],
  }),
  ...SHARED,
];

const PERSONEL = [
  screen(4101, '/personel/live', 'Canlı', {
    menuPurpose: 'Servisin canlı durumunu görmek için kullanılır.',
    forWhom: 'Personel içindir.',
    firstStep: 'Önce konum ve durum bilgisini oku.',
    nextStep: 'Gerekirse Servisim ekranına geç.',
    doNotDo: 'Eski bilgiyi canlı sanma.',
    stepByStep: ['Canlı bilgiyi oku.', 'Konum güncel mi bak.', 'Gerekirse diğer ekrana geç.'],
    commonMistakes: ['Eski bilgiye göre hareket etmek.'],
    doneChecklist: ['Canlı durum okundu.'],
    buttonGuides: [button('Servisimi aç', 'Kendi servis detayını açar.', 'Daha fazla bilgi gerektiğinde kullan.', 'Servisim ekranı açılır.')],
    screenMenus: [{ label: 'Servisim', path: '/personel/my', purpose: 'Kendi servis detayın için açılır.' }, { label: 'Copilot', path: '/personel/copilot', purpose: 'Takıldığında yardım için açılır.' }],
    chatQuestions: ['Servis durumunu göster', 'Servisim nerede?', 'Bildirim kaynağı ne?', 'Biniş değişikliği var mı?'],
  }),
  screen(4102, '/personel/my', 'Servisim', {
    menuPurpose: 'Kendi servis bilgini görmek için kullanılır.',
    forWhom: 'Personel içindir.',
    firstStep: 'Önce hangi servise bağlı olduğunu kontrol et.',
    nextStep: 'Gerekirse canlı ekrana dön.',
    doNotDo: 'Başka kişiye ait bilgi bekleme.',
    stepByStep: ['Kayıt bilgisini oku.', 'Araç ve durum bilgisini kontrol et.', 'Gerekirse canlı ekrana dön.'],
    commonMistakes: ['Bu ekranı canlı takip ekranı sanmak.'],
    doneChecklist: ['Kendi servis bilgisi okundu.'],
    buttonGuides: [button('Canlı aç', 'Canlı takip ekranına döner.', 'Konum görmek istediğinde kullan.', 'Canlı ekran açılır.')],
    screenMenus: [{ label: 'Canlı', path: '/personel/live', purpose: 'Canlı duruma dönmek için açılır.' }, { label: 'Copilot', path: '/personel/copilot', purpose: 'Rehber almak için açılır.' }],
  }),
  screen(4103, '/personel/copilot', 'Copilot', {
    menuPurpose: 'Personel kullanıcısına çok sade ekran yardımı verir.',
    forWhom: 'Personel içindir.',
    firstStep: 'Önce anlamak istediğin ekranı seç.',
    nextStep: 'Gerekirse ilgili ekrana git.',
    doNotDo: 'Yanlış ekrana göre yardım alma.',
    stepByStep: ['Ekranı seç.', 'Rehberi aç.', 'Yönlendirmeyi uygula.'],
    commonMistakes: ['Canlı ile Servisim ekranını karıştırmak.'],
    doneChecklist: ['Doğru yardım açıldı.'],
    buttonGuides: [button('Rehberi aç', 'Sade ekran yardımını çalıştırır.', 'Takıldığında kullan.', 'Yardım sonucu görünür.')],
  }),
  ...SHARED,
];

const PARENT = [
  screen(5101, '/parent/live', 'Canlı', {
    menuPurpose: 'Çocuğun canlı durumunu ve yol bilgisini görmek için kullanılır.',
    forWhom: 'Veli içindir.',
    firstStep: 'Önce canlı bilgi ve zaman bilgisini oku.',
    nextStep: 'Sorun varsa yardım ekranına geç.',
    doNotDo: 'Eski bilgiyi canlı sanma.',
    stepByStep: ['Canlı bilgiyi aç.', 'Zaman ve durum bilgisini oku.', 'Gerekirse yardım aç.'],
    commonMistakes: ['Eski canlı veriyi güncel sanmak.'],
    doneChecklist: ['Canlı bilgi okundu.'],
    buttonGuides: [button('Yardım aç', 'Bu ekranın ne anlattığını açıklar.', 'Bilginin ne olduğunu anlamıyorsan kullan.', 'Copilot ekranı açılır.')],
    screenMenus: [{ label: 'Copilot', path: '/parent/copilot', purpose: 'Sade yardım almak için açılır.' }],
    chatQuestions: ['Öğrencimin servisi nerede?', 'Bu bilgi neden görünmüyor?', 'Bildirim kaynağı ne?', 'Biniş değişikliği var mı?'],
  }),
  screen(5102, '/parent/copilot', 'Copilot', {
    menuPurpose: 'Veliye canlı ekranı sade dille açıklar ve doğru yere yönlendirir.',
    forWhom: 'Veli içindir.',
    firstStep: 'Önce hangi ekranı anlamak istediğini seç.',
    nextStep: 'Sonra gerekirse canlı ekrana dön.',
    doNotDo: 'Canlı veri ile tahmini zamanı aynı şey sanma.',
    stepByStep: ['Ekranı seç.', 'Rehberi aç.', 'Gerekirse canlı ekrana dön.'],
    commonMistakes: ['Canlı ile tahmini zamanı karıştırmak.'],
    doneChecklist: ['Ekran daha anlaşılır hale geldi.'],
    buttonGuides: [button('Rehberi aç', 'Seçili ekran için sade yardım üretir.', 'Ne gördüğünü anlamıyorsan kullan.', 'Sade yardım görünür.')],
  }),
  ...SHARED,
];

const SUPER_ADMIN = [
  screen(6101, '/superadmin', 'Genel Bakış', {
    menuPurpose: 'Sistem genelini üst seviyede görmek için kullanılır.',
    forWhom: 'Super admin içindir.',
    firstStep: 'Önce hangi alana ineceğine karar ver.',
    nextStep: 'Gerekirse firma, taşımacılık firması veya kullanıcı ekranına geç.',
    doNotDo: 'Özet ekranı detay ekranı sanma.',
    stepByStep: ['Özet kartları oku.', 'İlgili yönetim ekranına geç.', 'Detayı orada incele.'],
    commonMistakes: ['Özet bilgiyi detay sanmak.'],
    doneChecklist: ['Doğru yönetim alanı seçildi.'],
    buttonGuides: [button('Alanı aç', 'Özetten ilgili yönetim alanına geçer.', 'Detaya inmek istediğinde kullan.', 'İlgili ekran açılır.')],
      screenMenus: [
        { label: 'Firmalar', path: '/superadmin/companies', purpose: 'Firma yönetimi için açılır.' },
        { label: 'Taşımacılık Firmaları', path: '/superadmin/rooms', purpose: 'Taşımacılık firması yönetimi için açılır.' },
        { label: 'Ticari Akış', path: '/superadmin/commercial-core', purpose: 'Hakediş hazırlığı, önizleme ve CSV taslağını görmek için açılır.' },
        { label: 'Güven ve Kalite', path: '/superadmin/trust-quality', purpose: 'Kanıt, taslak skor, inceleme ve denetim izini birlikte okumak için açılır.' },
        { label: 'Sefer Abi Terminali', path: '/superadmin/copilot', purpose: 'Yardım için açılır.' },
      ],
    }),
  screen(6190, '/shared/security-devices', 'Güvenilir Cihazlar', {
    menuPurpose: 'SUPER_ADMIN güvenilir cihaz, Passkey ve kurtarma durumunu yalnız kendi sistemsel yetki kapsamı içinde okumak için kullanılır.',
    forWhom: 'SUPER_ADMIN hesabının sistemsel güvenlik durumunu yöneten yetkili kullanıcı içindir.',
    firstStep: 'Önce kayıtlı cihazları ve bekleyen talep durumunu oku.',
    nextStep: 'Offline owner recovery veya TOTP kararı gerekiyorsa ilgili üretim güvenlik kapısının açık durumunu kontrol et; fiziksel grant başlatma.',
    doNotDo: 'Başka rolün günlük ticari cihaz işlemini SUPER_ADMIN adına yürütme; fiziksel owner grant veya TOTP kaldırma kapısını otomatik açma.',
    stepByStep: ['Kendi SUPER_ADMIN cihaz ve oturum durumunu kontrol et.', 'Bekleyen talep varsa kapsam, süre ve onay bağını doğrula.', 'Üretim güvenlik kapıları açıkken yalnız yetkili ekranı göster ve fiziksel işlemi operatöre bırak.'],
    commonMistakes: ['Sistemsel rolü rutin tenant yöneticisi sanmak.', 'Offline owner recovery hazırlığını üretim kabulü sanmak.', 'TOTP kararını ürün ekranından sessizce değiştirmek.'],
    doneChecklist: ['SUPER_ADMIN kapsamı görüldü.', 'Cihaz ve talep durumu okundu.', 'Açık üretim güvenlik kapıları görünür bırakıldı.'],
    buttonGuides: [button('Yenile', 'Cihaz ve bekleyen talep durumunu yeniden okur.', 'Durum eski kaldıysa kullan.', 'Güncel güvenlik durumu görünür.')],
    screenMenus: [{ label: 'Güvenilir Cihazlar', path: '/shared/security-devices', purpose: 'SUPER_ADMIN güvenlik ve cihaz durumunu okumak için açık kalır.' }],
    chatQuestions: ['Güvenilir cihazımı nereden yönetirim?', 'Offline owner recovery durumu nedir?', 'Üretim güvenlik kapısı açık mı?'],
  }),
  screen(6102, '/superadmin/companies', 'Firmalar', {
    menuPurpose: 'Firma kayıtlarını yönetmek için kullanılır.',
    forWhom: 'Super admin içindir.',
    firstStep: 'Önce doğru firmayı seç.',
    nextStep: 'Gerekirse kullanıcı veya taşımacılık firması tarafına geç.',
    doNotDo: 'Yanlış firma üzerinde değişiklik yapma.',
    stepByStep: ['Firmayı seç.', 'Detayı incele.', 'Gerekirse diğer yönetime geç.'],
    commonMistakes: ['Yanlış firmayı açmak.'],
    doneChecklist: ['Doğru firma seçildi.'],
    buttonGuides: [button('Firmayı aç', 'Firma detayını açar.', 'Detay görmek için kullan.', 'Detay alanı açılır.')],
    screenMenus: [{ label: 'Taşımacılık Firmaları', path: '/superadmin/rooms', purpose: 'Taşımacılık firması bağlantısını görmek için açılır.' }, { label: 'Kullanıcılar', path: '/superadmin/users', purpose: 'Kullanıcı bağlantısını görmek için açılır.' }],
  }),
  screen(6105, '/superadmin/rooms', 'Taşımacılık Firmaları', {
    menuPurpose: 'Taşımacılık firması kayıtlarını, bağlantılarını ve kapsama alanını yönetmek için kullanılır.',
    forWhom: 'Super admin içindir.',
    firstStep: 'Önce doğru taşımacılık firmasını seç.',
    nextStep: 'Gerekirse firmaya, kullanıcıya veya kalite ekranına geç.',
    doNotDo: 'Taşımacılık firması bağlantısını hangi firmaya ait olduğunu okumadan değiştirme.',
    stepByStep: ['Taşımacılık firmasını seç.', 'Bağlı firma ve kapsamı kontrol et.', 'Gerekirse ilişkili yönetim ekranına geç.'],
    commonMistakes: ['Yanlış taşımacılık firmasını açmak.', 'Kapsamı görmeden karar vermek.'],
    doneChecklist: ['Doğru taşımacılık firması seçildi.', 'Bağlantı bilgisi okundu.'],
    buttonGuides: [button('Taşımacılık firmasını aç', 'Seçili taşımacılık firmasını detaylı incelemeye götürür.', 'Bağlantı ve kapsamı görmek istediğinde kullan.', 'Taşımacılık firması detay akışı açılır.')],
    screenMenus: [{ label: 'Firmalar', path: '/superadmin/companies', purpose: 'Bağlı firmayı kontrol etmek için açılır.' }, { label: 'Kullanıcılar', path: '/superadmin/users', purpose: 'Yetkili kullanıcıları görmek için açılır.' }, { label: 'Operasyon Doğrulama', path: '/superadmin/operation-verification', purpose: 'Rol ve operasyon yüzeyini doğrulamak için açılır.' }],
  }),
  screen(6106, '/superadmin/users', 'Kullanıcılar', {
    menuPurpose: 'Kullanıcı kayıtlarını, rollerini ve erişim durumunu yönetmek için kullanılır.',
    forWhom: 'Super admin içindir.',
    firstStep: 'Önce doğru kullanıcıyı veya rol filtresini seç.',
    nextStep: 'Gerekirse taşımacılık firması, firma veya güven ekranına geç.',
    doNotDo: 'Rol ve erişim kapsamını okumadan kullanıcı üzerinde karar verme.',
    stepByStep: ['Kullanıcıyı veya rolü seç.', 'Erişim ve rol bilgisini oku.', 'Gerekirse ilişkili yönetim ekranına geç.'],
    commonMistakes: ['Yanlış kullanıcı üzerinde işlem yapmak.', 'Rol ile firma/taşımacılık firması kapsamını karıştırmak.'],
    doneChecklist: ['Doğru kullanıcı veya rol filtresi seçildi.', 'Erişim durumu okundu.'],
    buttonGuides: [button('Kullanıcıyı aç', 'Seçili kullanıcıyı detaylı incelemeye götürür.', 'Rol veya erişim durumunu netleştirmek istediğinde kullan.', 'Kullanıcı detay akışı açılır.')],
    screenMenus: [{ label: 'Taşımacılık Firmaları', path: '/superadmin/rooms', purpose: 'Kullanıcının bağlı olduğu taşımacılık firması tarafını görmek için açılır.' }, { label: 'Firmalar', path: '/superadmin/companies', purpose: 'Kullanıcının bağlı olduğu firmayı görmek için açılır.' }, { label: 'Güven ve Kalite', path: '/superadmin/trust-quality', purpose: 'Kritik rol ve kalite sinyalini birlikte okumak için açılır.' }],
  }),
  screen(6103, '/superadmin/audit', 'İşlem Kayıtları', {
    menuPurpose: 'İşlem kayıtlarını ve izleri görmek için kullanılır.',
    forWhom: 'Super admin içindir.',
    firstStep: 'Önce neyi aradığını netleştir.',
    nextStep: 'Gerekirse log dışa aktarımı veya Sefer Abi Terminali ekranına geç.',
    doNotDo: 'Log ile audit kaydını aynı şey sanma.',
    stepByStep: ['Filtreyi seç.', 'Kayıtları incele.', 'Gerekirse dışa aktar.'],
    commonMistakes: ['Yanlış zaman aralığı ile arama yapmak.'],
    doneChecklist: ['İlgili kayıt bulundu.'],
    buttonGuides: [button('Filtrele', 'İşlem kayıtlarını daraltır.', 'Belirli işlem ararken kullan.', 'Liste daha anlamlı hale gelir.')],
    screenMenus: [{ label: 'Log Dışa Aktarımı', path: '/superadmin/logexport', purpose: 'Dışa aktarım için açılır.' }, { label: 'Sefer Abi Terminali', path: '/superadmin/copilot', purpose: 'Kayıtları açıklatmak için açılır.' }],
    simpleTerms: pickTerms(['islemKaydi']),
  }),
  screen(6107, '/superadmin/observability', 'Canlı İzleme', {
    menuPurpose: 'Canlı sağlık, GPS güveni ve son olayları tek ekranda okumak için kullanılır.',
    forWhom: 'Super admin içindir.',
    firstStep: 'Önce canlı durum ve GPS güven skorunu oku.',
    nextStep: 'Sonra son canlı olaylara ve cihaz riskine in.',
    doNotDo: 'GPS skoru ile canlı durumu aynı şey sanma.',
    stepByStep: ['Canlı durum kartını oku.', 'GPS güven notlarını kontrol et.', 'Son olay ve cihaz riskini birlikte değerlendir.'],
    commonMistakes: ['Tek bir event ile genel sağlık kararı vermek.', 'Son sync ve son GPS zamanını atlamak.'],
    doneChecklist: ['Canlı durum okundu.', 'Risk alanı belirlendi.'],
    buttonGuides: [button('Yenile', 'Canlı sağlık özetini tekrar yükler.', 'Verinin eski kaldığını düşünüyorsan kullan.', 'Özet, event type ve son olay listesi güncellenir.')],
    screenMenus: [{ label: 'Operasyon Doğrulama', path: '/superadmin/operation-verification', purpose: 'Kanıt ve kayıt tarafına geçmek için açılır.' }, { label: 'Kabul Merkezi', path: '/superadmin/acceptance', purpose: 'Saha kabul kararına etkisini görmek için açılır.' }],
  }),
  screen(6108, '/superadmin/acceptance', 'Kabul Merkezi', {
    menuPurpose: 'Saha kabul kararı, checklist ve test oturumu özetini birlikte okumak için kullanılır.',
    forWhom: 'Super admin içindir.',
    firstStep: 'Önce PASS olmayan checklist maddelerini belirle.',
    nextStep: 'Sonra kabul kararını tekrar değerlendir.',
    doNotDo: 'Checklist kapanmadan ACCEPT kararını kesin sanma.',
    stepByStep: ['Checklist maddelerini oku.', 'Bekleyenleri kapat.', 'En son karar alanını gözden geçir.'],
    commonMistakes: ['Checklist ile kabul kararını birbirinin yerine koymak.'],
    doneChecklist: ['Açık maddeler belirlendi.', 'Karar yeniden gözden geçirildi.'],
    buttonGuides: [button('Yenile', 'Manifest ve test oturumu özetini tekrar çeker.', 'Checklist veya karar yeni değiştiyse kullan.', 'Kabul merkezi güncel veriyle tekrar yüklenir.')],
    screenMenus: [{ label: 'Canlı İzleme', path: '/superadmin/observability', purpose: 'Saha sağlığını acceptance öncesi görmek için açılır.' }, { label: 'Pilot Launch Gate', path: '/superadmin/pilot-launch-gate', purpose: 'Sahaya çıkış kararını görmek için açılır.' }],
  }),
  screen(6109, '/superadmin/operation-verification', 'Operasyon Doğrulama', {
    menuPurpose: 'Rol bazlı operasyon kontrollerini kanıt tipi ve kısa notla kayıt altına almak için kullanılır.',
    forWhom: 'Super admin içindir.',
    firstStep: 'Önce kontrol edilecek rolü seç.',
    nextStep: 'Sonra her kontrol maddesinde durum, kanıt ve notu tamamla.',
    doNotDo: 'Sadece varsayılan karara bakıp manuel kayıt ihtiyacını atlama.',
    stepByStep: ['Rolü seç.', 'Kontrol maddelerini sırayla oku.', 'Kanıt tipini ve notu kaydet.'],
    commonMistakes: ["Rol değişince eski draftı doğru sanmak.", "Kanıt tipini boş bırakmak."],
    doneChecklist: ['Doğru rol seçildi.', 'Kontroller kaydedildi.'],
    buttonGuides: [button('Kaydet', 'Seçili kontrol maddesi için durum, kanıt ve notu kayıt altına alır.', 'Kontrol maddesini netleştirdiğinde kullan.', 'Kayıt, role surface üzerinde görünür hale gelir.')],
    screenMenus: [{ label: 'Canlı İzleme', path: '/superadmin/observability', purpose: 'Canlı kanıt ve saha sinyalini desteklemek için açılır.' }, { label: 'Kabul Merkezi', path: '/superadmin/acceptance', purpose: 'Saha kabul checklisti ile birlikte okumak için açılır.' }],
  }),
  screen(6110, '/superadmin/pilot-launch-gate', 'Sahaya Çıkış Kontrolü', {
    menuPurpose: 'Sahaya çıkış öncesi güvenli kapı ve yayın kararını görmek için kullanılır.',
    forWhom: 'Super admin içindir.',
    firstStep: 'Önce yayın kararını ve güvenlik işaretlerini oku.',
    nextStep: 'Gerekirse kabul merkezi veya operasyon doğrulama ekranına geç.',
    doNotDo: 'Açık işaretler tamamlanmadan canlı yayına geçme.',
    simpleTerms: pickTerms(['launchGate']),
    stepByStep: ['Karar ve risk sekmelerini oku.', 'Açık engel veya eksik kanıtı ayır.', 'Gerekirse notu/risk kaydını yetkili DEMO akışında güncelle.', 'Sonucu Yenile ile tekrar kontrol et.'],
    commonMistakes: ['Pilot kapısını onaylanmış yayın sanmak.', 'Risk kaydını fiziksel saha onayı sanmak.', 'Açık engel varken canlıya geçmeyi önermek.'],
    doneChecklist: ['Karar durumu okundu.', 'Risk ve kanıt sınırı açık.', 'Sonraki güvenli ekran belirlendi.'],
    buttonGuides: [
      button('Yenile', 'Karar, risk ve geri bildirim durumunu yeniden okur.', 'Ekrandaki sinyal eski kaldığında kullan.', 'Güncel kapı durumu görünür.'),
      button('Hazırlık Kontrolü sekmesine git', 'Kapıyı engelleyen hazırlık maddelerini açar.', 'Blokaj nedeni görünüyorsa kullan.', 'Hazırlık kontrolü sekmesi açılır.'),
      button('Kararı kaydet', 'Yetkili yayın kararını ve notunu kaydeder.', 'Yalnız karar sahibi rol ve geçerli kanıt varsa kullan.', 'Karar sonucu ve audit geri bildirimi görünür.'),
      button('Riski kaydet', 'Pilot kapısındaki risk kaydını ekler veya günceller.', 'Test/DEMO riskini açıkça tanımlayarak kullan.', 'Risk listesi güncellenir; yayın otomatik açılmaz.'),
    ],
    screenMenus: [
      { label: 'Kabul Merkezi', path: '/superadmin/acceptance', purpose: 'Kabul checklistini karşılaştırmak için açılır.' },
      { label: 'Operasyon Doğrulama', path: '/superadmin/operation-verification', purpose: 'Operasyon kanıtını ve güvenlik sınırını kontrol etmek için açılır.' },
    ],
    chatQuestions: ['Pilot kapısı neden açık değil?', 'Bu risk yayın kararını etkiliyor mu?', 'Hangi kanıt eksik?', 'Güvenli sonraki adım ne?'],
  }),
  screen(6111, '/superadmin/ssot-alignment', 'Sistem Standartları', {
    menuPurpose: 'Tek doğru kaynak, kural uyumu ve ekran standartlarını görmek için kullanılır.',
    forWhom: 'Super admin içindir.',
    firstStep: 'Önce hangi standartın bozulduğunu oku.',
    nextStep: 'Gerekirse ilgili ürün ekranına dön.',
    doNotDo: 'Standart metnini sahadaki canlı karardan ayırmadan yorum yapma.',
    stepByStep: ['Uyumsuz kuralı seç.', 'Tek doğru kaynak ve güncel uygulama durumunu karşılaştır.', 'Gerekirse ilgili ekran veya kabul kaydına dön.'],
    commonMistakes: ['Tarihsel metni güncel runtime sanmak.', 'Standart ihlalini doğrudan canlı operasyon kararı saymak.'],
    doneChecklist: ['Uyumsuz alan belirlendi.', 'Kaynak ve runtime ayrıldı.', 'İlgili düzeltme ekranı netleşti.'],
    screenMenus: [
      { label: 'Kabul Merkezi', path: '/superadmin/acceptance', purpose: 'Kural uyumunun kabul etkisini kontrol etmek için açılır.' },
      { label: 'Denetim Paneli', path: '/superadmin/operations', purpose: 'Uyumsuzluğun operasyon kanıtına yansımasını okumak için açılır.' },
    ],
    chatQuestions: ['Bu standart neden bozulmuş?', 'Güncel doğru kaynak hangisi?', 'Bu uyumsuzluk canlı işlemi etkiliyor mu?', 'İlgili ekranı aç'],
  }),
  screen(6112, '/superadmin/commercial-core', 'Ticari Akış', {
    menuPurpose: 'Hakediş hazırlığı, önizleme ve CSV taslağını görmek için kullanılır.',
    forWhom: 'Super admin içindir.',
    firstStep: 'Önce hazırlık, önizleme ve güvenli mod durumunu oku.',
    nextStep: 'Gerekirse hakediş önizleme veya CSV taslağına geç.',
    doNotDo: 'Aktif ödeme işlemi varmış gibi davranma.',
    workflowStages: [
      { key: 'SUPERADMIN_COMMERCIAL_READ', title: 'Hazırlık durumunu oku', action: 'Önce hazırlık, önizleme ve güvenli mod satırlarını birlikte kontrol et.', doneWhen: 'Hakediş önizleme ile CSV taslağı ayrılır.', ifBlocked: 'Ödeme başlatma değil sadece okuma yaptığını unutma.' },
      { key: 'SUPERADMIN_COMMERCIAL_PREVIEW', title: 'Önizlemeyi incele', action: 'Hakediş önizleme satırındaki eksik alanları ve notları oku.', doneWhen: 'Hazır / eksik ayrımı netleşir.', ifBlocked: 'Eksik bilgi varsa önce önizleme satırını düzelt.' },
      { key: 'SUPERADMIN_COMMERCIAL_NEXT', title: 'Güvenli sonraki adımı seç', action: 'Gerekirse kalite veya ilgili kayıt ekranına geç.', doneWhen: 'Sonraki ekran belli olur.', ifBlocked: 'Aktif ödeme işlemi varmış gibi davranma.' },
    ],
    nextScreens: [
      { label: 'Güven ve Kalite', path: '/superadmin/trust-quality', reason: 'Kalite sinyalini birlikte okumak için.' },
      { label: 'Loglar', path: '/shared/logs', reason: 'Hakediş önizleme hareketini karşılaştırmak için.' },
    ],
    chatQuestions: ['Bu hakediş neden hazır değil?', 'Eksik bilgi ne?', 'Ödeme hesabı var mı?', 'Ödeme hazırlığı hangi aşamada?'],
  }),
  screen(6114, '/superadmin/regions', 'İller ve Bölgeler', {
    menuPurpose: 'Bölge, kapsam ve atama sınırlarını görmek için kullanılır.',
    forWhom: 'Super admin içindir.',
    firstStep: 'Önce doğru bölgeyi seç.',
    nextStep: 'Gerekirse bağlı şirket veya oda tarafına geç.',
    doNotDo: 'Bölgeyi şirket veya oda ile aynı sanma.',
    stepByStep: ['Bölge listesini yenile.', 'İl ve bağlı kayıt sayılarını kontrol et.', 'Gerekirse adı düzenle veya bağlı kayıt yoksa silme koşulunu doğrula.'],
    commonMistakes: ['Bağlı firma/oda varken silme beklemek.', 'Failover tatbikatını canlı yayın kararı sanmak.'],
    doneChecklist: ['Doğru bölge seçildi.', 'Bağlı kayıt sınırı kontrol edildi.', 'Değişiklik sonrası liste yenilendi.'],
    buttonGuides: [
      button('Ekle', 'Yeni bölge adı girerek yönetim kaydı oluşturur.', 'Yetkili DEMO yönetim kaydı gerektiğinde kullan.', 'Bölge listesine yeni kayıt eklenir.'),
      button('Yenile', 'Bölge ve bağlı kayıt sayılarını yeniden okur.', 'Liste eski kaldığında kullan.', 'Güncel bölge listesi görünür.'),
      button('Düzenle', 'Seçili bölgenin adını günceller.', 'Doğru bölge seçiliyken kullan.', 'Yeni ad kaydedilir.'),
      button('Sil', 'Bağlı firma veya oda kaydı olmayan bölgeyi kaldırır.', 'Yalnız bağlı kayıt sayısı sıfırken kullan.', 'Silme sonucu veya güvenli engel mesajı görünür.'),
    ],
    screenMenus: [
      { label: 'Firmalar', path: '/superadmin/companies', purpose: 'Bölgeye bağlı firma kapsamını kontrol etmek için açılır.' },
      { label: 'Taşımacılık Firmaları', path: '/superadmin/rooms', purpose: 'Bölgeye bağlı oda kapsamını kontrol etmek için açılır.' },
    ],
    chatQuestions: ['Bu bölge hangi firmalara bağlı?', 'Bu bölge neden silinemiyor?', 'Bölgeyi nereden düzenlerim?', 'Bağlı kayıtları kontrol et'],
  }),
  screen(6113, '/superadmin/trust-quality', 'Güven ve Kalite', {
    menuPurpose: 'Hizmet değerlendirmesi ve sağlayıcı kalite sinyalini birlikte görmek için kullanılır.',
    forWhom: 'Super admin içindir.',
    firstStep: 'Önce kalite özeti ile sağlayıcı sinyalini birlikte oku.',
    nextStep: 'Gerekirse hizmet değerlendirme veya ticari akış tarafına in.',
    doNotDo: 'Tek bir puan ile tüm güven kararını verme.',
    stepByStep: ['Kalite özetini oku.', 'Sinyal setini gözden geçir.', 'Gerekirse bağlı hizmet ekranına geç.'],
    commonMistakes: ['Hizmet puanı ile sağlayıcı sinyalini karıştırmak.'],
    doneChecklist: ['Kalite sinyali okundu.'],
    workflowStages: [
      { key: 'SUPERADMIN_QUALITY_READ', title: 'Kalite sinyalini oku', action: 'Kalite özeti ile sağlayıcı sinyalini birlikte kontrol et.', doneWhen: 'Kesin puan ile sinyal ayrılır.', ifBlocked: 'Tek puanla karar verme.' },
      { key: 'SUPERADMIN_QUALITY_REASON', title: 'Nedenini ayır', action: 'İnceleme kararı, denetim izi ve kanıtı birlikte oku.', doneWhen: 'Neden daha güçlü göründüğü anlaşılır.', ifBlocked: 'Sıralama yapma; sinyal oku.' },
      { key: 'SUPERADMIN_QUALITY_NEXT', title: 'Bağlı ekrana geç', action: 'Gerekirse hizmet değerlendirme veya ticari akış tarafına in.', doneWhen: 'Sıradaki ekran seçilir.', ifBlocked: 'Kesin kalite puanı dili kullanma.' },
    ],
    nextScreens: [
      { label: 'Denetim Paneli', path: '/superadmin/operations', reason: 'Kanıt ve konum sinyali görünürlüğünü birlikte okumak için.' },
      { label: 'Ticari Akış', path: '/superadmin/commercial-core', reason: 'Hakediş önizleme tarafını görmek için.' },
    ],
    chatQuestions: ['Açık kalite sinyallerini göster', 'Bu sağlayıcı neden daha iyi görünüyor?', 'Risk nedenini açıkla', 'Kanıt durumunu kontrol et'],
    screenMenus: [{ label: 'Operasyon Doğrulama', path: '/superadmin/operation-verification', purpose: 'Kalite ve güven kontrolünü role surface tarafında desteklemek için açılır.' }],
  }),
  screen(6120, '/superadmin/telematics', 'Telematik / GPS Sağlayıcıları', {
    menuPurpose: 'Platform provider kataloğu, adapter şablonları ve güvenlik kurallarını görmek için kullanılır.',
    forWhom: 'Super admin içindir.',
    firstStep: 'Önce provider kataloğunu ve template readiness durumunu oku.',
    nextStep: 'Gerekirse özel provider talebini incele veya başvuru incelemesine geç.',
    doNotDo: 'Room adına cihaz eşleştirme veya secret yönetimi yapma.',
    stepByStep: [
      'Provider kataloğunu oku.',
      'Connection type ve security requirement alanlarını kontrol et.',
      'Readiness ve custom review durumunu gözden geçir.',
      'Gerekirse Başvuru İncelemesi ekranına geç.',
    ],
    commonMistakes: ['Room matching ile platform catalog yönetimini karıştırmak.', 'Secret/token görünür sanmak.', 'Raw payload göstermeye çalışmak.'],
    doneChecklist: ['Provider kataloğu okundu.', 'Security ve readiness sınırları netleşti.'],
    buttonGuides: [
      button('Başvuru İncelemesi', 'Özel provider veya invite readiness incelemesine geçer.', 'İnceleme kuyruğuna geçmek için kullan.', 'Başvuru inceleme ekranı açılır.'),
      button('Genel Bakış', 'Ana özet ekranına geri döner.', 'Sade dashboard görünümüne dönmek için kullan.', 'Genel Bakış açılır.'),
    ],
    screenMenus: [{ label: 'Başvuru İncelemesi', path: '/superadmin/onboarding-review', purpose: 'Özel provider veya invite readiness incelemesine geçmek için açılır.' }],
    simpleTerms: pickTerms(['telematics', 'gps']),
  }),
  screen(6115, '/superadmin/logexport', 'Log Dışa Aktarımı', {
    menuPurpose: 'İşlem kayıtlarını güvenli şekilde dışa aktarmak için kullanılır.',
    forWhom: 'Super admin içindir.',
    firstStep: 'Önce hangi zaman aralığını dışa aktaracağını belirle.',
    nextStep: 'Gerekirse kayıtları filtrele ve dışa aktar.',
    doNotDo: 'Dışa aktarımı canlı işlemle karıştırma.',
    stepByStep: ['Zaman aralığı ve kapsamı seç.', 'Önizlemeyi göster ile kayıt kümesini kontrol et.', 'Yetkili kapsam doğruysa dışa aktar.'],
    commonMistakes: ['Önizlemeyi indirme sanmak.', 'Yetki kapsamını kontrol etmeden dışa aktarmak.', 'Dışa aktarılan logu canlı işlem sonucu sanmak.'],
    doneChecklist: ['Kapsam seçildi.', 'Önizleme kontrol edildi.', 'Dışa aktarım sonucu kullanıcıya açıklandı.'],
    buttonGuides: [
      button('Önizlemeyi göster', 'Seçili kapsamın dışa aktarılacak kayıt özetini gösterir.', 'İndirmeden önce kayıt kümesini kontrol etmek için kullan.', 'Önizleme veya güvenli hata mesajı görünür.'),
      button('Dışa aktar', 'Yetkili işlem kayıtlarını dosya olarak hazırlar.', 'Kapsam ve ek doğrulama koşulları tamamlandıysa kullan.', 'Dosya indirme sonucu görünür; bu işlem finans veya operasyon mutasyonu değildir.'),
    ],
    screenMenus: [
      { label: 'İşlem Kayıtları', path: '/superadmin/audit', purpose: 'Dışa aktarılacak kayıtları önce ekranda doğrulamak için açılır.' },
      { label: 'Denetim Paneli', path: '/superadmin/operations', purpose: 'Operasyon kanıtını log kapsamıyla karşılaştırmak için açılır.' },
    ],
    chatQuestions: ['Hangi logları dışa aktarabilirim?', 'Önizleme ile dosya arasındaki fark ne?', 'Dışa aktarmadan önce neyi kontrol etmeliyim?', 'Bu işlem veri değiştirir mi?'],
  }),
  screen(6116, '/superadmin/natural-copilot', 'Doğal Copilot', {
    menuPurpose: 'Program içi doğal soru-cevap rehberini açmak için kullanılır.',
    forWhom: 'Super admin içindir.',
    firstStep: 'Önce hangi ekran veya kayıt hakkında konuşacağını seç.',
    nextStep: 'Gerekirse ilgili yönetim ekranına geç.',
    doNotDo: 'Sabit soru bankası sanıp uzun liste bekleme.',
    stepByStep: ['Ekran veya kayıt bağlamını seç.', 'Doğal sorunu yaz.', 'Yanıtı ve varsa yönlendirmeyi ekranda doğrula.'],
    commonMistakes: ['Bağlam seçmeden hassas kayıt istemek.', 'Öneriyi yapılmış işlem sanmak.', 'Yetkisiz veriyi istemek.'],
    doneChecklist: ['Doğru bağlam seçildi.', 'Yanıt görünür.', 'Gerekirse yetkili ekrana geçildi.'],
    buttonGuides: [button('Rehberi aç', 'Seçili ekran veya kayıt için doğal soru-cevap yardımını çalıştırır.', 'Ne yapacağını anlamak için kullan.', 'Türkçe açıklama ve güvenli yönlendirme görünür.')],
    screenMenus: [
      { label: 'Denetim Paneli', path: '/superadmin/operations', purpose: 'Operasyon bağlamıyla soru sormak için açılır.' },
      { label: 'İşlem Kayıtları', path: '/superadmin/audit', purpose: 'İşlem kaydını bağlam içinde açıklatmak için açılır.' },
    ],
    chatQuestions: ['Bu ekranda neye bakmalıyım?', 'Bu kayıt ne anlama geliyor?', 'Sıradaki doğru işlem ne?', 'Bu işlemi gerçekten yaptın mı?'],
  }),
  screen(6117, '/superadmin/operations', 'Denetim Paneli', {
    menuPurpose: 'Servis kanıtı, açık veya riskli kayıtlar, konum sinyali görünürlüğü ve operasyon blokajlarını birlikte okumak için kullanılır.',
    forWhom: 'Super admin içindir.',
    firstStep: 'Denetim özetini incele.',
    nextStep: 'Sonra kanıt, GPS ve değerlendirme satırlarını incele.',
    doNotDo: 'Harita veya araç seçme ekranı sanma.',
    workflowStages: [
      { key: 'SUPERADMIN_OPERATION_PICK', title: 'Seçili kaydı doğrula', action: 'Vardiya, araç veya kanıt satırının neyi anlattığını ayır.', doneWhen: 'Kayıt tipi netleşir.', ifBlocked: 'Önce seçili satırı ve başlığı kontrol et.' },
      { key: 'SUPERADMIN_OPERATION_REASONS', title: 'Blokaj nedenini oku', action: 'Araç görünmüyor, vardiya başlamıyor veya sürücü GPS’i neden devrede sorularını sinyalle birlikte oku.', doneWhen: 'Neden farkı anlaşılır.', ifBlocked: 'Veri yoksa uydurma; eksik alanı söyle.' },
      { key: 'SUPERADMIN_OPERATION_NEXT', title: 'Güvenli sonraki adım', action: 'Gerekirse ilgili vardiya, araç, kanıt veya kalite ekranına geç.', doneWhen: 'Bir sonraki ekran belli olur.', ifBlocked: 'Yetkisiz yönetim işlemi önermeden sadece yol göster.' },
    ],
    chatQuestions: ['Bu vardiya neden başlayamıyor?', 'Bu araç neden haritada görünmüyor?', 'Bu sözleşmeden bugün vardiya üretildi mi?', 'Bunu kim yapabilir?', 'Sürücünün telefonundan konum sinyali geliyor mu?', 'Yetkili rolü göster'],
    semanticBlocks: [
      semanticBlock({
        semanticId: 'product:superadmin-operations:audit-block',
        blockKey: 'superadmin-operations:audit-block',
        label: 'Denetim ve Kanıt Özeti',
        order: 1,
        controlSemanticIds: ['superadmin-operations:refresh', 'superadmin-operations:details'],
      }),
    ],
  }),
  screen(6118, '/superadmin/onboarding-review', 'Başvuru İncelemesi', {
    menuPurpose: 'Public lead başvurularını insan inceleme kuyruğunda okumak için kullanılır.',
    forWhom: 'Super admin içindir.',
    firstStep: 'Önce başvuru durumunu, tipini ve maskeli iletişim bilgisini oku.',
    nextStep: 'Gerekirse inceleme notu, ek bilgi veya reddetme kararını güncelle.',
    doNotDo: 'Bu ekranı invite, kullanıcı, ödeme veya sözleşme açan akış gibi yorumlama.',
    stepByStep: ['Başvuru listesini yenile.', 'İlk kaydı veya seçili başvuruyu aç.', 'İnceleme durumunu ve maskeli bilgileri kontrol et.', 'Gerekirse not, ek bilgi veya ret kararını yetkili DEMO akışıyla kaydet.'],
    commonMistakes: ['Başvuruyu otomatik kullanıcı daveti sanmak.', 'Maskeli iletişim bilgisini tam kişisel veri gibi istemek.', 'İnceleme kararını ödeme veya sözleşme onayı sanmak.'],
    doneChecklist: ['Doğru başvuru seçildi.', 'Durum ve not kaydedildi.', 'Kullanıcı/ödeme/sözleşme oluşturulmadığı açık.'],
    buttonGuides: [
      button('Yenile', 'Başvuru kuyruğunu ve durumlarını yeniden okur.', 'Kuyruk eski kaldığında kullan.', 'Güncel başvuru listesi görünür.'),
      button('İlk kaydı aç', 'Kuyruktaki ilk başvurunun inceleme ayrıntısını açar.', 'İncelenecek kayıt seçilmediğinde kullan.', 'Seçili başvuru ayrıntısı görünür.'),
      button('İncelemeye al', 'Seçili başvurunun inceleme durumunu günceller.', 'Başvuruyu gerçekten incelemeye başladığında kullan.', 'Durum ve audit geri bildirimi görünür.'),
      button('Ek bilgi gerekli', 'Başvuruyu eksik bilgi durumuna alır.', 'Eksik alanı kullanıcıya açıklamak gerektiğinde kullan.', 'Durum ve açıklama görünür; davet gönderilmez.'),
      button('Reddet', 'Seçili başvuruyu gerekçeli olarak reddeder.', 'Yetkili karar ve gerekçe hazır olduğunda kullan.', 'Ret durumu ve audit görünür.'),
      button('Notları kaydet', 'İnceleme notunu seçili başvuruya kaydeder.', 'Notun kişisel veri sızdırmadığını kontrol ettikten sonra kullan.', 'Not kalıcı görünür.'),
    ],
    screenMenus: [
      { label: 'Firmalar', path: '/superadmin/companies', purpose: 'Başvuru sonrası mevcut firma kapsamını kontrol etmek için açılır.' },
      { label: 'Kullanıcılar', path: '/superadmin/users', purpose: 'Yalnız ayrı ve yetkili kullanıcı yönetimi gerektiğinde açılır.' },
    ],
    chatQuestions: ['Bu başvurunun durumu ne?', 'Bu başvuruda hangi bilgi eksik?', 'İnceleme notunu nereden kaydederim?', 'Bu karar kullanıcı veya sözleşme oluşturur mu?'],
  }),
  screen(6119, '/superadmin/public-leads', 'Başvuru İncelemesi', {
    menuPurpose: 'Public lead inceleme kuyruğunun alternatif yoludur.',
    forWhom: 'Super admin içindir.',
    firstStep: 'Önce başvuru durumunu, tipini ve maskeli iletişim bilgisini oku.',
    nextStep: 'Gerekirse inceleme notu, ek bilgi veya reddetme kararını güncelle.',
    doNotDo: 'Bu ekranı invite, kullanıcı, ödeme veya sözleşme açan akış gibi yorumlama.',
    stepByStep: ['Başvuru listesini yenile.', 'İlk kaydı veya seçili başvuruyu aç.', 'İnceleme durumunu ve maskeli bilgileri kontrol et.', 'Gerekirse not, ek bilgi veya ret kararını yetkili DEMO akışıyla kaydet.'],
    commonMistakes: ['Başvuruyu otomatik kullanıcı daveti sanmak.', 'Maskeli iletişim bilgisini tam kişisel veri gibi istemek.', 'İnceleme kararını ödeme veya sözleşme onayı sanmak.'],
    doneChecklist: ['Doğru başvuru seçildi.', 'Durum ve not kaydedildi.', 'Kullanıcı/ödeme/sözleşme oluşturulmadığı açık.'],
    buttonGuides: [
      button('Yenile', 'Başvuru kuyruğunu ve durumlarını yeniden okur.', 'Kuyruk eski kaldığında kullan.', 'Güncel başvuru listesi görünür.'),
      button('İlk kaydı aç', 'Kuyruktaki ilk başvurunun inceleme ayrıntısını açar.', 'İncelenecek kayıt seçilmediğinde kullan.', 'Seçili başvuru ayrıntısı görünür.'),
      button('İncelemeye al', 'Seçili başvurunun inceleme durumunu günceller.', 'Başvuruyu gerçekten incelemeye başladığında kullan.', 'Durum ve audit geri bildirimi görünür.'),
      button('Ek bilgi gerekli', 'Başvuruyu eksik bilgi durumuna alır.', 'Eksik alanı kullanıcıya açıklamak gerektiğinde kullan.', 'Durum ve açıklama görünür; davet gönderilmez.'),
      button('Invite için uygun', 'Başvuruyu yalnız sonraki yetkili davet incelemesine uygun olarak işaretler.', 'Davet göndermeden önce koşulları kontrol etmek için kullan.', 'Uygunluk durumu görünür; davet otomatik gönderilmez.'),
      button('Reddet', 'Seçili başvuruyu gerekçeli olarak reddeder.', 'Yetkili karar ve gerekçe hazır olduğunda kullan.', 'Ret durumu ve audit görünür.'),
      button('Notları kaydet', 'İnceleme notunu seçili başvuruya kaydeder.', 'Notun kişisel veri sızdırmadığını kontrol ettikten sonra kullan.', 'Not kalıcı görünür.'),
    ],
    screenMenus: [
      { label: 'Firmalar', path: '/superadmin/companies', purpose: 'Başvuru sonrası mevcut firma kapsamını kontrol etmek için açılır.' },
      { label: 'Kullanıcılar', path: '/superadmin/users', purpose: 'Yalnız ayrı ve yetkili kullanıcı yönetimi gerektiğinde açılır.' },
    ],
    chatQuestions: ['Bu public başvurunun durumu ne?', 'Ek bilgi istemeli miyim?', 'Invite için uygunluk ne anlama geliyor?', 'Bu karar hangi kaydı değiştirir?'],
  }),
  screen(6104, '/superadmin/copilot', 'Sefer Abi Terminali', {
    menuPurpose: 'Sistem genelinde rehber ve açıklama almak için kullanılır.',
    forWhom: 'Super admin içindir.',
    firstStep: 'Önce iş veya ekran rehberini seç.',
    nextStep: 'Gerekirse ilgili yönetim ekranına geç.',
    doNotDo: 'Detayı seçmeden genel yorumla yetinme.',
    stepByStep: ['Rehberi seç.', 'Sonucu oku.', 'Gerekirse yönetim ekranına geç.'],
    commonMistakes: ['Yanlış kapsam için rehber açmak.'],
    doneChecklist: ['Doğru rehber seçildi.'],
    buttonGuides: [button('Rehberi aç', 'Seçili yardım akışını çalıştırır.', 'Ekran veya iş açıklaması gerektiğinde kullan.', 'Sonuç görünür.')],
  }),
  ...SHARED,
];

const SCREEN_CATALOG = { ROOM, COMPANY, SCHOOL, ORGANIZATION, DRIVER, PERSONEL, PARENT, SUPER_ADMIN };

export function resolveRoleGuideKey(user) {
  const role = String(user?.role || '').toUpperCase();
  if (role === 'COMPANY') {
    const kind = String(user?.companyKind || '').toUpperCase();
    if (kind === 'SCHOOL') return 'SCHOOL';
    if (kind === 'ORGANIZATION') return 'ORGANIZATION';
    return 'COMPANY';
  }
  return role || '';
}

function catalogEntriesForAuthenticatedUser(user) {
  const effectiveRoleKey = resolveRoleGuideKey(user);
  if (!effectiveRoleKey) return [];
  if (effectiveRoleKey !== 'SUPER_ADMIN') {
    return (SCREEN_CATALOG[effectiveRoleKey] || []).map((entry) => ({ entry, catalogRoleKey: effectiveRoleKey }));
  }
  const seen = new Set();
  return Object.entries(SCREEN_CATALOG)
    .flatMap(([catalogRoleKey, entries]) => entries.map((entry) => ({ entry, catalogRoleKey })))
    .filter(({ entry }) => {
      const key = `${entry.id}|${entry.path}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function withAuthenticatedRole(entry, effectiveRoleKey, catalogRoleKey) {
  if (!entry || !effectiveRoleKey) return null;
  return {
    type: 'screen',
    id: Number(entry.id || 0),
    roleKey: effectiveRoleKey,
    roleLabel: roleLabelForKey(effectiveRoleKey),
    catalogRoleKey,
    ...entry,
  };
}

export function resolveAuthorizedScreenContext(user, screenContext = {}, entityId = null) {
  const effectiveRoleKey = resolveRoleGuideKey(user);
  const entries = catalogEntriesForAuthenticatedUser(user);
  const rawPath = String(screenContext?.path || '');
  const requestedId = entityId != null ? Number(entityId) : Number(screenContext?.id || screenContext?.entityId || 0);
  if (!effectiveRoleKey) return { status: 'UNAUTHORIZED', effectiveRoleKey: '', screen: null };
  if (rawPath) {
    const found = entries.find(({ entry }) => entry.path === rawPath) || null;
    return {
      status: found ? 'FOUND' : 'UNKNOWN',
      effectiveRoleKey,
      screen: found ? withAuthenticatedRole(found.entry, effectiveRoleKey, found.catalogRoleKey) : null,
    };
  }
  if (Number.isInteger(requestedId) && requestedId > 0) {
    const matches = entries.filter(({ entry }) => Number(entry.id) === requestedId);
    const found = matches.length === 1 ? matches[0] : null;
    return {
      status: found ? 'FOUND' : 'UNKNOWN',
      effectiveRoleKey,
      screen: found ? withAuthenticatedRole(found.entry, effectiveRoleKey, found.catalogRoleKey) : null,
    };
  }
  return { status: 'EMPTY', effectiveRoleKey, screen: null };
}

export function listScreensForUser(user) {
  const key = resolveRoleGuideKey(user);
  return (SCREEN_CATALOG[key] || []).map((x) => ({ id: x.id, path: x.path, label: x.label }));
}

export function getScreenDefinitionForUser(user, screenContext = {}, entityId = null) {
  return resolveAuthorizedScreenContext(user, screenContext, entityId).screen;
}

export function buildRoleHelpSummary(user, _screenContext = {}) {
  const key = resolveRoleGuideKey(user);
  const list = SCREEN_CATALOG[key] || [];
  const first = list[0] || null;
  return {
    roleKey: key,
    roleLabel: roleLabelForKey(key),
    screens: list.map((x) => ({ label: x.label, path: x.path, purpose: x.menuPurpose })),
    firstPath: first?.path || '',
  };
}

function inventoryText(value, fallback = "") {
  if (value === null || value === undefined) return fallback;
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return String(value).trim() || fallback;
  if (Array.isArray(value)) return value.map((item) => inventoryText(item)).filter(Boolean).join(" ") || fallback;
  if (typeof value === "object") return inventoryText(value.label || value.title || value.name || value.text || value.purpose, fallback);
  return fallback;
}

function inventoryStableId({ roleKey, path, type, label, key = "" }) {
  const normalized = `${roleKey}|${path}|${type}|${key || label}`
    .toLocaleLowerCase("tr-TR")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-+|-+$/g, "");
  return `product:${normalized}`;
}

function inventoryRow({ roleKey, roleLabel, screen, type, label, key, purpose, requiredInput, precondition, validation, recovery, workflowState, completionEvidence, nextStep, safeAction, businessWriteBoundary, source = "SCREEN_CATALOG", authorization = "authorized-role-screen", required = false, expanded = null, invalid = false }) {
  const cleanLabel = inventoryText(label);
  if (!cleanLabel) return null;
  return {
    semanticId: inventoryStableId({ roleKey, path: screen.path, type, label: cleanLabel, key }),
    roleKey,
    roleLabel,
    path: screen.path,
    screenId: Number(screen.id || 0) || null,
    screenLabel: screen.label,
    type,
    label: cleanLabel,
    targetKey: inventoryText(key),
    required: Boolean(required),
    expanded: typeof expanded === "boolean" ? expanded : null,
    invalid: Boolean(invalid),
    purpose: inventoryText(purpose, "Bu öğe yetkili ekranda bu bağlamda kullanılır."),
    requiredInput: inventoryText(requiredInput, "Gerekli giriş yoksa Sefer Abi önce hangi bilginin gerektiğini netleştirir."),
    precondition: inventoryText(precondition, "Ekran ve rol yetkisi doğrulanmış olmalıdır."),
    validation: inventoryText(validation, "Geçersiz veya eksik girişte mevcut doğrulama mesajı açıklanır."),
    recovery: inventoryText(recovery, "Sorun olursa mevcut ekran ve görünür hata durumu yeniden kontrol edilir."),
    workflowState: inventoryText(workflowState, "Bu öğenin iş akışındaki durumu mevcut UI kanıtıyla belirlenir."),
    completionEvidence: inventoryText(completionEvidence, "Tamamlanma yalnızca görünür UI kanıtı veya kanonik workflow durumu ile kabul edilir."),
    nextStep: inventoryText(nextStep, "Sonraki adım doğrulanamazsa soru sorulur; uydurma işlem yapılmaz."),
    safeAction: inventoryText(safeAction, "Gerekirse yalnızca güvenli gezinme, odaklama veya açıklama önerilir."),
    businessWriteBoundary: inventoryText(businessWriteBoundary, "İş veya onay yazımı bu bilgi kaydından otomatik olarak çalıştırılmaz."),
    authorization,
    source,
    uncertaintyBehavior: "Anlamı kanıtlanamayan durumda açıklama istenir ve işlem yürütülmez.",
  };
}

function catalogRowsForScreen({ screen, roleKey, roleLabel }) {
  const rows = [];
  const add = (type, items, mapper = (item) => item) => {
    for (const item of Array.isArray(items) ? items : []) {
      const mapped = mapper(item);
      const row = inventoryRow({ roleKey, roleLabel, screen, type, ...mapped });
      if (row) rows.push(row);
    }
  };
  rows.push(inventoryRow({
    roleKey, roleLabel, screen, type: "SCREEN", label: screen.label, key: String(screen.id),
    purpose: screen.menuPurpose, precondition: screen.forWhom, nextStep: screen.nextStep,
    recovery: screen.stuckChecks?.join(" "), workflowState: screen.workflowStages?.map((x) => x.title).join(" → "),
    completionEvidence: screen.doneChecklist?.join(" "), safeAction: screen.firstStep,
  }));
  add("MENU", screen.screenMenus, (item) => ({ label: item?.label, key: item?.path, purpose: item?.purpose, nextStep: item?.path }));
  add("CONTROL", screen.buttonGuides, (item) => ({ label: item?.label, purpose: item?.purpose, requiredInput: item?.whenToUse, nextStep: item?.whatHappens, businessWriteBoundary: item?.riskNote }));
  add("FIELD", screen.fieldGuides, (item) => ({ label: item?.label || item?.name, purpose: item?.purpose || item?.meaning, requiredInput: item?.required || item?.requiredInput, precondition: item?.precondition, validation: item?.validation || item?.invalid, recovery: item?.recovery }));
  add("BADGE", screen.badgeGuides, (item) => ({ label: item?.label || item?.name, purpose: item?.meaning || item?.purpose, workflowState: item?.status || item?.state }));
  add("WORKFLOW_STATE", screen.workflowStages, (item) => ({ label: item?.title || item?.key, key: item?.key, purpose: item?.action, completionEvidence: item?.doneWhen, recovery: item?.ifBlocked, workflowState: item?.key, nextStep: screen.nextStep }));
  add("NAVIGATION", screen.nextScreens, (item) => ({ label: item?.label, key: item?.path, purpose: item?.reason, nextStep: item?.path, safeAction: `Yetkili ${item?.label || "ekran"} ekranına güvenli geçiş.` }));
  add("CONTROL", screen.firstControls, (item) => ({ label: item?.label || item?.name || item, purpose: item?.purpose, nextStep: item?.nextStep, safeAction: item?.safeAction }));
  add("RECOVERY", screen.stuckChecks, (item) => ({ label: item?.label || item?.question || item, purpose: item?.purpose || item?.meaning, recovery: item?.recovery || item?.action }));
  add("SEMANTIC_RULE", screen.dataRules, (item) => ({ label: item?.label || item?.name || item, purpose: item?.purpose || item?.meaning, validation: item?.validation }));
  return rows.filter(Boolean);
}

export function buildCanonicalProductKnowledgeInventory(user, { screenContext = {}, includeLive = true } = {}) {
  const resolved = resolveAuthorizedScreenContext(user, screenContext || {}, Number(screenContext?.id || 0) || null);
  if (resolved.status !== "FOUND" || !resolved.screen) {
    return {
      status: resolved.status === "UNAUTHORIZED" ? "UNAUTHORIZED" : "UNKNOWN_SCREEN",
      roleKey: resolved.effectiveRoleKey || resolveRoleGuideKey(user),
      elements: [],
      observedDomInstances: 0,
      normalizedUniqueSemanticElements: 0,
      canonicallyCoveredUniqueElements: 0,
      unresolvedProductKnowledgeGaps: [],
      fabricatedProductElements: [],
      countsByType: {},
    };
  }
  const screen = resolved.screen;
  const roleKey = resolved.effectiveRoleKey;
  const roleLabel = resolved.screen.roleLabel || roleLabelForKey(roleKey);
  const catalogElements = catalogRowsForScreen({ screen, roleKey, roleLabel });
  const liveElements = includeLive && Array.isArray(screenContext?.uiHints?.semanticElements)
    ? screenContext.uiHints.semanticElements.map((item) => inventoryRow({
      roleKey, roleLabel, screen,
      type: inventoryText(item?.semanticType, "element").toUpperCase(),
      label: item?.label,
      key: item?.targetKey,
      purpose: `Görünür ${inventoryText(item?.semanticType, "ürün")}: ${inventoryText(item?.label)}. İş anlamı yalnızca katalog veya mevcut ekran kanıtı ile doğrulanır.`,
      requiredInput: item?.required ? "Bu alan görünür UI tarafından zorunlu işaretlenmiş." : "Zorunluluk görünür UI tarafından doğrulanmadı.",
      precondition: item?.expanded === false ? "Açmadan içeriği doğrulanamaz." : undefined,
      validation: item?.invalid ? "Mevcut UI bu öğeyi geçersiz işaretliyor; hata açıklanmalıdır." : undefined,
      recovery: item?.invalid ? "Mevcut hata mesajını ve gerekli alanı birlikte kontrol et." : undefined,
      workflowState: screenContext?.uiHints?.workflowState?.workflowId || undefined,
      completionEvidence: screenContext?.uiHints?.workflowState?.completedThroughOrdinal ? "Canlı workflow tamamlanma kanıtı mevcut." : undefined,
      nextStep: screen.nextStep,
      source: "LIVE_UI",
      required: Boolean(item?.required),
      expanded: typeof item?.expanded === "boolean" ? item.expanded : null,
      invalid: Boolean(item?.invalid),
    })).filter(Boolean)
    : [];
  const byId = new Map();
  for (const row of [...catalogElements, ...liveElements]) if (!byId.has(row.semanticId)) byId.set(row.semanticId, row);
  const elements = [...byId.values()];
  const countsByType = elements.reduce((acc, row) => { acc[row.type] = (acc[row.type] || 0) + 1; return acc; }, {});
  const catalogIds = new Set(catalogElements.map((row) => row.semanticId));
  const gaps = liveElements.filter((row) => !catalogIds.has(row.semanticId)).map((row) => ({ semanticId: row.semanticId, type: row.type, label: row.label, path: row.path, reason: "Canlı öğe katalogda benzersiz iş anlamıyla eşleşmedi." }));
  return {
    status: "AUTHORIZED",
    roleKey,
    roleLabel,
    screen: { id: screen.id, path: screen.path, label: screen.label },
    elements,
    observedDomInstances: liveElements.length,
    normalizedUniqueSemanticElements: elements.length,
    canonicallyCoveredUniqueElements: elements.filter((row) => row.source !== "LIVE_UI" || catalogIds.has(row.semanticId)).length,
    unresolvedProductKnowledgeGaps: gaps,
    fabricatedProductElements: [],
    countsByType,
  };
}

/**
 * Returns the canonical semantic-block envelope for the authorized screen.
 * Blocks are identity-bearing product knowledge, not DOM guesses: a live block
 * is grounded only when its canonical blockKey/semanticId is present in the
 * authorized screen catalog.
 */
export function buildCanonicalSemanticBlockInventory(user, { screenContext = {}, includeLive = true } = {}) {
  const resolved = resolveAuthorizedScreenContext(user, screenContext || {}, Number(screenContext?.id || 0) || null);
  if (resolved.status !== "FOUND" || !resolved.screen) {
    return {
      status: resolved.status === "UNAUTHORIZED" ? "UNAUTHORIZED" : "UNKNOWN_SCREEN",
      roleKey: resolved.effectiveRoleKey || resolveRoleGuideKey(user),
      screen: null,
      catalogBlocks: [],
      liveBlocks: [],
      blocks: [],
      authorizedSemanticBlockCount: 0,
      groundedSemanticBlockCount: 0,
      unresolvedSemanticBlockCount: 0,
      fabricatedSemanticBlockCount: 0,
    };
  }
  const screen = resolved.screen;
  const roleKey = resolved.effectiveRoleKey;
  const catalogBlocks = (Array.isArray(screen.semanticBlocks) ? screen.semanticBlocks : [])
    .map((item) => semanticBlock(item))
    .filter((item) => item.semanticId && item.blockKey && item.label)
    .map((item) => ({
      ...item,
      purpose: item.purpose || screen.menuPurpose,
      precondition: item.precondition || screen.forWhom,
      workflowMeaning: item.workflowMeaning || screen.stepByStep?.[Math.max(0, Number(item.order || 1) - 1)] || screen.firstStep,
      nextStep: item.nextStep || screen.nextStep,
      safeAction: item.safeAction || screen.firstStep,
      businessWriteBoundary: item.businessWriteBoundary || screen.doNotDo,
      roleKey,
      path: screen.path,
      screenId: Number(screen.id || 0) || null,
      screenLabel: screen.label,
      authorization: "authorized-role-screen",
      source: "SCREEN_CATALOG",
    }));
  const liveBlocks = includeLive && Array.isArray(screenContext?.uiHints?.semanticBlocks)
    ? screenContext.uiHints.semanticBlocks
      .map((item) => semanticBlock(item))
      .filter((item) => item.semanticId || item.blockKey)
      .map((item) => ({ ...item, roleKey, path: screen.path, source: "LIVE_UI" }))
    : [];
  const catalogKeys = new Set(catalogBlocks.flatMap((item) => [item.blockKey, item.semanticId]).filter(Boolean));
  const grounded = liveBlocks.filter((item) => catalogKeys.has(item.blockKey) || catalogKeys.has(item.semanticId));
  const unresolved = liveBlocks.filter((item) => !catalogKeys.has(item.blockKey) && !catalogKeys.has(item.semanticId));
  const byKey = new Map();
  for (const item of [...catalogBlocks, ...grounded]) {
    const identity = item.blockKey || item.semanticId;
    if (!byKey.has(identity)) byKey.set(identity, item);
  }
  return {
    status: "AUTHORIZED",
    roleKey,
    roleLabel: roleLabelForKey(roleKey),
    screen: { id: screen.id, path: screen.path, label: screen.label },
    catalogBlocks,
    liveBlocks,
    blocks: [...byKey.values()],
    authorizedSemanticBlockCount: catalogBlocks.length,
    groundedSemanticBlockCount: grounded.length,
    unresolvedSemanticBlockCount: unresolved.length,
    unresolvedSemanticBlocks: unresolved,
    fabricatedSemanticBlockCount: 0,
    fabricatedSemanticBlocks: [],
  };
}
