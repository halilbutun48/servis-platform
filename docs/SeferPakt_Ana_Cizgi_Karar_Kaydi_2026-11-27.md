# SeferPakt — Bağlayıcı Ana Çizgi Karar Kaydı

**Karar tarihi:** 27 Kasım 2026  
**Sürüm:** V2 — 27 Kasım 2026 (V1’in yerine geçen tek güncel karar kaydı)  
**Durum:** Kullanıcı tarafından onaylanan bağlayıcı geliştirme politikası ve son mühendislik kararları. Repository ve runtime uygulaması henüz nihai kanıtla doğrulanmamıştır.  
**Amaç:** SeferPakt'ı güvenli, kaliteli, sürdürülebilir ve ticari olarak değerli bir ürün olarak tamamlamak; geliştirme sürecinin kapsam dışı işlere ve tekrarlayan denetim döngülerine sapmasını önlemek.

Bu V2 sürümü önceki ana çizgiyi korur; sonradan onaylanan etki analizi, tek iş kuralı sahibi, doğrulama zincirleri, kontrollü DEMO, build/rollback, performans, hata sınıflandırması ve kapanış standartlarını aynı kayıtta birleştirir. V1 bağımsız bir yürürlükteki karar metni olarak tutulmaz; değişiklik geçmişi Git üzerinden korunur.

Bu kayıt mevcut kanonik SSOT ve AGENTS.md hükümlerine işlenecek kararların taşınabilir referansıdır. Yeni bir paralel SSOT, harness veya milestone değildir. Tarihsel kabul kanıtları değiştirilmez. Bağlayıcı kapsam, mimari veya zorunlu kabul koşulları ancak açık kullanıcı kararıyla değiştirilebilir.

## 1. Değişmez ana çizgi

- Tek ürün ve mevcut kanonik roadmap; milestone sırasını koru.
- Tek yaşayan kanonik DEMO ortamı; üretim ortamından ayrı, gerçek müşteri verisi içermeyen referans geliştirme ve kabul ortamı.
- Normal SeferPakt işletiminde sabit altı çekirdek Docker servisi: PostgreSQL, Redis, API, Frontend, OSRM, Solver. Worker yalnız gerekli olduğunda yedinci servis. Gerçek mimari zorunlulukları açık kullanıcı kararıyla değerlendirilir. Diğer projeler ve geçici yetkili istisnalar bu normal işletim hedefinden ayrıdır.
- Tek kanonik Compose kimliği, sabit servis/port/kalıcı volume sahipliği, güncel kaynakla eşleşen build. Yeni milestone için kalıcı paralel stack veya DEMO DB oluşturma.
- Asgari temel seed ardından sekiz rolün gerçek yetkili ürün işlemlerinden ilişkili DEMO kayıtları oluştur. SUPER_ADMIN, ROOM, COMPANY, SCHOOL, ORGANIZATION, DRIVER, PERSONEL ve PARENT kapsamını koru. Başarılı, boş, hatalı, iptal, ret ve yetkisiz senaryoları destekle. Henüz geliştirilmemiş işlevi varmış gibi gösterme.
- Sonraki milestone'lar mevcut kanonik DEMO ve doğrulanmış ürün kazanımlarının üzerine inşa edilir.
- Güvenlik, RBAC, tenant izolasyonu, KVKK, veri bütünlüğü, finansal doğruluk ve mevcut zorunlu kabul kapıları korunur. Sefer Abi'nin mevcut bağlayıcı mimari ve harici LLM kullanmama kararı korunur.
- Müşteri faydası, sadelik, işletme maliyeti ve ticari sürdürülebilirlik ana amaçtır. “İçeride güçlü, dışarıda basit” ürün ilkesi korunur. Mevcut lansman altyapı gideri hedefi aylık toplam en fazla 15.000 TL’dir; gerçek yük ve maliyet ölçümü olmadan sağlandığı iddia edilmez. Ürün geliştirme, denetim altyapısı geliştirme projesine dönüşmez.

## 2. Ayrılmaz mühendislik bütünlüğü

Ürün kodu (backend, frontend, mobil, Sefer Abi), roadmap, SSOT, root ve ilgili alt AGENTS.md, Master Primer, Master Handoff, README, ownership, harness ve harness kılavuzu, checker, regression, script kılavuzu, runbook, doğrulama komutları ve bağımlılıkları, locked invariants, acceptance ledger, Compose, lifecycle, backup/rollback ve mevcut backlog tek sistem olarak ele alınır.

Her değişiklikte etkilenen ilişkiler aynı geliştirme kapsamında ve ilgili commit'lerde senkronize edilir. Etkilenmeyen bileşen yeniden denetlenmez. Mevcut kanonik dosya ve mekanizmalar kullanılır; yeni paralel kayıt sistemi oluşturulmaz. Çelişkili yürürlükteki kurallar uzlaştırılır, geçmiş makbuzlar korunur. Gerçek dosya yolları repository'deki mevcut sahiplik ve SSOT kayıtlarından doğrulanır.

### 2.1. Doğrulama zincirinin korunması

- `verify:repo`, `verify:final` ve repository’de gerçekten mevcut olan diğer `verify:*` / `check:*` zincirleri, locked invariants, ownership, regresyon, güvenlik, kaynak/runtime parity ve kabul kontrolleri ürünle birlikte korunur ve geliştirilir.
- Tarihsel olarak anılan `verify:docs`, `verify:closure`, `verify:snapshot`, `verify:milestones` ve diğer komutların varlığı, gerçek adları, kapsamı, bağımlılık sırası ve zorunlu çalışma zamanı mevcut package scriptleri ve kanonik SSOT üzerinden doğrulanır. Bu karar kaydı tarihsel komut isimlerinin güncel olarak var olduğunu iddia etmez ve bulunmayan komutların sırf isimlerini karşılamak için oluşturulmasını istemez.
- Ürün işlevi değiştiğinde ilgili test sözleşmesi, harness, checker, script, ownership, kabul kaydı ve doküman aynı değişiklik kapsamına girer. Mevcut mekanizma yeterliyse yeniden kullan; yetersizse mevcut sahibinde geliştir. Yeni kontrol yalnız mevcut mekanizma gerekli davranışı doğrulayamıyorsa ve somut gerekçesi varsa eklenir.
- Zorunlu kontrol kapsamı, sırası ve güvenlik şartları sessizce gevşetilemez; checker’ı geçirmek için ürün davranışı, güvenlik veya kanıt değiştirilmez. Bağlayıcı kontrollerin kaldırılması veya ertelenmesi kullanıcı onayı gerektirir.
- Üç kullanım seviyesi mevcut mekanizmalar üzerinden uygulanır: günlük geliştirmede etkilenen hızlı kontroller; milestone kabulünde etkilenen regresyonlar, geçerli zorunlu kapılar ve gerçek kanonik kabul; planlı büyük aşamalarda veya çapraz etkili değişikliklerde kapsamlı sistem kontrolleri. Bu ayrım mevcut zorunlu kapıları atlamak için kullanılamaz.

### 2.2. Tek sahip ve etki analizi

Her iş kuralı, hesaplama ve güvenlik kararının tek kanonik uygulama sahibi olmalıdır. Backend, frontend, mobil ve Sefer Abi aynı kuralın birbirinden kopuk sürümlerini üretmez. Yeni geliştirme öncesinde mevcut ownership ve bağımlılık kayıtlarıyla doğrudan ve çapraz etkiler belirlenir; örneğin teklif hesabındaki değişikliğin sözleşme, finans, hakediş, karşı rol ve Sefer Abi etkileri değerlendirilir. Yeni geniş envanter zorunlu değildir. Etkilenen ilişkiler güncellenir ve doğrulanır; etkilenmeyen ilişkiler korunur.

## 3. Standart milestone döngüsü

1. Giriş: roadmap kapsamı, müşteri değeri, ölçülebilir bitiş kriterleri, kaynak/branch/HEAD, kanonik runtime ve DB kimliği, önceki kabul ve kaynak başlangıç durumu. Mevcut bağlayıcı kabul koşullarını başta sabitle; çalışma sırasında keyfî yeni şart ekleme.
2. Etki analizi ve geliştirme: yalnız mevcut milestone hedefi; etkilenen işlevleri, rolleri, API/veri sözleşmelerini ve güvenlik sınırlarını belirle; mevcut ürün sahiplerini ve mekanizmaları kullan.
3. Bütünlük: etkilenen testler, ownership, scriptler, kılavuzlar, SSOT ve gerekli diğer ilişkiler güncellenir.
4. Teknik güvence: ilgili unit/integration, lint, güvenlik, migration ve regresyon kontrolleri; mevcut zorunlu kapılar korunur.
5. Build: API/frontend ve diğer etkilenen servisleri onaylı aynı kaynak kimliğinden mevcut kanonik servisler üzerinde güncelle; kaynak/runtime eşleşmesini ve geri dönüş koşullarını doğrula.
6. Fonksiyonel kabul: gerçek Chromium/uygun cihaz, gerçek rol işlemleri, roller arası sonuçlar, doğal Türkçe Sefer Abi davranışı, ilgili responsive ve tenant/RBAC/KVKK negatifleri. Planlı veya bağlayıcı public/same-build kanıtı gerekiyorsa uygula. Kullanıcının işlemi gerçekten tamamlayabilmesi, Türkçe metin ve hata mesajlarının anlaşılır olması, gereksiz adımlar, ilgili mobil/responsive kullanım ve gerçek sonuçlar kabulün parçasıdır.
7. Düzeltme: somut kusurun en küçük kalıcı kök çözümü ve gerekli regresyonu. Etkilenmeyen PASS kabullerini yeniden açma.
8. Çıkış: geçerli `verify:repo`, `verify:final` ve diğer ilgili zorunlu doğrulama zincirleri, kaynak birikimi kontrolü, geçici kaynak temizliği, gerekli kabul kanıtları, güncel dokümanlar ve ledger, commit, mevcut kuralların gerektirdiği Git teslimi ve handoff. Kaynak kimliği, çalışan build ve kabul kanıtının uyumunu koru.
9. Sonraki milestone: yalnız ilgili zorunlu çıkış kapıları kanıtlandığında mevcut temel üzerinden ilerle.

Teknik checker başarısı tek başına ürün kabulü değildir. PASS, PASS_WITH_SCOPE, NOT_PROVEN ve FAIL ayrı tutulur. Önceki PASS yalnız gerçek bağımlılık değişikliği, regresyon, kanıt geçersizliği veya planlı gerekli kabul nedeniyle yeniden açılır. Kapsamlı sistem testleri planlı ana aşamalarda ya da gerçek çapraz etki halinde çalıştırılır.

### 3.1. Bağlayıcı milestone kapanış ölçütleri

| Ölçüt | Çıkış hedefi |
|---|---|
| Onaylı milestone kapsamı | Eksiksiz uygulanmış ve gerçek sonuçla doğrulanmış |
| Bilinen kapsam içi ürün kusuru | 0 |
| Bilinen kritik güvenlik kusuru | 0 (ilgili zorunlu güvenlik kapıları ayrıca korunur) |
| Uygulanabilir zorunlu kabul testleri | %100 PASS; kanıtlanmamış zorunlu kabul 0 |
| Etkilenen önceki işlevler | Gerekli regresyon ve gerçek etki kanıtıyla korunmuş |
| Açıklanamayan yeni kaynak birikimi | 0 |
| İlgili yürürlükteki dokümantasyon çelişkisi | 0 |
| Sahipsiz yeni kaynak | 0 |
| Kaynak/runtime uyumsuzluğu | 0 |
| Onaysız kapsam değişikliği | 0 |

Bunlar ölçülmüş güncel sonuçlar değil, bağlayıcı çıkış hedefleridir. Mutlak kusursuzluk garantisi değildir. Uygulanabilir zorunlu bir kapı NOT_PROVEN, FAIL veya yetersiz kapsamlı PASS_WITH_SCOPE ise kapanış yapılmaz; kapsamın yeterliliği mevcut kabul sözleşmesine göre belirlenir. Bağımsız açık bulgular açıkça kayıtlı kalır. Mevcut kullanıcı onaylı gelecek aşama kapıları (özellikle #35/#36/#38) kapatılmış gösterilmez.

## 4. Kapsam sapmasını engelleme

| Bulgu | Karar |
|---|---|
| Mevcut kapsamı engelleyen ürün kusuru | Kök nedeni düzelt, ilgili regresyonu çalıştır, ana işe dön. |
| Gerçek güvenlik/veri bütünlüğü sorunu | Etkiyi sınıflandır, gerekli korumayı sağla; zorunlu kapıyı atlama. |
| Harness veya launcher kusuru | En küçük gerekli düzeltmeyi mevcut sahibinde yap. |
| Runtime/yapılandırma kusuru veya eski build | Doğru runtime, bağımlılık ve kaynak kimliğini düzelt; ürün kusuru gibi ele alma. |
| DEMO veri eksikliği | Mevcut yetkili ürün akışıyla gerekli test kaydını oluştur; güvenlik sınırını bypass etme. |
| Kabul kanıtı eksikliği | Eksik davranışı gerçek kabul ile doğrula; kanıt eksikliğini otomatik olarak ürün kusuru veya PASS sayma. |
| Bağımsız, engelleyici olmayan bulgu | Mevcut backlog'a bir kez kaydet: etki, sahip, hedef milestone. Ana işe devam et. |
| Çevresel engel veya operatör onayı | Somut engeli ve gereken kararı bildir; bağımsız güvenli işleri sürdür. |
| Aynı sonuçsuz denemenin tekrarı | Yeni kanıt olmadan tekrar etme; kök nedeni veya çözüm yöntemini değiştir. |
| Mimari, roadmap veya zorunlu kabul değişikliği | Açık kullanıcı kararı olmadan uygulama veya erteleme. |

Yeni geniş keşif, gereksiz refactoring, paralel harness, yeniden kabul veya backup döngüsü açma. Yeni deneme ancak yeni somut kanıt, farklı doğrulanabilir kök neden veya değişmiş koşul varsa yapılır. Sonuçsuz aynı deneme tekrarlanmaz; değişmeyen engel ve gereken karar bildirilir. Bir bulgu için bütün çalışma planını yeniden yazma.

## 5. Teknik kaynak sürdürülebilirliği

- Mevcut Compose/lifecycle/ownership ve governance mekanizmalarına giriş-çıkış kaynak kontrollerini bağla. Sadece doküman veya rapor üretmek yeterli değildir.
- Container, image, volume, build-cache, geçici süreçler ve repository çıktıları için açık sahiplik, amaç, saklama ve kaldırılma koşulları oluşturulduğu anda belli olsun.
- İzolasyon yalnız gerekli migration/restore/yıkıcı güvenlik veya gerçekten gerekli testlerde; geçici, sınırlandırılmış ve güvenli kapanış temizliğiyle. Başarı ve hata yollarını kapsa.
- Açıklanamayan yeni kaynak birikimini çöz; güvenli kaldırılabilir geçici kaynakları görev sonunda temizle. Kontrollü gerçek fixture ile mekanizmayı kanıtla. Genel kontrolsüz prune veya başka projeye zarar verme yok.
- DEMO için son doğrulanmış geri yüklenebilir yedek ve önceki sağlam geri dönüş noktası ile gerekli rollback korunur; gereksiz tarihsel disposable DEMO verisi için ayrı ayrı backup üretme. Üretim saklama politikasını bu karar değiştirmez.
- Aktif ve gerekli veriler, güvenlik kayıtları, kabul kanıtları, diğer projeler ve gerçekten aidiyeti belirsiz veriler korunur. Riskli reset, migration, cutover, silme ve bakım için geçerli kapsamlı yetki ve geri dönüş güvencesi gerekir.
- Mantıksal Docker alanı ile Windows fiziksel disk kazanımını ayrı ölç. VHDX compact güvenli koşul ve gerekli bakım yetkisi olmadan çalıştırılmaz.

### 5.1. Yaşayan DEMO veri disiplini

Tek kanonik DEMO içinde üç veri grubu ayırt edilir: asgari temel/referans kayıtlar, gerçek rol işlemleriyle gelişen yaşayan iş kayıtları ve kontrollü test kayıtları. Mevcut domain/tenant/fixture mekanizmalarını kullanarak testleri tekrarlanabilir, idempotent veya kontrollü geri alınabilir ve birbirini bozmayan biçimde yürüt. Her test ana iş kayıtlarını kontrolsüz değiştirmemeli; normal iş akışını doğrudan SQL ile taklit ederek gerçek kullanıcı kabulü üretilmemelidir. Yıkıcı testler gerektiğinde geçici izolasyonda yürütülür. Yeni özellikler aynı kanonik DEMO’yu zenginleştirir; her milestone’da sıfır DB/seed kurulmaz.

### 5.2. Build, rollback, performans ve maliyet

- Güncel kaynak kimliği, etkilenen build/artifact kimlikleri ve çalışan runtime arasındaki ilişki doğrulanır. Bir build başarısız olduğunda mevcut güvenli geri dönüş yöntemleriyle son sağlam uyumlu sürüme dönülebilmelidir; şema uyumluluğu ve veri güvenliği ayrıca değerlendirilir. Her build için kalıcı ikinci stack veya yeni yedek zorunluluğu üretilmez.
- Container sayısının yanında CPU, RAM, disk, DB büyümesi, ilgili API yanıt süreleri ve OSRM/solver hesaplama maliyeti mevcut ölçüm mekanizmalarıyla izlenir. Mevcut kabul eşikleri esas alınır; bulunmayan sayısal performans eşikleri uydurulmaz. Yeni bağlayıcı limitler gerektiğinde gerçek ölçüm ve kullanıcı kararıyla belirlenir.
- Mevcut 15.000 TL/ay toplam lansman altyapı gideri sınırı kapasite ve gerçek maliyet kanıtıyla gözetilir; yalnız 6–7 container kullanmak bu hedefin sağlandığını kanıtlamaz.
- Her milestone müşteri faydası, iş kolaylığı, hata azaltma ve maliyet etkisi açısından kendi kapsamı içinde değerlendirilir; bu değerlendirme ayrı bir rapor veya governance projesine dönüşmez.

## 6. Bir defalık M18–M19 geçişi

Mevcut ana prompt ve güncel Codex checkpoint'lerinden devam edilir. Yeni ayrı sadeleştirme projesi açılmaz.

1. M19 izole gerçek API/Chromium kabulü ve commit. Sonuç gelmeden kabul edilmiş sayma.
2. M18'in zorunlu birleştirme öncesi teknik kapılarını uzlaştır; kontrollü birleşim adayını oluştur. Aday doğrulaması nihai merge kabulünün yerine geçmez.
3. Mevcut kanonik belgeleri ve çalışan teknik mekanizmaları bu kararla uyumlu hale getir.
4. Yetkili birleşik kaynaktan temiz build, boş kanonik DB, güncel migration zinciri, güvenli roller, altı çekirdek servis ve gerekliyse Worker.
5. Asgari seed ve sekiz rolün gerçek ürün işlemleriyle yaşayan DEMO; mevcut 636 aktif işlev/95 route kanıtları ve M19 kapsamı korunur, gerçek etkilere göre yeniden doğrulanır.
6. Birleşik same-build fonksiyonel, güvenlik ve kaynak birikmeme kabulü; nihai `verify:repo`, `verify:final` ve diğer gerçekten uygulanabilir zorunlu kapılar.
7. Yeni ortam doğrulandıktan sonra yetkilendirilmiş gereksiz eski DEMO kaynaklarının tasfiyesi. Güvenli bakım koşulları sağlanırsa VHDX fiziksel alan geri kazanımı. Açık kalan bakım veya kabul engeli açıkça kayıt altında tutulur; zorunlu kapı kullanıcı kararı olmadan ertelenmez.
8. Nihai kanonik sahiplik, kabul, commit ve güncel Master Handoff; ardından #20 mevcut kanonik temel üzerinde başlar.

#35/#36/#38 üretim güvenliği kapıları açık ve BLOCKING_NOT_PROVEN olarak korunur; ürün lansmana hazır gösterilmez. Mevcut M18/M19 nihai kabul durumları güncel Codex kanıtından alınır; bu karar kaydı tek başına kabul makbuzu değildir.

## 7. ChatGPT ve Codex çalışma sözleşmesi

ChatGPT her yeni prompttan önce ana hedefe katkıyı, kapsamı, mevcut mekanizma kullanımını, önceki kazanımların korunmasını, gerçek fonksiyonel kabulü, dokümantasyon/kaynak bütünlüğünü ve kesin çıkış koşulunu değerlendirir. Kullanıcının aynı ilkeleri tekrar hatırlatmasına gerek bırakmadan uygular. Codex'in gerçek repository ve runtime kanıtı mevcut durumu belirler; ChatGPT'nin önerisi uygulama kanıtı değildir.

Her Codex sonucu beş başlıkla değerlendirilir: **mevcut aşama, kanıtla tamamlanan işler, somut engel, ana çizgiden sapma, tek sonraki adım.** Çalışan ana paket varken sırf karar tekrarı için yeni prompt verilmez. Ana çizgiye uyum için yeni bir governance projesi açılmaz. Mevcut aşama ve checkpoint korunur; yalnız somut engel veya gerekli bir sonraki adım için yönlendirme yapılır.

## 8. Karar kaydının yürürlüğe alınması ve sürüm disiplini

Bu dosya mevcut `docs/SeferPakt_Ana_Cizgi_Karar_Kaydi_2026-11-27.md` yolunda V1’in yerine geçer. Root AGENTS.md ve mevcut kanonik SSOT dosyayı bağlayıcı kullanıcı karar kaydı olarak referanslar; ilgili alt talimatlar, script/harness kılavuzları, runbook ve kabul kurallarıyla çelişki bırakılmaz. Dosya Git sürüm kontrolüne dahil edilir; yeni paralel SSOT veya bağımsız kontrol zinciri oluşturulmaz. Değişiklik yalnız açık kullanıcı kararıyla aynı dosyada sürümlenir.

Bu dosyanın güncellenmesi repository’ye işlendiği, teknik mekanizmaların çalıştığı veya M18/M19’un kapandığı anlamına gelmez. Mevcut konsolidasyon paketinde uygulama ve kanıt doğrulanır. Kural uygulaması kanıtlanmadan tamamlanmış sayılmaz.

**Ana çizgi:** Tek ürün · Tek roadmap · Tek yaşayan kanonik DEMO · 6–7 çekirdek servis · Bütünleşik kalite güvencesi · Kesintisiz ürün geliştirme.

