; Registers Open Page with Windows so it appears in Settings > Apps > Default apps.
!macro customInstall
  ; The exe must stay castLabs' original (no icon inside), so the shortcuts carry the Open Page icon instead.
  ${if} ${FileExists} "$newStartMenuLink"
    CreateShortCut "$newStartMenuLink" "$appExe" "" "$INSTDIR\resources\icon.ico" 0 "" "" "${APP_DESCRIPTION}"
    WinShell::SetLnkAUMI "$newStartMenuLink" "OpenPage.Browser"
  ${endif}
  ${if} ${FileExists} "$newDesktopLink"
    CreateShortCut "$newDesktopLink" "$appExe" "" "$INSTDIR\resources\icon.ico" 0 "" "" "${APP_DESCRIPTION}"
    WinShell::SetLnkAUMI "$newDesktopLink" "OpenPage.Browser"
  ${endif}
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\OpenPage\DefaultIcon" "" "$INSTDIR\resources\icon.ico,0"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\OpenPage" "" "Open Page"
    WriteRegStr HKCU "Software\Clients\StartMenuInternet\OpenPage\shell\open\command" "" '"$INSTDIR\Open Page.exe"'
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\OpenPage\Capabilities" "ApplicationName" "Open Page"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\OpenPage\Capabilities" "ApplicationIcon" "$INSTDIR\resources\icon.ico,0"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\OpenPage\Capabilities" "ApplicationDescription" "Fast, private web browser"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\OpenPage\Capabilities\URLAssociations" "http" "OpenPageURL"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\OpenPage\Capabilities\URLAssociations" "https" "OpenPageURL"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\OpenPage\Capabilities\FileAssociations" ".htm" "OpenPageURL"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\OpenPage\Capabilities\FileAssociations" ".html" "OpenPageURL"
  WriteRegStr HKCU "Software\RegisteredApplications" "Open Page" "Software\Clients\StartMenuInternet\OpenPage\Capabilities"
  WriteRegStr HKCU "Software\Classes\OpenPageURL" "" "Open Page Document"
  WriteRegStr HKCU "Software\Classes\OpenPageURL" "URL Protocol" ""
  WriteRegStr HKCU "Software\Classes\OpenPageURL\DefaultIcon" "" "$INSTDIR\resources\icon.ico,0"
  WriteRegStr HKCU "Software\Classes\OpenPageURL\shell\open\command" "" '"$INSTDIR\Open Page.exe" "%1"'
!macroend

!macro customUnInstall
  DeleteRegKey HKCU "Software\Clients\StartMenuInternet\OpenPage"
  DeleteRegValue HKCU "Software\RegisteredApplications" "Open Page"
  DeleteRegKey HKCU "Software\Classes\OpenPageURL"
!macroend
