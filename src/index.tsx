import { DialogButton, Focusable, PanelSection, PanelSectionRow, staticClasses } from "@decky/ui";
import { callable, definePlugin, toaster } from "@decky/api";
import { useEffect, useRef, useState } from "react";

declare const SteamClient: any;
declare const App: any;
declare const appStore: any;
declare const ControllerStore: any;
declare const controllerConfiguratorStore: any;

type Game = "shinhero" | "kantotactics" | "underground2" | "pokerogue" | "official" | "pokebonk" | "azeroth" | "d2" | "braveleague";
const games: {id: Game; name: string}[] = [{id:"pokebonk",name:"Pokebonk Online Web"},{id:"official",name:"Pokebonk Official App"},{id:"azeroth",name:"Azeroth Survivors"},{id:"d2",name:"D2 Survivors"},{id:"pokerogue",name:"PokéRogue"},{id:"braveleague",name:"Pokemon Brave League"},{id:"underground2",name:"Need for Speed Underground 2 Revived"},{id:"kantotactics",name:"Kanto Tactics"},{id:"shinhero",name:"신영걸전"}];
type Reply = {name?: string; ok: boolean; error?: string; message?: string; appid?: number; existing?: number; icon?: string; exe?: string; config?: string; controls?: "touch"; home?: string; options?: string; assets?: {type: number; data: string}[]};
const prepare = callable<[account: string, game: Game], Reply>("prepare_install");
const finish = callable<[account: string, appid: number, game: Game], Reply>("finish_install");
const removal = callable<[account: string, game: Game], Reply>("prepare_remove");
const clean = callable<[account: string, appid: number, game: Game], Reply>("finish_remove");
const artwork = callable<[name: string, game: Game], Reply>("get_artwork");
const verifyArtwork = callable<[account: string, appid: number, game: Game], Reply>("verify_artwork");
type UpdateReply = {ok: boolean; error?: string; installed_version?: string; latest_version?: string; update_available?: boolean; downloaded?: boolean; path?: string};
const checkUpdate = callable<[], UpdateReply>("check_update");
const downloadUpdate = callable<[], UpdateReply>("download_update");
const translations: Record<string, string> = {
  "작업에 실패했습니다.": "The operation failed.",
  "알 수 없는 게임입니다.": "Unknown game.",
  "이미지 파일을 읽을 수 없습니다.": "Could not read the artwork files.",
  "Steam 라이브러리 갱신을 확인하지 못했습니다. 잠시 후 다시 시도하세요.": "Could not confirm the Steam library update. Please try again shortly.",
  "게임을 종료한 뒤 다시 시도하세요.": "Close the game and try again.",
  "Steam 바로가기를 만들지 못했습니다.": "Could not create the Steam shortcut.",
  "제거할 항목이 없습니다.": "There is nothing to uninstall.",
  "설치 기록이 없습니다. 설치 버튼으로 기존 항목을 등록할 수 있습니다.": "No installation record. Use Install to register an existing shortcut.",
  "Steam 사용자 정보를 확인하지 못했습니다.": "Could not identify the current Steam user.",
  "현재 Steam 사용자 폴더를 찾지 못했습니다.": "Could not find the current Steam user folder.",
  "같은 이름의 다른 바로가기가 있습니다. 이름을 변경한 뒤 설치하세요.": "An unrelated shortcut has the same name. Rename it before installing.",
  "동일한 게임 바로가기가 여러 개 있습니다. 중복을 정리한 뒤 시도하세요.": "Multiple game shortcuts were found. Remove duplicates and try again.",
  "기존 설치 기록과 바로가기가 다릅니다.": "The shortcut does not match the installation record.",
  "Flatpak이 필요합니다. SteamOS에서 실행하세요.": "Flatpak is required. Run this plugin on SteamOS.",
  "Brave 설치를 확인하지 못했습니다.": "Could not verify the Brave installation.",
  "설치 시간이 초과됐습니다. 네트워크를 확인하고 다시 시도하세요.": "Installation timed out. Check your connection and try again.",
  "바로가기 내용이 변경되어 자동 제거를 중단했습니다.": "The shortcut was modified. Automatic removal was stopped.",
  "기존 바로가기에 Brave 자동 제거 연결 정보가 있습니다. 브라우저 보호를 위해 자동 제거를 중단했습니다.": "This shortcut may uninstall Brave with it. Removal was stopped to protect your browser.",
  "올바르지 않은 바로가기 ID입니다.": "The shortcut ID is invalid.",
  "조작 설정 파일이 없습니다. 설치를 다시 시도하세요.": "The controller configuration is missing. Try installing again.",
  "지원되는 게임패드를 찾지 못했습니다. 내장 컨트롤러를 게임패드 모드로 켠 뒤 다시 시도하세요.": "No supported gamepad found. Enable gamepad mode on the built-in controller and try again.",
  "게임패드 설정 적용을 확인하지 못했습니다.": "Could not verify the gamepad configuration.",
  "설치 기록과 제거 대상이 다릅니다.": "The removal target does not match the installation record.",
};
function bilingual(message: string): string {
  if (message.includes("\n")) return message;
  if (message.startsWith("Steam 이미지 적용을 확인하지 못했습니다:"))
    return message + "\nCould not verify the Steam artwork: " + message.split(":").slice(1).join(":").trim();
  return message + "\n" + (translations[message] || "Please check the message above and try again.");
}
const check = (r: Reply) => { if (!r.ok) throw new Error(r.error || "작업에 실패했습니다."); return r; };
const account = () => String(BigInt(App.m_CurrentUser.strSteamID) & BigInt(0xffffffff));
const delay = (ms: number) => new Promise(r => setTimeout(r, ms));
async function waitFor(id: number, present: boolean) {
  for (let i = 0; i < 80; i++) {
    if (Boolean(appStore.GetAppOverviewByAppID(id)) === present) return;
    await delay(100);
  }
  throw new Error("Steam 라이브러리 갱신을 확인하지 못했습니다. 잠시 후 다시 시도하세요.");
}
function assertStopped(id: number) {
  const overview = appStore.GetAppOverviewByAppID(id);
  if (overview?.is_running || overview?.per_client_data?.some((p: any) => p.display_status === 0))
    throw new Error("게임을 종료한 뒤 다시 시도하세요.");
}

// Steam controller types (not device indices). Handhelds may expose Xbox or
// DualSense devices, including through InputPlumber/HHD. Steam converts the
// base Xbox/DualSense templates for Elite/Edge devices; verify the result below.
const gamepadTemplates: Record<number, string> = {
  4: "controller_neptune",
  30: "controller_generic",
  31: "controller_xbox360",
  32: "controller_xboxone",
  45: "controller_ps5",
  46: "controller_xboxone",
  48: "controller_ps5",
};
function controllerRows(value: any): any[] {
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    try { return controllerRows(JSON.parse(value)); } catch { return []; }
  }
  if (value && typeof value.values === "function" && typeof value.get === "function") return [...value.values()];
  if (value && typeof value === "object") {
    if ("nControllerIndex" in value || "unControllerIndex" in value || "controller_index" in value) return [value];
    for (const key of ["controllers", "rgControllers", "controller_list"])
      if (value[key]) return controllerRows(value[key]);
    return Object.values(value);
  }
  return [];
}
function gamepadPlans(rows: any[], game: Game): {index: number; template: string}[] {
  const plans: {index: number; template: string}[] = [];
  for (const controller of rows) {
    if (!controller || typeof controller !== "object") continue;
    const rawIndex = controller.nControllerIndex ?? controller.unControllerIndex ?? controller.controller_index;
    const rawType = controller.eControllerType ?? controller.nControllerType ?? controller.controller_type;
    if (rawIndex == null || rawIndex === "" || rawType == null || rawType === "") continue;
    const index = Number(rawIndex), type = Number(rawType);
    // 16 is Steam's invalid device index. Keyboard, mouse and front-panel
    // devices are not gamepads. Do not reject new gamepad types by allowlist.
    if (!Number.isInteger(index) || index < 0 || index >= 16 || !Number.isInteger(type) || type < 0 || type >= 400 || type === 20) continue;
    if (plans.some(p => p.index === index)) continue;
    if (game === "shinhero") {
      // The right-trackpad layout is for Steam Deck only. Leave external pads alone.
      if (type === 4) plans.push({index, template: "template://controller_neptune_mouse.vdf"});
      continue;
    }
    const template = gamepadTemplates[type] || "controller_xboxone";
    plans.push({index, template: `template://${template}_gamepad_joystick.vdf`});
  }
  return plans;
}
async function connectedGamepads(game: Game): Promise<{index: number; template: string}[]> {
  const rows: any[] = [];
  try { rows.push(...controllerRows(ControllerStore.GetControllers())); } catch { /* Store varies between Steam versions. */ }
  try { rows.push(...controllerRows(controllerConfiguratorStore.m_controllerList)); } catch { /* Optional Steam store. */ }
  let plans = gamepadPlans(rows, game);
  if (plans.length || typeof SteamClient.Input.RegisterForControllerListChanges !== "function") return plans;
  let subscription: any;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const observed = await new Promise<any[]>(resolve => {
      subscription = SteamClient.Input.RegisterForControllerListChanges((value: any) => {
        const found = controllerRows(value);
        if (gamepadPlans(found, game).length) resolve(found);
      });
      timer = setTimeout(() => resolve([]), 1500);
    });
    plans = gamepadPlans(observed, game);
  } catch { /* Installation can still use the device's existing native input. */ }
  finally {
    if (timer !== undefined) clearTimeout(timer);
    subscription?.unregister?.();
  }
  return plans;
}

async function installGame(game: Game, progress: (s: string) => void): Promise<string> {
  const user = account();
  progress(game === "shinhero" ? "Windows 게임 다운로드 및 압축 해제 중…\nDownloading and extracting the Windows game…" : game === "official" || game === "d2" ? "공식 Linux 앱 다운로드 및 검증 중…\nDownloading and verifying the Linux app…" : "Brave와 설치 파일 준비 중…\nPreparing Brave and installation files…");
  const r = check(await prepare(user, game));
  let id = r.existing || 0;
  if (id && !appStore.GetAppOverviewByAppID(id)) id = 0;
  let created = false;
  try {
    if (id) assertStopped(id);
    if (!id) {
      id = (await SteamClient.Apps.AddShortcut(r.name, r.exe || "/usr/bin/flatpak", "", "")) >>> 0;
      if (!id) throw new Error("Steam 바로가기를 만들지 못했습니다.");
      created = true;
    }
    await waitFor(id, true);
    progress("Steam 바로가기·이미지 등록 중…\nAdding the Steam shortcut and artwork…");
    SteamClient.Apps.SetShortcutName(id, r.name);
    SteamClient.Apps.SetShortcutExe(id, r.exe || "/usr/bin/flatpak");
    SteamClient.Apps.SetShortcutStartDir(id, r.home);
    SteamClient.Apps.SetShortcutLaunchOptions(id, r.options);
    SteamClient.Apps.SetShortcutIcon(id, r.icon);
    if (game === "shinhero") {
      await SteamClient.Apps.SpecifyCompatTool(id, "proton_experimental");
    }
    // Steam's icon artwork slot can overwrite the wide capsule on shortcuts.
    // Icons use SetShortcutIcon above; only library image slots go through this API.
    for (const name of ["capsule", "hero", "logo", "wide"]) {
      const a = check(await artwork(name, game));
      await SteamClient.Apps.ClearCustomArtworkForApp(id, a.assets![0].type);
      await delay(500);
      await SteamClient.Apps.SetCustomArtworkForApp(id, a.assets![0].data, "png", a.assets![0].type);
    }
    await SteamClient.Apps.SetCustomLogoPositionForApp(id, JSON.stringify({pinnedPosition:"BottomLeft",nWidthPct:45,nHeightPct:60}));
    check(await verifyArtwork(user, id, game));
    if (r.controls === "touch") {
      check(await finish(user, id, game));
      return "설치 완료 · 라이브러리에서 실행 후 화면을 터치하세요.\nInstalled · Launch from your library and use touch controls.";
    }
    progress("조작 설정을 적용하는 중…\nApplying controller settings…");
    // Save ownership before selecting the config, so a retry can repair partial installs.
    check(await finish(user, id, game));
    const controllers = await connectedGamepads(game);
    let controlsVerified = controllers.length > 0;
    for (const controller of controllers) {
      try {
        await SteamClient.Input.SetSelectedConfigForApp(id, controller.index, controller.template, false, 0);
        let verified = false;
        for (let attempt = 0; attempt < 40; attempt++) {
          const config = await SteamClient.Input.GetConfigForAppAndController(id, controller.index);
          const matches = game === "shinhero"
            ? config?.bUsesMouse && config.bRightTrackpadMouse && config.bSelected !== false && config.bConfigurationEnabled !== false
            : config?.bUsesGamepad && !config.bUsesKeyboard && !config.bUsesMouse;
          if (matches) { verified = true; break; }
          await delay(100);
        }
        if (!verified) throw new Error("게임패드 설정 적용을 확인하지 못했습니다.");
      } catch { controlsVerified = false; }
    }
    check(await finish(user, id, game));
    if (game === "shinhero")
      return controlsVerified
        ? "설치 완료 · 오른쪽 트랙패드로 이동, R2로 클릭, B로 취소\nInstalled · Right trackpad to point, R2 to click, B to cancel"
        : "설치 완료 · 마우스 설정을 확인하세요.\nInstalled · Check the mouse layout in Steam Input.";
    if (!controlsVerified)
      return "설치 완료 · 패드 자동 설정 미확인. Steam 조작 설정을 확인하세요.\nInstalled · Controls unverified. Check Steam controller settings.";
    return "설치 완료 · 라이브러리에서 실행하세요.\nInstalled · Launch from your library.";
  } catch (error) {
    if (created && id) {
      try {
        SteamClient.Apps.RemoveShortcut(id);
        await waitFor(id, false);
        await clean(user, id, game);
      } catch { /* Keep manifest if rollback fails; removal can be retried. */ }
    }
    throw error;
  }
}
async function removeGame(game: Game, progress: (s: string) => void) {
  const user = account();
  const r = check(await removal(user, game));
  if (!r.appid) return bilingual(r.message || "제거할 항목이 없습니다.");
  const id = r.appid;
  assertStopped(id);
  progress("게임 바로가기·이미지 제거 중…\nRemoving shortcut and artwork…");
  for (const type of [0, 1, 2, 3]) await SteamClient.Apps.ClearCustomArtworkForApp(id, type);
  await SteamClient.Apps.ClearCustomLogoPositionForApp(id);
  SteamClient.Apps.RemoveShortcut(id);
  await waitFor(id, false);
  check(await clean(user, id, game));
  if (pcGames.has(game)) return "제거 완료 · 저장 데이터 보존\nUninstalled · Save data kept.";
  return "제거 완료 · Brave와 저장 데이터 보존\nUninstalled · Brave and saves kept.";
}
const pcGames = new Set<Game>(["official", "d2", "shinhero"]);
const sections = [
  { id: "web", label: "Web Games", path: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM3 12h18M12 3c5 5 5 13 0 18-5-5-5-13 0-18Z" },
  { id: "apps", label: "PC Games", path: "M3 4h18v13H3zM12 17v4m-4 0h8" },
  { id: "updates", label: "Updates", path: "M20 4v6h-6M4 20v-6h6M4 9a8.5 8.5 0 0 1 16 1M20 15a8.5 8.5 0 0 1-16-1" },
] as const;
type View = typeof sections[number]["id"];

function glyph(path: string, size = 18) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    <path d={path}/>
  </svg>;
}

// Reuse the Steam shortcut icons bundled with the plugin, including when offline.
const icons = new Map<Game, string>();
function GameIcon({game}: {game: Game}) {
  const [src, setSrc] = useState(icons.get(game));
  useEffect(() => {
    if (icons.has(game)) return;
    let active = true;
    artwork("icon", game).then(result => {
      const data = result.assets?.[0]?.data;
      if (!data) return;
      const url = "data:image/png;base64," + data;
      icons.set(game, url);
      if (active) setSrc(url);
    }).catch(() => { /* Keep the fallback icon if Decky is reloading. */ });
    return () => { active = false; };
  }, [game]);
  return <span className="dwg-icon">{src ? <img alt="" width="32" height="32" src={src}/> : glyph(sections[1].path)}</span>;
}

// Steam sets a 160px minimum and 24px side padding on DialogButton. Scope
// the overrides by panel ID so they also win against Steam's :enabled rules.
const panelStyles = `
#dwg-library { display: flex; flex-direction: column; gap: 6px; min-width: 0; width: 100%; }
#dwg-library .dwg-row {
  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px;
  width: 100%; min-width: 0; box-sizing: border-box;
}
#dwg-library .dwg-button {
  display: block; min-width: 0; width: 100%; height: auto; min-height: 40px;
  margin: 0; padding: 7px 8px; box-sizing: border-box; border-radius: 4px;
  font-size: 15px; line-height: 1.25; font-weight: 500; white-space: normal;
  overflow-wrap: anywhere; text-transform: none;
}
#dwg-library .dwg-tabs { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 3px; margin-bottom: 5px; }
#dwg-library .dwg-tab { font-size: 13px; padding: 7px 1px; }
#dwg-library .dwg-tab svg { display: block; margin: 0 auto 4px; }
#dwg-library .dwg-current { box-shadow: inset 0 -3px #55cafb; background: #215475; }
#dwg-library .dwg-game { display: flex; align-items: center; gap: 9px; width: 100%; text-align: left; }
#dwg-library .dwg-icon {
  flex: 0 0 32px; height: 32px; display: grid; place-items: center;
  border-radius: 4px; overflow: hidden; background: #141e284d;
}
#dwg-library .dwg-name { min-width: 0; flex: 1; line-height: 1.25; white-space: normal; text-wrap: balance; }
#dwg-library .dwg-open { background: #21435c; box-shadow: inset 3px 0 #55cafb; }
#dwg-library .dwg-primary { background: #16658c; }
#dwg-library .dwg-button:is(.gpfocus, :focus-visible, :hover):not(:disabled) {
  color: #132232; background: #eff8ff; text-shadow: none;
}
#dwg-library .dwg-details { display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; margin: 6px 0; }
#dwg-library .dwg-status {
  padding: 7px 9px; color: #cbdce9; background: #10192370; border-radius: 3px;
  font-size: 13px; line-height: 1.45; white-space: pre-line; word-break: keep-all; overflow-wrap: anywhere;
}
#dwg-library .dwg-pending { color: #94dfff; }
#dwg-library .dwg-error { color: #ffbba7; }
`;

function Content() {
  const [selected, setSelected] = useState<Game | null>(null);
  const [view, setView] = useState<View>("web");
  const [failed, setFailed] = useState<Partial<Record<Game | "updates", boolean>>>({});
  const [busy, setBusy] = useState(false);
  const [update, setUpdate] = useState<UpdateReply | null>(null);
  const [updateStatus, setUpdateStatus] = useState("");
  const running = useRef(false);
  const [statuses, setStatuses] = useState<Record<Game,string>>({
    shinhero:"Windows · Proton · 약 1GB 다운로드\nWindows · Proton · ~1 GB download",
    official:"공식 Linux 앱 · 인터넷 연결 필요\nOfficial Linux app · Internet required",
    pokebonk:"공식 웹게임 · 인터넷 연결 필요\nOfficial web game · Internet required",
    azeroth:"공식 웹게임 · 인터넷 연결 필요\nOfficial web game · Internet required",
    d2:"Linux 앱 · LoD 1.14 또는 레저렉션 필요\nLinux app · Requires LoD 1.14 or D2R",
    kantotactics:"터치 조작 권장 · 인터넷 연결 필요\nTouch controls recommended · Internet required",
    underground2:"게임패드 지원 · 인터넷 연결 필요\nGamepad supported · Internet required",
    pokerogue:"한국어 지원 · 인터넷 연결 필요\nKorean available · Internet required",
    braveleague:"터치 조작 권장 · 인터넷 연결 필요\nTouch controls recommended · Internet required"
  });
  const run = async (game: Game, action: typeof installGame) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setFailed(old => ({...old, [game]: false}));
    const setStatus = (message: string) => setStatuses(old => ({...old,[game]:message}));
    const title = games.find(g => g.id === game)!.name;
    try { const message = await action(game, setStatus); setStatus(message); toaster.toast({title,body:message}); }
    catch (e) {
      const message = bilingual(e instanceof Error ? e.message : String(e));
      setFailed(old => ({...old, [game]: true}));
      setStatus(message);
      toaster.toast({title, body:message});
    }
    finally { running.current = false; setBusy(false); }
  };
  const runUpdate = async (download: boolean) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setFailed(old => ({...old, updates: false}));
    setUpdateStatus(download ? "최신 ZIP 다운로드 중…\nDownloading the latest ZIP…" : "GitHub에서 최신 버전 확인 중…\nChecking GitHub for updates…");
    setUpdate(null);
    try {
      const result = await (download ? downloadUpdate() : checkUpdate());
      if (!result.ok) throw new Error(result.error || "작업에 실패했습니다.");
      setUpdate(result);
      const installed = `설치 버전 / Installed  v${result.installed_version}`;
      if (result.downloaded) setUpdateStatus(`다운로드 완료 · Decky에서 ZIP으로 설치하세요.\nDownloaded · Install the ZIP through Decky.\n${result.path}`);
      else if (result.update_available) setUpdateStatus(`새 버전이 있습니다: v${result.latest_version}\nUpdate available: v${result.latest_version}\n${installed}`);
      else setUpdateStatus(`최신 버전입니다.\nYou’re up to date.\n${installed}\n공개 버전 / Latest  v${result.latest_version}`);
    } catch (e) {
      setFailed(old => ({...old, updates: true}));
      setUpdateStatus(bilingual(e instanceof Error ? e.message : String(e)));
    } finally { running.current = false; setBusy(false); }
  };
  const visibleGames = games.filter(game => pcGames.has(game.id) === (view === "apps"));
  const status = (id: Game | "updates", message: string) =>
    <div role="status" aria-live="polite" className={`dwg-status ${busy ? "dwg-pending" : failed[id] ? "dwg-error" : ""}`}>
      {message}
    </div>;

  return <PanelSection>
    <PanelSectionRow>
      <div id="dwg-library" className="dwg-panel">
        <style>{panelStyles}</style>
        <Focusable flow-children="horizontal" className="dwg-row dwg-tabs">
          {sections.map(({id, label, path}) =>
            <DialogButton key={id} disabled={busy} aria-pressed={view === id}
              className={`dwg-button dwg-tab${view === id ? " dwg-current" : ""}`}
              onClick={() => { if (id !== view) { setView(id); setSelected(null); } }}>
              {glyph(path)}{label}
            </DialogButton>
          )}
        </Focusable>
        {view === "updates" ? <>
          <DialogButton className="dwg-button" disabled={busy} onClick={() => runUpdate(false)}>
            Check for Updates
          </DialogButton>
          {update?.update_available && !update.downloaded &&
            <DialogButton className="dwg-button dwg-primary" disabled={busy} onClick={() => runUpdate(true)}>
              Download v{update.latest_version}
            </DialogButton>}
          {status("updates", updateStatus || "업데이트 ZIP은 다운로드 폴더에 저장됩니다.\nUpdate ZIPs are saved in Downloads.")}
        </> : visibleGames.map(game => {
          const open = selected === game.id;
          return <div key={game.id}>
            <DialogButton className={`dwg-button${open ? " dwg-open" : ""}`} disabled={busy} aria-expanded={open}
              onClick={() => setSelected(open ? null : game.id)}>
              <span className="dwg-game">
                <GameIcon game={game.id}/>
                <span className="dwg-name">{game.name}</span>
                {glyph(open ? "M5 15l7-7 7 7" : "M5 9l7 7 7-7", 16)}
              </span>
            </DialogButton>
            {open && <div className="dwg-details">
              <Focusable flow-children="horizontal" className="dwg-row">
                <DialogButton className="dwg-button dwg-primary" disabled={busy} onClick={() => run(game.id, installGame)}>
                  Install
                </DialogButton>
                <DialogButton className="dwg-button" disabled={busy} onClick={() => run(game.id, removeGame)}>
                  Uninstall
                </DialogButton>
              </Focusable>
              {status(game.id, statuses[game.id])}
            </div>}
          </div>;
        })}
      </div>
    </PanelSectionRow>
  </PanelSection>;
}

export default definePlugin(() => ({
  name: "Decky Web Games",
  titleView: <div className={staticClasses.Title}>Decky Web Games</div>,
  // Keep the busy guard and download status when the quick-access menu closes.
  alwaysRender: true,
  content: <Content/>,
  icon: glyph("M8 6h8c3 0 4 2 5 7l.6 4a2 2 0 0 1-3.4 1.7L15 16H9l-3.2 2.7A2 2 0 0 1 2.4 17l.6-4C4 8 5 6 8 6ZM6 11h4m-2-2v4m6.5-1h.2m2.3-2h.2", 22),
  onDismount() {},
}));
