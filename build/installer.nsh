; Kajet: dodatki do instalatora (electron-builder, nsis.include)
;   - strona „Partnerzy” po wyborze folderu: trzy karty z obrazkiem, klik otwiera stronę w przeglądarce
;   - slajdy partnerów podczas kopiowania plików: systemowa kontrolka SysAnimate32 i plik AVI,
;     więc w trakcie instalacji nie działa żaden kod NSIS; gdy się nie uda, zostaje zwykły obrazek
;   - link do partnera na stronie końcowej
; Obrazki rysuje scripts/make-installer-art.js w pięciu skalach; wybieramy tę, która pasuje do rozmiaru okna.
; Nic nie jest zaznaczone, pobierane ani otwierane bez kliknięcia.
; Plik musi być zapisany jako UTF-8 z BOM.

ManifestDPIAware true

!include nsDialogs.nsh
!include LogicLib.nsh
!include WinMessages.nsh

!define KJ_OBRAZKI "${BUILD_RESOURCES_DIR}\instalator"
!define KJ_UTM "?utm_source=kajet&utm_medium=installer"
!define KJ_PZ_URL "https://prozlecenie.pl/${KJ_UTM}"
!define KJ_CS_URL "https://cyberscope.pl/${KJ_UTM}"
!define KJ_TAB_URL "https://tacticalops.fun/tabako/${KJ_UTM}"

!ifdef BUILD_UNINSTALLER
  !define MUI_CUSTOMFUNCTION_UNGUIINIT un.kjGuiInit
!else
  !define MUI_CUSTOMFUNCTION_GUIINIT kjGuiInit
  !define MUI_FINISHPAGE_LINK "$(kjFinishLink)"
  !define MUI_FINISHPAGE_LINK_LOCATION "${KJ_PZ_URL}"
  !define MUI_FINISHPAGE_LINK_COLOR "2743C4"
!endif

; $R9 = skala obrazków (96, 120, 144, 168, 192) według szerokości strony 300 DLU w pikselach
!macro kjSkala
  StrCpy $R9 96
  System::Call '*(i 0, i 0, i 300, i 140) p.R8'
  System::Call 'user32::MapDialogRect(p $HWNDPARENT, p R8)'
  System::Call '*$R8(i, i, i.R7, i)'
  System::Free $R8
  ${If} $R7 >= 900
    StrCpy $R9 192
  ${ElseIf} $R7 >= 825
    StrCpy $R9 168
  ${ElseIf} $R7 >= 675
    StrCpy $R9 144
  ${ElseIf} $R7 >= 600
    StrCpy $R9 120
  ${EndIf}
!macroend

; Wypakowuje do CEL jedną z pięciu wersji pliku
!macro kjPlik CEL NAZWA ROZSZ
  ${If} $R9 = 192
    File "/oname=${CEL}" "${KJ_OBRAZKI}\${NAZWA}-192.${ROZSZ}"
  ${ElseIf} $R9 = 168
    File "/oname=${CEL}" "${KJ_OBRAZKI}\${NAZWA}-168.${ROZSZ}"
  ${ElseIf} $R9 = 144
    File "/oname=${CEL}" "${KJ_OBRAZKI}\${NAZWA}-144.${ROZSZ}"
  ${ElseIf} $R9 = 120
    File "/oname=${CEL}" "${KJ_OBRAZKI}\${NAZWA}-120.${ROZSZ}"
  ${Else}
    File "/oname=${CEL}" "${KJ_OBRAZKI}\${NAZWA}-96.${ROZSZ}"
  ${EndIf}
!macroend

!macro customHeader
  LangString kjWelcomeTitle ${LANG_POLISH} "Witaj w instalatorze Kajetu"
  LangString kjWelcomeTitle ${LANG_ENGLISH} "Welcome to Kajet Setup"
  LangString kjWelcomeText ${LANG_POLISH} "Kajet to notatnik na komputer. Masz w nim wygodny edytor, foldery i tagi, zadania z terminami, kalendarz, fiszki i sejf na hasło.$\r$\n$\r$\nNotatki zapisują się na Twoim dysku. Nie musisz zakładać konta.$\r$\n$\r$\nProgram jest darmowy i ma otwarty kod. Instalator pokazuje reklamy trzech partnerów.$\r$\n$\r$\nUprawnienia administratora nie są potrzebne. Kliknij Dalej."
  LangString kjWelcomeText ${LANG_ENGLISH} "Kajet is a notebook for your computer. It has a comfortable editor, folders and tags, tasks with due dates, a calendar, flashcards and a password-protected vault.$\r$\n$\r$\nYour notes are saved on your own disk. You don't need an account.$\r$\n$\r$\nThe program is free and open source. This installer shows ads from three partners.$\r$\n$\r$\nAdministrator rights are not needed. Click Next."
  LangString kjPartnersTitle ${LANG_POLISH} "Partnerzy"
  LangString kjPartnersTitle ${LANG_ENGLISH} "Partners"
  LangString kjPartnersSub ${LANG_POLISH} "Reklama. Tę stronę możesz po prostu pominąć."
  LangString kjPartnersSub ${LANG_ENGLISH} "Advertisement. You can simply skip this page."
  LangString kjPartnersText ${LANG_POLISH} "Kliknij obrazek lub adres, aby otworzyć stronę w przeglądarce. Instalator poczeka."
  LangString kjPartnersText ${LANG_ENGLISH} "Click a picture or an address to open the website in your browser. Setup will wait."
  LangString kjPzText ${LANG_POLISH} "Opisz remont lub budowę, a fachowcy z okolicy przyślą Ci oferty. 63 usługi, dla zlecających za darmo."
  LangString kjPzText ${LANG_ENGLISH} "Describe a building job and local tradespeople send you offers. 63 services, free for clients."
  LangString kjCsText ${LANG_POLISH} "Polski portal o cyber-$\r$\nbezpieczeństwie: aktualności, analizy i praktyczne poradniki."
  LangString kjCsText ${LANG_ENGLISH} "Polish cybersecurity portal: news, analyses and practical guides."
  LangString kjTabText ${LANG_POLISH} "Gra akcji w kooperacji do 8 osób. Ucieknijcie nocą z wieżowca, zanim wejdzie SWAT."
  LangString kjTabText ${LANG_ENGLISH} "Co-op action game for up to 8 players. Escape a skyscraper at night before SWAT gets in."
  LangString kjFinishLink ${LANG_POLISH} "Reklama: ProZlecenie.pl, fachowcy z Twojej okolicy"
  LangString kjFinishLink ${LANG_ENGLISH} "Ad: ProZlecenie.pl, local tradespeople in Poland"
  !ifdef BUILD_UNINSTALLER
    !insertmacro kjFunkcjeDeinstalatora
  !else
    Var kjObrazPZ
    Var kjObrazCS
    Var kjObrazTAB
    Var kjKursor
    Var kjCzcionka
    !insertmacro kjFunkcjeInstalatora
  !endif
!macroend

; Kajet instaluje się tylko dla bieżącego użytkownika, więc pytanie „dla kogo” jest zbędne
!macro customInstallmode
  StrCpy $isForceCurrentInstall "1"
!macroend

!macro customWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "$(kjWelcomeTitle)"
  !define MUI_WELCOMEPAGE_TEXT "$(kjWelcomeText)"
  !insertmacro MUI_PAGE_WELCOME
!macroend

; To makro stoi tuż przed MUI_PAGE_INSTFILES, dlatego definicja na końcu dotyczy strony kopiowania
!macro customPageAfterChangeDir
  Page custom kjPartnersShow kjPartnersLeave
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW kjInstFilesShow
!macroend

!macro customUnInstall
  ; Wpis autostartu, jeśli użytkownik go włączył. Przy aktualizacji zostaje.
  ${IfNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${APP_ID}"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "electron.app.${PRODUCT_NAME}"
  ${EndIf}
!macroend

!macro kjFunkcjeDeinstalatora
  Function un.kjGuiInit
    InitPluginsDir
    !insertmacro kjSkala
    !insertmacro kjPlik "$PLUGINSDIR\modern-wizard.bmp" "bok-odinstaluj" "bmp"
    !insertmacro kjPlik "$PLUGINSDIR\kj-naglowek.bmp" "naglowek" "bmp"
    SetBrandingImage /IMGID=1046 /RESIZETOFIT "$PLUGINSDIR\kj-naglowek.bmp"
  FunctionEnd
!macroend

; Karta partnera: obrazek, nazwa, opis i adres; cała otwiera tę samą stronę
!macro kjKarta X KTO NAZWA OPIS ADRES FUNKCJA UCHWYT
  !insertmacro kjPlik "$PLUGINSDIR\kj-${KTO}.bmp" "partner-${KTO}" "bmp"
  ${NSD_CreateBitmap} ${X}u 18u 96u 54u "${NAZWA}"
  Pop $1
  ${NSD_SetStretchedImage} $1 "$PLUGINSDIR\kj-${KTO}.bmp" ${UCHWYT}
  ${NSD_OnClick} $1 ${FUNKCJA}
  ${NSD_CreateLabel} ${X}u 76u 96u 10u "${NAZWA}"
  Pop $2
  SendMessage $2 ${WM_SETFONT} $kjCzcionka 0
  ${NSD_OnClick} $2 ${FUNKCJA}
  ${NSD_CreateLabel} ${X}u 87u 96u 41u "${OPIS}"
  Pop $2
  ${NSD_OnClick} $2 ${FUNKCJA}
  ${NSD_CreateLink} ${X}u 129u 96u 10u "${ADRES}"
  Pop $2
  ${NSD_OnClick} $2 ${FUNKCJA}
!macroend

!macro kjFunkcjeInstalatora
  ; Podmienia obrazki MUI na ostre w tej skali i w języku instalatora
  Function kjGuiInit
    InitPluginsDir
    !insertmacro kjSkala
    ${If} $LANGUAGE = ${LANG_POLISH}
      !insertmacro kjPlik "$PLUGINSDIR\modern-wizard.bmp" "bok-pl" "bmp"
    ${Else}
      !insertmacro kjPlik "$PLUGINSDIR\modern-wizard.bmp" "bok-en" "bmp"
    ${EndIf}
    !insertmacro kjPlik "$PLUGINSDIR\kj-naglowek.bmp" "naglowek" "bmp"
    SetBrandingImage /IMGID=1046 /RESIZETOFIT "$PLUGINSDIR\kj-naglowek.bmp"
  FunctionEnd

  Function kjPartnersShow
    ${If} ${isUpdated}
      Abort
    ${EndIf}
    !insertmacro MUI_HEADER_TEXT "$(kjPartnersTitle)" "$(kjPartnersSub)"
    nsDialogs::Create 1018
    Pop $0
    ${If} $0 == error
      Abort
    ${EndIf}
    !insertmacro kjSkala
    CreateFont $kjCzcionka "$(^Font)" "$(^FontSize)" "700"

    ${NSD_CreateLabel} 0 0 100% 10u "$(kjPartnersText)"
    Pop $3
    ; bez SS_NOTIFY napis nie przejmuje myszy, więc zostaje na nim zwykły kursor
    System::Call 'user32::GetWindowLong(p r3, i ${GWL_STYLE}) i.r4'
    IntOp $4 $4 & 0xFFFFFEFF
    System::Call 'user32::SetWindowLong(p r3, i ${GWL_STYLE}, i r4)'

    !insertmacro kjKarta 0 "pz" "ProZlecenie.pl" "$(kjPzText)" "prozlecenie.pl" kjOtworzPZ $kjObrazPZ
    ; dłoń nad kartami: kursor klasy „Static”, przywracany przy wyjściu ze strony
    System::Call 'user32::LoadCursor(p 0, p 32649) p.r4'
    System::Call 'user32::SetClassLong(p r1, i -12, p r4) p.s'
    Pop $kjKursor
    !insertmacro kjKarta 102 "cs" "CyberScope.pl" "$(kjCsText)" "cyberscope.pl" kjOtworzCS $kjObrazCS
    !insertmacro kjKarta 204 "tab" "Escape from Tabako" "$(kjTabText)" "tacticalops.fun/tabako" kjOtworzTAB $kjObrazTAB

    nsDialogs::Show

    ; tu wracamy po Dalej, Wstecz i Anuluj
    FindWindow $1 "Static" "" $HWNDPARENT
    ${If} $1 <> 0
    ${AndIf} $kjKursor <> 0
      System::Call 'user32::SetClassLong(p r1, i -12, p $kjKursor)'
    ${EndIf}
    ${NSD_FreeImage} $kjObrazPZ
    ${NSD_FreeImage} $kjObrazCS
    ${NSD_FreeImage} $kjObrazTAB
    System::Call 'gdi32::DeleteObject(p $kjCzcionka)'
  FunctionEnd

  Function kjPartnersLeave
  FunctionEnd

  Function kjOtworzPZ
    Pop $0
    ExecShell "open" "${KJ_PZ_URL}"
  FunctionEnd
  Function kjOtworzCS
    Pop $0
    ExecShell "open" "${KJ_CS_URL}"
  FunctionEnd
  Function kjOtworzTAB
    Pop $0
    ExecShell "open" "${KJ_TAB_URL}"
  FunctionEnd

  ; Strona kopiowania: pasek postępu u góry, pod nim slajdy zamiast pustego dziennika
  Function kjInstFilesShow
    !insertmacro kjSkala
    ShowWindow $mui.InstFilesPage.Log ${SW_HIDE}
    ShowWindow $mui.InstFilesPage.ShowLogButton ${SW_HIDE}
    ShowWindow $mui.InstFilesPage.Text ${SW_HIDE}

    ; $5 = szerokość strony, $6 = wysokość paska, $7 = góra obrazka, $8 = wysokość obrazka
    System::Call '*(i 300, i 10, i 18, i 122) p.r0'
    System::Call 'user32::MapDialogRect(p $HWNDPARENT, p r0)'
    System::Call '*$0(i.r5, i.r6, i, i.r8)'
    System::Free $0
    System::Call '*(i 0, i 18, i 0, i 0) p.r0'
    System::Call 'user32::MapDialogRect(p $HWNDPARENT, p r0)'
    System::Call '*$0(i, i.r7, i, i)'
    System::Free $0
    System::Call 'user32::MoveWindow(p $mui.InstFilesPage.ProgressBar, i 0, i 0, i r5, i r6, i 1)'

    ${If} $LANGUAGE = ${LANG_POLISH}
      !insertmacro kjPlik "$PLUGINSDIR\kj-slajdy.avi" "slajdy-pl" "avi"
    ${Else}
      !insertmacro kjPlik "$PLUGINSDIR\kj-slajdy.avi" "slajdy-en" "avi"
    ${EndIf}
    System::Call '*(i 8, i 0x80) p.r0'
    System::Call 'comctl32::InitCommonControlsEx(p r0)'
    System::Free $0
    ; WS_CHILD | WS_VISIBLE | WS_CLIPSIBLINGS | ACS_CENTER | ACS_AUTOPLAY
    System::Call 'user32::CreateWindowEx(i 0, w "SysAnimate32", w "", i 0x54000005, i 0, i r7, i r5, i r8, p $mui.InstFilesPage, p 0, p 0, p 0) p.r1'
    StrCpy $2 0
    ${If} $1 <> 0
      SendMessage $1 0x0467 0 "STR:$PLUGINSDIR\kj-slajdy.avi" $2   ; ACM_OPENW
    ${EndIf}
    ${If} $2 = 0
      ${If} $1 <> 0
        System::Call 'user32::DestroyWindow(p r1)'
      ${EndIf}
      !insertmacro kjPlik "$PLUGINSDIR\kj-zapas.bmp" "slajdy-zapas" "bmp"
      ; WS_CHILD | WS_VISIBLE | WS_CLIPSIBLINGS | SS_BITMAP
      System::Call 'user32::CreateWindowEx(i 0, w "Static", w "", i 0x5400000E, i 0, i r7, i r5, i r8, p $mui.InstFilesPage, p 0, p 0, p 0) p.r1'
      ${If} $1 <> 0
        ${NSD_SetStretchedImage} $1 "$PLUGINSDIR\kj-zapas.bmp" $2
      ${EndIf}
    ${EndIf}
  FunctionEnd
!macroend