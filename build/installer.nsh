; Cutroom - extra installer pages (electron-builder includes this file automatically).
; Keep this file plain ASCII: NSIS reads it without a byte-order mark.

!ifndef BUILD_UNINSTALLER
  ; Welcome page, skipped when Cutroom updates itself
  !macro customWelcomePage
    !insertmacro skipPageIfUpdated
    !define MUI_WELCOMEPAGE_TITLE "Welcome to Cutroom ${VERSION}"
    !define MUI_WELCOMEPAGE_TEXT "Cutroom is a free editor for video, photos and animation.$\r$\n$\r$\nSetup installs Cutroom just for you by default, so you do not need administrator rights. It adds Cutroom to the Start menu and your desktop.$\r$\n$\r$\nAlready have Cutroom? This updates it. Your projects, presets and settings are kept.$\r$\n$\r$\nClick Next to continue."
    !insertmacro MUI_PAGE_WELCOME
  !macroend

  ; Finish page wording
  !define MUI_FINISHPAGE_TITLE "Cutroom is ready"
  !define MUI_FINISHPAGE_TEXT "Cutroom ${VERSION} is installed.$\r$\n$\r$\nCutroom checks GitHub for new versions by itself and can update in one click. You can also use Help > Check for updates."

  ; cutroom:// join links (sent by a friend who hosts an editing session) open Cutroom
  ; straight away, even before Cutroom has been started once.
  !macro customInstall
    WriteRegStr SHELL_CONTEXT "Software\Classes\cutroom" "" "URL:Cutroom join link"
    WriteRegStr SHELL_CONTEXT "Software\Classes\cutroom" "URL Protocol" ""
    WriteRegStr SHELL_CONTEXT "Software\Classes\cutroom\DefaultIcon" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME},0"
    WriteRegStr SHELL_CONTEXT "Software\Classes\cutroom\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"'
  !macroend
!endif

!ifdef BUILD_UNINSTALLER
  ; Leave the join-link entry in place during an update; remove it on a real uninstall.
  !macro customUnInstall
    ${ifNot} ${isUpdated}
      DeleteRegKey SHELL_CONTEXT "Software\Classes\cutroom"
      DeleteRegKey HKCU "Software\Classes\cutroom"
    ${endIf}
  !macroend
!endif
