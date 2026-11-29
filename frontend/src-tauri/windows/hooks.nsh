; Localized installed app name: Simplified Chinese -> 观枢. Other languages stay ClueArk.
; 2052 = LANG_SIMPCHINESE.
;
; This file is included at the top of Tauri's installer.nsi, before PRODUCTNAME /
; UNINSTKEY / Var AppStartMenuFolder exist. Do not use those symbols or
; MUI_STARTMENU_GETFOLDER here — they expand/compile too early and break makensis.
; STARTMENUFOLDER is empty, so the Start Menu shortcut is $SMPROGRAMS\ClueArk.lnk.
;
; NSIS CreateShortcut leaves IconLocation empty (",0"). Explorer then shows the
; generic white document icon. Stamp the exe path onto existing shortcuts.

!define CLUEARK_EN_NAME "ClueArk"
!define CLUEARK_CN_NAME "观枢"
!define CLUEARK_EXE "clueark-desktop.exe"
!define CLUEARK_UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\ClueArk"

!macro ClueArkSetShortcutIcon shortcut
  !insertmacro ComHlpr_CreateInProcInstance ${CLSID_ShellLink} ${IID_IShellLink} r0 ""
  ${If} $0 P<> 0
    ${IUnknown::QueryInterface} $0 '("${IID_IPersistFile}",.r1)'
    ${If} $1 P<> 0
      ${IPersistFile::Load} $1 '("${shortcut}", ${STGM_READWRITE})'
      ${IShellLink::SetIconLocation} $0 '("$INSTDIR\${CLUEARK_EXE}",0)'
      ${IPersistFile::Save} $1 '("${shortcut}",1)'
      ${IUnknown::Release} $1 ""
    ${EndIf}
    ${IUnknown::Release} $0 ""
  ${EndIf}
!macroend

; Rename fails when the Chinese shortcut already exists (upgrade). Replace, do not keep both.
!macro ClueArkReplaceShortcut from to
  ${If} ${FileExists} "${from}"
    ${If} ${FileExists} "${to}"
      Delete "${from}"
    ${Else}
      Rename "${from}" "${to}"
    ${EndIf}
  ${EndIf}
!macroend

!macro ClueArkStampShortcutIcons
  ${If} ${FileExists} "$DESKTOP\${CLUEARK_CN_NAME}.lnk"
    !insertmacro ClueArkSetShortcutIcon "$DESKTOP\${CLUEARK_CN_NAME}.lnk"
  ${ElseIf} ${FileExists} "$DESKTOP\${CLUEARK_EN_NAME}.lnk"
    !insertmacro ClueArkSetShortcutIcon "$DESKTOP\${CLUEARK_EN_NAME}.lnk"
  ${EndIf}
  ${If} ${FileExists} "$SMPROGRAMS\${CLUEARK_CN_NAME}.lnk"
    !insertmacro ClueArkSetShortcutIcon "$SMPROGRAMS\${CLUEARK_CN_NAME}.lnk"
  ${ElseIf} ${FileExists} "$SMPROGRAMS\${CLUEARK_EN_NAME}.lnk"
    !insertmacro ClueArkSetShortcutIcon "$SMPROGRAMS\${CLUEARK_EN_NAME}.lnk"
  ${EndIf}
  ${If} ${FileExists} "$SMPROGRAMS\${CLUEARK_EN_NAME}\${CLUEARK_CN_NAME}.lnk"
    !insertmacro ClueArkSetShortcutIcon "$SMPROGRAMS\${CLUEARK_EN_NAME}\${CLUEARK_CN_NAME}.lnk"
  ${ElseIf} ${FileExists} "$SMPROGRAMS\${CLUEARK_EN_NAME}\${CLUEARK_EN_NAME}.lnk"
    !insertmacro ClueArkSetShortcutIcon "$SMPROGRAMS\${CLUEARK_EN_NAME}\${CLUEARK_EN_NAME}.lnk"
  ${EndIf}
!macroend

Function ClueArkLocalizeInstalledName
  ${If} $LANGUAGE == 2052
    WriteRegStr SHCTX "${CLUEARK_UNINSTKEY}" "DisplayName" "${CLUEARK_CN_NAME}"
    !insertmacro ClueArkReplaceShortcut "$SMPROGRAMS\${CLUEARK_EN_NAME}.lnk" "$SMPROGRAMS\${CLUEARK_CN_NAME}.lnk"
    !insertmacro ClueArkReplaceShortcut "$SMPROGRAMS\${CLUEARK_EN_NAME}\${CLUEARK_EN_NAME}.lnk" "$SMPROGRAMS\${CLUEARK_EN_NAME}\${CLUEARK_CN_NAME}.lnk"
    !insertmacro ClueArkReplaceShortcut "$DESKTOP\${CLUEARK_EN_NAME}.lnk" "$DESKTOP\${CLUEARK_CN_NAME}.lnk"
  ${EndIf}

  !insertmacro ClueArkStampShortcutIcons
FunctionEnd

; GUI installs create the desktop shortcut on the finish page, after POSTINSTALL.
Function .onGUIEnd
  Call ClueArkLocalizeInstalledName
FunctionEnd

!macro NSIS_HOOK_PREINSTALL
!macroend

!macro NSIS_HOOK_POSTINSTALL
  Call ClueArkLocalizeInstalledName
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  Delete "$SMPROGRAMS\${CLUEARK_CN_NAME}.lnk"
  Delete "$SMPROGRAMS\${CLUEARK_EN_NAME}.lnk"
  Delete "$SMPROGRAMS\${CLUEARK_EN_NAME}\${CLUEARK_CN_NAME}.lnk"
  Delete "$DESKTOP\${CLUEARK_CN_NAME}.lnk"
  Delete "$DESKTOP\${CLUEARK_EN_NAME}.lnk"
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
!macroend
