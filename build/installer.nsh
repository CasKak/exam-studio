!macro customUnInstall
  ; 静默卸载（如覆盖升级）时不弹窗、不删除用户数据
  IfSilent examstudio_skip_appdata

  ; 若存在本地用户数据目录，弹窗让用户自主选择是否删除
  IfFileExists "$APPDATA\exam-studio\*.*" 0 examstudio_skip_appdata
  MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2     "是否同时删除本地用户数据？$\r$\n$\r$\n数据目录：$APPDATA\exam-studio$\r$\n包含本地题库数据库、自建课程、错题本、做题记录与缓存。$\r$\n$\r$\n· 选择「是」：彻底清除所有本地数据$\r$\n· 选择「否」：保留数据以便日后重装恢复"     IDNO examstudio_skip_appdata
  RMDir /r "$APPDATA\exam-studio"
  RMDir /r "$LOCALAPPDATA\exam-studio-updater"

  examstudio_skip_appdata:
!macroend
