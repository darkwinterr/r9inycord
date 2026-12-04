# R9inycord Installer

The desktop app that installs R9inycord into Discord, with a see-through glass window
(Acrylic on Windows 11, vibrancy on macOS).

`payload/` holds the R9inycord files it installs. To ship a new R9inycord version, replace
those files with the new release's `patcher.js`, `preload.js`, `renderer.js`, `renderer.css`
and `update.json`.

Build: open the repo's **Actions** tab, pick **Build installers**, click **Run workflow** and
type the release tag. The Windows `.exe` and the Mac `.zip` are attached to that release.
