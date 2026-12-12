# MOG Desktop – Akıllı Masaüstü Düzenleyicisi

Windows 10/11 (x64) için Electron tabanlı gerçek masaüstü uygulaması.

## Kurulum dosyası (Setup.exe) oluşturma
Windows'ta: `build-windows.cmd` çalıştırın → `release\MOG-Desktop-Setup-1.0.0.exe`
(veya GitHub'da *Actions → MOG Desktop - Windows Setup.exe* iş akışını çalıştırın).

Hızlı deneme: `run-desktop.cmd` (Setup gerekmeden çalıştırır).

## Mimari
| Parça | Dosya |
|---|---|
| Ana süreç, tepsi, pencereler, IPC | `electron/main.cjs` |
| Yerel analiz motoru (ad/uzantı/içerik/ZIP/proje sürümü/çift dosya) | `electron/analyzer.cjs` |
| Windows simgelerini gizle / güvenli geri getir | `electron/scripts/desktop-icons.ps1` |
| Paneli masaüstü seviyesinde tutma (Win32) | `electron/native.cjs` |
| Arayüz (React) | `src/` |
| Kurulum / kaldırma | `electron-builder.yml`, `build/installer.nsh` |

## Güvenlik
- Tüm analiz yerel; arayüz CSP ile ağ erişiminden kısıtlıdır. Ağ yalnızca kullanıcı bir HTTPS güncelleme adresi girip denetlediğinde kullanılır.
- Dosyalar varsayılan olarak taşınmaz/silinmez (sanal gruplandırma). Yeniden adlandırma ve geri dönüşüm kutusuna gönderme yalnızca kullanıcı eylemiyle, onaylı yapılır.
- Simgeler yalnızca uygulama açıkken gizlenir. Geri getirme: normal çıkış, çökme (`uncaughtException`), oturum kapatma, kurtarma gözcüsü (ayrı süreç), sonraki açılış kurtarması, tepsi menüsündeki acil düğme ve kaldırıcı (NSIS).
