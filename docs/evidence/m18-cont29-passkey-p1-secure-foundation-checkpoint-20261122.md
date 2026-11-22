# M18 CONT-29 — Passkey P1 Secure Foundation Checkpoint

Tarih: 2026-11-22
Branch: `m18-totp-removal-passkey-corrective-20261122`
Referans: `5da639672e74a5adb43444dd3acca0afff66fe83`
Kaynak fingerprint: `06225d53cff6790af8c04bb13b1a8fec9414807173e1769a1482ccbd9303d45f`

## Kapsam

Bu checkpoint yalnız CONT-29 P1 Passkey temelini kapsar. Kaynak fingerprint'i, `git ls-files` çıktısındaki `docs/evidence/` ve generated `docs/LOCKED_INVARIANT_VIOLATION_LEDGER_V1.{json,md}` dosyaları dışındaki dosyalar ile aşağıdaki altı yeni P1 kaynağın sıralı `path + raw SHA-256` manifestinin SHA-256 değeridir:

- `backend/prisma/migrations/20261122120000_m18_passkey_foundation_01/migration.sql`
- `backend/scripts/m18_cont29_passkey_p1_browser_server.mjs`
- `backend/scripts/m18_cont29_passkey_p1_contract_check.mjs`
- `backend/src/auth/passkey.js`
- `backend/src/routes/passkeys.js`
- `web/src/utils/passkey.js`

Toplam kaynak girdisi: 3299; bunun 3293'ü frozen kaynak, 6'sı P1 kaynağıdır. `node_modules`, build çıktıları, sırlar, tokenlar, credential değerleri, runtime verileri ve generated governance ledger çıktıları fingerprint kapsamına alınmamıştır.

## Gerçek kaynak değişiklikleri

- `@simplewebauthn/server` `13.2.0`, backend'in Node 20 Alpine tabanıyla uyumlu olacak şekilde exact sürüme sabitlendi.
- `@simplewebauthn/browser` `13.2.0` exact sürüme sabitlendi.
- Kullanıcı/tenant bağlı `WebAuthnCredential` ve tek kullanımlık `WebAuthnChallenge` Prisma modelleri ve henüz uygulanmamış migration eklendi.
- Challenge; kısa ömürlü, oturum sürümü/token/ROOM/COMPANY kapsamına bağlı ve transaction içindeki atomic claim ile tek kullanımlıdır.
- Registration ve assertion tarafında origin, RP ID ve `userVerification=required` doğrulaması vardır.
- Credential public key/counter/metadata saklanır; private key sunucuya alınmaz.
- Credential iptali kullanıcı kapsamlıdır ve son aktif credential'ın iptaline izin verilmez.
- Passkey step-up proof üretilir; `requireStepUpWrite` ve kritik yazma yolları bu pakette değiştirilmemiştir.
- Node `Buffer`'ın havuz belleğini WebAuthn'e sızdıran gerçek byte-aralığı kusuru `Uint8Array` dönüşümüyle giderildi; contract check'e kalıcı regresyon eklendi.
- TOTP middleware, step-up guard'ları, production registration re-auth ve tarihsel TOTP migration/audit geçmişi değiştirilmedi.

## Doğrulama

| Kontrol | Sonuç | Kapsam |
|---|---|---|
| Prisma format/validate/generate | PASS | Şema geçerli; migration canonical DB'ye uygulanmadı |
| Backend lint/syntax | PASS | 1510 dosya syntax taraması, ESLint hata yok |
| Web lint | PASS | 0 hata; 9 mevcut warning |
| Web build | PASS | Vite production build |
| CONT-29 P1 contract | PASS | 15 güvenlik sözleşmesi kontrolü |
| Feature flag kapalı | PASS | `PASSKEY_PROVIDER_NOT_READY`, 503 |
| Production origin/RP eksik | PASS | `PASSKEY_CONFIGURATION_INVALID`, 503 |
| Global locked invariant suite | PASS | Due-now ihlal/unproven/coverage gap: 0 |
| `git diff --check` | PASS | Hata yok |

İzole gerçek Chromium kanıtında, localhost origin ve in-memory disposable DB üzerinde:

- Credential registration: PASS.
- Assertion ve kısa ömürlü step-up proof: PASS.
- Expired challenge: 401 `PASSKEY_CHALLENGE_INVALID`.
- Yanlış origin/RP ID: 401 `PASSKEY_ASSERTION_INVALID`.
- Yanlış kullanıcı/tenant: 401 `PASSKEY_CHALLENGE_INVALID`.
- Eşzamanlı replay: bir istek PASS, ikinci istek 401 `PASSKEY_CHALLENGE_INVALID`.
- Revoked credential: options isteği 403 `PASSKEY_SETUP_REQUIRED`.
- User verification kapalı sanal authenticator: tarayıcı assertion'ı `NotAllowedError` ile reddetti; sunucu sözleşmesi de UV zorunludur.

Bu Chromium kanıtı gerçek browser davranışıdır; disposable in-memory test runtime'ıdır ve canonical DB/production kabulü değildir. Credential ID, token, PIN, kişisel veri ve gizli değerler bu checkpoint'e yazılmamıştır.

## Henüz yapılmayanlar

- Migration canonical veya production DB'ye uygulanmadı.
- Kullanıcıya dönük Passkey kayıt/cihaz yönetimi ekranı tamamlanmadı.
- İlk credential kaydının ürün içi yetkilendirme UX'i ve recovery akışı tamamlanmadı.
- Passkey proof henüz `requireStepUpWrite` yerine otomatik bağlanmadı; TOTP güvenlik kapısı korunuyor.
- Production domain, WebAuthn RP ID/origin, backup/restore ve canonical runtime kabulü belirlenmedi.
- Production image, public same-build ve canonical cutover kanıtı üretilmedi.
- SMS entegrasyonu bu paketin dışındadır.
- `npm audit` içinde P1 bağımlılıklarından kaynaklanmayan mevcut/transitive güvenlik borcu vardır; otomatik `audit fix` çalıştırılmadı.

## Kabul kararı

`CONT-29_PASSKEY_P1_FOUNDATION=PASS_WITH_SCOPE`

P1 temelinin kod ve disposable Chromium güvenlik davranışı kanıtlandı. Production kullanıma açma, TOTP kaldırma, kritik yazmalara step-up entegrasyonu ve #18 kapanışı için yukarıdaki açık koşullar devam eder. `FULL_D_LEVEL_CLOSED` ve `#19` durumu değiştirilmez.
