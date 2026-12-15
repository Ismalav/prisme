@echo off
setlocal
title Installation de Prisme
set "SRC=%~dp0"
set "DEST=%LOCALAPPDATA%\Programs\Prisme"
if not exist "%SRC%resources\app.asar" (
  echo Il manque des fichiers. Extrais d'abord tout le zip : clic droit, Extraire tout.
  pause
  exit /b 1
)
if /i "%SRC%"=="%DEST%\" (
  echo Prisme est deja installe ici.
  pause
  exit /b 0
)
tasklist /FI "IMAGENAME eq Prisme.exe" | "%SystemRoot%\System32\find.exe" /i "Prisme.exe" >nul && (
  echo Prisme est ouvert. Ferme-le, puis relance ce fichier.
  pause
  exit /b 1
)
echo Installation de Prisme...
robocopy "%SRC%." "%DEST%" /MIR /NFL /NDL /NJH /NJS /NP >nul
if errorlevel 8 (
  echo La copie a echoue. Rien n'a ete supprime dans tes comptes.
  pause
  exit /b 1
)
powershell -NoProfile -Command "$s=New-Object -ComObject WScript.Shell; foreach($d in 'Desktop','Programs'){ $l=$s.CreateShortcut([IO.Path]::Combine([Environment]::GetFolderPath($d),'Prisme.lnk')); $l.TargetPath=$env:DEST+'\Prisme.exe'; $l.WorkingDirectory=$env:DEST; $l.Save() }"
echo C'est fait. Prisme est sur ton bureau et dans le menu Demarrer.
if not defined PRISME_SILENT start "" "%DEST%\Prisme.exe"
exit /b 0
