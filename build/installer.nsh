; Lets people choose the folder, for the current user only.
;
; Updating and uninstalling delete everything in the install folder. So the app always gets a folder
; of its own: a subfolder of the one that was chosen, unless the app is already there.

!macro customInstallMode
  StrCpy $isForceCurrentInstall "1"
!macroend

!macro customPageAfterChangeDir
  Var ownFolder

  !insertmacro skipPageIfUpdated
  !define MUI_PAGE_CUSTOMFUNCTION_LEAVE checkFolder
  !insertmacro MUI_PAGE_DIRECTORY

  Function checkFolder
    StrCpy $ownFolder "$INSTDIR"
    ${IfNot} ${FileExists} "$ownFolder\${APP_EXECUTABLE_FILENAME}"
      ${GetFileName} "$ownFolder" $0
      ${If} $0 != "${APP_FILENAME}"
        StrCpy $ownFolder "$ownFolder\${APP_FILENAME}"
      ${EndIf}
      ${DirState} "$ownFolder" $0
      ${If} $0 == 1
      ${AndIfNot} ${FileExists} "$ownFolder\${APP_EXECUTABLE_FILENAME}"
        MessageBox MB_OK|MB_ICONEXCLAMATION "This folder has other files in it:$\r$\n$ownFolder$\r$\n$\r$\nPlease choose another one."
        Abort
      ${EndIf}
    ${EndIf}

    ClearErrors
    CreateDirectory "$ownFolder"
    FileOpen $0 "$ownFolder\write-test.tmp" w
    ${If} ${Errors}
      MessageBox MB_OK|MB_ICONEXCLAMATION "The app cannot be installed here without administrator rights:$\r$\n$ownFolder$\r$\n$\r$\nPlease choose another folder."
      Abort
    ${EndIf}
    FileClose $0
    Delete "$ownFolder\write-test.tmp"
  FunctionEnd

  ; The folder page sets $INSTDIR again after checkFolder, so the subfolder is only applied on the next page.
  !define MUI_PAGE_CUSTOMFUNCTION_PRE useOwnFolder
  Function useOwnFolder
    ${If} $ownFolder != ""
      StrCpy $INSTDIR "$ownFolder"
    ${EndIf}
  FunctionEnd
!macroend
