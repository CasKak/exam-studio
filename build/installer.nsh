!macro customUnInstall
  ; 覆盖升级（--updated）时不弹窗、不删除用户数据与正在使用的更新缓存
  ${if} ${isUpdated}
    Goto examstudio_skip_appdata
  ${endif}

  ; 非升级卸载时，同步清理更新器目录与临时下载缓存，避免 C 盘残留
  RMDir /r "$LOCALAPPDATA\exam-studio-updater"
  RMDir /r "$TEMP\exam-studio-updates"

  ; 若已显式传入 --delete-app-data（如软件内一键彻底卸载），由 uninstaller.nsh 自动删除用户数据，不再重复弹窗
  ${if} ${isDeleteAppData}
    Goto examstudio_skip_appdata
  ${endif}

  ; 静默卸载（如软件内一键卸载并选择保留数据）时不弹窗、不删除用户数据
  IfSilent examstudio_skip_appdata

  ; 手动交互卸载时，若存在本地用户数据目录，弹窗让用户自主选择是否删除
  IfFileExists "$APPDATA\exam-studio\*.*" 0 examstudio_skip_appdata
  MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 \
    "是否同时删除本地用户数据？$\r$\n$\r$\n数据目录：$APPDATA\exam-studio$\r$\n包含本地题库数据库、自建课程、错题本、做题记录与缓存。$\r$\n$\r$\n· 选择「是」：彻底清除所有本地数据$\r$\n· 选择「否」：保留数据以便日后重装恢复" \
    IDNO examstudio_skip_appdata
  RMDir /r "$APPDATA\exam-studio"

  examstudio_skip_appdata:
!macroend
