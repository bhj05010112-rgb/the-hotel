import { useCallback, useEffect, useRef, useState } from 'react';
import { BottomDock } from './components/BottomDock';
import { ClassShopModal } from './components/ClassShopModal';
import { CreatorPanel } from './components/CreatorPanel';
import { GameHud } from './components/GameHud';
import { MobileControls } from './components/MobileControls';
import { ModalOverlay } from './components/ModalOverlay';
import { MultiplayerModal } from './components/MultiplayerModal';
import { TitleScreen } from './components/TitleScreen';
import { ShaftEngine } from './game/ShaftEngine';
import { CreatorGiftKind, HudSnapshot } from './game/types';

function detectInitialMobileMode(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(pointer: coarse)')?.matches ||
    window.matchMedia?.('(any-pointer: coarse)')?.matches ||
    (navigator.maxTouchPoints > 0 && window.innerWidth <= 1280) ||
    window.innerWidth < 768
  );
}

const INITIAL_HUD: HudSnapshot = {
  phase: 'lobby',
  chapter: 1,
  floor: 1,
  stamina: 100,
  maxStamina: 100,
  deliveredValue: 0,
  floorQuota: 180,
  quotaMet: false,
  credits: 0,
  classCoins: 0,
  reviveTickets: 0,
  selectedClass: 'rookie',
  unlockedClasses: ['rookie'],
  creatorVerified: false,
  creatorGodMode: false,
  creatorNoclip: false,
  creatorMaxFlashlight: false,
  creatorTimeFreeze: false,
  creatorCrucifixAura: false,
  creatorAutoMagnet: false,
  creatorXray: false,
  creatorLuckBoost: 1,
  creatorSpeedMult: 1,
  creatorEvil: false,
  totalScore: 0,
  bestFloor: 1,
  carriedItems: [],
  maxCarry: 5,
  inElevator: true,
  hasHiddenKey: false,
  floorBanner: false,
  lobbyTargetChapter: null,
  cartDistanceKm: 0,
  cartTargetKm: 100,
  cartSpeedKmh: 0,
  cartMounted: false,
  airfieldArrived: false,
  outCallerFound: false,
  outCoinsCollected: 0,
  outCoinsTotal: 8,
  rooftopGeneratorsActive: 0,
  rooftopGeneratorsTotal: 3,
  rooftopCoinsCollected: 0,
  rooftopCoinsTotal: 8,
  rooftopWarmth: 100,
  rooftopWindActive: false,
  sewerValvesActive: 0,
  sewerValvesTotal: 4,
  sewerToxicity: 0,
  sewerCoinsCollected: 0,
  sewerCoinsTotal: 8,
  coreRodsCarried: 0,
  coreRodsInstalled: 0,
  coreRodsTotal: 3,
  coreStability: 100,
  coreCoinsCollected: 0,
  coreCoinsTotal: 8,
  leversPulled: 0,
  leversTotal: 3,
  powerRestored: false,
  gearCollected: false,
  gearInstalled: false,
  fuelDelivered: 0,
  fuelQuota: 100,
  fuelCarried: 0,
  cutsceneSubtitle: null,
  cutsceneTitleCard: false,
  cutsceneBlackout: 0,
  cutsceneInstantBlackout: false,
  cutsceneInteractive: false,
  cutsceneVignette: 0,
  cutsceneImpactFlash: 0,
  nearbyPrompt: null,
  cameraMode: 'visor',
  cameraSensitivity: 1.0,
  muted: false,
  scannerCooldown: 0,
  upgrades: {
    capacityLevel: 0,
    speedLevel: 0,
    scannerLevel: 0,
    staminaLevel: 0,
  },
  upgradeCosts: {
    capacity: 100,
    speed: 85,
    scanner: 80,
    stamina: 80,
  },
  gameOverReason: null,
  endingTitle: null,
  endingVariantLabel: null,
  endingEpilogue: null,
  endingRank: null,
  toastMessage: null,
  clearedChapters: [],
  earnedBadges: [],
  featuredBadgeId: null,
  crucifixCount: 0,
  bandageCount: 0,
  equippedItem: 'none',
  deathEncroachProgress: 0,
  deathSkullProgress: 0,
  minimap: {
    playerX: 0,
    playerZ: 0,
    playerYaw: 0,
    exploredCells: [],
    lootBlips: [],
    scannerActive: false,
  },
  multiplayer: {
    connected: false,
    connecting: false,
    isHost: false,
    roomId: '',
    playerId: null,
    playerName: '벨보이',
    players: [],
    chatMessages: [],
    errorMessage: null,
  },
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ShaftEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [splashStage, setSplashStage] = useState<'visible' | 'fading' | 'done'>('visible');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [mobileMode, setMobileMode] = useState<boolean>(detectInitialMobileMode);
  const [secretCode, setSecretCode] = useState('');
  const isCodeComposingRef = useRef(false);
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [classShopOpen, setClassShopOpen] = useState(false);
  const [multiplayerOpen, setMultiplayerOpen] = useState(false);
  const [lobbyModalTab, setLobbyModalTab] = useState<'chapters' | 'badges' | null>(null);
  const [dockShopOpen, setDockShopOpen] = useState(false);

  const hudRef = useRef(hud);
  hudRef.current = hud;
  const splashStageRef = useRef(splashStage);
  splashStageRef.current = splashStage;
  const modalStateRef = useRef({
    creatorOpen,
    classShopOpen,
    multiplayerOpen,
    lobbyModalTab,
  });
  modalStateRef.current = {
    creatorOpen,
    classShopOpen,
    multiplayerOpen,
    lobbyModalTab,
  };

  useEffect(() => {
    if (splashStage === 'done') return;
    if (splashStage === 'visible') {
      const fadeTimer = window.setTimeout(() => {
        setSplashStage('fading');
        engineRef.current?.setSplashActive(false);
      }, 2000);
      return () => window.clearTimeout(fadeTimer);
    }
    const doneTimer = window.setTimeout(() => {
      setSplashStage('done');
    }, 620);
    return () => window.clearTimeout(doneTimer);
  }, [splashStage]);

  const dismissSplash = () => {
    if (splashStage !== 'visible') return;
    setSplashStage('fading');
    engineRef.current?.setSplashActive(false);
  };

  const lobbyModalActive =
    lobbyModalTab !== null || (hud.phase === 'lobby' && hud.inElevator);
  const anyModalOpen =
    creatorOpen || classShopOpen || multiplayerOpen || lobbyModalActive;

  useEffect(() => {
    engineRef.current?.setUiModalOpen(anyModalOpen);
  }, [anyModalOpen]);

  useEffect(() => {
    if (
      hud.phase === 'gameover' ||
      hud.phase === 'victory' ||
      hud.phase === 'cutscene' ||
      hud.phase === 'title'
    ) {
      setLobbyModalTab(null);
    }
    if (hud.phase !== 'exploring') {
      setDockShopOpen(false);
    }
  }, [hud.phase]);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new ShaftEngine(el, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;

    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (splashStageRef.current === 'visible') {
        if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) {
          setSplashStage((prev) => {
            if (prev === 'visible') {
              engineRef.current?.setSplashActive(false);
              return 'fading';
            }
            return prev;
          });
        }
        return;
      }

      if (e.repeat) return;

      const curHud = hudRef.current;
      const curModals = modalStateRef.current;

      if (e.code === 'Escape') {
        if (curModals.creatorOpen) {
          e.preventDefault();
          setCreatorOpen(false);
          return;
        }
        if (curModals.classShopOpen) {
          e.preventDefault();
          setClassShopOpen(false);
          return;
        }
        if (curModals.multiplayerOpen) {
          e.preventDefault();
          setMultiplayerOpen(false);
          return;
        }
        if (curModals.lobbyModalTab !== null || (curHud.phase === 'lobby' && curHud.inElevator)) {
          e.preventDefault();
          setLobbyModalTab(null);
          if (curHud.phase === 'lobby' && curHud.inElevator) {
            engineRef.current?.exitLobbyElevator();
          }
          return;
        }
        return;
      }

      if (e.code === 'Tab') {
        if (curHud.phase === 'lobby') {
          e.preventDefault();
          setClassShopOpen(false);
          setMultiplayerOpen(false);
          setCreatorOpen(false);
          if (curHud.inElevator) {
            if (curModals.lobbyModalTab === 'badges') {
              engineRef.current?.exitPointerLockForUi();
              setLobbyModalTab('chapters');
            } else {
              setLobbyModalTab(null);
              engineRef.current?.exitLobbyElevator();
            }
          } else {
            setLobbyModalTab((prev) => {
              const next = prev === 'chapters' ? null : 'chapters';
              if (next) engineRef.current?.exitPointerLockForUi();
              return next;
            });
          }
        }
        return;
      }

      const allowOverlayShortcuts =
        curHud.phase === 'lobby' ||
        curHud.phase === 'exploring' ||
        curHud.phase === 'descending';

      if (e.code === 'KeyB') {
        if (allowOverlayShortcuts) {
          setClassShopOpen(false);
          setMultiplayerOpen(false);
          setCreatorOpen(false);
          setLobbyModalTab((prev) => {
            const next = prev === 'badges' ? null : 'badges';
            if (next) engineRef.current?.exitPointerLockForUi();
            return next;
          });
        }
        return;
      }

      if (e.code === 'KeyK') {
        if (allowOverlayShortcuts) {
          setLobbyModalTab(null);
          setMultiplayerOpen(false);
          setCreatorOpen(false);
          setClassShopOpen((prev) => {
            const next = !prev;
            if (next) engineRef.current?.exitPointerLockForUi();
            return next;
          });
        }
        return;
      }

      if (e.code === 'KeyM') {
        if (allowOverlayShortcuts) {
          setLobbyModalTab(null);
          setClassShopOpen(false);
          setCreatorOpen(false);
          setMultiplayerOpen((prev) => {
            const next = !prev;
            if (next) engineRef.current?.exitPointerLockForUi();
            return next;
          });
        }
        return;
      }

      if (e.code === 'KeyU') {
        if (curHud.phase === 'exploring' && (curHud.chapter === 1 || curHud.chapter === 5)) {
          setDockShopOpen((prev) => !prev);
        }
        return;
      }

      if (e.code === 'KeyG') {
        setMobileMode((prev) => !prev);
        return;
      }

      if (e.code === 'KeyN') {
        engineRef.current?.toggleMute();
        return;
      }

      if (e.code === 'KeyH') {
        setDockCollapsed((prev) => !prev);
        return;
      }

      if (e.code === 'F9') {
        if (curHud.creatorVerified) {
          setLobbyModalTab(null);
          setClassShopOpen(false);
          setMultiplayerOpen(false);
          setCreatorOpen((prev) => {
            const next = !prev;
            if (next) engineRef.current?.exitPointerLockForUi();
            return next;
          });
        }
        return;
      }

      const chapterTabActive =
        curHud.phase === 'lobby' &&
        (curModals.lobbyModalTab === 'chapters' ||
          (curHud.inElevator && curModals.lobbyModalTab !== 'badges')) &&
        !curModals.classShopOpen &&
        !curModals.multiplayerOpen &&
        !curModals.creatorOpen;

      if (chapterTabActive && /^Digit[1-8]$/.test(e.code)) {
        const ch = Number(e.code.slice(5)) as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
        setLobbyModalTab(null);
        engineRef.current?.startChapter(ch);
      }
    };
    window.addEventListener('keydown', onKey);

    return () => {
      window.removeEventListener('keydown', onKey);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const tryVerifyCode = async (rawCode: string) => {
    const cleaned = rawCode.trim();
    if (!cleaned) return;
    setSecretCode('');
    const ok = await engineRef.current?.verifyCreatorPasscode(cleaned);
    if (ok) {
      engineRef.current?.exitPointerLockForUi();
      setCreatorOpen(true);
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    }
  };

  const handleCodeChange = (val: string) => {
    const cleaned = val.slice(0, 16);
    setSecretCode(cleaned);
    if (!isCodeComposingRef.current && cleaned.trim() === 'ㅂㅎㄱㅅㅁ') {
      void tryVerifyCode(cleaned);
    }
  };

  const handleCodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void tryVerifyCode(secretCode);
  };

  const handleMobileMove = useCallback((x: number, y: number) => {
    engineRef.current?.setVirtualMove(x, y);
  }, []);
  const handleMobileLook = useCallback((dx: number, dy: number) => {
    engineRef.current?.addLookDelta(dx, dy);
  }, []);
  const handleMobileSprint = useCallback((active: boolean) => {
    engineRef.current?.setVirtualSprint(active);
  }, []);
  const handleMobileJump = useCallback(() => {
    engineRef.current?.triggerJump();
  }, []);
  const handleMobileAction = useCallback(() => {
    engineRef.current?.performContextAction();
  }, []);
  const handleMobileScanner = useCallback(() => {
    engineRef.current?.triggerScannerPulse();
  }, []);
  const handleMobileFlashlight = useCallback(() => {
    engineRef.current?.toggleFlashlight();
  }, []);
  const handleMobileToggleCamera = useCallback(() => {
    engineRef.current?.toggleCameraMode();
  }, []);
  const handleZoomThirdPerson = useCallback((delta: number) => {
    engineRef.current?.adjustThirdPersonZoom(delta);
  }, []);
  const handleResetThirdPerson = useCallback(() => {
    engineRef.current?.resetThirdPersonCamera();
  }, []);

  const showGameplayUi = hud.phase !== 'title' && splashStage !== 'visible';

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#040507] select-none">
      {/* Isolated WebGL Canvas Container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full select-none touch-none" />

      {/* Top-Right Corner Creator Passcode Input or Verified Creator Panel Toggle */}
      {hud.creatorVerified ? (
        <button
          type="button"
          onClick={() => {
            engineRef.current?.exitPointerLockForUi();
            setCreatorOpen((v) => !v);
          }}
          className="fixed top-1.5 right-2 z-40 h-7 px-2.5 rounded bg-amber-400 hover:bg-amber-300 text-[#0d1012] font-bold text-[11px] tracking-wide cursor-pointer shadow-md pointer-events-auto whitespace-nowrap"
          title="제작자 패널 열기/닫기 (F9)"
        >
          제작자 패널
        </button>
      ) : (
        <form onSubmit={handleCodeSubmit} className="fixed top-1.5 right-2 z-40 pointer-events-auto">
          <input
            type="text"
            autoComplete="off"
            maxLength={16}
            value={secretCode}
            aria-label="제작자 코드 입력"
            placeholder="코드"
            onFocus={() => engineRef.current?.exitPointerLockForUi()}
            onCompositionStart={() => {
              isCodeComposingRef.current = true;
            }}
            onCompositionEnd={(e) => {
              isCodeComposingRef.current = false;
              const val = e.currentTarget.value.slice(0, 16);
              setSecretCode(val);
              if (val.trim() === 'ㅂㅎㄱㅅㅁ') {
                void tryVerifyCode(val);
              }
            }}
            onChange={(e) => handleCodeChange(e.target.value)}
            className="w-24 h-6 px-2 rounded bg-[#0c1015]/85 text-center font-mono-num text-[11px] tracking-wider text-amber-200 placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-amber-400/60"
          />
        </form>
      )}

      {splashStage !== 'done' && (
        <TitleScreen
          fading={splashStage === 'fading'}
          onSkip={dismissSplash}
        />
      )}

      {showGameplayUi && (
        <>
          <GameHud
            hud={hud}
            mobileMode={mobileMode}
            lobbyModalTab={lobbyModalTab}
            onSetLobbyModalTab={(tab) => {
              if (tab) {
                engineRef.current?.exitPointerLockForUi();
                setClassShopOpen(false);
                setMultiplayerOpen(false);
                setCreatorOpen(false);
              }
              setLobbyModalTab(tab);
            }}
            onToggleMobileMode={() => setMobileMode((v) => !v)}
            onPause={() => engineRef.current?.pauseGame()}
            onToggleMute={() => engineRef.current?.toggleMute()}
            onSelectChapter={(ch) => engineRef.current?.startChapter(ch)}
            onExitLobbyElevator={() => engineRef.current?.exitLobbyElevator()}
            onOpenClassShop={() => {
              engineRef.current?.exitPointerLockForUi();
              setLobbyModalTab(null);
              setMultiplayerOpen(false);
              setClassShopOpen(true);
            }}
            onOpenMultiplayer={() => {
              engineRef.current?.exitPointerLockForUi();
              setLobbyModalTab(null);
              setClassShopOpen(false);
              setMultiplayerOpen(true);
            }}
            onChangePlayerName={(name) => engineRef.current?.setMultiplayerName(name)}
            onSelectFeaturedBadge={(badgeId) => engineRef.current?.setFeaturedBadge(badgeId)}
            onZoomThirdPerson={handleZoomThirdPerson}
            onResetThirdPerson={handleResetThirdPerson}
            onAdjustSensitivity={(delta) => engineRef.current?.adjustCameraSensitivity(delta)}
          />
          {hud.phase !== 'cutscene' && hud.phase !== 'lobby' && (
            <BottomDock
              hud={hud}
              mobileMode={mobileMode}
              collapsed={dockCollapsed}
              shopOpen={dockShopOpen}
              onToggleShop={() => setDockShopOpen((v) => !v)}
              onToggleCollapse={() => setDockCollapsed((c) => !c)}
              onAction={() => engineRef.current?.performContextAction()}
              onScanner={() => engineRef.current?.triggerScannerPulse()}
              onFlashlight={() => engineRef.current?.toggleFlashlight()}
              onToggleCamera={() => engineRef.current?.toggleCameraMode()}
              onBuyUpgrade={(id) => engineRef.current?.buyUpgrade(id)}
              onEquipItem={(item) => engineRef.current?.equipInventoryItem(item)}
              onUseBandage={() => engineRef.current?.useBandage()}
            />
          )}
          {mobileMode &&
            hud.phase !== 'paused' &&
            hud.phase !== 'gameover' &&
            hud.phase !== 'victory' &&
            !lobbyModalActive &&
            !classShopOpen &&
            !multiplayerOpen &&
            !creatorOpen && (
              <MobileControls
                hud={hud}
                onMove={handleMobileMove}
                onLookDelta={handleMobileLook}
                onSprintChange={handleMobileSprint}
                onJump={handleMobileJump}
                onAction={handleMobileAction}
                onScanner={handleMobileScanner}
                onFlashlight={handleMobileFlashlight}
                onToggleCamera={handleMobileToggleCamera}
                onZoomDelta={handleZoomThirdPerson}
                onResetThirdPerson={handleResetThirdPerson}
              />
            )}
        </>
      )}

      <ModalOverlay
        hud={hud}
        mobileMode={mobileMode}
        onResume={() => engineRef.current?.resumeGame()}
        onRevive={(buyIfNeeded) => engineRef.current?.reviveFromGameOver(buyIfNeeded)}
        onRestart={() => engineRef.current?.startNewGame()}
        onLobby={() => engineRef.current?.enterLobby()}
        onChangeSensitivity={(value) => engineRef.current?.setCameraSensitivity(value)}
      />

      {classShopOpen && (
        <ClassShopModal
          classCoins={hud.classCoins}
          reviveTickets={hud.reviveTickets}
          selectedClass={hud.selectedClass}
          unlockedClasses={hud.unlockedClasses}
          creatorVerified={hud.creatorVerified}
          creatorEvil={hud.creatorEvil}
          onSelectOrUnlock={(id) => engineRef.current?.unlockOrSelectClass(id)}
          onBuyReviveTicket={() => engineRef.current?.buyReviveTicket()}
          onClose={() => setClassShopOpen(false)}
        />
      )}

      {multiplayerOpen && (
        <MultiplayerModal
          multiplayer={hud.multiplayer}
          currentChapter={hud.chapter}
          currentFloor={hud.floor}
          onCreateRoom={() => engineRef.current?.createMultiplayerRoom()}
          onJoinRoom={(roomId) => engineRef.current?.joinMultiplayerRoom(roomId)}
          onLeaveRoom={() => engineRef.current?.leaveMultiplayerRoom()}
          onChangeName={(name) => engineRef.current?.setMultiplayerName(name)}
          onSendChat={(text) => engineRef.current?.sendMultiplayerChat(text)}
          onWarpToPlayer={(pid) => engineRef.current?.warpToTeammate(pid)}
          onClose={() => setMultiplayerOpen(false)}
        />
      )}

      {creatorOpen && hud.creatorVerified && (
        <CreatorPanel
          currentPhase={hud.phase}
          currentFloor={hud.floor}
          isCreatorEquipped={hud.selectedClass === 'creator'}
          creatorEvil={hud.creatorEvil}
          godMode={hud.creatorGodMode}
          noclip={hud.creatorNoclip}
          maxFlashlight={hud.creatorMaxFlashlight}
          timeFreeze={hud.creatorTimeFreeze}
          crucifixAura={hud.creatorCrucifixAura}
          autoMagnet={hud.creatorAutoMagnet}
          xray={hud.creatorXray}
          luckBoost={hud.creatorLuckBoost}
          speedMult={hud.creatorSpeedMult}
          reviveTickets={hud.reviveTickets}
          earnedBadgeCount={hud.earnedBadges.length}
          playerName={hud.multiplayer.playerName}
          remotePlayers={hud.multiplayer.players}
          onToggleCreatorCharacter={() => engineRef.current?.toggleCreatorCharacter()}
          onToggleCreatorEvil={() => engineRef.current?.toggleCreatorEvil()}
          onToggleGodMode={() => engineRef.current?.toggleCreatorGodMode()}
          onToggleNoclip={() => engineRef.current?.toggleCreatorNoclip()}
          onToggleMaxFlashlight={() => engineRef.current?.toggleCreatorMaxFlashlight()}
          onToggleTimeFreeze={() => engineRef.current?.toggleCreatorTimeFreeze()}
          onToggleCrucifixAura={() => engineRef.current?.toggleCreatorCrucifixAura()}
          onToggleAutoMagnet={() => engineRef.current?.toggleCreatorAutoMagnet()}
          onToggleXray={() => engineRef.current?.toggleCreatorXray()}
          onActivateGodSuite={() => engineRef.current?.creatorActivateGodSuite()}
          onBanishAllMonsters={() => {
            if (hud.phase === 'exploring') {
              setCreatorOpen(false);
            }
            engineRef.current?.creatorBanishAllMonsters();
          }}
          onGrantUltimateBundle={() => engineRef.current?.creatorGrantUltimateBundle()}
          onSetLuckBoost={(lvl) => engineRef.current?.setCreatorLuckBoost(lvl)}
          onSetSpeedMult={(spd) => engineRef.current?.setCreatorSpeedMult(spd)}
          onSpawnEntity={(kind) => {
            if (hud.phase === 'exploring') {
              setCreatorOpen(false);
            }
            engineRef.current?.creatorSpawnEntity(kind);
          }}
          onClearEntities={() => engineRef.current?.creatorClearEntities()}
          onGrantCh2Items={() => engineRef.current?.creatorGrantCh2Items()}
          onTestCrucifixSeal={() => {
            setCreatorOpen(false);
            engineRef.current?.creatorTestCrucifixSeal();
          }}
          onTestJumpscare={(kind) => {
            setCreatorOpen(false);
            engineRef.current?.creatorTestJumpscare(kind);
          }}
          onUnlockAllBadges={() => engineRef.current?.creatorUnlockAllBadges()}
          onResetBadges={() => engineRef.current?.creatorResetBadges()}
          onCompleteFloor={() => {
            if (hud.phase === 'exploring') {
              setCreatorOpen(false);
            }
            engineRef.current?.creatorCompleteFloorNow();
          }}
          onVacuumFloor={() => engineRef.current?.creatorVacuumFloor()}
          onMaxUpgrades={() => engineRef.current?.creatorMaxUpgrades()}
          onClearChapter={() => {
            setCreatorOpen(false);
            engineRef.current?.creatorClearChapterNow();
          }}
          onUnlockAll={() => engineRef.current?.creatorUnlockAllClasses()}
          onResetClasses={() => engineRef.current?.creatorResetClassesForTest()}
          onGrantReviveTickets={(cnt) => engineRef.current?.creatorGrantReviveTickets(cnt)}
          onAddCredits={(amt) => engineRef.current?.creatorGrantCredits(amt)}
          onGiftByName={(targetName: string, amt: number, giftKind: CreatorGiftKind) =>
            engineRef.current?.creatorGiftByName(targetName, amt, giftKind)
          }
          onGoLobby={() => {
            setCreatorOpen(false);
            engineRef.current?.enterLobby();
          }}
          onTeleport={(targetFloor) => {
            setCreatorOpen(false);
            engineRef.current?.teleportToFloor(targetFloor);
          }}
          onTeleportOutHotel={(km) => {
            setCreatorOpen(false);
            engineRef.current?.enterOutHotel(km);
          }}
          onTeleportBlackout={(pulled) => {
            setCreatorOpen(false);
            engineRef.current?.enterBlackoutHotel(pulled);
          }}
          onTeleportAscent={(targetFloor) => {
            setCreatorOpen(false);
            engineRef.current?.enterAscentChapter(targetFloor);
          }}
          onTeleportRooftop={(activeGens) => {
            setCreatorOpen(false);
            engineRef.current?.enterRooftop(activeGens);
          }}
          onTeleportSewer={(valves) => {
            setCreatorOpen(false);
            engineRef.current?.enterSewer(valves);
          }}
          onTeleportCore={(installed) => {
            setCreatorOpen(false);
            engineRef.current?.enterCore(installed);
          }}
          onClose={() => setCreatorOpen(false)}
        />
      )}
    </div>
  );
}
