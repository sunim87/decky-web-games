# Decky Web Games

SteamOS 휴대용 기기에서 웹게임 6종과 PC 게임 3종을 Steam 라이브러리에 추가하는 Decky Loader 플러그인입니다.

Add six web games and three PC games to your Steam library from Decky Loader on SteamOS handhelds.

[한국어](#한국어) · [English](#english) · [Releases](https://github.com/sunim87/decky-web-games/releases/latest)

![Azeroth Survivors library artwork](assets/azeroth/wide.png)

## Web Games

| 게임 / Game | 실행 및 조작 / Launch and controls |
| --- | --- |
| [Pokebonk Online Web](https://pokebonk.com/) | Brave 전체 화면 / Brave fullscreen |
| [Azeroth Survivors](https://wow.aethus.pl/) | 전용 프로필 / Dedicated profile · WebGPU/Vulkan |
| [PokéRogue](https://pokerogue.net/) | 한국어 지원 / Korean available |
| [Pokemon Brave League](https://brave-league.github.io/) | 터치 권장 / Touch recommended |
| [Need for Speed Underground 2 Revived](https://nfsu2.xyz/) | 게임패드 지원 / Gamepad support |
| [Kanto Tactics](https://einoow.com/kanto-tactics) | 터치 권장 / Touch recommended |

## PC Games

| 게임 / Game | 설치 및 실행 / Installation and launch |
| --- | --- |
| [Pokebonk Official App](https://pokebonk.com/) | 공식 Linux 앱 / Official Linux app |
| [D2 Survivors](https://d2survivors.lol/) | Linux AppImage · 디아블로 II 원본 데이터 필요 / Requires your own Diablo II data |
| [신영걸전](https://shin-hero.com/) | Windows · Proton Experimental · 약 1GB / ~1 GB |

## 한국어

### 설치와 실행

1. [릴리스 페이지](https://github.com/sunim87/decky-web-games/releases/latest)에서 설치용 `decky-web-games-v<버전>.zip`을 받습니다. `-source.zip`은 소스 코드 보관용입니다.
2. Decky Loader 설정에서 개발자 모드를 켜고 **Developer → Install Plugin from ZIP File**로 설치합니다.
3. **Decky Web Games → Web Games** 또는 **PC Games**에서 게임 이름을 선택하고 **Install**을 누릅니다. 버튼 아래에서 진행 상황을 확인할 수 있습니다.
4. 설치가 끝나면 Steam 라이브러리에서 실행합니다. 플러그인이 바로가기와 세로·넓은 캡슐, 히어로, 로고, 아이콘을 등록합니다.

웹게임은 인터넷 연결이 필요합니다. 기존 Brave Flatpak이 없으면 Flathub에서 설치합니다. PC 게임은 설치할 때 제작자 서버에서 직접 받으며, 플러그인 ZIP에는 게임 파일이 없습니다.

### 게임별 안내

- **D2 Survivors**는 **PC Games**에서 공식 Linux 앱으로 설치합니다. 첫 실행에 본인이 보유한 **디아블로 II 파괴의 군주 1.14** 또는 **레저렉션** 게임 파일이 필요합니다. 기존 웹 버전의 Brave 프로필은 보존되며 저장 데이터는 앱으로 자동 이전되지 않습니다.
- **신영걸전**은 Proton Experimental로 실행합니다. 스팀덱에는 Steam Input의 **Mouse Only**를 적용합니다. 오른쪽 트랙패드로 포인터를 움직이고, 트랙패드 누르기·R2·A로 왼쪽 클릭, L2·X로 오른쪽 클릭, B로 취소합니다. 외부 컨트롤러 설정은 유지합니다.
- **Need for Speed Underground 2 Revived** 바로가기가 예전 주소 `nfsu2.virtualis.cl`로 열리면 게임을 종료하고 **Web Games → Install**을 다시 눌러 [새 주소](https://nfsu2.xyz/)로 갱신하세요. 주소가 바뀌어 기존 사이트의 로컬 저장 데이터는 자동으로 이어지지 않습니다.
- **Pokemon Brave League**와 **Kanto Tactics**는 화면 해상도를 자동 감지하며 게임패드 설정을 바꾸지 않습니다. 게임패드 지원 웹게임에서 입력이 없으면 게임 화면을 활성화한 뒤 버튼을 한 번 누르고 Steam의 게임별 컨트롤러 설정을 확인하세요.

### 제거와 업데이트

- 게임을 종료하고 **Uninstall**을 누르면 플러그인이 관리하는 바로가기와 이미지를 제거합니다. PC 게임의 설치 파일도 제거 대상입니다. Brave와 브라우저 프로필은 유지됩니다. 플러그인만 삭제하면 바로가기는 남습니다.
- **Updates → Check for Updates**에서 최신 공개 버전을 확인합니다. 새 버전이 있으면 **Download**로 ZIP을 `~/Downloads/`에 저장합니다. 다운로드한 ZIP은 Decky에서 직접 설치하세요.

## English

### Install and launch

1. Get `decky-web-games-v<version>.zip` from [Releases](https://github.com/sunim87/decky-web-games/releases/latest). The `-source.zip` archive contains the source code.
2. Enable developer mode in Decky Loader settings and select **Developer → Install Plugin from ZIP File**.
3. Open **Decky Web Games**, choose **Web Games** or **PC Games**, select a title and press **Install**. Progress appears below the buttons.
4. Launch the game from your Steam library. The plugin registers a shortcut, portrait and wide capsules, hero, logo and icon.

Web games require internet access. The plugin reuses Brave Flatpak or installs it from Flathub. PC games download directly from their developers during installation. The plugin ZIP contains no game files.

### Game notes

- **D2 Survivors** is now the official Linux app under **PC Games**. On first launch, it requires your own game files for **Diablo II Lord of Destruction 1.14** or **Resurrected**. The old Brave profile is retained. Browser saves do not transfer to the app automatically.
- **신영걸전 (Shin Hero)** runs through Proton Experimental. Steam Deck uses the **Mouse Only** layout. Move the pointer with the right trackpad. Press the pad, R2 or A to left-click, L2 or X to right-click, and B to cancel. External controller layouts are preserved.
- **Need for Speed Underground 2 Revived** has [moved](https://nfsu2.xyz/). If your shortcut still opens `nfsu2.virtualis.cl`, close the game and press **Install** again under **Web Games**. Local saves from the old domain do not carry over automatically.
- **Pokemon Brave League** and **Kanto Tactics** detect the screen resolution and leave controller templates alone. For gamepad-enabled web games, focus the game and press a button. If input still fails, check the game's Steam controller layout.

### Removal and updates

- Close the game and press **Uninstall** to remove the managed shortcut and artwork. For PC games, this also removes managed installation files. Brave and browser profiles are kept. Removing only the plugin leaves shortcuts in place.
- Select **Updates → Check for Updates** to check the latest stable public release. If an update is available, **Download** verifies the ZIP and saves it to `~/Downloads/`. Install the downloaded ZIP through Decky.

## Development

Use Node.js 20+, pnpm 11.25.0 and Python 3.11+.

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm test:frontend
pnpm test:update-ui
pnpm typecheck
pnpm build
python scripts/package_plugin.py
```

The install ZIP retains the existing `decky-pokebonk/` plugin directory and persistent data paths for updates. Steam/Decky internal APIs, games and browser behavior may change independently.

## Credits and license

PokéBonk is by Charcher, Azeroth Survivors by Aethus and D2 Survivors by framara. Generated library images are fan art. Brave League artwork uses its site background, logo and app icon. The Pokebonk PB icon comes from the game's bundled icon. The controller template is based on Steam's standard gamepad template.

Plugin code is [MIT licensed](LICENSE). Game characters, artwork and trademarks belong to their respective owners. This unofficial project is independent of the game developers, Valve, Blizzard Entertainment, Nintendo, GAME FREAK, Creatures and The Pokémon Company.
