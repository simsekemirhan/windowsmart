; MOG Desktop - NSIS özel adımları
; Kaldırma sırasında Windows masaüstü simgeleri güvenle eski haline getirilir.

!macro customUnInstall
  ; Simgeleri biz gizlediysek geri aç (kullanıcı kendisi gizlemişse dokunma)
  nsExec::Exec 'powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File "$INSTDIR\resources\scripts\desktop-icons.ps1" -Action Restore -StateFile "$APPDATA\MOG Desktop\state.json"'
  ; Otomatik başlatma kaydını temizle
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "MOG Desktop"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "com.mog.desktop"
!macroend

!macro customInstall
  ; Güncelleme sırasında önceki sürüm simgeleri gizlemiş olabilir; yeni sürüm açılışında tekrar uygulanır.
!macroend
